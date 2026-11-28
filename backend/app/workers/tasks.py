"""Celery tasks for background processing."""

import asyncio
from uuid import UUID
from celery import Task
from sqlalchemy.orm import Session

from app.workers.celery_app import celery_app
from app.core.database import SessionLocal
from app.services import DiscoveryService


class DatabaseTask(Task):
    """Base task with database session."""
    
    _session = None
    
    @property
    def session(self):
        if self._session is None:
            self._session = SessionLocal()
        return self._session
    
    def after_return(self, *args, **kwargs):
        if self._session is not None:
            self._session.close()
            self._session = None


@celery_app.task(bind=True, base=DatabaseTask, name="app.workers.tasks.execute_discovery_job")
def execute_discovery_job(self, job_id: str):
    """
    Execute a discovery job in background.
    
    Args:
        job_id: UUID of the discovery job
    """
    try:
        # Convert string to UUID
        job_uuid = UUID(job_id)
        
        # Get database session
        db = self.session
        
        # Execute job asynchronously
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        
        try:
            job = loop.run_until_complete(
                DiscoveryService.execute_job(db, job_uuid)
            )
            return {
                "status": "success",
                "job_id": str(job.id),
                "total_found": job.total_found,
                "total_enriched": job.total_enriched
            }
        finally:
            loop.close()
            
    except Exception as e:
        # Log error
        print(f"Job {job_id} failed: {str(e)}")
        raise


@celery_app.task(bind=True, base=DatabaseTask, name="app.workers.tasks.publish_scheduled_social_posts")
def publish_scheduled_social_posts(self):
    """Celery background task: find and publish due scheduled social posts."""
    from app.services.social_service import SocialService
    db = self.session
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    try:
        res = loop.run_until_complete(SocialService.run_scheduled_publishing(db))
        return res
    finally:
        loop.close()


@celery_app.task(bind=True, base=DatabaseTask, name="app.workers.tasks.sync_social_metrics_task")
def sync_social_metrics_task(self):
    """Celery background task: fetch live platform metrics for published social posts."""
    from app.services.social_service import SocialService
    db = self.session
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    try:
        res = loop.run_until_complete(SocialService.sync_platform_metrics(db))
        return res
    finally:
        loop.close()


@celery_app.task(
    bind=True,
    base=DatabaseTask,
    name="app.workers.tasks.send_outreach_email_task",
    max_retries=5,
    default_retry_delay=5,
    rate_limit="5/s",
)
def send_outreach_email_task(
    self,
    to_email: str,
    subject: str,
    body_html: str,
    body_text: str = None,
    tracking_token: str = None,
    approval_id: str = None,
    lead_id: str = None,
    campaign_id: str = None,
    sender_email: str = None,
):
    """
    Celery background task for asynchronous email outreach dispatching.
    Equipped with rate limiting (5/s) and automatic exponential backoff retries.
    """
    from app.providers.communication.smtp_provider import SMTPProvider
    from app.models.crm import Email, Activity
    from app.models.business_lead import BusinessLead
    from app.models.outreach import OutreachApproval, SuppressionRecord
    from app.services.webhook_service import WebhookService
    from datetime import datetime
    import uuid

    db = self.session
    tracking_token = tracking_token or SMTPProvider.generate_tracking_token()
    body_text = body_text or body_html

    # Check suppression
    suppressed = db.query(SuppressionRecord).filter(
        SuppressionRecord.recipient == to_email.lower().strip()
    ).first()
    if suppressed:
        return {"status": "suppressed", "recipient": to_email}

    # Execute SMTP Send
    try:
        send_result = SMTPProvider.send_email(
            to_email=to_email,
            subject=subject,
            body_html=body_html,
            body_text=body_text,
            tracking_token=tracking_token,
        )
    except Exception as exc:
        # Retry with exponential backoff (e.g. 5s, 10s, 20s, 40s...)
        countdown = min(600, 5 * (2 ** self.request.retries))
        raise self.retry(exc=exc, countdown=countdown)

    if not send_result.get("success"):
        err = send_result.get("error", "SMTP send failed")
        countdown = min(600, 5 * (2 ** self.request.retries))
        raise self.retry(exc=RuntimeError(err), countdown=countdown)

    # Persist in DB
    message_id = send_result.get("message_id") or SMTPProvider.generate_message_id()

    email_record = Email(
        to_email=to_email,
        from_email=sender_email or "outreach@crm.internal",
        subject=subject,
        body_html=body_html,
        body_text=body_text,
        direction="OUTBOUND",
        status="sent",
        sent_at=datetime.utcnow(),
        tracking_token=tracking_token,
        sent_message_id=message_id,
        open_count=0,
    )
    db.add(email_record)

    if approval_id:
        appr = db.query(OutreachApproval).filter(
            OutreachApproval.id == uuid.UUID(str(approval_id))
        ).first()
        if appr:
            appr.status = "SENT"
            appr.sent_at = datetime.utcnow()
            appr.error_message = None

    if lead_id:
        b_lead = db.query(BusinessLead).filter(
            BusinessLead.id == uuid.UUID(str(lead_id))
        ).first()
        if b_lead:
            b_lead.status = "contacted"
            b_lead.outreach_enrolled = True
            b_lead.last_automation_run = datetime.utcnow()
            db.add(Activity(
                activity_type="EMAIL",
                title=f"Outreach Email Sent: {subject}",
                description=f"Delivered via Celery Queue to {to_email}. Tracking token: {tracking_token}",
                lead_id=b_lead.id,
            ))

    db.commit()

    # Webhook dispatch
    try:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        try:
            loop.run_until_complete(
                WebhookService.emit_event(
                    event_type="EMAIL_SENT",
                    payload={
                        "task_id": self.request.id,
                        "recipient": to_email,
                        "subject": subject,
                        "message_id": message_id,
                        "tracking_token": tracking_token,
                        "lead_id": str(lead_id) if lead_id else None,
                        "delivered_at": datetime.utcnow().isoformat(),
                    },
                    db=db,
                )
            )
        finally:
            loop.close()
    except Exception:
        pass

    return {
        "status": "success",
        "task_id": self.request.id,
        "recipient": to_email,
        "message_id": message_id,
    }

