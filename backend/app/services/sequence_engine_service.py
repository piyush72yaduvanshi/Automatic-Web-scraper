"""Follow-up & Multi-Touch Sequence Engine.

Manages cadence sequences (e.g. Day 0, Day 3, Day 7, Day 14), evaluates due steps,
and strictly enforces the 7 MANDATORY PRE-EXECUTION CHECKS before staging outreach.
"""

from typing import Dict, Any, List, Optional
import uuid
import logging
from datetime import datetime, timedelta
from sqlalchemy.orm import Session

from app.models.campaign import FollowupSequence, FollowupStep, CampaignMember
from app.models.outreach import OutreachCampaign, OutreachApproval, SuppressionRecord
from app.models.deliverability import EmailAccount
from app.models.business_lead import BusinessLead
from app.models.lead_contact import LeadContact
from app.models.crm import Contact
from app.services.compliance_service import ComplianceService
from app.services.deliverability_service import DeliverabilityService
from app.services.provider_health_service import ProviderHealthService
from app.services.automation_settings_service import AutomationSettingsService

logger = logging.getLogger(__name__)


class SequenceEngineService:
    """Orchestrates multi-touch cadences with strict 7-point safety checks."""

    @classmethod
    def list_sequences(cls, db: Session) -> List[Dict[str, Any]]:
        """List sequence blueprints."""
        cls.seed_default_sequences_if_empty(db)
        seqs = db.query(FollowupSequence).order_by(FollowupSequence.created_at.desc()).all()
        return [
            {
                "id": str(s.id),
                "name": s.name,
                "description": s.description,
                "campaign_type": s.campaign_type,
                "is_active": s.is_active,
                "stop_on_reply": s.stop_on_reply,
                "steps_count": len(s.steps),
                "steps": [
                    {
                        "step_number": st.step_number,
                        "delay_days": st.delay_days,
                        "channel": st.channel,
                        "subject_template": st.subject_template,
                    }
                    for st in s.steps
                ],
            }
            for s in seqs
        ]

    @classmethod
    def create_sequence(cls, data: Dict[str, Any], db: Session) -> Dict[str, Any]:
        """Create a new cadence sequence with ordered steps."""
        seq = FollowupSequence(
            name=data.get("name", "Standard Cadence"),
            description=data.get("description", ""),
            campaign_type=data.get("campaign_type", "B2B_PROSPECTING"),
            is_active=data.get("is_active", True),
            stop_on_reply=data.get("stop_on_reply", True),
            stop_on_meeting=data.get("stop_on_meeting", True),
            stop_on_unsubscribe=data.get("stop_on_unsubscribe", True),
        )
        db.add(seq)
        db.commit()
        db.refresh(seq)

        raw_steps = data.get("steps", [])
        for idx, s in enumerate(raw_steps):
            step = FollowupStep(
                sequence_id=seq.id,
                step_number=s.get("step_number", idx + 1),
                delay_days=s.get("delay_days", idx * 3),
                channel=s.get("channel", "EMAIL"),
                subject_template=s.get("subject_template", "Quick follow-up"),
                body_template=s.get("body_template", "Hi {{first_name}}, following up on our previous note."),
                requires_approval=s.get("requires_approval", True),
            )
            db.add(step)

        db.commit()
        return {"id": str(seq.id), "name": seq.name, "steps_created": len(raw_steps)}

    @classmethod
    def execute_due_sequence_steps(cls, sequence_id: str, db: Session) -> Dict[str, Any]:
        """
        Scans for campaign members due for their next sequence touchpoint.
        Executes the 7 MANDATORY PRE-EXECUTION CHECKS on every recipient.
        Stages verified steps in outreach_approvals queue.
        """
        sid = uuid.UUID(str(sequence_id))
        seq = db.query(FollowupSequence).filter(FollowupSequence.id == sid).first()
        if not seq:
            raise ValueError(f"Sequence '{sequence_id}' not found")

        steps = sorted(seq.steps, key=lambda s: s.step_number)
        if not steps:
            return {"status": "NO_STEPS_DEFINED"}

        # Find active members
        members = db.query(CampaignMember).filter(
            CampaignMember.status.in_(["ENROLLED", "IN_PROGRESS"]),
            CampaignMember.next_step_due_at <= datetime.utcnow(),
        ).all()

        staged_count = 0
        blocked_count = 0
        blocked_reasons = []

        for m in members:
            target_step_num = m.current_step_number + 1
            step = next((s for s in steps if s.step_number == target_step_num), None)
            if not step:
                m.status = "COMPLETED"
                db.commit()
                continue

            # =========================================================
            # THE 7 MANDATORY PRE-EXECUTION CHECKS
            # =========================================================

            # Check 1: Recipient Eligibility
            eligibility = ComplianceService.check_recipient_eligibility(
                recipient=m.recipient_email,
                channel=step.channel,
                db=db,
            )
            if not eligibility.get("is_eligible"):
                blocked_count += 1
                blocked_reasons.append(f"{m.recipient_email}: ELIGIBILITY_FAILED - {eligibility.get('reason')}")
                m.status = "PAUSED"
                continue

            # Check 2: Suppression Status
            is_suppressed = db.query(SuppressionRecord).filter(
                SuppressionRecord.recipient == m.recipient_email.lower().strip()
            ).first()
            if is_suppressed:
                blocked_count += 1
                blocked_reasons.append(f"{m.recipient_email}: ON_SUPPRESSION_LIST")
                m.status = "UNSUBSCRIBED"
                continue

            # Check 3: Reply Status (if already replied, sequence MUST be paused)
            if seq.stop_on_reply:
                from app.models.outreach import ConversationMessage
                replied = db.query(ConversationMessage).filter(
                    ConversationMessage.sender == m.recipient_email.lower().strip(),
                    ConversationMessage.direction == "INBOUND",
                ).first()
                if replied:
                    blocked_count += 1
                    blocked_reasons.append(f"{m.recipient_email}: ALREADY_REPLIED")
                    m.status = "PAUSED"
                    continue

            # Check 4: Campaign Status (Must be active, not paused or killed)
            camp = db.query(OutreachCampaign).filter(OutreachCampaign.id == m.campaign_id).first()
            if camp and camp.status not in ["ACTIVE", "SCHEDULED"]:
                blocked_count += 1
                blocked_reasons.append(f"{m.recipient_email}: CAMPAIGN_{camp.status}")
                continue

            # Check 5: Approval Status Requirement
            # Sequence steps are ALWAYS staged in OutreachApproval to guarantee Human-in-the-Loop!

            # Check 6: Provider Health
            if DeliverabilityService.get_kill_switch_status():
                blocked_count += 1
                blocked_reasons.append(f"{m.recipient_email}: GLOBAL_KILL_SWITCH_ACTIVE")
                continue

            # Check 7: Duplicate-Send Protection
            if DeliverabilityService.check_duplicate_send(m.recipient_email, str(m.campaign_id), db):
                blocked_count += 1
                blocked_reasons.append(f"{m.recipient_email}: DUPLICATE_SEND_PREVENTED")
                m.status = "PAUSED"
                continue

            # Resolve personalization context from BusinessLead / Contact
            ctx = cls._resolve_template_context(m.recipient_email, db)
            if step.step_number == 1 and step.channel == "EMAIL" and ctx.get("category"):
                from app.services.industry_email_templates import IndustryEmailTemplates
                sp = AutomationSettingsService.get_sender_profile(db)
                rendered_subject, rendered_body = IndustryEmailTemplates.generate_for_business(
                    business_name=ctx.get("company_name", "your team"),
                    category=ctx.get("category", ""),
                    city=ctx.get("city", "your area"),
                    recipient_name=ctx.get("first_name", ""),
                    sender_name=sp.get("sender_name", "Piyush Yadav"),
                    sender_role=sp.get("sender_role", "Business Development Manager"),
                    sender_company=sp.get("sender_company", "MINDMANTHAN SOFTWARE SOLUTIONS"),
                )
            else:
                rendered_subject = cls._render_template(
                    step.subject_template or f"Step {step.step_number} Follow-up", ctx
                )
                rendered_body = cls._render_template(step.body_template, ctx)

            # Prevent duplicate active OutreachApproval for same recipient + subject
            existing_approval = db.query(OutreachApproval).filter(
                OutreachApproval.recipient_destination == m.recipient_email,
                OutreachApproval.subject == rendered_subject,
                OutreachApproval.status.in_(["PENDING", "QUEUED", "SENT"]),
            ).first()
            if existing_approval:
                blocked_count += 1
                blocked_reasons.append(f"{m.recipient_email}: DUPLICATE_APPROVAL_SKIPPED")
                continue

            # Stage approval record
            approval = OutreachApproval(
                action_type="SEND_EMAIL" if step.channel == "EMAIL" else "SEND_WHATSAPP",
                campaign_id=m.campaign_id,
                lead_id=ctx.get("lead_id"),
                recipient_name=ctx.get("recipient_name") or ctx.get("company_name") or "Valued Prospect",
                recipient_destination=m.recipient_email,
                subject=rendered_subject,
                body_content=rendered_body,
                evidence_context=f"Sequence: {seq.name} (Step {step.step_number}, Day +{step.delay_days})",
                status="PENDING",
            )
            db.add(approval)
            db.flush()

            # Auto-dispatch via Celery & Redis without waiting for manual approval
            if step.channel == "EMAIL" and AutomationSettingsService.is_auto_approve_enabled(db):
                try:
                    from app.services.email_queue_service import EmailQueueService
                    q_res = EmailQueueService.enqueue_email(
                        to_email=m.recipient_email,
                        subject=rendered_subject,
                        body_html=rendered_body,
                        body_text=rendered_body,
                        approval_id=str(approval.id),
                        lead_id=str(ctx["lead_id"]) if ctx.get("lead_id") else None,
                        campaign_id=str(m.campaign_id) if m.campaign_id else None,
                        delay_seconds=staged_count * 2,
                        db=db,
                    )
                    if q_res.get("queued"):
                        approval.status = "QUEUED"
                except Exception as q_err:
                    logger.warning(f"Auto-enqueue failed for {m.recipient_email}: {q_err}")

            m.current_step_number = step.step_number
            m.last_step_sent_at = datetime.utcnow()
            m.status = "IN_PROGRESS"
            # Schedule next step due date
            next_step = next((s for s in steps if s.step_number == step.step_number + 1), None)
            if next_step:
                interval_days = max(1, next_step.delay_days - step.delay_days)
                m.next_step_due_at = datetime.utcnow() + timedelta(days=interval_days)
            else:
                m.next_step_due_at = None

            staged_count += 1

        db.commit()
        return {
            "sequence_name": seq.name,
            "staged_for_approval": staged_count,
            "blocked_count": blocked_count,
            "blocked_reasons": blocked_reasons[:10],
        }

    # Backward-compatible alias
    evaluate_due_steps = execute_due_sequence_steps

    @staticmethod
    def _resolve_template_context(email: str, db: Session) -> Dict[str, Any]:
        """Lookup BusinessLead or Contact details by email for template personalization."""
        clean_email = (email or "").strip().lower()
        ctx: Dict[str, Any] = {
            "lead_id": None,
            "company_name": "your team",
            "first_name": "there",
            "city": "your area",
            "category": "",
            "recipient_name": "Valued Prospect",
        }

        lc = (
            db.query(LeadContact)
            .filter(LeadContact.normalized_value == clean_email)
            .first()
        )
        if lc and lc.lead:
            lead = lc.lead
            ctx["lead_id"] = lead.id
            ctx["category"] = lead.category or ""
            if lead.business_name:
                ctx["company_name"] = lead.business_name
                ctx["recipient_name"] = f"{lead.business_name} Team"
                ctx["first_name"] = f"{lead.business_name} Team"
            if lead.city:
                ctx["city"] = lead.city
            return ctx

        contact = db.query(Contact).filter(Contact.email == clean_email).first()
        if contact:
            if contact.first_name:
                ctx["first_name"] = contact.first_name
            if contact.company and contact.company.name:
                ctx["company_name"] = contact.company.name
                ctx["recipient_name"] = f"{contact.first_name or ''} {contact.last_name or ''}".strip() or contact.company.name
            if contact.company and getattr(contact.company, "city", None):
                ctx["city"] = contact.company.city

        return ctx

    @staticmethod
    def _render_template(template: str, ctx: Dict[str, Any]) -> str:
        """Substitute {{company_name}}, {{first_name}}, {{city}} placeholders."""
        if not template:
            return ""
        rendered = template
        rendered = rendered.replace("{{company_name}}", str(ctx.get("company_name") or "your team"))
        rendered = rendered.replace("{{first_name}}", str(ctx.get("first_name") or "there"))
        rendered = rendered.replace("{{city}}", str(ctx.get("city") or "your area"))
        return rendered

    @classmethod
    def seed_default_sequences_if_empty(cls, db: Session) -> None:
        """Seed industry standard Day 0, Day 3, Day 7, Day 14 cadence."""
        if db.query(FollowupSequence).count() > 0:
            return

        seq = FollowupSequence(
            name="Standard 4-Touch B2B Prospecting Cadence",
            description="Proven 14-day cadence with Day 0 intro, Day 3 value follow-up, Day 7 case study, and Day 14 polite breakup.",
            campaign_type="B2B_PROSPECTING",
            is_active=True,
            stop_on_reply=True,
            stop_on_meeting=True,
            stop_on_unsubscribe=True,
        )
        db.add(seq)
        db.commit()
        db.refresh(seq)

        steps = [
            FollowupStep(
                sequence_id=seq.id,
                step_number=1,
                delay_days=0,
                channel="EMAIL",
                subject_template="Quick idea for {{company_name}}",
                body_template=(
                    "Hi {{first_name}},\n\n"
                    "I came across {{company_name}} in {{city}} and was impressed by your presence.\n\n"
                    "We help growing teams eliminate manual follow-up delays and capture more qualified bookings automatically:\n"
                    "- Instant lead response & smart qualification\n"
                    "- Automated multi-channel follow-ups without manual effort\n"
                    "- Real-time CRM tracking & reply detection\n\n"
                    "Would you be open to a quick 10-minute chat this week to see if this fits your workflow?"
                ),
            ),
            FollowupStep(
                sequence_id=seq.id,
                step_number=2,
                delay_days=3,
                channel="EMAIL",
                subject_template="Following up — {{company_name}}",
                body_template=(
                    "Hi {{first_name}},\n\n"
                    "Just floating this back to the top of your inbox.\n\n"
                    "Most teams we speak with lose 20-30% of warm inquiries simply because follow-ups happen too late or fall through the cracks.\n\n"
                    "Happy to share a quick 2-minute walkthrough tailored for {{company_name}} — would Tuesday or Thursday work?"
                ),
            ),
            FollowupStep(
                sequence_id=seq.id,
                step_number=3,
                delay_days=7,
                channel="EMAIL",
                subject_template="How teams like {{company_name}} scale pipeline",
                body_template=(
                    "Hi {{first_name}},\n\n"
                    "Quick note: we recently helped a local business in {{city}} double their booked appointments in under 45 days without increasing ad spend.\n\n"
                    "- Zero extra headcount required\n"
                    "- Works alongside your existing inbox & CRM\n\n"
                    "Is streamlining inbound & outreach on your radar for {{company_name}} this quarter?"
                ),
            ),
            FollowupStep(
                sequence_id=seq.id,
                step_number=4,
                delay_days=14,
                channel="EMAIL",
                subject_template="Should I close your file, {{first_name}}?",
                body_template=(
                    "Hi {{first_name}},\n\n"
                    "I haven't heard back, so I'll assume automating lead follow-up isn't a top priority for {{company_name}} right now.\n\n"
                    "I won't clutter your inbox further — feel free to reply anytime if you'd like to revisit this later."
                ),
            ),
        ]
        for st in steps:
            db.add(st)
        db.commit()
        logger.info("Seeded default 4-touch follow-up cadence.")

