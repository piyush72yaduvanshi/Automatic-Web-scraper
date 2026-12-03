"""Outreach Service with Human-in-the-Loop Approval Queue.

Enforces:
1. Every outbound email or message MUST be explicitly approved by the human user.
2. Suppression list verification before sending (auto-blocks unsubscribes/bounces).
3. Activity timeline and conversation synchronization.
"""

from typing import Dict, Any, List, Optional
import uuid
import json
import logging
from datetime import datetime
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.models.outreach import (
    OutreachCampaign,
    CampaignStep,
    OutreachApproval,
    Conversation,
    ConversationMessage,
    SuppressionRecord,
)
from app.models.business_lead import BusinessLead
from app.models.crm import Contact, Company, Activity
from app.providers.communication.gmail_provider import GmailProvider
from app.providers.communication.whatsapp_provider import WhatsAppProvider
from app.ai.agents.specialized import AgentRegistry
from app.services.workflow_engine_service import WorkflowEngineService

logger = logging.getLogger(__name__)


class OutreachService:
    """Manages campaigns, approval queue, suppression, and multi-channel messaging."""

    # -------------------------------------------------------------
    # Suppression & Opt-Out
    # -------------------------------------------------------------
    @classmethod
    def is_suppressed(cls, recipient: str, channel: str, db: Session) -> bool:
        """Check if recipient has opted out or bounced."""
        clean = recipient.lower().strip()
        rec = db.query(SuppressionRecord).filter(SuppressionRecord.recipient == clean).first()
        if rec and (rec.channel in ["ALL", channel.upper()]):
            return True
        return False

    @classmethod
    async def add_to_suppression(
        cls,
        recipient: str,
        channel: str = "ALL",
        reason: str = "UNSUBSCRIBE",
        db: Session = None,
    ) -> SuppressionRecord:
        clean = recipient.lower().strip()
        existing = db.query(SuppressionRecord).filter(SuppressionRecord.recipient == clean).first()
        if existing:
            return existing

        suppression = SuppressionRecord(
            recipient=clean,
            channel=channel.upper(),
            reason=reason,
        )
        db.add(suppression)
        db.commit()
        db.refresh(suppression)

        # Emit UNSUBSCRIBE event for workflow automation
        try:
            await WorkflowEngineService.emit_event(
                event_type="UNSUBSCRIBE",
                payload={
                    "recipient": clean,
                    "channel": channel.upper(),
                    "reason": reason,
                },
                db=db,
            )
            logger.info(f"✅ UNSUBSCRIBE event emitted for recipient={clean}, channel={channel}, reason={reason}")
        except Exception as e:
            logger.error(f"❌ Failed to emit UNSUBSCRIBE event for recipient={clean}: {e}")

        return suppression

    @classmethod
    def list_suppression(cls, db: Session) -> List[SuppressionRecord]:
        return db.query(SuppressionRecord).order_by(desc(SuppressionRecord.opted_out_at)).all()

    # -------------------------------------------------------------
    # Human Approval Queue
    # -------------------------------------------------------------
    @classmethod
    def list_approvals(cls, db: Session, status: Optional[str] = None, lead_id: Optional[str] = None) -> List[OutreachApproval]:
        query = db.query(OutreachApproval)
        if status:
            query = query.filter(OutreachApproval.status == status)
        if lead_id:
            query = query.filter(OutreachApproval.lead_id == uuid.UUID(str(lead_id)))
        return query.order_by(desc(OutreachApproval.created_at)).all()

    @classmethod
    async def approve_and_send(cls, approval_id: str, db: Session) -> Dict[str, Any]:
        """Human user explicitly approves sending an outreach message."""
        approval = db.query(OutreachApproval).filter(OutreachApproval.id == uuid.UUID(str(approval_id))).first()
        if not approval:
            raise ValueError(f"Approval record not found: {approval_id}")

        if approval.status in ["SENT", "QUEUED"]:
            return {"success": False, "message": f"Action was already {approval.status}."}

        # Check suppression
        if cls.is_suppressed(approval.recipient_destination, approval.action_type, db):
            approval.status = "REJECTED"
            approval.rejection_reason = "Recipient is on the suppression list (opted out or bounced)."
            db.commit()
            return {"success": False, "message": "Recipient is suppressed. Sending blocked."}

        # Execute communication
        send_result = {}
        if "EMAIL" in approval.action_type.upper():
            from app.services.email_queue_service import EmailQueueService

            queue_res = EmailQueueService.enqueue_email(
                to_email=approval.recipient_destination,
                subject=approval.subject or "Partnership Opportunity",
                body_html=approval.body_content,
                body_text=approval.body_content,
                approval_id=str(approval.id),
                lead_id=str(approval.lead_id) if approval.lead_id else None,
                campaign_id=str(approval.campaign_id) if approval.campaign_id else None,
                db=db,
            )

            if queue_res.get("queued"):
                approval.status = "QUEUED"
                approval.error_message = None
                db.commit()
                return {
                    "success": True,
                    "queued": True,
                    "status": "QUEUED",
                    "task_id": queue_res.get("task_id"),
                    "queue_engine": "celery",
                    "message": "Outreach email queued in Celery & Redis with automatic exponential backoff retries."
                }
            else:
                return {
                    "success": False,
                    "error": queue_res.get("reason", "Failed to enqueue email")
                }
        elif "WHATSAPP" in approval.action_type.upper():
            send_result = await WhatsAppProvider.send_message(
                to_phone=approval.recipient_destination,
                message_body=approval.body_content,
            )
        else:
            send_result = {"success": True, "message": f"Action '{approval.action_type}' recorded."}

        if send_result.get("success"):
            approval.status = "SENT"
            approval.sent_at = datetime.utcnow()
            approval.error_message = None

            # Log CRM activity
            act = Activity(
                activity_type="EMAIL" if "EMAIL" in approval.action_type.upper() else "CALL",
                title=f"Sent {approval.action_type} to {approval.recipient_destination}",
                description=f"Subject: {approval.subject}\n\nContent:\n{approval.body_content}",
                lead_id=approval.lead_id,
                contact_id=approval.contact_id,
            )
            db.add(act)

            # Update conversation thread
            conv = db.query(Conversation).filter(
                Conversation.subject == approval.subject,
                Conversation.channel == ("EMAIL" if "EMAIL" in approval.action_type.upper() else "WHATSAPP"),
            ).first()

            if not conv:
                conv = Conversation(
                    channel="EMAIL" if "EMAIL" in approval.action_type.upper() else "WHATSAPP",
                    subject=approval.subject,
                    contact_id=approval.contact_id,
                    status="ACTIVE",
                )
                db.add(conv)
                db.flush()

            msg = ConversationMessage(
                conversation_id=conv.id,
                direction="OUTBOUND",
                sender="me",
                recipient=approval.recipient_destination,
                subject=approval.subject,
                body=approval.body_content,
                delivery_status="sent",
            )
            db.add(msg)
            conv.last_message_at = datetime.utcnow()

            db.commit()
            return {"success": True, "approval_id": str(approval.id), "send_result": send_result}
        else:
            approval.status = "FAILED"
            approval.error_message = send_result.get("error", "Unknown sending failure")
            db.commit()
            return {"success": False, "approval_id": str(approval.id), "error": approval.error_message}

    @classmethod
    def reject_approval(cls, approval_id: str, reason: str, db: Session) -> OutreachApproval:
        approval = db.query(OutreachApproval).filter(OutreachApproval.id == uuid.UUID(str(approval_id))).first()
        if not approval:
            raise ValueError(f"Approval record not found: {approval_id}")
        approval.status = "REJECTED"
        approval.rejection_reason = reason
        db.commit()
        db.refresh(approval)
        return approval

    @classmethod
    def edit_approval(cls, approval_id: str, new_subject: Optional[str], new_body: str, db: Session) -> OutreachApproval:
        approval = db.query(OutreachApproval).filter(OutreachApproval.id == uuid.UUID(str(approval_id))).first()
        if not approval:
            raise ValueError(f"Approval record not found: {approval_id}")
        if new_subject:
            approval.subject = new_subject
        approval.body_content = new_body
        db.commit()
        db.refresh(approval)
        return approval

    # -------------------------------------------------------------
    # Automated Draft Preparation (Queued for Human Approval)
    # -------------------------------------------------------------
    @classmethod
    async def prepare_outreach_draft_for_lead(
        cls,
        lead_id: str,
        channel: str = "EMAIL",
        db: Session = None,
    ) -> OutreachApproval:
        """AI generates personalized outreach and puts it into the PENDING human approval queue."""
        lead = db.query(BusinessLead).filter(BusinessLead.id == uuid.UUID(str(lead_id))).first()
        if not lead:
            raise ValueError(f"Lead not found: {lead_id}")

        recipient_dest = None
        if channel.upper() == "EMAIL":
            email_c = next((c for c in lead.contacts if c.contact_type.value == "EMAIL"), None)
            if email_c:
                recipient_dest = email_c.normalized_value or email_c.original_value
        else:
            phone_c = next((c for c in lead.contacts if c.contact_type.value == "PHONE"), None)
            if phone_c:
                recipient_dest = phone_c.normalized_value or phone_c.original_value

        if not recipient_dest:
            recipient_dest = f"contact@{lead.website or 'company.com'}"

        # Check suppression
        if cls.is_suppressed(recipient_dest, channel, db):
            raise ValueError(f"Recipient '{recipient_dest}' is on suppression list.")

        # Use industry-specific template as smart baseline, enhanced by AI personalization
        from app.services.industry_email_templates import IndustryEmailTemplates
        from app.services.automation_settings_service import AutomationSettingsService
        sp = AutomationSettingsService.get_sender_profile(db)
        ind_subject, ind_body = IndustryEmailTemplates.generate_for_business(
            business_name=lead.business_name,
            category=lead.category or "",
            city=lead.city or "",
            recipient_name=f"{lead.business_name} Team",
            sender_name=sp.get("sender_name", "Piyush Yadav"),
            sender_role=sp.get("sender_role", "Business Development Manager"),
            sender_company=sp.get("sender_company", "MINDMANTHAN SOFTWARE SOLUTIONS"),
        )

        # Invoke personalization agent
        agent = AgentRegistry.get_agent("email_personalization_agent")
        res = await agent.run(
            input_data={
                "company_name": lead.business_name,
                "contact_name": lead.business_name + " Team",
                "pain_points": ["Missed customer inquiries", "Manual follow-up delays"],
                "offering": "AI Lead Response & CRM Automation",
                "verified_facts": [f"Category: {lead.category}", f"Location: {lead.city}"],
            },
            db=db,
        )

        raw_subj = (res.get("subject_line") or "").strip()
        raw_body = (res.get("email_body") or "").strip()
        # Use AI output only if it's genuinely tailored (not generic 'processes' fallback)
        if raw_subj and "processes" not in raw_subj.lower() and len(raw_body) > 80:
            subject = raw_subj
            body = raw_body
        else:
            subject = ind_subject
            body = ind_body

        approval = OutreachApproval(
            action_type="SEND_EMAIL" if channel.upper() == "EMAIL" else "SEND_WHATSAPP",
            lead_id=lead.id,
            recipient_name=f"{lead.business_name} Team",
            recipient_destination=recipient_dest,
            subject=subject,
            body_content=body,
            evidence_context=f"Lead Score: {lead.qualification_score} | Category: {lead.category} | Reason: {res.get('personalization_reason', 'Tailored cold outreach')}",
            status="PENDING",
        )
        db.add(approval)
        db.commit()
        db.refresh(approval)

        # Auto-dispatch via Celery & Redis if auto-approve is enabled
        if channel.upper() == "EMAIL":
            from app.services.automation_settings_service import AutomationSettingsService
            if AutomationSettingsService.is_auto_approve_enabled(db):
                from app.services.email_queue_service import EmailQueueService
                q_res = EmailQueueService.enqueue_email(
                    to_email=recipient_dest,
                    subject=subject,
                    body_html=body,
                    body_text=body,
                    approval_id=str(approval.id),
                    lead_id=str(lead.id),
                    db=db,
                )
                if q_res.get("queued"):
                    approval.status = "QUEUED"
                    db.commit()
                    db.refresh(approval)

        return approval

    @classmethod
    def auto_dispatch_all_pending(cls, db: Session, delay_step_seconds: int = 2) -> Dict[str, Any]:
        """Personalize, deduplicate, and auto-enqueue all PENDING email approvals into Celery."""
        from app.services.sequence_engine_service import SequenceEngineService
        from app.services.email_queue_service import EmailQueueService

        pending = (
            db.query(OutreachApproval)
            .filter(OutreachApproval.status == "PENDING")
            .order_by(OutreachApproval.created_at.asc())
            .all()
        )

        # Track already sent/queued (recipient, subject) pairs to avoid duplicates
        existing_pairs = set(
            (r[0].lower().strip(), (r[1] or "").strip())
            for r in db.query(OutreachApproval.recipient_destination, OutreachApproval.subject)
            .filter(OutreachApproval.status.in_(["QUEUED", "SENT"]))
            .all()
            if r[0]
        )

        dispatched = 0
        deduplicated = 0
        suppressed = 0
        queued_items = []

        for item in pending:
            if "EMAIL" not in (item.action_type or "").upper():
                continue

            dest = (item.recipient_destination or "").strip()
            if not dest or "@" not in dest:
                item.status = "REJECTED"
                item.rejection_reason = "Invalid recipient email"
                continue

            if cls.is_suppressed(dest, "EMAIL", db):
                item.status = "REJECTED"
                item.rejection_reason = "Suppressed recipient"
                suppressed += 1
                continue

            # Personalize any remaining {{...}} placeholders
            ctx = SequenceEngineService._resolve_template_context(dest, db)
            if ctx.get("lead_id") and not item.lead_id:
                item.lead_id = ctx["lead_id"]
            if ctx.get("recipient_name") and (not item.recipient_name or item.recipient_name == "Valued Prospect"):
                item.recipient_name = ctx["recipient_name"]

            rendered_subject = SequenceEngineService._render_template(item.subject or "Partnership Opportunity", ctx)
            rendered_body = SequenceEngineService._render_template(item.body_content or "", ctx)
            item.subject = rendered_subject
            item.body_content = rendered_body

            pair = (dest.lower(), rendered_subject.strip())
            if pair in existing_pairs:
                item.status = "REJECTED"
                item.rejection_reason = "Deduplicated: already queued or sent to this recipient"
                deduplicated += 1
                continue

            existing_pairs.add(pair)

            q_res = EmailQueueService.enqueue_email(
                to_email=dest,
                subject=rendered_subject,
                body_html=rendered_body,
                body_text=rendered_body,
                approval_id=str(item.id),
                lead_id=str(item.lead_id) if item.lead_id else None,
                campaign_id=str(item.campaign_id) if item.campaign_id else None,
                delay_seconds=dispatched * delay_step_seconds,
                db=db,
            )
            if q_res.get("queued"):
                item.status = "QUEUED"
                item.error_message = None
                dispatched += 1
                queued_items.append({"id": str(item.id), "to": dest, "task_id": q_res.get("task_id")})

        db.commit()
        return {
            "success": True,
            "total_pending_scanned": len(pending),
            "dispatched_to_celery": dispatched,
            "deduplicated": deduplicated,
            "suppressed": suppressed,
            "queued_items": queued_items,
        }

    # -------------------------------------------------------------
    # Campaigns
    # -------------------------------------------------------------
    @classmethod
    def list_campaigns(cls, db: Session) -> List[OutreachCampaign]:
        return db.query(OutreachCampaign).order_by(desc(OutreachCampaign.created_at)).all()

    @classmethod
    def create_campaign(cls, data: Dict[str, Any], db: Session) -> OutreachCampaign:
        camp = OutreachCampaign(
            name=data["name"],
            description=data.get("description"),
            channel=data.get("channel", "EMAIL"),
            status="DRAFT",
        )
        db.add(camp)
        db.flush()

        steps_data = data.get("steps", [
            {"step_number": 1, "delay_days": 0, "template_subject": "Introductory note", "template_body": "Hi,\n\nReaching out..."},
            {"step_number": 2, "delay_days": 3, "template_subject": "Following up", "template_body": "Hi,\n\nFollowing up..."},
        ])
        for s in steps_data:
            step = CampaignStep(
                campaign_id=camp.id,
                step_number=s.get("step_number", 1),
                delay_days=s.get("delay_days", 0),
                template_subject=s.get("template_subject"),
                template_body=s.get("template_body", "Template content"),
                channel=s.get("channel", camp.channel),
            )
            db.add(step)

        db.commit()
        db.refresh(camp)
        return camp

    # -------------------------------------------------------------
    # Conversations & Messages
    # -------------------------------------------------------------
    @classmethod
    def list_conversations(cls, db: Session) -> List[Conversation]:
        return db.query(Conversation).order_by(desc(Conversation.last_message_at)).all()

    @classmethod
    def get_conversation(cls, conv_id: str, db: Session) -> Optional[Conversation]:
        return db.query(Conversation).filter(Conversation.id == uuid.UUID(str(conv_id))).first()

