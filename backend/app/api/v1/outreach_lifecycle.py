"""Email Tracking, 3-Week Weekly Reminder, Human Manual & Remove Section API."""

from datetime import datetime, timedelta
import uuid
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, Body
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import func, or_

from app.core.database import get_db
from app.models.business_lead import BusinessLead
from app.models.crm import Email
from app.models.outreach import Conversation, ConversationMessage
from app.services.followup_lifecycle_service import (
    FollowupLifecycleService,
    ACTIVE_FOLLOWUP_STAGES,
    HUMAN_MANUAL_STAGES,
)
from app.services.imap_reply_tracker import IMAPReplyTrackerService

router = APIRouter(prefix="/outreach-lifecycle", tags=["Outreach Lifecycle & Human Manual"])


class ManualReplyRequest(BaseModel):
    subject: str
    body_text: str


class BulkRemoveRequest(BaseModel):
    lead_ids: List[str]


def _serialize_leads_batch(leads: List[BusinessLead], db: Session) -> List[Dict[str, Any]]:
    """Batch-serialize BusinessLeads with zero N+1 queries."""
    if not leads:
        return []

    from collections import defaultdict
    from app.models.lead_contact import LeadContact, ContactType

    lead_ids = [l.id for l in leads]

    contacts_by_lead = defaultdict(list)
    for c in db.query(LeadContact).filter(LeadContact.lead_id.in_(lead_ids)).all():
        contacts_by_lead[c.lead_id].append(c)

    emails_by_lead = defaultdict(list)
    for e in (
        db.query(Email)
        .filter(Email.lead_id.in_(lead_ids))
        .order_by(Email.sent_at.desc(), Email.created_at.desc())
        .all()
    ):
        if len(emails_by_lead[e.lead_id]) < 10:
            emails_by_lead[e.lead_id].append(e)

    conv_by_lead = {}
    conv_ids = []
    for cv in (
        db.query(Conversation)
        .filter(Conversation.lead_id.in_(lead_ids), Conversation.channel == "EMAIL")
        .all()
    ):
        conv_by_lead[cv.lead_id] = cv
        conv_ids.append(cv.id)

    msgs_by_conv = defaultdict(list)
    if conv_ids:
        for m in (
            db.query(ConversationMessage)
            .filter(ConversationMessage.conversation_id.in_(conv_ids))
            .order_by(ConversationMessage.created_at.asc())
            .all()
        ):
            msgs_by_conv[m.conversation_id].append(m)

    result = []
    for lead in leads:
        l_contacts = contacts_by_lead[lead.id]
        lead_email = next(
            (c.original_value or c.normalized_value for c in l_contacts if c.contact_type == ContactType.EMAIL),
            None,
        )
        lead_phone = next(
            (c.original_value or c.normalized_value for c in l_contacts if c.contact_type == ContactType.PHONE),
            None,
        )
        conv = conv_by_lead.get(lead.id)
        msgs = msgs_by_conv.get(conv.id, []) if conv else []
        emails = emails_by_lead.get(lead.id, [])
        opened = (lead.email_open_count or 0) > 0 or lead.last_opened_at is not None

        result.append({
            "id": str(lead.id),
            "business_name": lead.business_name,
            "category": lead.category,
            "city": lead.city,
            "country": lead.country,
            "email": lead_email,
            "phone": lead_phone,
            "website": lead.website,
            "outreach_stage": lead.outreach_stage or "NEW",
            "followup_count": lead.followup_count or 0,
            "opened": opened,
            "email_open_count": lead.email_open_count or 0,
            "last_opened_at": lead.last_opened_at.isoformat() if lead.last_opened_at else None,
            "last_email_sent_at": lead.last_email_sent_at.isoformat() if lead.last_email_sent_at else None,
            "next_followup_at": lead.next_followup_at.isoformat() if lead.next_followup_at else None,
            "replied_at": lead.replied_at.isoformat() if lead.replied_at else None,
            "reply_snippet": lead.reply_snippet,
            "human_takeover_at": lead.human_takeover_at.isoformat() if lead.human_takeover_at else None,
            "moved_to_remove_at": lead.moved_to_remove_at.isoformat() if lead.moved_to_remove_at else None,
            "updated_at": lead.updated_at.isoformat() if lead.updated_at else None,
            "created_at": lead.created_at.isoformat() if lead.created_at else None,
            "conversation_id": str(conv.id) if conv else None,
            "messages": [
                {
                    "id": str(m.id),
                    "direction": m.direction,
                    "sender": m.sender,
                    "recipient": m.recipient,
                    "subject": m.subject,
                    "body": m.body,
                    "ai_classification": m.ai_classification,
                    "suggested_reply": m.suggested_reply,
                    "created_at": m.created_at.isoformat() if m.created_at else None,
                }
                for m in msgs
            ],
            "emails": [
                {
                    "id": str(e.id),
                    "subject": e.subject,
                    "status": e.status,
                    "followup_number": getattr(e, "followup_number", 0) or 0,
                    "open_count": e.open_count or 0,
                    "opened_at": e.opened_at.isoformat() if e.opened_at else None,
                    "replied_at": e.replied_at.isoformat() if e.replied_at else None,
                    "sent_at": e.sent_at.isoformat() if e.sent_at else None,
                }
                for e in emails
            ],
        })
    return result


@router.get("/summary")
def get_lifecycle_summary(db: Session = Depends(get_db)):
    """Get counts for Email Tracking, Human Manual, Weekly Follow-ups, and Remove Section."""
    base_emailed = db.query(BusinessLead).filter(
        BusinessLead.outreach_stage.notin_(["NEW", ""])
    )
    total_tracked = base_emailed.count()

    opened_no_reply = (
        db.query(BusinessLead)
        .filter(
            BusinessLead.outreach_stage.in_(ACTIVE_FOLLOWUP_STAGES),
            BusinessLead.replied_at.is_(None),
            or_(BusinessLead.email_open_count > 0, BusinessLead.last_opened_at.isnot(None)),
        )
        .count()
    )
    not_opened = (
        db.query(BusinessLead)
        .filter(
            BusinessLead.outreach_stage.in_(ACTIVE_FOLLOWUP_STAGES),
            BusinessLead.replied_at.is_(None),
            or_(BusinessLead.email_open_count == 0, BusinessLead.email_open_count.is_(None)),
            BusinessLead.last_opened_at.is_(None),
        )
        .count()
    )
    weekly_followups = (
        db.query(BusinessLead)
        .filter(BusinessLead.outreach_stage.in_(ACTIVE_FOLLOWUP_STAGES))
        .count()
    )
    human_manual = (
        db.query(BusinessLead)
        .filter(BusinessLead.outreach_stage.in_(HUMAN_MANUAL_STAGES))
        .count()
    )
    cold_remove = (
        db.query(BusinessLead)
        .filter(BusinessLead.outreach_stage == "COLD_REMOVE")
        .count()
    )

    return {
        "total_tracked": total_tracked,
        "opened_no_reply": opened_no_reply,
        "not_opened": not_opened,
        "weekly_followups": weekly_followups,
        "human_manual": human_manual,
        "cold_remove": cold_remove,
    }


@router.get("/leads")
def list_lifecycle_leads(
    stage: str = Query("ALL", description="ALL, OPENED, NOT_OPENED, FOLLOWUPS, HUMAN_MANUAL, COLD_REMOVE"),
    search: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """List emailed leads filtered by tracking stage, Human Manual, or Remove section (datewise)."""
    q = db.query(BusinessLead)

    if stage == "OPENED":
        q = q.filter(
            BusinessLead.outreach_stage.in_(ACTIVE_FOLLOWUP_STAGES),
            BusinessLead.replied_at.is_(None),
            or_(BusinessLead.email_open_count > 0, BusinessLead.last_opened_at.isnot(None)),
        )
    elif stage == "NOT_OPENED":
        q = q.filter(
            BusinessLead.outreach_stage.in_(ACTIVE_FOLLOWUP_STAGES),
            BusinessLead.replied_at.is_(None),
            or_(BusinessLead.email_open_count == 0, BusinessLead.email_open_count.is_(None)),
            BusinessLead.last_opened_at.is_(None),
        )
    elif stage == "FOLLOWUPS":
        q = q.filter(BusinessLead.outreach_stage.in_(ACTIVE_FOLLOWUP_STAGES))
    elif stage == "HUMAN_MANUAL":
        q = q.filter(BusinessLead.outreach_stage.in_(HUMAN_MANUAL_STAGES))
    elif stage == "COLD_REMOVE":
        q = q.filter(BusinessLead.outreach_stage == "COLD_REMOVE")
    else:
        q = q.filter(BusinessLead.outreach_stage.notin_(["NEW", ""]))

    if search and search.strip():
        term = f"%{search.strip()}%"
        q = q.filter(
            or_(
                BusinessLead.business_name.ilike(term),
                BusinessLead.city.ilike(term),
                BusinessLead.category.ilike(term),
            )
        )

    total = q.count()

    # Ordering: Remove section strictly datewise / most recent first; Human Manual by reply time; others by last sent
    if stage == "COLD_REMOVE":
        q = q.order_by(BusinessLead.moved_to_remove_at.desc(), BusinessLead.updated_at.desc())
    elif stage == "HUMAN_MANUAL":
        q = q.order_by(BusinessLead.replied_at.desc(), BusinessLead.updated_at.desc())
    else:
        q = q.order_by(BusinessLead.last_email_sent_at.desc(), BusinessLead.updated_at.desc())

    items = q.offset((page - 1) * page_size).limit(page_size).all()
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": _serialize_leads_batch(items, db),
    }


@router.post("/sync-and-run")
async def sync_replies_and_run_followups(db: Session = Depends(get_db)):
    """Immediately poll IMAP/Mailpit replies and process due 7-day weekly follow-ups."""
    reply_res = await IMAPReplyTrackerService.poll_replies(db=db, limit=100)
    followup_res = FollowupLifecycleService.process_weekly_followups(db=db)
    return {
        "success": True,
        "replies": reply_res,
        "followups": followup_res,
    }


@router.post("/leads/{lead_id}/manual-reply")
def send_human_manual_reply(
    lead_id: str,
    payload: ManualReplyRequest,
    db: Session = Depends(get_db),
):
    """Send a manual reply from the Human Manual section and mark lead as MANUAL_ACTIVE."""
    try:
        return FollowupLifecycleService.send_manual_reply(
            lead_id=lead_id,
            subject=payload.subject,
            body_text=payload.body_text,
            db=db,
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/leads/{lead_id}/mark-human-manual")
def mark_lead_human_manual(
    lead_id: str,
    note: Optional[str] = Body(None, embed=True),
    db: Session = Depends(get_db),
):
    """Move a lead into the Human Manual section and stop automated weekly reminders."""
    lead = db.query(BusinessLead).filter(BusinessLead.id == uuid.UUID(str(lead_id))).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")

    now = datetime.utcnow()
    lead.outreach_stage = "HUMAN_MANUAL"
    lead.replied_at = lead.replied_at or now
    if note:
        lead.reply_snippet = note[:500]
    lead.next_followup_at = None
    db.commit()
    return {"success": True, "lead_id": str(lead.id), "outreach_stage": lead.outreach_stage}


@router.post("/leads/{lead_id}/send-followup-now")
def send_followup_now(lead_id: str, db: Session = Depends(get_db)):
    """Manually trigger the next weekly reminder immediately for a lead."""
    lead = db.query(BusinessLead).filter(BusinessLead.id == uuid.UUID(str(lead_id))).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    return FollowupLifecycleService.send_followup_for_lead(lead, db, force=True)


@router.post("/leads/{lead_id}/restore")
def restore_from_remove(lead_id: str, db: Session = Depends(get_db)):
    """Restore a lead from the Remove section back to active follow-up."""
    lead = db.query(BusinessLead).filter(BusinessLead.id == uuid.UUID(str(lead_id))).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    now = datetime.utcnow()
    lead.outreach_stage = "OPENED" if (lead.email_open_count or 0) > 0 else "SENT"
    lead.followup_count = 0
    lead.moved_to_remove_at = None
    lead.next_followup_at = now + timedelta(days=7)
    db.commit()
    return {"success": True, "lead_id": str(lead.id), "outreach_stage": lead.outreach_stage}


@router.delete("/leads/{lead_id}/remove")
def manual_remove_lead(lead_id: str, db: Session = Depends(get_db)):
    """Permanently remove a lead from the Remove section via manual Remove button."""
    lead = db.query(BusinessLead).filter(BusinessLead.id == uuid.UUID(str(lead_id))).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    db.delete(lead)
    db.commit()
    return {"success": True, "removed_id": lead_id}


@router.post("/leads/bulk-remove")
def bulk_remove_leads(payload: BulkRemoveRequest, db: Session = Depends(get_db)):
    """Manually remove multiple selected leads from the Remove section."""
    removed = 0
    for lid in payload.lead_ids:
        try:
            lead = db.query(BusinessLead).filter(BusinessLead.id == uuid.UUID(str(lid))).first()
            if lead:
                db.delete(lead)
                removed += 1
        except Exception:
            continue
    db.commit()
    return {"success": True, "removed_count": removed}
