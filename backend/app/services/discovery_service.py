"""Discovery service for managing business discovery operations."""

from typing import List, Optional, Dict, Any, AsyncGenerator
from datetime import datetime
from uuid import UUID
import json
import asyncio
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.models import DiscoveryJob, JobStatus, BusinessLead, LeadContact, ContactType, LeadSocialProfile
from app.schemas.discovery import DiscoveryJobCreate
from app.providers.discovery.orchestrator import MultiSourceDiscoveryOrchestrator
from app.providers.enrichment.multi_source_enricher import MultiSourceEnricher
from app.services.lead_service import LeadService
from app.services.webhook_service import WebhookService


class DiscoveryService:
    """Service for business discovery operations."""
    
    @staticmethod
    def create_job(db: Session, job_data: DiscoveryJobCreate) -> DiscoveryJob:
        """Create a new discovery job."""
        provider_name = job_data.preferred_provider or "local_maps"
        
        job = DiscoveryJob(
            search_query=job_data.query,
            location=job_data.location,
            radius_km=job_data.radius_km,
            requested_limit=job_data.limit,
            provider=provider_name,
            status=JobStatus.QUEUED,
        )
        
        db.add(job)
        db.commit()
        db.refresh(job)
        
        return job
    
    @staticmethod
    def get_job(db: Session, job_id: UUID) -> Optional[DiscoveryJob]:
        """Get job by ID."""
        return db.query(DiscoveryJob).filter(DiscoveryJob.id == job_id).first()
    
    @staticmethod
    def list_jobs(
        db: Session,
        skip: int = 0,
        limit: int = 20,
        status: Optional[JobStatus] = None,
    ) -> tuple[List[DiscoveryJob], int]:
        """List discovery jobs with pagination."""
        query = db.query(DiscoveryJob)
        
        if status:
            query = query.filter(DiscoveryJob.status == status)
        
        total = query.count()
        jobs = query.order_by(desc(DiscoveryJob.created_at)).offset(skip).limit(limit).all()
        
        return jobs, total
    
    @staticmethod
    def update_job_status(
        db: Session,
        job_id: UUID,
        status: JobStatus,
        error_message: Optional[str] = None,
        provider_job_id: Optional[str] = None,
    ) -> Optional[DiscoveryJob]:
        """Update job status."""
        job = DiscoveryService.get_job(db, job_id)
        if not job:
            return None
        
        job.status = status
        if error_message:
            job.error_message = error_message
        if provider_job_id:
            job.provider_job_id = provider_job_id
        
        if status in [JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED]:
            job.completed_at = datetime.utcnow()
        
        db.commit()
        db.refresh(job)
        return job
    
    @staticmethod
    def update_job_counts(
        db: Session,
        job_id: UUID,
        total_found: int,
        total_enriched: int,
    ) -> Optional[DiscoveryJob]:
        """Update job result counts."""
        job = DiscoveryService.get_job(db, job_id)
        if not job:
            return None
        
        job.total_found = total_found
        job.total_enriched = total_enriched
        
        db.commit()
        db.refresh(job)
        return job
    
    @staticmethod
    def _find_existing_duplicate_lead(db: Session, b_data: Dict[str, Any]) -> Optional[BusinessLead]:
        """
        Strictly check if a business candidate already exists in the DB to prevent
        duplicate leads, double emails, and double follow-ups across repeated scans.
        Checks: provider_external_id -> website domain -> phone (last 10 digits) -> normalized business_name.
        """
        import re
        from urllib.parse import urlparse
        from sqlalchemy import func

        ext_id = (b_data.get("provider_external_id") or "").strip()
        if ext_id:
            hit = db.query(BusinessLead).filter(BusinessLead.provider_external_id == ext_id).first()
            if hit:
                return hit

        SOCIAL_OR_DIR = (
            "instagram.com", "facebook.com", "linkedin.com", "twitter.com", "x.com",
            "youtube.com", "justdial.com", "practo.com", "wa.me", "whatsapp.com",
            "t.me", "telegram.me", "google.com", "maps.google.com"
        )
        raw_site = (b_data.get("website") or "").strip()
        if raw_site:
            parsed = urlparse(raw_site if "://" in raw_site else f"https://{raw_site}")
            domain = (parsed.hostname or "").lower().replace("www.", "").strip()
            if domain and not any(sd in domain for sd in SOCIAL_OR_DIR):
                hit = db.query(BusinessLead).filter(
                    func.lower(BusinessLead.website).ilike(f"%{domain}%")
                ).first()
                if hit:
                    return hit

        raw_phone = (b_data.get("phone") or "").strip()
        if raw_phone:
            digits = re.sub(r"[^0-9]", "", raw_phone)
            tail = digits[-10:] if len(digits) >= 10 else digits
            if len(tail) >= 8:
                lc = db.query(LeadContact).filter(
                    LeadContact.contact_type == ContactType.PHONE,
                    LeadContact.normalized_value.ilike(f"%{tail}%"),
                ).first()
                if lc:
                    hit = db.query(BusinessLead).filter(BusinessLead.id == lc.lead_id).first()
                    if hit:
                        return hit

        raw_name = (b_data.get("business_name") or "").strip()
        norm_name = re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", raw_name.lower())).strip()
        if norm_name and len(norm_name) >= 3:
            city = (b_data.get("city") or "").strip().lower()
            candidates = db.query(BusinessLead).filter(
                func.lower(BusinessLead.business_name) == raw_name.lower()
            ).all()
            if not candidates:
                # Also check first token / fuzzy ilike for punctuation differences
                first_word = norm_name.split()[0]
                if len(first_word) >= 4:
                    candidates = db.query(BusinessLead).filter(
                        BusinessLead.business_name.ilike(f"%{first_word}%")
                    ).limit(25).all()
            for cand in candidates:
                cand_norm = re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", (cand.business_name or "").lower())).strip()
                if cand_norm == norm_name:
                    cand_city = (cand.city or "").strip().lower()
                    if not city or not cand_city or city == cand_city or city in ("india", "all"):
                        return cand

        return None

    @staticmethod
    def _needs_network_enrichment(
        db: Session,
        b_data: Dict[str, Any],
        without_website_only: bool,
    ) -> bool:
        """Fast DB/website pre-check before firing parallel network enrichment."""
        if DiscoveryService._find_existing_duplicate_lead(db, b_data) is not None:
            return False
        if without_website_only:
            website = (b_data.get("website") or "").strip().lower()
            social_or_dir = (
                "instagram.com", "facebook.com", "linkedin.com", "twitter.com", "x.com",
                "youtube.com", "justdial.com", "practo.com", "wa.me", "whatsapp.com",
                "t.me", "telegram.me", "google.com"
            )
            if website and not any(sd in website for sd in social_or_dir):
                return False
        return True

    @staticmethod
    async def _enrich_batch_network_only(
        db: Session,
        candidates: List[Dict[str, Any]],
        enricher: MultiSourceEnricher,
        custom_ai_key: Optional[str] = None,
        without_website_only: bool = False,
        concurrency: int = 8,
    ) -> List[Optional[Dict[str, Any]]]:
        """Run network-heavy enrichment in parallel only for non-duplicate, eligible candidates."""
        sem = asyncio.Semaphore(concurrency)
        eligible = [
            DiscoveryService._needs_network_enrichment(db, b, without_website_only)
            for b in candidates
        ]

        async def _one(idx: int, b_data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
            if not eligible[idx]:
                return None
            async with sem:
                try:
                    return await enricher.enrich_lead(
                        business_name=b_data.get("business_name", "Unknown"),
                        website=(b_data.get("website") or "").strip(),
                        category=b_data.get("category"),
                        city=b_data.get("city"),
                        state=b_data.get("state"),
                        existing_phone=(b_data.get("phone") or "").strip(),
                        custom_ai_key=custom_ai_key,
                    )
                except Exception as e:
                    print(f"Pre-qualification enrichment notice for {b_data.get('business_name', 'Unknown')}: {e}")
                    return {}

        return list(await asyncio.gather(*[_one(i, b) for i, b in enumerate(candidates)]))

    @staticmethod
    async def _enrich_qualify_and_persist(
        db: Session,
        b_data: Dict[str, Any],
        enricher: MultiSourceEnricher,
        custom_ai_key: Optional[str] = None,
        without_website_only: bool = False,
        pre_enriched: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Enrich a scraped business candidate, evaluate qualification BEFORE saving,
        and ONLY persist leads that pass the qualification gate.
        """
        from urllib.parse import urlparse
        from app.services.email_verifier import EmailVerifierService
        from app.services.automation_settings_service import AutomationSettingsService
        from app.services.lead_automation_orchestrator import LeadAutomationOrchestrator

        business_name = b_data.get("business_name", "Unknown")
        website = (b_data.get("website") or "").strip()
        phone = (b_data.get("phone") or "").strip()

        # 0. Strict Duplicate Check BEFORE enrichment/persistence
        dup_lead = DiscoveryService._find_existing_duplicate_lead(db, b_data)
        if dup_lead:
            return {
                "qualified": False,
                "duplicate": True,
                "business_name": business_name,
                "score": 0,
                "reason": f"Already in DB ('{dup_lead.business_name}') — skipped to avoid duplicate mail/follow-up",
            }

        SOCIAL_OR_DIR = (
            "instagram.com", "facebook.com", "linkedin.com", "twitter.com", "x.com",
            "youtube.com", "justdial.com", "practo.com", "wa.me", "whatsapp.com",
            "t.me", "telegram.me", "google.com"
        )
        has_real_website = bool(
            website and not any(sd in website.lower() for sd in SOCIAL_OR_DIR)
        )

        # 0b. In Without-Website mode, skip businesses that already have a real website
        if without_website_only and has_real_website:
            return {
                "qualified": False,
                "has_website_skipped": True,
                "business_name": business_name,
                "score": 0,
                "reason": f"Already has website ({website}) — skipped in Without-Website mode",
            }

        # Clean social-only URL from `website` in without_website_only mode so it stays blank
        if without_website_only and website and not has_real_website:
            b_data = dict(b_data)
            b_data["website"] = None

        # 1. Run multi-source enrichment BEFORE persisting to DB (or reuse pre-enriched batch result)
        enriched: Dict[str, Any] = pre_enriched if pre_enriched is not None else {}
        if pre_enriched is None:
            try:
                enriched = await enricher.enrich_lead(
                    business_name=business_name,
                    website=website,
                    category=b_data.get("category"),
                    city=b_data.get("city"),
                    state=b_data.get("state"),
                    existing_phone=phone,
                    custom_ai_key=custom_ai_key,
                )
            except Exception as e:
                print(f"Pre-qualification enrichment notice for {business_name}: {e}")

        # 2. Merge & sanitize all discovered emails (discovery + enrichment)
        valid_emails: List[Dict[str, Any]] = []
        seen_emails = set()
        for src_list in (b_data.get("emails", []), enriched.get("emails", [])):
            for item in src_list:
                raw_e = item.get("email") if isinstance(item, dict) else str(item)
                clean_e = EmailVerifierService.sanitize_email(raw_e)
                if clean_e and clean_e not in seen_emails:
                    seen_emails.add(clean_e)
                    valid_emails.append(
                        item if isinstance(item, dict) else {"email": clean_e, "source_url": "discovery"}
                    )
                    valid_emails[-1]["email"] = clean_e

        # 3. Fast DNS MX pattern check if website is real & no email found yet
        if not valid_emails and has_real_website:
            parsed_url = website if "://" in website else f"https://{website}"
            domain = (urlparse(parsed_url).hostname or "").lower().replace("www.", "")
            if domain and "." in domain:
                for prefix in ("info", "contact", "hello"):
                    candidate_email = f"{prefix}@{domain}"
                    v = EmailVerifierService.verify_email(candidate_email)
                    if v.get("is_valid"):
                        valid_emails.append({
                            "email": candidate_email,
                            "source_url": "pattern_mx_verified",
                            "verification_status": "mx_verified",
                        })
                        break

        phones = list(enriched.get("phones", []))
        if phone and not phones:
            phones.append({"original": phone, "normalized": phone})
        socials = list(b_data.get("social_profiles", [])) + list(enriched.get("social_profiles", []))

        # 4. Score candidate against qualification gate
        min_score = AutomationSettingsService.get_min_score_for_crm(db)
        if without_website_only:
            score = 0
            if phones or phone:
                score += 70
            if valid_emails:
                score += 25
            if socials:
                score += 15
            if b_data.get("category") or b_data.get("city"):
                score += 10
            score = min(100, score)
            has_any_contact = bool(phones or phone or valid_emails or socials)
            if not has_any_contact or (score < min_score and not (phones or phone or valid_emails)):
                reason = "No reachable phone/WhatsApp/email found" if not has_any_contact else f"Score {score} < {min_score}"
                return {
                    "qualified": False,
                    "business_name": business_name,
                    "score": score,
                    "reason": reason,
                }
        else:
            score = 0
            if valid_emails:
                score += 45
            if has_real_website:
                score += 25
            if phones or phone:
                score += 15
            if socials:
                score += 10
            if b_data.get("category") or b_data.get("city"):
                score += 5

            if not valid_emails or score < min_score:
                reason = "No reachable email found" if not valid_emails else f"Score {score} < {min_score}"
                return {
                    "qualified": False,
                    "business_name": business_name,
                    "score": score,
                    "reason": reason,
                }

        # 4b. Post-enrichment email duplicate check (prevents same company under diff name getting emailed twice)
        for em_item in valid_emails:
            em_val = (em_item.get("email") or "").lower().strip()
            if em_val:
                from sqlalchemy import func
                existing_em = db.query(LeadContact).filter(
                    LeadContact.contact_type == ContactType.EMAIL,
                    func.lower(LeadContact.normalized_value) == em_val,
                ).first()
                if existing_em:
                    return {
                        "qualified": False,
                        "duplicate": True,
                        "business_name": business_name,
                        "score": 0,
                        "reason": f"Email '{em_val}' already in DB — skipped to avoid duplicate outreach",
                    }

        # 5. Qualified! Persist lead & enrichment data
        lead = await LeadService.create_or_update_lead(db, b_data)
        lead.qualification_score = float(score)
        lead.qualification_status = "Qualified"
        db.commit()

        LeadService.add_enrichment_data(db, lead.id, {
            "emails": valid_emails,
            "phones": phones,
            "social_profiles": socials,
            "source_evidence": enriched.get("source_evidence", []),
            "summary": enriched.get("summary"),
        })

        try:
            WebhookService.dispatch("lead.discovered", {
                "lead_id": str(lead.id),
                "business_name": lead.business_name,
                "category": lead.category,
                "website": lead.website,
                "phone": lead.phone,
                "city": lead.city,
                "state": lead.state,
                "country": lead.country,
                "source": lead.source_provider,
                "qualification_score": score,
            })
        except Exception as we:
            print(f"Webhook dispatch notice: {we}")

        auto_res = None
        try:
            auto_res = await LeadAutomationOrchestrator.process_single_lead(str(lead.id), db)
        except Exception as auto_err:
            print(f"Auto-outreach pipeline error for {lead.business_name}: {auto_err}")

        return {
            "qualified": True,
            "lead": lead,
            "score": score,
            "emails": valid_emails,
            "phones": phones,
            "social_profiles": socials,
            "enriched": enriched,
            "automation": auto_res,
        }

    @staticmethod
    async def execute_job(
        db: Session,
        job_id: UUID,
        custom_ai_key: Optional[str] = None,
        without_website_only: bool = False,
    ) -> DiscoveryJob:
        """
        Execute a discovery job using multi-source discovery & multi-source enrichment.
        """
        job = DiscoveryService.get_job(db, job_id)
        if not job:
            raise ValueError("Job not found")
        
        job = DiscoveryService.update_job_status(db, job_id, JobStatus.RUNNING)
        
        try:
            orchestrator = MultiSourceDiscoveryOrchestrator()
            if not orchestrator.is_configured():
                raise ValueError("No discovery providers are configured")
            
            # Over-fetch raw candidates (3x-4x, max 4000) so after qualification & skips we hit requested_limit
            multiplier = 4 if without_website_only else 3
            raw_fetch_limit = min(4000, max(job.requested_limit * multiplier, job.requested_limit))
            result = await orchestrator.discover_businesses(
                query=job.search_query,
                location=job.location,
                radius_km=job.radius_km,
                limit=raw_fetch_limit,
                preferred_provider=job.provider,
            )
            
            businesses = result.get("businesses", [])
            provider_job_id = result.get("provider_job_id")
            
            # Immediately update job with total_found so UI reflects discovery instantly!
            job.total_found = len(businesses)
            if provider_job_id:
                job.provider_job_id = provider_job_id
            db.commit()
            db.refresh(job)
            
            enricher = MultiSourceEnricher()
            total_enriched = 0
            BATCH_SIZE = 8

            for start in range(0, len(businesses), BATCH_SIZE):
                if total_enriched >= job.requested_limit:
                    break
                batch = businesses[start:start + BATCH_SIZE]
                enriched_batch = await DiscoveryService._enrich_batch_network_only(
                    db, batch, enricher, custom_ai_key=custom_ai_key, without_website_only=without_website_only, concurrency=BATCH_SIZE
                )
                for b_data, pre_enriched in zip(batch, enriched_batch):
                    if total_enriched >= job.requested_limit:
                        break
                    res = await DiscoveryService._enrich_qualify_and_persist(
                        db=db,
                        b_data=b_data,
                        enricher=enricher,
                        custom_ai_key=custom_ai_key,
                        without_website_only=without_website_only,
                        pre_enriched=pre_enriched,
                    )
                    if res.get("qualified"):
                        total_enriched += 1
                        job.total_enriched = total_enriched
                        db.commit()
            
            DiscoveryService.update_job_counts(db, job_id, len(businesses), total_enriched)
            job = DiscoveryService.update_job_status(db, job_id, JobStatus.COMPLETED)
            return job
            
        except Exception as e:
            job = DiscoveryService.update_job_status(
                db,
                job_id,
                JobStatus.FAILED,
                error_message=str(e)
            )
            raise

    @staticmethod
    async def execute_scan_stream(
        db: Session,
        query: str,
        location: str,
        limit: int = 15,
        preferred_provider: str = "serpapi",
        custom_ai_key: Optional[str] = None,
        without_website_only: bool = False,
    ) -> AsyncGenerator[str, None]:
        """
        Stream discovery and multi-source enrichment events via Server-Sent Events (SSE).
        Yields events in real time as leads are discovered, crawled, and analyzed.
        """
        def sse(event_type: str, data: Dict[str, Any]) -> str:
            return f"event: {event_type}\ndata: {json.dumps(data)}\n\n"

        mode_label = "Without Website Only (No-Website Leads)" if without_website_only else "General Scan (All Businesses)"
        yield sse("status", {
            "step": "init",
            "message": f"🚀 Initializing multi-source scan for '{query}' in '{location}' [{mode_label}]..."
        })
        await asyncio.sleep(0.1)

        try:
            # Create DiscoveryJob record so live scan is tracked across Jobs and Dashboard!
            live_job = DiscoveryJob(
                search_query=query,
                location=location,
                requested_limit=limit,
                provider=f"{preferred_provider}",
                status=JobStatus.RUNNING,
                total_found=0,
                total_enriched=0,
            )
            db.add(live_job)
            db.commit()
            db.refresh(live_job)

            orchestrator = MultiSourceDiscoveryOrchestrator()
            enricher = MultiSourceEnricher()
            total_enriched = 0
            total_raw_discovered = 0
            BATCH_SIZE = 8
            MAX_WAVES = 5
            seen_raw_keys = set()

            for wave in range(MAX_WAVES):
                if total_enriched >= limit:
                    break

                remaining = limit - total_enriched
                multiplier = 4 if without_website_only else 3
                raw_fetch_limit = min(4000, max(remaining * multiplier, remaining))

                if wave == 0:
                    yield sse("status", {
                        "step": "discovery",
                        "message": f"🔍 Querying Google Maps & Local Business radar via {preferred_provider.upper()}..."
                    })
                else:
                    yield sse("status", {
                        "step": "discovery",
                        "message": f"🌊 Wave {wave + 1}/{MAX_WAVES}: Expanding search to additional cities & query variants ({total_enriched}/{limit} qualified so far)..."
                    })

                disc_res = await orchestrator.discover_businesses(
                    query=query,
                    location=location,
                    limit=raw_fetch_limit,
                    preferred_provider=preferred_provider,
                    wave=wave,
                )

                raw_wave = disc_res.get("businesses", [])
                businesses = []
                for b in raw_wave:
                    k = ((b.get("business_name") or "").lower().strip(), (b.get("city") or "").lower().strip())
                    if k not in seen_raw_keys:
                        seen_raw_keys.add(k)
                        businesses.append(b)

                if not businesses:
                    if wave == 0:
                        break
                    continue

                total_raw_discovered += len(businesses)
                live_job.total_found = total_raw_discovered
                db.commit()

                hubs_info = disc_res.get("hubs_searched")
                hub_note = f" across {len(hubs_info)} regional hubs" if hubs_info else ""
                yield sse("discovered", {
                    "step": "found_candidates",
                    "count": total_raw_discovered,
                    "message": f"📍 Discovered {len(businesses)} new candidates{hub_note} (Total scanned: {total_raw_discovered}). Qualifying toward {limit} verified leads...",
                })

                # Process candidates in parallel network batches (8x faster), then persist sequentially on DB session
                for batch_start in range(0, len(businesses), BATCH_SIZE):
                    if total_enriched >= limit:
                        yield sse("status", {
                            "step": "target_reached",
                            "message": f"🎯 Reached target of {limit} qualified leads! Wrapping up scan..."
                        })
                        break

                    batch = businesses[batch_start:batch_start + BATCH_SIZE]
                    yield sse("status", {
                        "step": "enriching",
                        "current": batch_start + 1,
                        "total": len(businesses),
                        "message": f"⚡ Wave {wave + 1} parallel batch [{batch_start + 1}-{min(batch_start + len(batch), len(businesses))}/{len(businesses)}] ({total_enriched}/{limit} qualified)..."
                    })

                    enriched_batch = await DiscoveryService._enrich_batch_network_only(
                        db, batch, enricher, custom_ai_key=custom_ai_key, without_website_only=without_website_only, concurrency=BATCH_SIZE
                    )

                    for b_data, pre_enriched in zip(batch, enriched_batch):
                        if total_enriched >= limit:
                            yield sse("status", {
                                "step": "target_reached",
                                "message": f"🎯 Reached target of {limit} qualified leads! Wrapping up scan..."
                            })
                            break
                        business_name = b_data.get("business_name", "Unknown")

                        try:
                            res = await DiscoveryService._enrich_qualify_and_persist(
                                db=db,
                                b_data=b_data,
                                enricher=enricher,
                                custom_ai_key=custom_ai_key,
                                without_website_only=without_website_only,
                                pre_enriched=pre_enriched,
                            )

                            if not res.get("qualified"):
                                if res.get("has_website_skipped"):
                                    yield sse("status", {
                                        "step": "skipped",
                                        "message": f"🌐 Skipped {business_name} — {res.get('reason')}"
                                    })
                                elif res.get("duplicate"):
                                    yield sse("status", {
                                        "step": "skipped",
                                        "message": f"⏭️ Skipped duplicate {business_name} — {res.get('reason')}"
                                    })
                                else:
                                    yield sse("status", {
                                        "step": "skipped",
                                        "message": f"⏭️ Skipped {business_name} — Not qualified (Score: {res.get('score', 0)}/100, {res.get('reason')})"
                                    })
                                continue

                            lead = res["lead"]
                            enriched = res.get("enriched", {})
                            valid_emails = res.get("emails", [])
                            phones = res.get("phones", [])
                            socials = res.get("social_profiles", [])
                            total_enriched += 1

                            live_job.total_enriched = total_enriched
                            db.commit()

                            whatsapp_url = next((s.get("url") for s in socials if (s.get("platform") or "").upper() == "WHATSAPP"), None)
                            telegram_url = next((s.get("url") for s in socials if (s.get("platform") or "").upper() == "TELEGRAM"), None)

                            lead_payload = {
                                "id": str(lead.id),
                                "business_name": lead.business_name,
                                "category": lead.category,
                                "description": lead.description or enriched.get("summary"),
                                "address": lead.address,
                                "city": lead.city,
                                "state": lead.state,
                                "country": lead.country,
                                "website": lead.website,
                                "source_provider": lead.source_provider,
                                "email_count": len(valid_emails),
                                "phone_count": len(phones),
                                "social_count": len(socials),
                                "emails": valid_emails,
                                "phones": phones,
                                "social_profiles": socials,
                                "whatsapp": whatsapp_url,
                                "telegram": telegram_url,
                                "whatsapp_numbers": enriched.get("whatsapp_numbers", []),
                                "quality_score": res.get("score", 70),
                                "sources_consulted": enriched.get("sources_consulted", []),
                                "key_people": enriched.get("key_people", []),
                                "automation": res.get("automation"),
                            }

                            yield sse("lead_ready", {
                                "lead": lead_payload,
                                "message": f"✅ Qualified & Added {business_name} (Score: {res.get('score')}/100, {len(valid_emails)} emails, Auto-Outreach Queued)"
                            })

                        except Exception as ex:
                            try:
                                db.rollback()
                            except Exception:
                                pass
                            print(f"Error qualifying candidate {business_name}: {ex}")
                            yield sse("status", {
                                "step": "skipped",
                                "message": f"⚠️ Skipped {business_name} due to error: {str(ex)}"
                            })

            # Mark live job completed
            live_job.status = JobStatus.COMPLETED
            live_job.completed_at = datetime.utcnow()
            live_job.total_found = total_raw_discovered
            live_job.total_enriched = total_enriched
            db.commit()

            yield sse("complete", {
                "step": "finished",
                "total_found": total_raw_discovered,
                "total_enriched": total_enriched,
                "message": f"🎉 Scan complete! Processed {total_raw_discovered} candidates with {total_enriched} qualified leads."
            })

        except Exception as e:
            if 'live_job' in locals() and live_job:
                try:
                    live_job.status = JobStatus.FAILED
                    live_job.error_message = str(e)
                    db.commit()
                except Exception:
                    pass

            yield sse("error", {
                "message": f"Scan failed: {str(e)}"
            })
