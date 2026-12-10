"""MindManthan AI Business Growth Department database models (PDF Section 8)."""

import uuid
from datetime import datetime
from sqlalchemy import (
    Column,
    String,
    Text,
    DateTime,
    Integer,
    Float,
    Boolean,
    ForeignKey,
    Index,
)
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base


class GrowthProject(Base):
    """Authoritative MindManthan product/service family (PDF Section 2)."""

    __tablename__ = "growth_projects"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code = Column(String(64), unique=True, nullable=False, index=True)
    name = Column(String(200), nullable=False)
    category = Column(String(120), nullable=False)
    description = Column(Text, nullable=True)
    example_accounts_json = Column(Text, default="[]")
    buying_signals_json = Column(Text, default="[]")
    approved_services_json = Column(Text, default="[]")
    status = Column(String(32), default="active", index=True)  # active | paused | archived
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class ProjectValueProp(Base):
    """Project-specific value propositions and approved/prohibited claims."""

    __tablename__ = "project_value_props"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = Column(UUID(as_uuid=True), ForeignKey("growth_projects.id", ondelete="CASCADE"), nullable=False, index=True)
    audience = Column(String(300), nullable=False)
    problem = Column(Text, nullable=False)
    value_proposition = Column(Text, nullable=False)
    approved_claims_json = Column(Text, default="[]")
    prohibited_claims_json = Column(Text, default="[]")
    pricing_ref = Column(String(300), nullable=True)
    version = Column(Integer, default=1, nullable=False)
    status = Column(String(32), default="active", index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class GrowthICP(Base):
    """Versioned Ideal Customer Profile per project."""

    __tablename__ = "growth_icps"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = Column(UUID(as_uuid=True), ForeignKey("growth_projects.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    geography_json = Column(Text, default="[]")
    industries_json = Column(Text, default="[]")
    company_size_json = Column(Text, default="{}")
    exclusions_json = Column(Text, default="[]")
    qualification_rules_json = Column(Text, default="{}")
    version = Column(Integer, default=1, nullable=False)
    status = Column(String(32), default="active", index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class GrowthAgent(Base):
    """15-Agent Directory (AG-01 through AG-15) with strict tool allowlists."""

    __tablename__ = "growth_agents"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    agent_code = Column(String(16), unique=True, nullable=False, index=True)  # AG-01 .. AG-15
    name = Column(String(200), nullable=False)
    role = Column(String(200), nullable=False)
    primary_responsibility = Column(Text, nullable=False)
    permission_boundary = Column(Text, nullable=False)
    core_kpis_json = Column(Text, default="[]")
    prompt_version = Column(String(32), default="v1.0", nullable=False)
    model_config_json = Column(Text, default='{"provider":"auto","temperature":0.2}')
    tool_allowlist_json = Column(Text, default="[]")  # e.g. ["T01","T02"]
    status = Column(String(32), default="active", index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class PromptVersion(Base):
    """Immutable versioned system prompts + shared envelope version."""

    __tablename__ = "prompt_versions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    agent_id = Column(UUID(as_uuid=True), ForeignKey("growth_agents.id", ondelete="CASCADE"), nullable=False, index=True)
    version = Column(String(32), nullable=False)
    system_prompt = Column(Text, nullable=False)
    shared_envelope_version = Column(String(32), default="v1.0", nullable=False)
    approved_by = Column(String(120), default="Admin", nullable=False)
    active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class AgentTask(Base):
    """Bounded tasks orchestrated by AG-01 or Admin."""

    __tablename__ = "agent_tasks"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    parent_task_id = Column(UUID(as_uuid=True), nullable=True, index=True)
    project_id = Column(UUID(as_uuid=True), ForeignKey("growth_projects.id", ondelete="SET NULL"), nullable=True, index=True)
    agent_id = Column(UUID(as_uuid=True), ForeignKey("growth_agents.id", ondelete="CASCADE"), nullable=False, index=True)
    created_by = Column(String(120), default="Admin", nullable=False)
    objective = Column(Text, nullable=False)
    constraints_json = Column(Text, default="{}")
    priority = Column(String(32), default="medium", nullable=False)
    status = Column(String(32), default="completed", index=True)  # queued | running | completed | needs_review | blocked | failed
    due_at = Column(DateTime, nullable=True)
    trace_id = Column(String(64), nullable=False, index=True)
    output_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class GrowthAgentRun(Base):
    """Execution telemetry & token/cost tracking for every agent task run."""

    __tablename__ = "growth_agent_runs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    task_id = Column(UUID(as_uuid=True), ForeignKey("agent_tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    agent_id = Column(UUID(as_uuid=True), ForeignKey("growth_agents.id", ondelete="CASCADE"), nullable=False, index=True)
    prompt_version = Column(String(32), default="v1.0", nullable=False)
    model_name = Column(String(120), default="deterministic-gateway", nullable=False)
    started_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    finished_at = Column(DateTime, nullable=True)
    status = Column(String(32), default="completed", index=True)
    input_hash = Column(String(64), nullable=True)
    output_url = Column(String(500), nullable=True)
    token_usage_json = Column(Text, default='{"input_tokens":0,"output_tokens":0}')
    cost_estimate = Column(Float, default=0.0, nullable=False)
    error_json = Column(Text, nullable=True)


class LeadEvidence(Base):
    """Evidence provenance for every material lead claim (PDF 1.1 & 8)."""

    __tablename__ = "lead_evidence"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    lead_id = Column(UUID(as_uuid=True), ForeignKey("business_leads.id", ondelete="CASCADE"), nullable=False, index=True)
    project_id = Column(UUID(as_uuid=True), ForeignKey("growth_projects.id", ondelete="SET NULL"), nullable=True, index=True)
    source_type = Column(String(64), default="web_directory", nullable=False)
    source_url = Column(String(1000), nullable=False)
    publisher_domain = Column(String(255), nullable=True)
    evidence_type = Column(String(64), default="buying_signal", nullable=False)
    evidence_summary = Column(Text, nullable=False)
    evidence_text_ref = Column(Text, nullable=True)
    confidence = Column(Float, default=0.8, nullable=False)
    observed_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)
    retrieved_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    freshness_expires_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class LeadScoreVersion(Base):
    """Immutable deterministic 100-point scoring & G1-G6 gate history."""

    __tablename__ = "lead_score_versions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    lead_id = Column(UUID(as_uuid=True), ForeignKey("business_leads.id", ondelete="CASCADE"), nullable=False, index=True)
    scoring_version = Column(String(32), default="mm-score-v1.0", nullable=False)
    score_total = Column(Integer, nullable=False)
    score_breakdown_json = Column(Text, nullable=False)
    gate_results_json = Column(Text, nullable=False)
    disposition = Column(String(64), nullable=False)  # AI Hot Candidate | Warm | Cold / Unqualified | Needs Verification
    scored_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    scorer_version = Column(String(32), default="deterministic-1.0", nullable=False)


class GrowthOutreachDraft(Base):
    """Personalized outreach drafts bound to content hash & evidence."""

    __tablename__ = "growth_outreach_drafts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    lead_id = Column(UUID(as_uuid=True), ForeignKey("business_leads.id", ondelete="CASCADE"), nullable=False, index=True)
    project_id = Column(UUID(as_uuid=True), ForeignKey("growth_projects.id", ondelete="SET NULL"), nullable=True, index=True)
    channel = Column(String(32), default="email", nullable=False)  # email | whatsapp | linkedin | sms
    purpose = Column(String(120), default="intro_outreach", nullable=False)
    recipient_ref = Column(String(320), nullable=False)
    subject = Column(String(500), nullable=True)
    body = Column(Text, nullable=False)
    content_hash = Column(String(64), nullable=False, index=True)
    status = Column(String(32), default="DRAFT", index=True)
    generated_by_agent_id = Column(String(32), default="AG-14", nullable=False)
    evidence_refs_json = Column(Text, default="[]")
    risk_flags_json = Column(Text, default="[]")
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class GrowthApproval(Base):
    """Approval state machine supporting Auto, Scheduled, and Manual modes (PDF 11.1 + user policy)."""

    __tablename__ = "growth_approvals"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    entity_type = Column(String(64), nullable=False, index=True)  # outreach_draft | social_post | video_asset | campaign
    entity_id = Column(String(64), nullable=False, index=True)
    action_type = Column(String(64), nullable=False)  # email_send | whatsapp_send | social_publish | video_generate
    approval_mode = Column(String(32), default="auto", nullable=False)  # auto | scheduled | manual
    recipient_ref = Column(String(320), nullable=True)
    channel = Column(String(32), nullable=False)
    title = Column(String(300), nullable=True)
    preview_text = Column(Text, nullable=True)
    content_hash = Column(String(64), nullable=False)
    approval_token = Column(String(128), nullable=False, unique=True, index=True)
    requested_by = Column(String(120), default="AG-14", nullable=False)
    approved_by = Column(String(120), nullable=True)
    decision = Column(String(32), default="PENDING_REVIEW", index=True)  # DRAFT | PENDING_REVIEW | APPROVED | REJECTED | EXPIRED | REVOKED | EXECUTED | FAILED
    comments = Column(Text, nullable=True)
    scheduled_for = Column(DateTime, nullable=True, index=True)
    approved_at = Column(DateTime, nullable=True)
    expires_at = Column(DateTime, nullable=True)
    executed_at = Column(DateTime, nullable=True)
    provider_message_id = Column(String(255), nullable=True)
    error_reason = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class GrowthSuppressionEntry(Base):
    """Global & channel-specific opt-out / suppression registry using hashed contact keys."""

    __tablename__ = "growth_suppression_entries"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    contact_key_hash = Column(String(64), nullable=False, index=True)
    contact_display = Column(String(320), nullable=False)
    channel = Column(String(32), default="all", nullable=False)  # all | email | whatsapp | social
    reason = Column(String(255), nullable=False)
    source = Column(String(120), default="manual", nullable=False)
    created_by = Column(String(120), default="Admin", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class GrowthAuditEvent(Base):
    """Immutable audit trail for every agent run, scoring, approval, and execution."""

    __tablename__ = "growth_audit_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    actor_type = Column(String(32), nullable=False)  # admin | agent | system
    actor_id = Column(String(120), nullable=False)
    action = Column(String(120), nullable=False, index=True)
    entity_type = Column(String(64), nullable=False)
    entity_id = Column(String(64), nullable=False, index=True)
    before_json = Column(Text, nullable=True)
    after_json = Column(Text, nullable=True)
    trace_id = Column(String(64), nullable=False, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)


class GrowthPolicyConfig(Base):
    """Runtime policy configuration (auto vs scheduled vs manual approval modes, scoring rules)."""

    __tablename__ = "growth_policy_configs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    policy_key = Column(String(120), unique=True, nullable=False, index=True)
    policy_value_json = Column(Text, nullable=False)
    updated_by = Column(String(120), default="Admin", nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


Index("ix_growth_approvals_entity", GrowthApproval.entity_type, GrowthApproval.entity_id, GrowthApproval.decision)
Index("ix_growth_suppression_hash_channel", GrowthSuppressionEntry.contact_key_hash, GrowthSuppressionEntry.channel)
