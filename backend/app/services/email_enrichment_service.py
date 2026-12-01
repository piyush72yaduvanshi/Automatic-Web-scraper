"""Email discovery and enrichment for leads without contact information."""

import logging
from typing import Dict, Any, Optional, List
from sqlalchemy.orm import Session
from app.models.business_lead import BusinessLead
from app.models.lead_contact import LeadContact, ContactType
import uuid

logger = logging.getLogger(__name__)


class EmailEnrichmentService:
    """Discovers and validates email addresses for leads."""
    
    @classmethod
    async def enrich_lead_email(cls, lead_id: str, db: Session) -> Dict[str, Any]:
        """
        Find and validate email for a lead using:
        1. Website scraping (existing MultiSourceEnricher)
        2. Pattern guessing (firstname.lastname@domain.com, info@, contact@)
        3. External API (Hunter.io/Apollo if API key available)
        """
        lead = db.query(BusinessLead).filter(BusinessLead.id == uuid.UUID(str(lead_id))).first()
        if not lead:
            return {"success": False, "error": "Lead not found"}
        
        from app.services.email_verifier import EmailVerifierService

        # Check if valid email already exists (and purge any legacy junk like @2x.jpg)
        existing_emails = db.query(LeadContact).filter(
            LeadContact.lead_id == lead_id,
            LeadContact.contact_type == ContactType.EMAIL
        ).all()
        valid_existing = None
        for c in existing_emails:
            clean = EmailVerifierService.sanitize_email(c.normalized_value or c.original_value)
            if clean:
                if c.normalized_value != clean:
                    c.normalized_value = clean
                valid_existing = clean
            else:
                db.delete(c)
        db.commit()

        if valid_existing:
            lead.email_enrichment_status = 'not_needed'
            db.commit()
            return {"success": True, "email": valid_existing, "source": "existing"}
        
        discovered_emails = []
        
        # Strategy 1: Use existing enrichment service (website scraping)
        if lead.website:
            try:
                from app.providers.enrichment.multi_source_enricher import MultiSourceEnricher
                enricher = MultiSourceEnricher()
                result = await enricher.enrich_lead(
                    business_name=lead.business_name,
                    website=lead.website,
                    category=lead.category,
                    city=lead.city,
                    state=lead.state
                )
                
                for email_data in result.get("emails", []):
                    clean_e = EmailVerifierService.sanitize_email(email_data.get("email"))
                    if clean_e:
                        discovered_emails.append({
                            "email": clean_e,
                            "source": "website_scraping",
                            "confidence": "medium"
                        })
            except Exception as e:
                logger.warning(f"Website scraping failed for lead {lead_id}: {e}")
        
        # Strategy 2: Pattern guessing (only for real business domains, never social/directory links)
        SOCIAL_OR_DIRECTORY_DOMAINS = (
            "instagram.com", "facebook.com", "linkedin.com", "twitter.com", "x.com",
            "youtube.com", "justdial.com", "practo.com", "wa.me", "whatsapp.com", "google.com"
        )
        if lead.website and not discovered_emails:
            from urllib.parse import urlparse
            parsed_url = lead.website if "://" in lead.website else f"https://{lead.website}"
            domain = (urlparse(parsed_url).hostname or "").lower().replace("www.", "")
            if domain and "." in domain and not any(sd in domain for sd in SOCIAL_OR_DIRECTORY_DOMAINS):
                guess_patterns = [
                    f"info@{domain}",
                    f"contact@{domain}",
                    f"hello@{domain}",
                    f"support@{domain}",
                    f"sales@{domain}",
                ]
                for pattern in guess_patterns:
                    discovered_emails.append({
                        "email": pattern,
                        "source": "pattern_guess",
                        "confidence": "low"
                    })
        
        # Validate and save discovered emails
        if discovered_emails:
            for email_data in discovered_emails[:5]:
                email = email_data["email"]
                try:
                    validation = EmailVerifierService.verify_email(email)
                    is_ok = (
                        validation.get("is_valid")
                        or (
                            validation.get("is_valid_format")
                            and validation.get("has_mx_records")
                            and not validation.get("is_disposable")
                        )
                    )
                    if is_ok:
                        contact = LeadContact(
                            lead_id=uuid.UUID(str(lead_id)),
                            contact_type=ContactType.EMAIL,
                            original_value=email,
                            normalized_value=email.lower().strip(),
                            verification_status="unverified",
                            source_url=email_data["source"]
                        )
                        db.add(contact)
                        lead.email_enrichment_status = 'completed'
                        db.commit()
                        
                        return {
                            "success": True,
                            "email": email,
                            "source": email_data["source"],
                            "confidence": email_data["confidence"]
                        }
                except Exception as e:
                    logger.warning(f"Email validation failed for {email}: {e}")
                    continue
        
        # No email found
        lead.email_enrichment_status = 'failed'
        db.commit()
        
        # Log exception
        from app.models.automation import LeadException
        exception = LeadException(
            lead_id=uuid.UUID(str(lead_id)),
            exception_type="EMAIL_ENRICHMENT_FAILED",
            reason=f"Could not find valid email for {lead.business_name}",
            severity="warning"
        )
        db.add(exception)
        db.commit()
        
        return {"success": False, "error": "No valid email found"}
    
    @classmethod
    async def bulk_enrich_emails(cls, lead_ids: List[str], db: Session) -> Dict[str, Any]:
        """Enrich emails for multiple leads."""
        results = {"success": 0, "failed": 0, "skipped": 0}
        
        for lead_id in lead_ids:
            result = await cls.enrich_lead_email(lead_id, db)
            if result.get("success"):
                results["success"] += 1
            elif result.get("error") == "Lead not found":
                results["skipped"] += 1
            else:
                results["failed"] += 1
        
        return results
