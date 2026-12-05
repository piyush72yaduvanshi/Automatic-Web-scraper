"""Email Tracking, 3-Week Weekly Reminder, Human Manual, and Remove Lifecycle Service."""

import logging
import uuid
from datetime import datetime, timedelta
from typing import Dict, Any, List, Optional, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import func, or_

from app.models.business_lead import BusinessLead
from app.models.lead_contact import LeadContact
from app.models.crm import Email, Activity
from app.models.outreach import Conversation, ConversationMessage, SuppressionRecord
from app.services.email_formatter import EmailFormatter
from app.services.email_queue_service import EmailQueueService
from app.providers.communication.smtp_provider import SMTPProvider
from app.core.config import settings

logger = logging.getLogger(__name__)

ACTIVE_FOLLOWUP_STAGES = ("SENT", "OPENED", "FOLLOWUP_1", "FOLLOWUP_2", "FOLLOWUP_3")
HUMAN_MANUAL_STAGES = ("HUMAN_MANUAL", "MANUAL_ACTIVE")


class FollowupLifecycleService:
    """Manages email open tracking, 3-week weekly reminders, Human Manual handoff, and Remove queue."""

    @classmethod
    def sync_existing_outbound_emails(cls, db: Session) -> int:
        """
        Backfill BusinessLead outreach_stage / last_email_sent_at / open metrics
        from existing OUTBOUND Email records so historical sends appear in Email Tracker.
        """
        updated = 0
        outbound_emails = (
            db.query(Email)
            .filter(Email.direction == "OUTBOUND")
            .order_by(Email.sent_at.desc(), Email.created_at.desc())
            .all()
        )
        seen_leads = set()
        for em in outbound_emails:
            b_lead = None
            if getattr(em, "lead_id", None):
                b_lead = db.query(BusinessLead).filter(BusinessLead.id == em.lead_id).first()
            elif em.to_email:
                lc = (
                    db.query(LeadContact)
                    .filter(func.lower(LeadContact.normalized_value) == em.to_email.lower().strip())
                    .first()
                )
                if lc:
                    b_lead = db.query(BusinessLead).filter(BusinessLead.id == lc.lead_id).first()
                    if b_lead:
                        em.lead_id = b_lead.id

            if not b_lead or b_lead.id in seen_leads:
                continue
            seen_leads.add(b_lead.id)

            stage = b_lead.outreach_stage or "NEW"
            sent_ts = em.sent_at or em.created_at or datetime.utcnow()

            if em.status == "replied" or em.replied_at:
                if stage not in HUMAN_MANUAL_STAGES:
                    b_lead.outreach_stage = "HUMAN_MANUAL"
                    b_lead.replied_at = b_lead.replied_at or em.replied_at or sent_ts
                    b_lead.next_followup_at = None
                    updated += 1
                continue

            if stage == "NEW":
                if (em.open_count or 0) > 0 or em.opened_at:
                    b_lead.outreach_stage = "OPENED"
                    b_lead.last_opened_at = b_lead.last_opened_at or em.opened_at
                    b_lead.email_open_count = max(b_lead.email_open_count or 0, em.open_count or 1)
                else:
                    b_lead.outreach_stage = "SENT"
                b_lead.last_email_sent_at = b_lead.last_email_sent_at or sent_ts
                b_lead.next_followup_at = b_lead.next_followup_at or (sent_ts + timedelta(days=7))
                b_lead.followup_count = b_lead.followup_count or 0
                updated += 1
            elif ((em.open_count or 0) > 0 or em.opened_at) and (b_lead.email_open_count or 0) == 0:
                b_lead.email_open_count = em.open_count or 1
                b_lead.last_opened_at = b_lead.last_opened_at or em.opened_at
                if stage == "SENT":
                    b_lead.outreach_stage = "OPENED"
                updated += 1

        if updated:
            db.commit()
        return updated

    @classmethod
    def build_weekly_reminder_email(
        cls,
        lead: BusinessLead,
        week_number: int,
    ) -> Tuple[str, str, str]:
        """
        Build Week 1, Week 2, or Week 3 reminder email formatted with MINDMANTHAN SOFTWARE SOLUTIONS branding.
        Returns (subject, body_html, body_text).
        """
        company = lead.business_name or "your team"
        category = (lead.category or "business").strip()
        opened_before = (lead.email_open_count or 0) > 0 or lead.last_opened_at is not None

        if week_number == 1:
            subject = f"Quick follow-up for {company} — Technology & Automation"
            opener = (
                f"I noticed you had a chance to look at my earlier note, so I wanted to gently follow up regarding {company}."
                if opened_before
                else f"I wanted to gently follow up on my email from last week in case it got buried in your inbox."
            )
            paragraphs = [
                f"Hi {company} Team,",
                opener,
                f"At MINDMANTHAN SOFTWARE SOLUTIONS, we help {category} businesses streamline bookings, customer management, web/mobile applications, and internal workflows so your team saves hours of manual work every week.",
                "Would you be open to a quick 15-minute call this week to explore if any of our custom software or automation solutions could support your goals?",
            ]
        elif week_number == 2:
            subject = f"2nd reminder: Helping {company} automate & scale"
            opener = (
                f"Following up once more—I saw my previous email was viewed, and I'd love to share a couple of practical ideas tailored for {company}."
                if opened_before
                else f"I'm circling back for Week 2 to see if exploring custom software or workflow automation is on {company}'s radar this month."
            )
            paragraphs = [
                f"Hi {company} Team,",
                opener,
                "Whether it's a custom web/mobile app, CRM/ERP integration, or automating repetitive operations, we build tailored solutions designed around your exact business process.",
                "If it's helpful, just reply with a convenient time for a brief 15-minute intro call.",
            ]
        else:
            subject = f"Final check-in for {company} — MINDMANTHAN SOFTWARE SOLUTIONS"
            paragraphs = [
                f"Hi {company} Team,",
                f"This is my final follow-up so I don't clutter your inbox. I wanted to check one last time whether {company} has any upcoming software, website, or automation requirements.",
                "If now isn't the right time, no worries at all—feel free to reply anytime in the future whenever a technology need comes up.",
            ]

        body_text = "\n\n".join(paragraphs) + "\n\nBest regards,\nMINDMANTHAN SOFTWARE SOLUTIONS"
        body_html = EmailFormatter.wrap_professional_html(
            body_content=body_text,
            subject=subject,
        )
        return subject, body_html, body_text

    @classmethod
    def send_followup_for_lead(
        cls,
        lead: BusinessLead,
        db: Session,
        force: bool = False,
        delay_seconds: int = 0,
    ) -> Dict[str, Any]:
        """
        Send the next weekly reminder (Week 1, 2, or 3) for a single lead,
        or move to COLD_REMOVE if 3 weeks have passed with no reply.
        """
        now = datetime.utcnow()
        recipient_email = lead.email
        if not recipient_email:
            return {"status": "skipped", "reason": "no_email", "lead_id": str(lead.id)}

        clean_email = recipient_email.strip().lower()

        # Check suppression
        suppressed = (
            db.query(SuppressionRecord)
            .filter(SuppressionRecord.recipient == clean_email)
            .first()
        )
        if suppressed:
            lead.outreach_stage = "COLD_REMOVE"
            lead.moved_to_remove_at = now
            lead.next_followup_at = None
            db.commit()
            return {"status": "moved_to_remove", "reason": "suppressed", "lead_id": str(lead.id)}

        # Safety: if a reply already exists in Email table, move to HUMAN_MANUAL
        replied_email = (
            db.query(Email)
            .filter(
                or_(Email.lead_id == lead.id, func.lower(Email.to_email) == clean_email),
                or_(Email.status == "replied", Email.replied_at.isnot(None)),
            )
            .first()
        )
        if replied_email or lead.replied_at:
            lead.outreach_stage = "HUMAN_MANUAL"
            lead.replied_at = lead.replied_at or (replied_email.replied_at if replied_email else now)
            lead.next_followup_at = None
            db.commit()
            return {"status": "moved_to_human_manual", "lead_id": str(lead.id)}

        current_count = lead.followup_count or 0
        if current_count >= 3:
            # 3 weeks completed with no reply -> move to Remove section
            lead.outreach_stage = "COLD_REMOVE"
            lead.moved_to_remove_at = now
            lead.next_followup_at = None
            db.add(Activity(
                activity_type="EMAIL",
                title=f"Moved to Remove Section after 3 weekly reminders: {lead.business_name}",
                description=f"No reply received after 3 weekly follow-ups to {clean_email}.",
                lead_id=lead.id,
            ))
            db.commit()
            return {"status": "moved_to_remove", "lead_id": str(lead.id), "business_name": lead.business_name}

        if not force and lead.next_followup_at and lead.next_followup_at > now:
            return {"status": "not_due_yet", "lead_id": str(lead.id)}

        next_week = current_count + 1
        subject, body_html, body_text = cls.build_weekly_reminder_email(lead, next_week)

        q_res = EmailQueueService.enqueue_email(
            to_email=clean_email,
            subject=subject,
            body_html=body_html,
            body_text=body_text,
            lead_id=str(lead.id),
            followup_number=next_week,
            delay_seconds=delay_seconds,
            db=db,
        )
        if not q_res.get("queued"):
            return {"status": "enqueue_failed", "reason": q_res.get("reason"), "lead_id": str(lead.id)}

        lead.followup_count = next_week
        lead.outreach_stage = f"FOLLOWUP_{next_week}"
        lead.last_email_sent_at = now
        lead.next_followup_at = now + timedelta(days=7)
        db.commit()

        return {
            "status": "followup_queued",
            "week": next_week,
            "lead_id": str(lead.id),
            "recipient": clean_email,
            "task_id": q_res.get("task_id"),
        }

    @classmethod
    def process_weekly_followups(cls, db: Session) -> Dict[str, Any]:
        """
        Evaluate all leads in active outreach stages whose 7-day reminder timer is due:
        - Week 1 / 2 / 3 -> enqueue reminder email
        - After Week 3 (7 days later with no reply) -> move to Remove section (COLD_REMOVE)
        """
        cls.sync_existing_outbound_emails(db)
        now = datetime.utcnow()

        due_leads = (
            db.query(BusinessLead)
            .filter(
                BusinessLead.outreach_stage.in_(ACTIVE_FOLLOWUP_STAGES),
                BusinessLead.replied_at.is_(None),
                BusinessLead.next_followup_at.isnot(None),
                BusinessLead.next_followup_at <= now,
            )
            .order_by(BusinessLead.next_followup_at.asc())
            .all()
        )

        queued_followups = 0
        moved_to_remove = 0
        moved_to_manual = 0

        for idx, lead in enumerate(due_leads):
            res = cls.send_followup_for_lead(lead, db, force=False, delay_seconds=idx * 2)
            st = res.get("status")
            if st == "followup_queued":
                queued_followups += 1
            elif st == "moved_to_remove":
                moved_to_remove += 1
            elif st == "moved_to_human_manual":
                moved_to_manual += 1

        return {
            "evaluated_due": len(due_leads),
            "queued_followups": queued_followups,
            "moved_to_remove": moved_to_remove,
            "moved_to_human_manual": moved_to_manual,
            "checked_at": now.isoformat(),
        }

    @classmethod
    def send_manual_reply(
        cls,
        lead_id: str,
        subject: str,
        body_text: str,
        db: Session,
    ) -> Dict[str, Any]:
        """
        Send a direct human manual reply from the Human Manual section.
        Stops automated follow-ups, sends via SMTP with tracking pixel, and logs to Conversation + Email.
        """
        lead = db.query(BusinessLead).filter(BusinessLead.id == uuid.UUID(str(lead_id))).first()
        if not lead:
            raise ValueError("Lead not found")

        recipient = lead.email
        if not recipient:
            raise ValueError("Lead has no email address")

        clean_email = recipient.strip().lower()
        now = datetime.utcnow()
        tracking_token = SMTPProvider.generate_tracking_token()
        body_html = EmailFormatter.wrap_professional_html(
            body_content=body_text,
            subject=subject,
        )

        send_res = SMTPProvider.send_email(
            to_email=clean_email,
            subject=subject,
            body_html=body_html,
            body_text=body_text,
            tracking_token=tracking_token,
        )
        if not send_res.get("success"):
            raise RuntimeError(send_res.get("error", "SMTP send failed"))

        email_rec = Email(
            to_email=clean_email,
            from_email=getattr(settings, "SMTP_FROM_EMAIL", "outreach@crm.internal"),
            lead_id=lead.id,
            followup_number=lead.followup_count or 0,
            subject=subject,
            body_html=body_html,
            body_text=body_text,
            direction="OUTBOUND",
            status="sent",
            sent_at=now,
            tracking_token=tracking_token,
            sent_message_id=send_res.get("message_id") or SMTPProvider.generate_message_id(),
            open_count=0,
        )
        db.add(email_rec)

        conv = (
            db.query(Conversation)
            .filter(
                or_(
                    Conversation.lead_id == lead.id,
                    func.lower(Conversation.recipient_email) == clean_email,
                ),
                Conversation.channel == "EMAIL",
            )
            .first()
        )
        if not conv:
            conv = Conversation(
                id=uuid.uuid4(),
                channel="EMAIL",
                lead_id=lead.id,
                recipient_email=clean_email,
                human_manual=True,
                subject=subject,
                status="ACTIVE",
                last_message_at=now,
            )
            db.add(conv)
            db.flush()
        else:
            conv.human_manual = True
            conv.last_message_at = now

        msg = ConversationMessage(
            conversation_id=conv.id,
            direction="OUTBOUND",
            sender=getattr(settings, "SMTP_FROM_EMAIL", "me"),
            recipient=clean_email,
            subject=subject,
            body=body_text,
            message_type="text",
            delivery_status="sent",
        )
        db.add(msg)

        lead.outreach_stage = "MANUAL_ACTIVE"
        lead.human_takeover_at = lead.human_takeover_at or now
        lead.next_followup_at = None
        lead.last_email_sent_at = now

        db.add(Activity(
            activity_type="EMAIL",
            title=f"Human Manual Reply Sent: {subject}",
            description=body_text[:300],
            lead_id=lead.id,
        ))
        db.commit()

        return {
            "success": True,
            "lead_id": str(lead.id),
            "conversation_id": str(conv.id),
            "message_id": str(msg.id),
            "outreach_stage": lead.outreach_stage,
            "sent_at": now.isoformat(),
        }
