"""Redis BullMQ Email Worker & Dispatch Consumer.

Processes queued outreach emails with concurrency control, rate limiting,
exponential backoff retries, and comprehensive CRM/webhook synchronizations.
"""

import asyncio
import logging
import uuid
from typing import Dict, Any, Optional
from datetime import datetime
from bullmq import Worker

from app.core.config import settings
from app.core.database import SessionLocal
from app.providers.communication.smtp_provider import SMTPProvider
from app.models.crm import Email, Activity
from app.models.business_lead import BusinessLead
from app.models.outreach import OutreachApproval
from app.services.webhook_service import WebhookService
from app.services.email_queue_service import EmailQueueService, QUEUE_NAME

logger = logging.getLogger(__name__)


class EmailWorkerManager:
    """Manages the BullMQ Email Outreach Worker lifecycle."""

    _worker_instance: Optional[Worker] = None
    _worker_task: Optional[asyncio.Task] = None

    @classmethod
    async def process_email_job(cls, job, token) -> Dict[str, Any]:
        """
        Processes an individual email job dequeued by BullMQ.
        
        If an error occurs or delivery fails, raising an exception causes
        BullMQ to automatically retry the job with exponential backoff.
        """
        data = job.data
        to_email = data["to_email"]
        subject = data["subject"]
        body_html = data["body_html"]
        body_text = data.get("body_text", body_html)
        tracking_token = data.get("tracking_token") or SMTPProvider.generate_tracking_token()
        approval_id = data.get("approval_id")
        lead_id = data.get("lead_id")
        campaign_id = data.get("campaign_id")

        attempt = job.attempts_made
        logger.info(f"🚀 [BullMQ Worker] Processing job #{job.id} -> {to_email} (Attempt: {attempt + 1})")

        # 1. Execute actual SMTP delivery
        try:
            send_result = SMTPProvider.send_email(
                to_email=to_email,
                subject=subject,
                body_html=body_html,
                body_text=body_text,
                tracking_token=tracking_token,
            )
        except Exception as smtp_err:
            logger.error(f"❌ [BullMQ Worker] SMTP Socket Error on job #{job.id} ({to_email}): {smtp_err}")
            # Raise so BullMQ retries with exponential backoff
            raise RuntimeError(f"SMTP transport failure: {smtp_err}")

        if not send_result.get("success"):
            err_msg = send_result.get("error", "Unknown SMTP dispatch failure")
            logger.warning(
                f"⚠️ [BullMQ Worker] Email dispatch rejected on job #{job.id} ({to_email}): {err_msg}. "
                f"Scheduling exponential backoff retry in BullMQ..."
            )
            # Raise so BullMQ catches and retries
            raise RuntimeError(f"SMTP delivery failed: {err_msg}")

        # 2. Persist CRM and Tracking State in DB
        db = SessionLocal()
        try:
            message_id = send_result.get("message_id") or SMTPProvider.generate_message_id()

            # Record Email entity
            email_record = Email(
                to_email=to_email,
                from_email=data.get("sender_email") or getattr(settings, "SMTP_FROM_EMAIL", "outreach@crm.internal"),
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

            # Update OutreachApproval if linked
            if approval_id:
                appr = db.query(OutreachApproval).filter(
                    OutreachApproval.id == uuid.UUID(str(approval_id))
                ).first()
                if appr:
                    appr.status = "SENT"
                    appr.sent_at = datetime.utcnow()
                    appr.rejection_reason = None

            # Update BusinessLead if linked
            if lead_id:
                b_lead = db.query(BusinessLead).filter(
                    BusinessLead.id == uuid.UUID(str(lead_id))
                ).first()
                if b_lead:
                    b_lead.status = "contacted"
                    b_lead.outreach_enrolled = True
                    b_lead.last_automation_run = datetime.utcnow()

                    # Add timeline Activity
                    db.add(Activity(
                        activity_type="EMAIL",
                        title=f"Outreach Email Sent: {subject}",
                        description=f"Delivered via BullMQ Queue to {to_email}. Tracking token: {tracking_token}",
                        lead_id=b_lead.id,
                    ))

            db.commit()
            logger.info(f"✅ [BullMQ Worker] Email delivered & state updated for job #{job.id} -> {to_email}")

            # 3. Emit Webhook Event
            try:
                await WebhookService.emit_event(
                    event_type="EMAIL_SENT",
                    payload={
                        "job_id": str(job.id),
                        "recipient": to_email,
                        "subject": subject,
                        "message_id": message_id,
                        "tracking_token": tracking_token,
                        "lead_id": str(lead_id) if lead_id else None,
                        "delivered_at": datetime.utcnow().isoformat(),
                    },
                    db=db,
                )
            except Exception as hook_err:
                logger.warning(f"Webhook dispatch failed: {hook_err}")

            return {
                "success": True,
                "job_id": str(job.id),
                "recipient": to_email,
                "message_id": message_id,
                "tracking_token": tracking_token,
            }

        except Exception as db_err:
            db.rollback()
            logger.error(f"Error updating CRM database for job #{job.id}: {db_err}")
            # If email was already sent via SMTP, we do not want to re-send the email,
            # so we return success with a warning
            return {"success": True, "warning": f"DB record error: {db_err}"}
        finally:
            db.close()

    @classmethod
    def start_worker(cls):
        """Starts the BullMQ Worker in background."""
        if cls._worker_instance is not None:
            logger.info("BullMQ Email Worker is already running.")
            return

        conn_opts = EmailQueueService.get_redis_connection_opts()
        worker_opts = {
            "connection": conn_opts,
            "concurrency": 3,  # Controlled concurrent sending
            "limiter": {
                "max": 5,      # Max 5 emails per second to satisfy SMTP rate limits
                "duration": 1000,
            },
        }

        try:
            cls._worker_instance = Worker(
                QUEUE_NAME,
                cls.process_email_job,
                worker_opts
            )
            logger.info(
                f"⚡ [BullMQ Worker] Started listening on '{QUEUE_NAME}' "
                f"(concurrency=3, rate_limit=5/sec, Redis={conn_opts['host']}:{conn_opts['port']})"
            )
        except Exception as e:
            logger.error(f"Failed to start BullMQ Email Worker: {e}", exc_info=True)

    @classmethod
    async def stop_worker(cls):
        """Gracefully stops the BullMQ Worker."""
        if cls._worker_instance:
            logger.info("Gracefully stopping BullMQ Email Worker...")
            await cls._worker_instance.close()
            cls._worker_instance = None
            logger.info("BullMQ Email Worker stopped.")
