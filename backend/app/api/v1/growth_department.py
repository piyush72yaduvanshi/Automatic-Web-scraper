"""MindManthan AI Business Growth Department API endpoints (PDF Section 12)."""

from __future__ import annotations

import json
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.core.auth import get_current_user, require_permission
from app.core.database import get_db
from app.models.rbac import RBACUser
from app.models.business_lead import BusinessLead
from app.models.growth_department import (
    GrowthProject,
    ProjectValueProp,
    GrowthICP,
    GrowthAgent,
    PromptVersion,
    AgentTask,
    GrowthAgentRun,
    LeadEvidence,
    LeadScoreVersion,
    GrowthOutreachDraft,
    GrowthApproval,
    GrowthSuppressionEntry,
    GrowthAuditEvent,
)
from app.services.growth_department_service import (
    GrowthDepartmentService,
    TOOLS_CATALOG,
    _sha256,
    log_audit,
)
from app.services.prompt_renderer import (
    APPENDIX_A_VARIABLES,
    create_and_activate_prompt_version,
    render_agent_prompt,
    rollback_prompt_version,
)
from app.workers.growth_tasks import dispatch_due_approvals, get_scheduler_status

router = APIRouter(prefix="/growth", tags=["MindManthan Growth Department"])


class ProjectCreateReq(BaseModel):
    code: str
    name: str
    category: str
    description: Optional[str] = None
    example_accounts: List[str] = Field(default_factory=list)
    buying_signals: List[str] = Field(default_factory=list)
    approved_services: List[str] = Field(default_factory=list)


class AgentTaskCreateReq(BaseModel):
    agent_code: str
    objective: str
    project_id: Optional[uuid.UUID] = None
    requested_tools: Optional[List[str]] = None
    untrusted_context: Optional[str] = None


class EvidenceCreateReq(BaseModel):
    source_type: str = "web_directory"
    source_url: str
    publisher_domain: Optional[str] = None
    evidence_type: str = "buying_signal"
    evidence_summary: str
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)
    project_id: Optional[uuid.UUID] = None


class RescoreReq(BaseModel):
    project_id: Optional[uuid.UUID] = None


class OutreachDraftReq(BaseModel):
    lead_id: uuid.UUID
    project_id: Optional[uuid.UUID] = None
    channel: str = "email"
    purpose: str = "intro_outreach"
    recipient_ref: str
    subject: Optional[str] = None
    body: str
    approval_mode: Optional[str] = None  # auto | scheduled | manual
    scheduled_for: Optional[datetime] = None


class ApprovalCreateReq(BaseModel):
    entity_type: str  # outreach_draft | social_post | video_asset | campaign
    entity_id: str
    action_type: str  # email_send | whatsapp_send | social_publish | video_generate
    channel: str
    recipient_ref: Optional[str] = None
    title: str
    preview_text: str
    requested_by: str = "AG-14"
    approval_mode: Optional[str] = None  # auto | scheduled | manual
    scheduled_for: Optional[datetime] = None


class ApprovalDecisionReq(BaseModel):
    decision: str  # APPROVED | REJECTED | REVOKED
    comments: Optional[str] = None
    scheduled_for: Optional[datetime] = None
    actor: str = "Admin"


class ExecuteOutreachReq(BaseModel):
    approval_token: str
    expected_content_hash: Optional[str] = None


class SuppressionReq(BaseModel):
    contact_value: str
    channel: str = "all"
    reason: str = "User opt-out / DNC"


class ResearchRunReq(BaseModel):
    project_id: uuid.UUID
    geography: str = "India"
    query: Optional[str] = None
    quantity: int = Field(default=25, ge=1, le=2000)


@router.get("/projects")
def list_projects(db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("projects:read"))):
    GrowthDepartmentService.seed_defaults(db)
    projects = db.query(GrowthProject).order_by(GrowthProject.code).all()
    out = []
    for p in projects:
        icps = db.query(GrowthICP).filter(GrowthICP.project_id == p.id).all()
        vps = db.query(ProjectValueProp).filter(ProjectValueProp.project_id == p.id).all()
        lead_count = db.query(BusinessLead).filter(BusinessLead.project_id == p.id).count()
        out.append({
            "id": str(p.id),
            "code": p.code,
            "name": p.name,
            "category": p.category,
            "description": p.description,
            "example_accounts": json.loads(p.example_accounts_json or "[]"),
            "buying_signals": json.loads(p.buying_signals_json or "[]"),
            "approved_services": json.loads(p.approved_services_json or "[]"),
            "status": p.status,
            "lead_count": lead_count,
            "icps": [{"id": str(i.id), "name": i.name, "version": i.version, "industries": json.loads(i.industries_json or "[]"), "geography": json.loads(i.geography_json or "[]")} for i in icps],
            "value_props": [{"id": str(v.id), "audience": v.audience, "value_proposition": v.value_proposition, "approved_claims": json.loads(v.approved_claims_json or "[]")} for v in vps],
        })
    return {"items": out, "total": len(out)}


@router.post("/projects")
def create_project(payload: ProjectCreateReq, db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("*"))):
    if "hiremind" in payload.name.lower() or "job portal" in payload.name.lower():
        raise HTTPException(status_code=400, detail="Job Portal / HireMind is excluded by policy.")
    proj = GrowthProject(
        code=payload.code.upper(),
        name=payload.name,
        category=payload.category,
        description=payload.description,
        example_accounts_json=json.dumps(payload.example_accounts),
        buying_signals_json=json.dumps(payload.buying_signals),
        approved_services_json=json.dumps(payload.approved_services),
        status="active",
    )
    db.add(proj)
    db.commit()
    db.refresh(proj)
    return {"id": str(proj.id), "code": proj.code, "name": proj.name}


@router.get("/agents")
def list_agents(db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("agents:read"))):
    GrowthDepartmentService.seed_defaults(db)
    agents = db.query(GrowthAgent).order_by(GrowthAgent.agent_code).all()
    items = []
    for a in agents:
        pv = db.query(PromptVersion).filter(PromptVersion.agent_id == a.id, PromptVersion.active == True).first()
        runs_count = db.query(GrowthAgentRun).filter(GrowthAgentRun.agent_id == a.id).count()
        items.append({
            "id": str(a.id),
            "agent_code": a.agent_code,
            "name": a.name,
            "role": a.role,
            "primary_responsibility": a.primary_responsibility,
            "permission_boundary": a.permission_boundary,
            "core_kpis": json.loads(a.core_kpis_json or "[]"),
            "prompt_version": a.prompt_version,
            "system_prompt": pv.system_prompt if pv else "",
            "shared_envelope_version": pv.shared_envelope_version if pv else "v1.0",
            "tool_allowlist": json.loads(a.tool_allowlist_json or "[]"),
            "status": a.status,
            "runs_count": runs_count,
        })
    return {"items": items, "total": len(items)}


@router.get("/tools")
def list_tools(_: RBACUser = Depends(get_current_user)):
    return {"items": [{"tool_id": k, **v} for k, v in TOOLS_CATALOG.items()]}


@router.post("/agent-tasks")
async def create_agent_task(payload: AgentTaskCreateReq, db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("agents:run"))):
    try:
        return await GrowthDepartmentService.execute_agent_task(
            db,
            agent_code=payload.agent_code,
            objective=payload.objective,
            project_id=payload.project_id,
            requested_tools=payload.requested_tools,
            untrusted_context=payload.untrusted_context,
            created_by=user.email,
        )
    except PermissionError as pe:
        raise HTTPException(status_code=403, detail=str(pe))
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@router.get("/agent-tasks")
def list_agent_tasks(limit: int = Query(50, ge=1, le=200), db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("agents:read"))):
    tasks = db.query(AgentTask).order_by(desc(AgentTask.created_at)).limit(limit).all()
    agents_by_id = {a.id: a.agent_code for a in db.query(GrowthAgent).all()}
    return {
        "items": [
            {
                "id": str(t.id),
                "agent_code": agents_by_id.get(t.agent_id, "AG"),
                "project_id": str(t.project_id) if t.project_id else None,
                "objective": t.objective,
                "status": t.status,
                "trace_id": t.trace_id,
                "output": json.loads(t.output_json) if t.output_json else None,
                "created_at": t.created_at.isoformat(),
            }
            for t in tasks
        ]
    }


@router.post("/research-runs")
async def create_research_run(payload: ResearchRunReq, db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("agents:run"))):
    proj = db.query(GrowthProject).filter(GrowthProject.id == payload.project_id).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    res = await GrowthDepartmentService.execute_agent_task(
        db,
        agent_code="AG-01",
        objective=f"Orchestrate bounded research run for {proj.name} in {payload.geography} (target {payload.quantity} leads, query='{payload.query or proj.name}')",
        project_id=proj.id,
        created_by=user.email,
    )
    return res


@router.post("/leads/{lead_id}/evidence")
def add_lead_evidence(lead_id: uuid.UUID, payload: EvidenceCreateReq, db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("leads:update"))):
    lead = db.query(BusinessLead).filter(BusinessLead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    ev = LeadEvidence(
        lead_id=lead.id,
        project_id=payload.project_id or lead.project_id,
        source_type=payload.source_type,
        source_url=payload.source_url,
        publisher_domain=payload.publisher_domain,
        evidence_type=payload.evidence_type,
        evidence_summary=payload.evidence_summary,
        confidence=payload.confidence,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return {"id": str(ev.id), "lead_id": str(lead.id), "source_url": ev.source_url, "confidence": ev.confidence}


@router.get("/leads/{lead_id}/evidence")
def get_lead_evidence(lead_id: uuid.UUID, db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("leads:read"))):
    evs = db.query(LeadEvidence).filter(LeadEvidence.lead_id == lead_id).order_by(desc(LeadEvidence.observed_at)).all()
    scores = db.query(LeadScoreVersion).filter(LeadScoreVersion.lead_id == lead_id).order_by(desc(LeadScoreVersion.scored_at)).limit(10).all()
    return {
        "evidence": [
            {
                "id": str(e.id),
                "source_type": e.source_type,
                "source_url": e.source_url,
                "evidence_type": e.evidence_type,
                "evidence_summary": e.evidence_summary,
                "confidence": e.confidence,
                "observed_at": e.observed_at.isoformat(),
            }
            for e in evs
        ],
        "score_history": [
            {
                "id": str(s.id),
                "scoring_version": s.scoring_version,
                "score_total": s.score_total,
                "breakdown": json.loads(s.score_breakdown_json),
                "gates": json.loads(s.gate_results_json),
                "disposition": s.disposition,
                "scored_at": s.scored_at.isoformat(),
            }
            for s in scores
        ],
    }


@router.post("/leads/{lead_id}/rescore")
def rescore_lead(lead_id: uuid.UUID, payload: Optional[RescoreReq] = None, db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("leads:update"))):
    try:
        return GrowthDepartmentService.score_lead_deterministic(
            db, lead_id, project_id=payload.project_id if payload else None, actor=user.email
        )
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.post("/leads/{lead_id}/sales-qualify")
def mark_sales_qualified_hot(lead_id: uuid.UUID, db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("leads:sales_qualify"))):
    lead = db.query(BusinessLead).filter(BusinessLead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    lead.sales_qualified_hot = True
    lead.sales_qualified_at = datetime.utcnow()
    lead.sales_qualified_by = user.email
    db.commit()
    return {"lead_id": str(lead.id), "sales_qualified_hot": True, "sales_qualified_by": user.email}


@router.post("/outreach-drafts")
def create_outreach_draft(payload: OutreachDraftReq, db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("outreach:draft"))):
    c_hash = _sha256(f"{payload.lead_id}|{payload.channel}|{payload.recipient_ref}|{payload.body}")
    draft = GrowthOutreachDraft(
        lead_id=payload.lead_id,
        project_id=payload.project_id,
        channel=payload.channel,
        purpose=payload.purpose,
        recipient_ref=payload.recipient_ref,
        subject=payload.subject,
        body=payload.body,
        content_hash=c_hash,
        status="DRAFT",
    )
    db.add(draft)
    db.flush()

    apv = GrowthDepartmentService.create_approval(
        db,
        entity_type="outreach_draft",
        entity_id=str(draft.id),
        action_type=f"{payload.channel}_send",
        channel=payload.channel,
        recipient_ref=payload.recipient_ref,
        title=payload.subject or f"Outreach ({payload.channel}) to {payload.recipient_ref}",
        preview_text=payload.body,
        approval_mode=payload.approval_mode,
        scheduled_for=payload.scheduled_for,
    )
    return {
        "draft_id": str(draft.id),
        "approval_id": str(apv.id),
        "approval_token": apv.approval_token,
        "decision": apv.decision,
        "approval_mode": apv.approval_mode,
        "content_hash": apv.content_hash,
    }


@router.get("/approvals")
def list_approvals(
    entity_type: Optional[str] = None,
    decision: Optional[str] = None,
    db: Session = Depends(get_db),
    _: RBACUser = Depends(require_permission("approvals:read")),
):
    GrowthDepartmentService.seed_defaults(db)
    q = db.query(GrowthApproval)
    if entity_type:
        q = q.filter(GrowthApproval.entity_type == entity_type)
    if decision:
        q = q.filter(GrowthApproval.decision == decision.upper())
    rows = q.order_by(desc(GrowthApproval.created_at)).limit(100).all()
    return {
        "items": [
            {
                "id": str(r.id),
                "entity_type": r.entity_type,
                "entity_id": r.entity_id,
                "action_type": r.action_type,
                "approval_mode": r.approval_mode,
                "recipient_ref": r.recipient_ref,
                "channel": r.channel,
                "title": r.title,
                "preview_text": r.preview_text,
                "content_hash": r.content_hash,
                "approval_token": r.approval_token,
                "requested_by": r.requested_by,
                "approved_by": r.approved_by,
                "decision": r.decision,
                "comments": r.comments,
                "scheduled_for": r.scheduled_for.isoformat() if r.scheduled_for else None,
                "approved_at": r.approved_at.isoformat() if r.approved_at else None,
                "executed_at": r.executed_at.isoformat() if r.executed_at else None,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


@router.post("/approvals")
def submit_approval(payload: ApprovalCreateReq, db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("outreach:draft"))):
    apv = GrowthDepartmentService.create_approval(
        db,
        entity_type=payload.entity_type,
        entity_id=payload.entity_id,
        action_type=payload.action_type,
        channel=payload.channel,
        recipient_ref=payload.recipient_ref,
        title=payload.title,
        preview_text=payload.preview_text,
        requested_by=payload.requested_by,
        approval_mode=payload.approval_mode,
        scheduled_for=payload.scheduled_for,
    )
    return {
        "id": str(apv.id),
        "decision": apv.decision,
        "approval_mode": apv.approval_mode,
        "approval_token": apv.approval_token,
        "content_hash": apv.content_hash,
    }


@router.post("/approvals/{approval_id}/decision")
def decide_approval(approval_id: uuid.UUID, payload: ApprovalDecisionReq, db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("approvals:decide"))):
    try:
        apv = GrowthDepartmentService.decide_approval(
            db,
            approval_id=approval_id,
            decision=payload.decision,
            actor=user.email,
            comments=payload.comments,
            scheduled_for=payload.scheduled_for,
        )
        return {"id": str(apv.id), "decision": apv.decision, "approved_by": apv.approved_by, "scheduled_for": apv.scheduled_for.isoformat() if apv.scheduled_for else None}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@router.post("/outreach/execute")
def execute_outreach(payload: ExecuteOutreachReq, db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("approvals:decide"))):
    try:
        return GrowthDepartmentService.execute_approved_action(
            db,
            approval_token=payload.approval_token,
            expected_content_hash=payload.expected_content_hash,
            actor=user.email,
        )
    except PermissionError as pe:
        raise HTTPException(status_code=403, detail=str(pe))


@router.get("/suppression")
def list_suppression(db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("approvals:read"))):
    rows = db.query(GrowthSuppressionEntry).order_by(desc(GrowthSuppressionEntry.created_at)).limit(200).all()
    return {
        "items": [
            {
                "id": str(r.id),
                "contact_display": r.contact_display,
                "contact_key_hash": r.contact_key_hash,
                "channel": r.channel,
                "reason": r.reason,
                "created_by": r.created_by,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


@router.post("/suppression")
def add_suppression(payload: SuppressionReq, db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("approvals:decide"))):
    entry = GrowthDepartmentService.add_suppression(db, payload.contact_value, payload.channel, payload.reason, actor=user.email)
    return {"id": str(entry.id), "contact_key_hash": entry.contact_key_hash, "channel": entry.channel}


@router.get("/policies")
def get_policies(db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("growth:read"))):
    return GrowthDepartmentService.get_policies(db)


@router.put("/policies")
def update_policies(payload: Dict[str, Any], db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("*"))):
    return GrowthDepartmentService.update_policies(db, payload, actor=user.email)


@router.get("/reports/growth")
def growth_report(project_id: Optional[uuid.UUID] = None, db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("reports:read"))):
    return GrowthDepartmentService.get_growth_report(db, project_id=project_id)


@router.get("/audit-events")
def list_audit_events(limit: int = Query(100, ge=1, le=500), db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("audit:read"))):
    rows = db.query(GrowthAuditEvent).order_by(desc(GrowthAuditEvent.timestamp)).limit(limit).all()
    return {
        "items": [
            {
                "id": str(r.id),
                "actor_type": r.actor_type,
                "actor_id": r.actor_id,
                "action": r.action,
                "entity_type": r.entity_type,
                "entity_id": r.entity_id,
                "after_json": r.after_json,
                "trace_id": r.trace_id,
                "timestamp": r.timestamp.isoformat(),
            }
            for r in rows
        ]
    }


# --- GAP 2: Celery Beat Scheduler Monitor & Manual Trigger ---
@router.get("/scheduler/status")
def scheduler_status(db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("scheduler:read"))):
    return get_scheduler_status(db)


@router.post("/scheduler/dispatch-now")
def trigger_scheduler_now(db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("*"))):
    res = dispatch_due_approvals(db=db)
    log_audit(db, actor_type="admin", actor_id=user.email, action="scheduler.manual_dispatch", entity_type="scheduler", entity_id="growth_approvals", after=res)
    db.commit()
    return res


# --- GAP 3: Appendix A Dynamic Prompt Template Renderer & Rollback ---
class PromptPreviewReq(BaseModel):
    agent_code: str
    project_id: Optional[uuid.UUID] = None
    geography: Optional[str] = None
    custom_template: Optional[str] = None


class PromptUpdateReq(BaseModel):
    system_prompt: str


class PromptRollbackReq(BaseModel):
    version: str


@router.post("/prompts/preview")
def preview_prompt(payload: PromptPreviewReq, db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("prompts:read"))):
    try:
        return render_agent_prompt(
            db,
            agent_code=payload.agent_code,
            project_id=payload.project_id,
            geography=payload.geography,
            custom_template=payload.custom_template,
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@router.get("/prompts/{agent_code}/versions")
def list_prompt_versions(agent_code: str, db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("prompts:read"))):
    ag = db.query(GrowthAgent).filter(GrowthAgent.agent_code == agent_code.upper()).first()
    if not ag:
        raise HTTPException(status_code=404, detail="Agent not found")
    rows = db.query(PromptVersion).filter(PromptVersion.agent_id == ag.id).order_by(desc(PromptVersion.created_at)).all()
    return {
        "agent_code": ag.agent_code,
        "appendix_a_variables": list(APPENDIX_A_VARIABLES),
        "versions": [
            {
                "id": str(r.id),
                "version": r.version,
                "system_prompt": r.system_prompt,
                "shared_envelope_version": r.shared_envelope_version,
                "approved_by": r.approved_by,
                "active": r.active,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
    }


@router.post("/prompts/{agent_code}/versions")
def create_prompt_version(agent_code: str, payload: PromptUpdateReq, db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("*"))):
    try:
        pv = create_and_activate_prompt_version(db, agent_code=agent_code, system_prompt=payload.system_prompt, actor=user.email)
        return {"agent_code": agent_code.upper(), "version": pv.version, "active": pv.active}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@router.post("/prompts/{agent_code}/rollback")
def rollback_prompt(agent_code: str, payload: PromptRollbackReq, db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("*"))):
    try:
        pv = rollback_prompt_version(db, agent_code=agent_code, version=payload.version, actor=user.email)
        return {"agent_code": agent_code.upper(), "version": pv.version, "active": pv.active}
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


# --- Approval Edit & Resubmit (Invalidates prior approval) ---
class ApprovalResubmitReq(BaseModel):
    title: Optional[str] = None
    preview_text: str
    recipient_ref: Optional[str] = None
    scheduled_for: Optional[datetime] = None


@router.post("/approvals/{approval_id}/resubmit")
def resubmit_approval(approval_id: uuid.UUID, payload: ApprovalResubmitReq, db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("outreach:draft"))):
    old = db.query(GrowthApproval).filter(GrowthApproval.id == approval_id).first()
    if not old:
        raise HTTPException(status_code=404, detail="Approval not found")
    old.decision = "REVOKED"
    old.comments = f"Invalidated by edit & resubmit by {user.email}"
    new_apv = GrowthDepartmentService.create_approval(
        db,
        entity_type=old.entity_type,
        entity_id=old.entity_id,
        action_type=old.action_type,
        channel=old.channel,
        recipient_ref=payload.recipient_ref or old.recipient_ref,
        title=payload.title or old.title or "Updated Draft",
        preview_text=payload.preview_text,
        requested_by=user.email,
        approval_mode=old.approval_mode if old.approval_mode != "auto" else "manual",
        scheduled_for=payload.scheduled_for,
    )
    return {
        "old_approval_id": str(old.id),
        "old_decision": old.decision,
        "id": str(new_apv.id),
        "decision": new_apv.decision,
        "content_hash": new_apv.content_hash,
    }


# --- Admin Brand & Logo Settings + Live Notifications ---
@router.get("/brand-settings")
def get_brand_settings(db: Session = Depends(get_db)):
    from app.models.growth_department import GrowthPolicyConfig
    row = db.query(GrowthPolicyConfig).filter(GrowthPolicyConfig.policy_key == "brand_settings").first()
    if row:
        return json.loads(row.policy_value_json)
    return {
        "company_name": "MINDMANTHAN SOFTWARE SOLUTIONS",
        "tagline": "AI Business Growth Department",
        "logo_data_url": None,
        "theme": "soft_lavender",
    }


@router.put("/brand-settings")
def update_brand_settings(payload: Dict[str, Any], db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("*"))):
    from app.models.growth_department import GrowthPolicyConfig
    row = db.query(GrowthPolicyConfig).filter(GrowthPolicyConfig.policy_key == "brand_settings").first()
    if row:
        row.policy_value_json = json.dumps(payload)
        row.updated_by = user.email
    else:
        db.add(GrowthPolicyConfig(policy_key="brand_settings", policy_value_json=json.dumps(payload), updated_by=user.email))
    log_audit(db, actor_type="admin", actor_id=user.email, action="brand.updated", entity_type="brand_settings", entity_id="global")
    db.commit()
    return payload


@router.get("/notifications")
def get_notifications(db: Session = Depends(get_db), _: RBACUser = Depends(get_current_user)):
    pending_apv = db.query(GrowthApproval).filter(GrowthApproval.decision == "PENDING_REVIEW").count()
    failed_apv = db.query(GrowthApproval).filter(GrowthApproval.decision == "FAILED").count()
    hot_leads = db.query(BusinessLead).filter(BusinessLead.qualification_score >= 80, BusinessLead.sales_qualified_hot == False).count()
    items = []
    if pending_apv:
        items.append({"id": "notif-apv", "level": "warning", "title": f"{pending_apv} item(s) awaiting human approval", "tab": "approvals"})
    if failed_apv:
        items.append({"id": "notif-fail", "level": "error", "title": f"{failed_apv} scheduled execution(s) failed", "tab": "scheduler"})
    if hot_leads:
        items.append({"id": "notif-hot", "level": "info", "title": f"{hot_leads} AI Hot Candidate(s) ready for BDE review", "tab": "scoring"})
    return {"items": items, "count": len(items)}


# --- 6-Agent AI Client Finder Crew (/client skill integration) ---
class ClientCrewRunReq(BaseModel):
    limit: int = Field(default=7, ge=1, le=20)
    city: Optional[str] = None
    category: Optional[str] = None
    run_live_audit: bool = True


class ClientCrewBookReq(BaseModel):
    lead_id: uuid.UUID


class ClientCrewStatusReq(BaseModel):
    lead_id: uuid.UUID
    status_action: str  # sent | replied | booked | no


@router.get("/client-crew/profile")
def get_client_crew_profile(db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("growth:read"))):
    from app.services.client_crew_service import ClientCrewService
    return ClientCrewService.get_profile(db)


@router.put("/client-crew/profile")
def update_client_crew_profile(payload: Dict[str, Any], db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("*"))):
    from app.services.client_crew_service import ClientCrewService
    return ClientCrewService.update_profile(db, payload, actor=user.email)


@router.post("/client-crew/run")
def run_client_crew(payload: ClientCrewRunReq, db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("outreach:draft"))):
    from app.services.client_crew_service import ClientCrewService
    return ClientCrewService.run_crew(
        db,
        limit=payload.limit,
        city=payload.city,
        category=payload.category,
        run_live_audit=payload.run_live_audit,
        actor=user.email,
    )


@router.post("/client-crew/book")
def book_client_crew_lead(payload: ClientCrewBookReq, db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("leads:sales_qualify"))):
    from app.services.client_crew_service import ClientCrewService
    try:
        return ClientCrewService.draft_booking_reply(db, payload.lead_id, actor=user.email)
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.post("/client-crew/mark-status")
def mark_client_crew_status(payload: ClientCrewStatusReq, db: Session = Depends(get_db), user: RBACUser = Depends(require_permission("leads:update"))):
    from app.services.client_crew_service import ClientCrewService
    try:
        return ClientCrewService.mark_lead_status(db, payload.lead_id, payload.status_action, actor=user.email)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@router.get("/client-crew/report")
def get_client_crew_report(db: Session = Depends(get_db), _: RBACUser = Depends(require_permission("reports:read"))):
    from app.services.client_crew_service import ClientCrewService
    return ClientCrewService.get_tracker_report(db)
