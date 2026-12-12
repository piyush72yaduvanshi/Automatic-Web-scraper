"""6-Agent AI Client Finder Crew Service (Scout -> Auditor -> Pitcher -> Chaser -> Booker -> Tracker).

Integrates the /client skill workflow into MindManthan AI Business Growth Department
with safe daily limits (max 20), wa.me tap-to-send hand-off links, Day 3/7/14 follow-ups,
Google Calendar booking replies, and strict DPDP / suppression compliance.
"""

from __future__ import annotations

import json
import re
import urllib.parse
import uuid
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.models.business_lead import BusinessLead
from app.models.lead_contact import LeadContact, ContactType
from app.models.growth_department import GrowthPolicyConfig
from app.services.growth_department_service import GrowthDepartmentService, log_audit
from app.services.website_audit_service import WebsiteAuditService


DEFAULT_CREW_PROFILE: Dict[str, Any] = {
    "name": "MindManthan Growth Team",
    "business_name": "MindManthan Software Solutions",
    "city": "Noida, India",
    "whatsapp_number": "917011502461",
    "email": "info@mindmanthansoftwaresolutions.com",
    "booking_link": "https://calendar.app.google/mindmanthan-15min-intro",
    "pitch_language": "Hinglish",  # Hinglish | English
    "call_hours": "Mon-Sat, 11:00-18:00 IST",
    "services": [
        "Mobile-friendly website with WhatsApp button + Google Maps: Rs 14,999 one-time",
        "HRMS / Attendance & Payroll Automation Setup: Rs 19,999+",
        "Custom ERP / Workflow Automation & SEO Growth: Custom Quote",
    ],
    "proof": [
        "Enterprise HRMS & Custom Web Platforms delivered across India & UAE",
    ],
}


def _clean_wa_digits(phone: Optional[str]) -> Optional[str]:
    if not phone:
        return None
    digits = re.sub(r"\D", "", phone)
    if len(digits) == 10:
        return "91" + digits
    if len(digits) >= 11:
        return digits
    return None


def _build_wa_link(phone: Optional[str], text: str) -> Optional[str]:
    wa_digits = _clean_wa_digits(phone)
    if not wa_digits:
        return None
    return f"https://wa.me/{wa_digits}?text={urllib.parse.quote(text)}"


class ClientCrewService:
    """Implements the 6-agent Client Finder Crew skill inside MindManthan."""

    @staticmethod
    def get_profile(db: Session) -> Dict[str, Any]:
        row = db.query(GrowthPolicyConfig).filter(GrowthPolicyConfig.policy_key == "client_crew_profile").first()
        if row:
            try:
                data = json.loads(row.policy_value_json)
                return {**DEFAULT_CREW_PROFILE, **data}
            except ValueError:
                pass
        return dict(DEFAULT_CREW_PROFILE)

    @staticmethod
    def update_profile(db: Session, updates: Dict[str, Any], actor: str = "Admin") -> Dict[str, Any]:
        current = ClientCrewService.get_profile(db)
        merged = {**current, **{k: v for k, v in updates.items() if k in DEFAULT_CREW_PROFILE}}
        row = db.query(GrowthPolicyConfig).filter(GrowthPolicyConfig.policy_key == "client_crew_profile").first()
        if row:
            row.policy_value_json = json.dumps(merged)
            row.updated_by = actor
        else:
            db.add(GrowthPolicyConfig(policy_key="client_crew_profile", policy_value_json=json.dumps(merged), updated_by=actor))
        log_audit(db, actor_type="admin", actor_id=actor, action="client_crew.profile_updated", entity_type="client_crew", entity_id="profile", after=merged)
        db.commit()
        return merged

    @staticmethod
    def _build_pitch(lead: BusinessLead, audit: Dict[str, Any], profile: Dict[str, Any]) -> Dict[str, Any]:
        biz = lead.business_name
        gap = audit["biggest_gap"]
        lang = (profile.get("pitch_language") or "Hinglish").lower()
        sender = f"{profile.get('name', 'Team')}, {profile.get('business_name', 'MindManthan')}"
        primary_service = (profile.get("services") or ["Mobile-friendly website + WhatsApp button"])[0]

        if lang == "hinglish":
            wa_text = (
                f"Hi {biz} team, maine aapki online presence check ki — {gap} notice hua. "
                f"Isse customers ko booking/enquiry karne me dikkat hoti hai. "
                f"Hum {primary_service} setup karte hain. Is hafte 15-min call karein? - {sender}"
            )
        else:
            wa_text = (
                f"Hi {biz} team, I checked your online presence and noticed: {gap}. "
                f"Fixing this makes it much easier for local customers to reach you. "
                f"We offer {primary_service}. Open to a quick 15-min call this week? - {sender}"
            )

        email_subject = f"Quick fix for {biz}: {gap}"
        email_body = (
            f"Hi {biz} Team,\n\n"
            f"While reviewing local businesses in {lead.city or 'your area'}, I noticed a key conversion gap: {gap}.\n\n"
            f"At {profile.get('business_name')}, we help businesses solve this with {primary_service}.\n"
            f"Would you be open to a quick 15-minute intro call this week? You can also pick a slot here: {profile.get('booking_link')}\n\n"
            f"Best regards,\n{sender}\n"
            f"(Reply STOP anytime if you prefer not to receive follow-ups.)"
        )
        return {
            "whatsapp_text": wa_text,
            "email_subject": email_subject,
            "email_body": email_body,
        }

    @staticmethod
    def _build_followups(lead: BusinessLead, audit: Dict[str, Any], profile: Dict[str, Any]) -> List[Dict[str, str]]:
        now = datetime.utcnow()
        gap = audit["biggest_gap"]
        proof = (profile.get("proof") or ["local business clients across India"])[0]
        fmt = lambda days: (now + timedelta(days=days)).strftime("%d %b %Y")
        return [
            {
                "day": "Day 3",
                "date": fmt(3),
                "message": f"Quick tip for {lead.business_name}: fixing '{gap}' lets visitors reach you in one tap. Happy to share a 2-min preview.",
            },
            {
                "day": "Day 7",
                "date": fmt(7),
                "message": f"We recently delivered this for {proof}. Would a 15-min walkthrough this week help {lead.business_name}?",
            },
            {
                "day": "Day 14",
                "date": fmt(14),
                "message": f"Just checking once more for {lead.business_name} — should I share a quick mock-up, yes or no?",
            },
        ]

    @staticmethod
    def run_crew(
        db: Session,
        *,
        limit: int = 7,
        city: Optional[str] = None,
        category: Optional[str] = None,
        run_live_audit: bool = True,
        actor: str = "Admin",
    ) -> Dict[str, Any]:
        """Execute Scout -> Auditor -> Pitcher -> Chaser (capped at 20 for WhatsApp safety)."""
        safe_limit = max(1, min(limit, 20))
        profile = ClientCrewService.get_profile(db)

        q = db.query(BusinessLead).filter(
            (BusinessLead.outreach_stage.is_(None)) | (BusinessLead.outreach_stage != "REMOVED")
        )
        if city:
            q = q.filter(BusinessLead.city.ilike(f"%{city.strip()}%"))
        if category:
            q = q.filter(BusinessLead.category.ilike(f"%{category.strip()}%"))

        candidates = q.order_by(desc(BusinessLead.created_at)).limit(safe_limit * 2).all()
        audited_items: List[Dict[str, Any]] = []

        for lead in candidates:
            if len(audited_items) >= safe_limit:
                break

            contacts = db.query(LeadContact).filter(LeadContact.lead_id == lead.id).all()
            emails = [c.normalized_value or c.original_value for c in contacts if c.contact_type == ContactType.EMAIL]
            phones = [c.normalized_value or c.original_value for c in contacts if c.contact_type == ContactType.PHONE]
            primary_phone = phones[0] if phones else None
            primary_email = emails[0] if emails else None

            # Stop rule / suppression check
            if any(GrowthDepartmentService.is_suppressed(db, val) for val in ([primary_email] if primary_email else []) + ([primary_phone] if primary_phone else [])):
                continue

            if not primary_phone and not primary_email:
                continue

            if run_live_audit:
                audit = WebsiteAuditService.audit_website(lead.website)
            else:
                audit = WebsiteAuditService.audit_website(None) if not lead.website else {
                    "website": lead.website, "has_website": True, "gaps": ["Pending live check"], "biggest_gap": "Pending live check", "gap_score": 3
                }

            pitch = ClientCrewService._build_pitch(lead, audit, profile)
            wa_link = _build_wa_link(primary_phone, pitch["whatsapp_text"])
            followups = ClientCrewService._build_followups(lead, audit, profile)

            audited_items.append({
                "lead_id": str(lead.id),
                "business_name": lead.business_name,
                "city": lead.city,
                "category": lead.category,
                "website": lead.website or None,
                "phone": primary_phone,
                "email": primary_email,
                "outreach_stage": lead.outreach_stage,
                "gap_score": audit["gap_score"],
                "biggest_gap": audit["biggest_gap"],
                "gaps": audit["gaps"],
                "whatsapp_text": pitch["whatsapp_text"],
                "wa_link": wa_link,
                "email_subject": pitch["email_subject"],
                "email_body": pitch["email_body"],
                "followups": followups,
            })

        # Highest opportunity score first (PDF audit.md rule)
        audited_items.sort(key=lambda x: -x["gap_score"])

        log_audit(
            db,
            actor_type="admin",
            actor_id=actor,
            action="client_crew.run",
            entity_type="client_crew",
            entity_id=f"run_{uuid.uuid4().hex[:8]}",
            after={"audited": len(audited_items), "city": city, "category": category},
        )
        db.commit()

        return {
            "message": f"{len(audited_items)} leads audited & pitched (Drafts only — nothing sent automatically).",
            "profile": profile,
            "items": audited_items,
            "best_lead": audited_items[0]["business_name"] if audited_items else None,
        }

    @staticmethod
    def draft_booking_reply(db: Session, lead_id: uuid.UUID, actor: str = "Admin") -> Dict[str, Any]:
        """Booker Agent: drafts thank-you + Google Calendar booking link + call_hours backup."""
        lead = db.query(BusinessLead).filter(BusinessLead.id == lead_id).first()
        if not lead:
            raise ValueError("Lead not found")
        profile = ClientCrewService.get_profile(db)
        contacts = db.query(LeadContact).filter(LeadContact.lead_id == lead.id).all()
        phones = [c.normalized_value or c.original_value for c in contacts if c.contact_type == ContactType.PHONE]
        primary_phone = phones[0] if phones else None

        booking_link = profile.get("booking_link") or ""
        call_hours = profile.get("call_hours") or "Mon-Sat, 11:00-18:00 IST"
        if booking_link:
            reply_text = (
                f"Thanks for replying, {lead.business_name}! You can pick a convenient 15-min slot here: "
                f"{booking_link} — or tell me a time during {call_hours} that suits you."
            )
        else:
            reply_text = (
                f"Thanks for replying, {lead.business_name}! Tell me a time during {call_hours} that suits you for a quick 15-min call."
            )

        lead.sales_qualified_hot = True
        lead.sales_qualified_at = datetime.utcnow()
        lead.sales_qualified_by = actor
        lead.outreach_stage = "HUMAN_MANUAL"
        log_audit(db, actor_type="admin", actor_id=actor, action="client_crew.booker_drafted", entity_type="business_lead", entity_id=str(lead.id))
        db.commit()

        return {
            "lead_id": str(lead.id),
            "business_name": lead.business_name,
            "reply_text": reply_text,
            "wa_link": _build_wa_link(primary_phone, reply_text),
            "status": "call-offered",
        }

    @staticmethod
    def mark_lead_status(db: Session, lead_id: uuid.UUID, status_action: str, actor: str = "Admin") -> Dict[str, Any]:
        """Tracker / Stop-rule enforcement: sent | replied | booked | no."""
        lead = db.query(BusinessLead).filter(BusinessLead.id == lead_id).first()
        if not lead:
            raise ValueError("Lead not found")

        act = status_action.lower().strip()
        if act == "sent":
            lead.outreach_stage = "INITIAL_SENT"
            lead.last_email_sent_at = datetime.utcnow()
            lead.next_followup_at = datetime.utcnow() + timedelta(days=3)
        elif act == "replied":
            lead.outreach_stage = "REPLIED"
            lead.replied_at = datetime.utcnow()
        elif act == "booked":
            lead.outreach_stage = "HUMAN_MANUAL"
            lead.sales_qualified_hot = True
            lead.sales_qualified_at = datetime.utcnow()
            lead.sales_qualified_by = actor
        elif act == "no":
            lead.outreach_stage = "REMOVED"
            lead.next_followup_at = None
            contacts = db.query(LeadContact).filter(LeadContact.lead_id == lead.id).all()
            for c in contacts:
                val = c.normalized_value or c.original_value
                if val:
                    GrowthDepartmentService.add_suppression(db, val, "all", "Client Crew Stop Rule (no/stop)", actor=actor)
        else:
            raise ValueError("status_action must be sent, replied, booked, or no")

        log_audit(db, actor_type="admin", actor_id=actor, action=f"client_crew.status_{act}", entity_type="business_lead", entity_id=str(lead.id))
        db.commit()
        return {"lead_id": str(lead.id), "outreach_stage": lead.outreach_stage}

    @staticmethod
    def get_tracker_report(db: Session) -> Dict[str, Any]:
        """Tracker Agent: live daily summary."""
        total = db.query(BusinessLead).count()
        sent = db.query(BusinessLead).filter(BusinessLead.outreach_stage.in_(["INITIAL_SENT", "FOLLOWUP_1", "FOLLOWUP_2", "FOLLOWUP_3"])).count()
        replied = db.query(BusinessLead).filter(BusinessLead.outreach_stage == "REPLIED").count()
        booked = db.query(BusinessLead).filter(BusinessLead.sales_qualified_hot == True).count()
        stopped = db.query(BusinessLead).filter(BusinessLead.outreach_stage == "REMOVED").count()
        return {
            "date": datetime.utcnow().strftime("%Y-%m-%d"),
            "totals": {"total": total, "sent": sent, "replied": replied, "booked_or_hot": booked, "stopped": stopped},
        }
