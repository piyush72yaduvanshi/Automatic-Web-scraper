"""API endpoints for Redis & BullMQ Email Outreach Queue Management."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr
from typing import Optional, List, Dict, Any

from app.core.database import get_db
from app.services.email_queue_service import EmailQueueService
from app.workers.email_worker import EmailWorkerManager

router = APIRouter(prefix="/email-queue", tags=["email-queue"])


class EnqueueTestEmailRequest(BaseModel):
    to_email: EmailStr
    subject: Optional[str] = "Testing Redis & BullMQ Outreach Queue"
    body_html: Optional[str] = "<h1>Hello from BullMQ!</h1><p>Your outreach email has been queued and processed asynchronously via Redis.</p>"
    delay_ms: Optional[int] = 0


class BulkEnqueueRequest(BaseModel):
    items: List[Dict[str, Any]]
    delay_step_ms: Optional[int] = 1500


@router.get("/status")
async def get_queue_status():
    """
    Returns real-time BullMQ queue metrics (waiting, active, completed, failed, delayed)
    and worker health status.
    """
    metrics = await EmailQueueService.get_queue_metrics()
    is_worker_running = EmailWorkerManager._worker_instance is not None
    return {
        **metrics,
        "worker_running": is_worker_running,
        "concurrency": 3,
        "rate_limit_per_second": 5,
        "exponential_retry_enabled": True,
        "max_attempts": 5,
    }


@router.post("/retry-failed")
async def retry_failed_jobs(count: int = Query(default=200, ge=1, le=1000)):
    """
    Retries all failed outreach jobs in the Dead-Letter Queue back into the active queue.
    Fulfills requirement: 'agar fail ho to dobara queue me lag ke chala jaye'.
    """
    res = await EmailQueueService.retry_failed_jobs(count=count)
    return res


@router.post("/clear")
async def clear_queue(grace_period_ms: int = Query(default=0, ge=0)):
    """Cleans completed and failed jobs from Redis queue."""
    res = await EmailQueueService.clean_queue(grace_period_ms=grace_period_ms)
    return res


@router.post("/enqueue-test")
async def enqueue_test_email(
    payload: EnqueueTestEmailRequest,
    db: Session = Depends(get_db)
):
    """Enqueues a test outreach email into BullMQ."""
    result = await EmailQueueService.enqueue_email(
        to_email=payload.to_email,
        subject=payload.subject or "Testing Redis & BullMQ Outreach Queue",
        body_html=payload.body_html or "",
        delay_ms=payload.delay_ms or 0,
        db=db,
    )
    return result


@router.post("/bulk-enqueue")
async def bulk_enqueue(
    payload: BulkEnqueueRequest,
    db: Session = Depends(get_db)
):
    """Enqueues a batch of outreach emails with staggered delays."""
    result = await EmailQueueService.bulk_enqueue_emails(
        email_items=payload.items,
        delay_step_ms=payload.delay_step_ms or 1500,
        db=db,
    )
    return result
