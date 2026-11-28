"""API endpoints for Celery & Redis Email Outreach Queue Management."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr
from typing import Optional, List, Dict, Any

from app.core.database import get_db
from app.services.email_queue_service import EmailQueueService

router = APIRouter(prefix="/email-queue", tags=["email-queue"])


class EnqueueTestEmailRequest(BaseModel):
    to_email: EmailStr
    subject: Optional[str] = "Testing Celery & Redis Outreach Queue"
    body_html: Optional[str] = "<h1>Hello from Celery!</h1><p>Your outreach email has been queued and processed asynchronously via Celery &amp; Redis.</p>"
    delay_seconds: Optional[int] = 0


class BulkEnqueueRequest(BaseModel):
    items: List[Dict[str, Any]]
    delay_step_seconds: Optional[int] = 2


@router.get("/status")
def get_queue_status():
    """
    Returns real-time Celery queue metrics (waiting, active, completed, failed, delayed)
    and worker health status.
    """
    metrics = EmailQueueService.get_queue_metrics()
    return {
        **metrics,
        "queue_engine": "celery",
        "rate_limit": "5/s",
        "exponential_retry_enabled": True,
        "max_retries": 5,
    }


@router.post("/retry-failed")
def retry_failed_jobs(
    limit: int = Query(default=100, ge=1, le=1000),
    db: Session = Depends(get_db)
):
    """
    Retries all failed outreach records in the database back into the active Celery queue.
    Fulfills requirement: 'agar fail ho to dobara queue me lag ke chala jaye'.
    """
    res = EmailQueueService.retry_failed_jobs(db=db, limit=limit)
    return res


@router.post("/enqueue-test")
def enqueue_test_email(
    payload: EnqueueTestEmailRequest,
    db: Session = Depends(get_db)
):
    """Enqueues a test outreach email into Celery."""
    result = EmailQueueService.enqueue_email(
        to_email=payload.to_email,
        subject=payload.subject or "Testing Celery & Redis Outreach Queue",
        body_html=payload.body_html or "",
        delay_seconds=payload.delay_seconds or 0,
        db=db,
    )
    return result


@router.post("/bulk-enqueue")
def bulk_enqueue(
    payload: BulkEnqueueRequest,
    db: Session = Depends(get_db)
):
    """Enqueues a batch of outreach emails with staggered countdown delays."""
    result = EmailQueueService.bulk_enqueue_emails(
        email_items=payload.items,
        delay_step_seconds=payload.delay_step_seconds or 2,
        db=db,
    )
    return result
