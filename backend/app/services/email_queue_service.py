"""Redis & BullMQ Email Outreach Queue Service.

Provides asynchronous, rate-limited, and fault-tolerant email dispatching.
Prevents server overload, connection pool exhaustion, and SMTP rate-limiting.
Equipped with exponential backoff retries, dead-letter tracking, and bulk staggering.
"""

import logging
import uuid
from typing import Dict, Any, List, Optional
from datetime import datetime
from bullmq import Queue
from sqlalchemy.orm import Session

from app.core.config import settings
from app.providers.communication.smtp_provider import SMTPProvider
from app.models.outreach import OutreachApproval, SuppressionRecord

logger = logging.getLogger(__name__)

QUEUE_NAME = "email_outreach_queue"


class EmailQueueService:
    """Enterprise Redis BullMQ Email Outreach Queue Engine."""

    _queue_instance: Optional[Queue] = None
    _queue_loop = None

    @classmethod
    def get_redis_connection_opts(cls) -> Dict[str, Any]:
        """Extract host and port for BullMQ Redis connection."""
        broker_url = getattr(settings, "CELERY_BROKER_URL", "redis://localhost:6379/0")
        host = "localhost"
        port = 6379

        try:
            # Parse host and port from broker URL if present
            if "@" in broker_url:
                host_part = broker_url.split("@")[-1].split("/")[0]
            elif "://" in broker_url:
                host_part = broker_url.split("://")[-1].split("/")[0]
            else:
                host_part = broker_url

            if ":" in host_part:
                host = host_part.split(":")[0]
                port = int(host_part.split(":")[1])
            else:
                host = host_part
        except Exception as e:
            logger.warning(f"Using default Redis connection for BullMQ ({host}:{port}): {e}")

        return {"host": host, "port": port}

    @classmethod
    def get_queue(cls) -> Queue:
        """Get or initialize BullMQ Queue attached to the current running event loop."""
        import asyncio
        try:
            current_loop = asyncio.get_running_loop()
        except RuntimeError:
            current_loop = None

        if (
            cls._queue_instance is None
            or cls._queue_loop != current_loop
            or (cls._queue_loop and getattr(cls._queue_loop, "is_closed", lambda: True)())
        ):
            conn_opts = cls.get_redis_connection_opts()
            cls._queue_instance = Queue(QUEUE_NAME, conn_opts)
            cls._queue_loop = current_loop
            logger.info(f"✅ BullMQ Queue [{QUEUE_NAME}] connected to Redis on {conn_opts['host']}:{conn_opts['port']}")

        return cls._queue_instance

    @classmethod
    async def enqueue_email(
        cls,
        to_email: str,
        subject: str,
        body_html: str,
        body_text: Optional[str] = None,
        approval_id: Optional[str] = None,
        lead_id: Optional[str] = None,
        campaign_id: Optional[str] = None,
        sender_email: Optional[str] = None,
        delay_ms: int = 0,
        max_attempts: int = 5,
        backoff_delay_ms: int = 5000,
        db: Optional[Session] = None,
    ) -> Dict[str, Any]:
        """
        Enqueues an outreach email into BullMQ Redis Queue with exponential retry policy.
        
        If sending fails later in the worker, BullMQ will automatically re-queue
        and retry using exponential backoff (e.g., 5s, 10s, 20s, 40s...).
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
        job_payload = {
            "to_email": clean_email,
            "subject": subject,
            "body_html": body_html,
            "body_text": body_text or body_html,
            "tracking_token": token,
            "approval_id": str(approval_id) if approval_id else None,
            "lead_id": str(lead_id) if lead_id else None,
            "campaign_id": str(campaign_id) if campaign_id else None,
            "sender_email": sender_email or getattr(settings, "SMTP_FROM_EMAIL", "outreach@crm.internal"),
            "enqueued_at": datetime.utcnow().isoformat(),
        }

        # BullMQ job retry & lifecycle options
        job_opts = {
            "attempts": max_attempts,
            "backoff": {
                "type": "exponential",
                "delay": backoff_delay_ms,  # Initial backoff delay
            },
            "delay": delay_ms,
            "removeOnComplete": {"count": 1000, "age": 86400},
            "removeOnFail": False,  # Preserve failed jobs in DLQ for analysis & manual retry
        }

        queue = cls.get_queue()
        job = await queue.add("send_outreach_email", job_payload, job_opts)

        logger.info(
            f"📬 Enqueued email job #{job.id} to [{clean_email}] in BullMQ queue '{QUEUE_NAME}' "
            f"(attempts={max_attempts}, backoff={backoff_delay_ms}ms, delay={delay_ms}ms)"
        )

        # Update OutreachApproval status if passed
        if db is not None and approval_id:
            try:
                approval = db.query(OutreachApproval).filter(
                    OutreachApproval.id == uuid.UUID(str(approval_id))
                ).first()
                if approval:
                    approval.status = "QUEUED"
                    db.commit()
            except Exception as e:
                logger.warning(f"Could not update OutreachApproval {approval_id} to QUEUED: {e}")

        return {
            "queued": True,
            "job_id": str(job.id),
            "queue_name": QUEUE_NAME,
            "recipient": clean_email,
            "tracking_token": token,
            "attempts_configured": max_attempts,
            "delay_ms": delay_ms,
        }

    @classmethod
    async def bulk_enqueue_emails(
        cls,
        email_items: List[Dict[str, Any]],
        delay_step_ms: int = 1500,
        db: Optional[Session] = None,
    ) -> Dict[str, Any]:
        """
        Enqueues multiple outreach emails with staggered delays to protect SMTP reputation.
        
        Example: If 100 emails are queued, they will be scheduled 1.5 seconds apart
        preventing burst concurrency and IP rate limit throttling.
        """
        results = []
        current_delay = 0

        for item in email_items:
            res = await cls.enqueue_email(
                to_email=item["to_email"],
                subject=item["subject"],
                body_html=item["body_html"],
                body_text=item.get("body_text"),
                approval_id=item.get("approval_id"),
                lead_id=item.get("lead_id"),
                campaign_id=item.get("campaign_id"),
                sender_email=item.get("sender_email"),
                delay_ms=current_delay,
                db=db,
            )
            results.append(res)
            current_delay += delay_step_ms

        queued_count = sum(1 for r in results if r.get("queued"))
        return {
            "total_items": len(email_items),
            "queued_count": queued_count,
            "skipped_count": len(email_items) - queued_count,
            "total_stagger_duration_seconds": round(current_delay / 1000, 1),
            "items": results,
        }

    @classmethod
    async def get_queue_metrics(cls) -> Dict[str, Any]:
        """Retrieves real-time counts from BullMQ Redis Queue."""
        try:
            queue = cls.get_queue()
            counts = await queue.getJobCounts("waiting", "active", "completed", "failed", "delayed", "paused")
            return {
                "success": True,
                "queue_name": QUEUE_NAME,
                "status": "healthy",
                "counts": counts,
                "total_in_flight": counts.get("waiting", 0) + counts.get("active", 0) + counts.get("delayed", 0),
            }
        except Exception as e:
            logger.error(f"Failed to fetch BullMQ metrics: {e}")
            return {
                "success": False,
                "queue_name": QUEUE_NAME,
                "status": "error",
                "error": str(e),
                "counts": {"waiting": 0, "active": 0, "completed": 0, "failed": 0, "delayed": 0},
            }

    @classmethod
    async def retry_failed_jobs(cls, count: int = 200) -> Dict[str, Any]:
        """
        Retries all failed jobs in the Dead-Letter Queue back into the active queue.
        Meets user requirement: 'agar fail ho to dobara queue me lag ke chala jaye'.
        """
        try:
            queue = cls.get_queue()
            retried_count = await queue.retryJobs({"count": count})
            logger.info(f"🔄 Re-queued {retried_count} failed outreach email jobs back to active queue.")
            return {
                "success": True,
                "retried_count": retried_count,
                "message": f"Successfully re-queued {retried_count} failed jobs into the active queue."
            }
        except Exception as e:
            logger.error(f"Failed to re-queue failed jobs: {e}")
            return {"success": False, "error": str(e)}

    @classmethod
    async def clean_queue(cls, grace_period_ms: int = 0) -> Dict[str, Any]:
        """Cleans old completed and failed jobs from Redis."""
        try:
            queue = cls.get_queue()
            cleaned_completed = await queue.clean(grace_period_ms, 1000, "completed")
            cleaned_failed = await queue.clean(grace_period_ms, 1000, "failed")
            return {
                "success": True,
                "cleaned_completed": len(cleaned_completed),
                "cleaned_failed": len(cleaned_failed),
            }
        except Exception as e:
            return {"success": False, "error": str(e)}
