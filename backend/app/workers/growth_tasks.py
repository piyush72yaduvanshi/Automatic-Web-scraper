"""Celery Beat scheduled auto-dispatcher for MindManthan Growth Approvals."""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import asc

from app.core.database import SessionLocal
from app.models.growth_department import GrowthApproval
from app.services.growth_department_service import GrowthDepartmentService, log_audit
from app.workers.celery_app import celery_app

logger = logging.getLogger(__name__)


def dispatch_due_approvals(db: Optional[Session] = None, limit: int = 50) -> Dict[str, Any]:
    """Find APPROVED records where scheduled_for <= UTC now and execute idempotently."""
    owns_session = db is None
    session = db or SessionLocal()
    now = datetime.utcnow()
    executed: List[str] = []
    failed: List[Dict[str, str]] = []

    try:
        query = (
            session.query(GrowthApproval)
            .filter(
                GrowthApproval.decision == "APPROVED",
                GrowthApproval.scheduled_for != None,
                GrowthApproval.scheduled_for <= now,
            )
            .order_by(asc(GrowthApproval.scheduled_for))
            .limit(limit)
        )
        # Row-level lock on PostgreSQL to prevent duplicate execution across multiple workers
        try:
            if session.bind and session.bind.dialect.name == "postgresql":
                query = query.with_for_update(skip_locked=True)
        except Exception:
            pass

        due_items = query.all()
        for item in due_items:
            try:
                res = GrowthDepartmentService.execute_approved_action(
                    session,
                    approval_token=item.approval_token,
                    expected_content_hash=item.content_hash,
                    actor="CeleryBeatDispatcher",
                )
                executed.append(res["approval_id"])
            except Exception as ex:
                # Never retry an already-executed item; mark explicit FAILED state
                if item.decision not in ("EXECUTED", "EXPIRED", "REVOKED"):
                    item.decision = "FAILED"
                    item.error_reason = str(ex)[:500]
                    log_audit(
                        session,
                        actor_type="system",
                        actor_id="CeleryBeatDispatcher",
                        action="scheduler.execution_failed",
                        entity_type=item.entity_type,
                        entity_id=item.entity_id,
                        after={"approval_id": str(item.id), "error": str(ex)[:250]},
                    )
                    session.commit()
                failed.append({"approval_id": str(item.id), "error": str(ex)})

        return {
            "checked_at_utc": now.isoformat(),
            "due_count": len(due_items),
            "executed_count": len(executed),
            "failed_count": len(failed),
            "executed_ids": executed,
            "failed": failed,
        }
    finally:
        if owns_session:
            session.close()


@celery_app.task(name="app.workers.growth_tasks.dispatch_scheduled_growth_approvals", bind=True, max_retries=0)
def dispatch_scheduled_growth_approvals(self) -> Dict[str, Any]:
    """Periodic Celery Beat task: executes due scheduled approvals safely without duplicate retries."""
    logger.info("Running MindManthan scheduled growth approval dispatcher...")
    return dispatch_due_approvals()


def get_scheduler_status(db: Session) -> Dict[str, Any]:
    """Return scheduler health, pending/scheduled/executed/failed counts, and next due run."""
    now = datetime.utcnow()
    scheduled_approved = (
        db.query(GrowthApproval)
        .filter(GrowthApproval.decision == "APPROVED", GrowthApproval.scheduled_for != None)
        .order_by(asc(GrowthApproval.scheduled_for))
        .all()
    )
    pending_review = db.query(GrowthApproval).filter(GrowthApproval.decision == "PENDING_REVIEW").count()
    executed_count = db.query(GrowthApproval).filter(GrowthApproval.decision == "EXECUTED").count()
    failed_count = db.query(GrowthApproval).filter(GrowthApproval.decision == "FAILED").count()
    expired_count = db.query(GrowthApproval).filter(GrowthApproval.decision == "EXPIRED").count()

    next_due = scheduled_approved[0].scheduled_for.isoformat() if scheduled_approved else None
    return {
        "worker_mode": "celery_beat_utc",
        "checked_at_utc": now.isoformat(),
        "scheduled_ready_count": len(scheduled_approved),
        "pending_review_count": pending_review,
        "executed_count": executed_count,
        "failed_count": failed_count,
        "expired_count": expired_count,
        "next_execution_utc": next_due,
        "upcoming_jobs": [
            {
                "id": str(j.id),
                "title": j.title,
                "channel": j.channel,
                "entity_type": j.entity_type,
                "scheduled_for_utc": j.scheduled_for.isoformat() if j.scheduled_for else None,
                "decision": j.decision,
            }
            for j in scheduled_approved[:10]
        ],
    }
