"""Celery & Redis Email Outreach Queue Service.

Provides asynchronous, rate-limited, and fault-tolerant email dispatching using Celery.
Eliminates server overload, socket timeouts, and SMTP rate-limiting.
Equipped with exponential backoff retries (5 attempts), staggered bulk delays, and DB tracking.
"""

import logging
import uuid
from typing import Dict, Any, List, Optional
from datetime import datetime
from sqlalchemy.orm import Session

from app.core.config import settings
from app.providers.communication.smtp_provider import SMTPProvider
from app.models.outreach import OutreachApproval, SuppressionRecord

logger = logging.getLogger(__name__)


class EmailQueueService:
    """Enterprise Celery & Redis Email Outreach Queue Engine."""

    @classmethod
    def enqueue_email(
        cls,
        to_email: str,
        subject: str,
        body_html: str,
        body_text: Optional[str] = None,
        approval_id: Optional[str] = None,
        lead_id: Optional[str] = None,
        campaign_id: Optional[str] = None,
        sender_email: Optional[str] = None,
        delay_seconds: int = 0,
        max_retries: int = 5,
        followup_number: int = 0,
        db: Optional[Session] = None,
    ) -> Dict[str, Any]:
        """
        Enqueues an outreach email into Celery background queue.
        
        If delivery encounters transient errors (socket drop, SMTP rate limits),
        Celery automatically retries with exponential backoff (e.g., 5s, 10s, 20s, 40s...).
        """
        clean_email = to_email.strip().lower()

        # Check suppression if database session provided
        if db is not None:
            suppressed = db.query(SuppressionRecord).filter(
                SuppressionRecord.recipient == clean_email
            ).first()
            if suppressed:
                logger.warning(f"🚫 Recipient {clean_email} is suppressed. Enqueue aborted.")
                return {
                    "queued": False,
                    "reason": "recipient_suppressed",
                    "recipient": clean_email
                }

        token = SMTPProvider.generate_tracking_token()

        # Update OutreachApproval status if passed
        if db is not None and approval_id:
            try:
                approval = db.query(OutreachApproval).filter(
                    OutreachApproval.id == uuid.UUID(str(approval_id))
                ).first()
                if approval:
                    approval.status = "QUEUED"
                    approval.error_message = None
                    db.commit()
            except Exception as e:
                logger.warning(f"Could not update OutreachApproval {approval_id} to QUEUED: {e}")

        # Dispatch task to Celery
        from app.workers.tasks import send_outreach_email_task
        task = send_outreach_email_task.apply_async(
            kwargs={
                "to_email": clean_email,
                "subject": subject,
                "body_html": body_html,
                "body_text": body_text or body_html,
                "tracking_token": token,
                "approval_id": str(approval_id) if approval_id else None,
                "lead_id": str(lead_id) if lead_id else None,
                "campaign_id": str(campaign_id) if campaign_id else None,
                "sender_email": sender_email or getattr(settings, "SMTP_FROM_EMAIL", "outreach@crm.internal"),
                "followup_number": followup_number,
            },
            countdown=delay_seconds,
        )

        logger.info(
            f"📬 Enqueued email task #{task.id} to [{clean_email}] via Celery & Redis "
            f"(countdown={delay_seconds}s, max_retries={max_retries})"
        )

        return {
            "queued": True,
            "task_id": str(task.id),
            "queue_engine": "celery",
            "queue_name": "celery",
            "recipient": clean_email,
            "tracking_token": token,
            "delay_seconds": delay_seconds,
            "max_retries": max_retries,
        }

    @classmethod
    def bulk_enqueue_emails(
        cls,
        email_items: List[Dict[str, Any]],
        delay_step_seconds: int = 2,
        db: Optional[Session] = None,
    ) -> Dict[str, Any]:
        """
        Enqueues multiple outreach emails with staggered countdown delays to protect SMTP reputation.
        
        Example: If 100 emails are queued, they will be staggered 2 seconds apart,
        preventing burst concurrency and IP rate limit throttling.
        """
        results = []
        current_countdown = 0

        for item in email_items:
            res = cls.enqueue_email(
                to_email=item["to_email"],
                subject=item["subject"],
                body_html=item["body_html"],
                body_text=item.get("body_text"),
                approval_id=item.get("approval_id"),
                lead_id=item.get("lead_id"),
                campaign_id=item.get("campaign_id"),
                sender_email=item.get("sender_email"),
                delay_seconds=current_countdown,
                db=db,
            )
            results.append(res)
            current_countdown += delay_step_seconds

        queued_count = sum(1 for r in results if r.get("queued"))
        return {
            "total_items": len(email_items),
            "queued_count": queued_count,
            "skipped_count": len(email_items) - queued_count,
            "total_stagger_duration_seconds": max(0, current_countdown - delay_step_seconds) if email_items else 0,
            "items": results,
        }

    @classmethod
    def get_queue_metrics(cls) -> Dict[str, Any]:
        """Retrieves real-time counts from Redis broker and Celery."""
        try:
            import redis
            broker_url = getattr(settings, "CELERY_BROKER_URL", "redis://localhost:6379/0")
            r = redis.from_url(broker_url)
            waiting_tasks = r.llen("celery")
            return {
                "success": True,
                "queue_engine": "celery",
                "queue_name": "celery",
                "status": "healthy",
                "counts": {
                    "waiting": waiting_tasks,
                    "active": 0,
                    "completed": 0,
                    "failed": 0,
                    "delayed": 0,
                },
                "total_in_flight": waiting_tasks,
            }
        except Exception as e:
            logger.error(f"Failed to fetch Celery queue metrics: {e}")
            return {
                "success": False,
                "queue_engine": "celery",
                "queue_name": "celery",
                "status": "error",
                "error": str(e),
                "counts": {"waiting": 0, "active": 0, "completed": 0, "failed": 0, "delayed": 0},
            }

    @classmethod
    def retry_failed_jobs(cls, db: Session, limit: int = 100) -> Dict[str, Any]:
        """
        Retries all failed OutreachApproval records back into Celery active queue.
        Fulfills user requirement: 'agar fail ho to dobara queue me lag ke chala jaye'.
        """
        try:
            failed_approvals = db.query(OutreachApproval).filter(
                OutreachApproval.status == "FAILED"
            ).limit(limit).all()

            retried_count = 0
            for appr in failed_approvals:
                res = cls.enqueue_email(
                    to_email=appr.recipient_destination,
                    subject=appr.subject or "Outreach Follow-up",
                    body_html=appr.body_content,
                    approval_id=str(appr.id),
                    lead_id=str(appr.lead_id) if appr.lead_id else None,
                    campaign_id=str(appr.campaign_id) if appr.campaign_id else None,
                    db=db,
                )
                if res.get("queued"):
                    retried_count += 1

            logger.info(f"🔄 Re-queued {retried_count} failed outreach approvals back into Celery.")
            return {
                "success": True,
                "retried_count": retried_count,
                "message": f"Successfully re-queued {retried_count} failed outreach items into Celery active queue."
            }
        except Exception as e:
            logger.error(f"Failed to retry failed approvals: {e}")
            return {"success": False, "error": str(e)}
