"""Comprehensive Unit and Integration Tests for Celery & Redis Email Outreach Queue."""

import pytest
import uuid
from unittest.mock import MagicMock
from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.services.email_queue_service import EmailQueueService
from app.workers.tasks import send_outreach_email_task
from app.models.outreach import OutreachApproval
from app.models.business_lead import BusinessLead
from main import app

client = TestClient(app)


def test_celery_email_queue_enqueue():
    """Verify EmailQueueService enqueues a job into Celery with options."""
    res = EmailQueueService.enqueue_email(
        to_email="test-celery@example.com",
        subject="Welcome to Celery Pipeline",
        body_html="<p>Testing Celery Redis queue integration</p>",
        delay_seconds=2,
    )
    assert res["queued"] is True
    assert res["queue_engine"] == "celery"
    assert res["recipient"] == "test-celery@example.com"
    assert res["task_id"] is not None
    assert res["delay_seconds"] == 2
    assert res["max_retries"] == 5


def test_celery_email_queue_metrics():
    """Verify EmailQueueService fetches real-time job counts from Redis broker."""
    metrics = EmailQueueService.get_queue_metrics()
    assert metrics["success"] is True
    assert metrics["queue_engine"] == "celery"
    assert "counts" in metrics
    assert "waiting" in metrics["counts"]


def test_celery_email_queue_bulk_staggered():
    """Verify bulk enqueue adds calculated countdown delays to prevent SMTP flooding."""
    items = [
        {"to_email": "prospect1@example.com", "subject": "Hi 1", "body_html": "<p>1</p>"},
        {"to_email": "prospect2@example.com", "subject": "Hi 2", "body_html": "<p>2</p>"},
        {"to_email": "prospect3@example.com", "subject": "Hi 3", "body_html": "<p>3</p>"},
    ]
    bulk_res = EmailQueueService.bulk_enqueue_emails(items, delay_step_seconds=2)
    assert bulk_res["total_items"] == 3
    assert bulk_res["queued_count"] == 3
    assert bulk_res["items"][0]["delay_seconds"] == 0
    assert bulk_res["items"][1]["delay_seconds"] == 2
    assert bulk_res["items"][2]["delay_seconds"] == 4
    assert bulk_res["total_stagger_duration_seconds"] == 4


def test_celery_task_execution_and_crm_update():
    """Verify Celery send_outreach_email_task processes an email, delivers via Mailpit, and updates state."""
    db = SessionLocal()
    lead_id = uuid.uuid4()
    approval_id = uuid.uuid4()

    try:
        # Create dummy lead and approval
        lead = BusinessLead(
            id=lead_id,
            business_name="Celery Demo Corp",
            source_provider="TEST",
            status="discovered",
        )
        db.add(lead)

        appr = OutreachApproval(
            id=approval_id,
            action_type="EMAIL",
            recipient_destination="prospect-celery@example.com",
            subject="Exclusive Celery Demo Opportunity",
            body_content="<p>Demo body for Celery</p>",
            status="QUEUED",
            lead_id=lead_id,
        )
        db.add(appr)
        db.commit()

        # Execute Celery task directly using apply() for synchronous in-test validation
        result = send_outreach_email_task.apply(
            kwargs={
                "to_email": "prospect-celery@example.com",
                "subject": "Exclusive Celery Demo Opportunity",
                "body_html": "<p>Demo body for Celery</p>",
                "tracking_token": "token_celery_123",
                "approval_id": str(approval_id),
                "lead_id": str(lead_id),
                "sender_email": "outreach@crm.internal",
            }
        )

        assert result.successful()
        task_output = result.result
        assert task_output["status"] == "success"
        assert task_output["recipient"] == "prospect-celery@example.com"

        # Verify DB state updated
        db.refresh(appr)
        db.refresh(lead)
        assert appr.status == "SENT"
        assert lead.status == "contacted"

    finally:
        db.query(OutreachApproval).filter(OutreachApproval.id == approval_id).delete()
        db.query(BusinessLead).filter(BusinessLead.id == lead_id).delete()
        db.commit()
        db.close()


def test_celery_task_retry_on_failure():
    """Verify Celery task triggers self.retry with exponential backoff on delivery failure."""
    from unittest.mock import patch

    # Mock SMTPProvider.send_email to simulate transient socket failure
    with patch("app.providers.communication.smtp_provider.SMTPProvider.send_email") as mock_send:
        mock_send.return_value = {"success": False, "error": "SMTP server rate limit exceeded"}

        # Task should raise Retry exception
        from celery.exceptions import Retry
        with pytest.raises(Retry):
            send_outreach_email_task.apply(
                kwargs={
                    "to_email": "failing-recipient@example.com",
                    "subject": "Test Retry",
                    "body_html": "<p>Retry</p>",
                },
                throw=True,
            )


def test_email_queue_api_endpoints():
    """Verify /api/v1/email-queue endpoints with Celery backend."""
    # 1. Status endpoint
    status_resp = client.get("/api/v1/email-queue/status")
    assert status_resp.status_code == 200
    data = status_resp.json()
    assert data["queue_engine"] == "celery"
    assert "counts" in data
    assert data["exponential_retry_enabled"] is True
    assert data["max_retries"] == 5

    # 2. Enqueue test email
    test_resp = client.post(
        "/api/v1/email-queue/enqueue-test",
        json={
            "to_email": "test-celery-api@example.com",
            "subject": "Testing Celery API",
            "body_html": "<p>API test via Celery</p>"
        }
    )
    assert test_resp.status_code == 200
    assert test_resp.json()["queued"] is True
    assert test_resp.json()["queue_engine"] == "celery"

    # 3. Retry failed jobs endpoint
    retry_resp = client.post("/api/v1/email-queue/retry-failed")
    assert retry_resp.status_code == 200
    assert "retried_count" in retry_resp.json()
