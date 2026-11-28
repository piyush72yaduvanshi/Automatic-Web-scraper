"""Comprehensive Unit and Integration Tests for BullMQ Redis Email Queue."""

import pytest
import uuid
import asyncio
from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.services.email_queue_service import EmailQueueService, QUEUE_NAME
from app.workers.email_worker import EmailWorkerManager
from app.models.outreach import OutreachApproval
from app.models.business_lead import BusinessLead
from main import app

client = TestClient(app)


@pytest.mark.asyncio
async def test_email_queue_enqueue_job():
    """Verify EmailQueueService enqueues a job into BullMQ with retry options."""
    res = await EmailQueueService.enqueue_email(
        to_email="test-queue@example.com",
        subject="Welcome to BullMQ Pipeline",
        body_html="<p>Testing BullMQ Redis queue integration</p>",
        max_attempts=5,
        backoff_delay_ms=2000,
    )
    assert res["queued"] is True
    assert res["queue_name"] == QUEUE_NAME
    assert res["recipient"] == "test-queue@example.com"
    assert res["job_id"] is not None
    assert res["attempts_configured"] == 5


@pytest.mark.asyncio
async def test_email_queue_metrics():
    """Verify EmailQueueService fetches real-time job counts from Redis."""
    metrics = await EmailQueueService.get_queue_metrics()
    assert metrics["success"] is True
    assert metrics["queue_name"] == QUEUE_NAME
    assert "counts" in metrics
    assert "waiting" in metrics["counts"]
    assert "active" in metrics["counts"]
    assert "completed" in metrics["counts"]
    assert "failed" in metrics["counts"]


@pytest.mark.asyncio
async def test_email_queue_bulk_staggered_enqueue():
    """Verify bulk enqueue adds calculated delays to prevent SMTP flooding."""
    items = [
        {"to_email": "prospect1@example.com", "subject": "Hi 1", "body_html": "<p>1</p>"},
        {"to_email": "prospect2@example.com", "subject": "Hi 2", "body_html": "<p>2</p>"},
        {"to_email": "prospect3@example.com", "subject": "Hi 3", "body_html": "<p>3</p>"},
    ]
    bulk_res = await EmailQueueService.bulk_enqueue_emails(items, delay_step_ms=1000)
    assert bulk_res["total_items"] == 3
    assert bulk_res["queued_count"] == 3
    assert bulk_res["items"][0]["delay_ms"] == 0
    assert bulk_res["items"][1]["delay_ms"] == 1000
    assert bulk_res["items"][2]["delay_ms"] == 2000


@pytest.mark.asyncio
async def test_bullmq_worker_processes_and_updates_crm():
    """Verify BullMQ EmailWorkerManager processes an email job, sends via Mailpit, and updates state."""
    db = SessionLocal()
    lead_id = uuid.uuid4()
    approval_id = uuid.uuid4()

    try:
        # Create dummy lead and approval
        lead = BusinessLead(
            id=lead_id,
            business_name="BullMQ Demo Corp",
            source_provider="TEST",
            status="discovered",
        )
        db.add(lead)

        appr = OutreachApproval(
            id=approval_id,
            action_type="EMAIL",
            recipient_destination="prospect-bullmq@example.com",
            subject="Exclusive Demo Opportunity",
            body_content="<p>Demo body</p>",
            status="QUEUED",
            lead_id=lead_id,
        )
        db.add(appr)
        db.commit()

        # Mock BullMQ Job
        class MockJob:
            id = "mock_job_999"
            attempts_made = 0
            data = {
                "to_email": "prospect-bullmq@example.com",
                "subject": "Exclusive Demo Opportunity",
                "body_html": "<p>Demo body</p>",
                "tracking_token": "token_test_123",
                "approval_id": str(approval_id),
                "lead_id": str(lead_id),
                "sender_email": "outreach@crm.internal",
            }

        # Execute processor
        process_res = await EmailWorkerManager.process_email_job(MockJob(), None)
        assert process_res["success"] is True

        # Verify DB state
        db.refresh(appr)
        db.refresh(lead)
        assert appr.status == "SENT"
        assert lead.status == "contacted"

    finally:
        db.query(OutreachApproval).filter(OutreachApproval.id == approval_id).delete()
        db.query(BusinessLead).filter(BusinessLead.id == lead_id).delete()
        db.commit()
        db.close()


def test_email_queue_api_endpoints():
    """Verify /api/v1/email-queue endpoints."""
    # 1. Status endpoint
    status_resp = client.get("/api/v1/email-queue/status")
    assert status_resp.status_code == 200
    data = status_resp.json()
    assert data["queue_name"] == QUEUE_NAME
    assert "counts" in data
    assert data["exponential_retry_enabled"] is True

    # 2. Enqueue test email
    test_resp = client.post(
        "/api/v1/email-queue/enqueue-test",
        json={
            "to_email": "test-api@example.com",
            "subject": "Testing BullMQ API",
            "body_html": "<p>API test</p>"
        }
    )
    assert test_resp.status_code == 200
    assert test_resp.json()["queued"] is True

    # 3. Retry failed jobs endpoint
    retry_resp = client.post("/api/v1/email-queue/retry-failed")
    assert retry_resp.status_code == 200
    assert "retried_count" in retry_resp.json()
