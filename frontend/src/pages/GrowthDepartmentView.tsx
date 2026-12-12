import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import {
  Sparkles,
  Briefcase,
  Bot,
  ShieldCheck,
  Target,
  Activity,
  CheckCircle2,
  XCircle,
  Clock,
  Play,
  Sliders,
  Ban,
  FileText,
  Award,
  AlertTriangle,
  Calendar,
  Send,
  Users,
  RefreshCw,
  Edit3,
  Eye,
  RotateCcw,
  Upload,
  Zap,
} from 'lucide-react';
import { ClientCrewTab } from '../components/ClientCrewTab';

type TabId = 'overview' | 'projects' | 'agents' | 'client_crew' | 'approvals' | 'scheduler' | 'scoring' | 'governance' | 'users';

const GrowthDepartmentView: React.FC = () => {
  const qc = useQueryClient();
  const { user, hasPermission } = useAuth();
  const isAdmin = hasPermission('*');

  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Agent & Appendix A Prompt Renderer state
  const [selectedAgent, setSelectedAgent] = useState('AG-01');
  const [taskObjective, setTaskObjective] = useState('Create weekly MindManthan growth priority brief across active projects.');
  const [taskOutput, setTaskOutput] = useState<any>(null);
  const [promptPreview, setPromptPreview] = useState<any>(null);

  // Approval Center state
  const [apvFilter, setApvFilter] = useState<string>('ALL');
  const [apvEntityType, setApvEntityType] = useState('social_post');
  const [apvChannel, setApvChannel] = useState('linkedin');
  const [apvRecipient, setApvRecipient] = useState('MindManthan Official Page');
  const [apvTitle, setApvTitle] = useState('HRMS Attendance Automation Launch Post');
  const [apvPreview, setApvPreview] = useState('Streamline multi-location attendance & payroll with MindManthan HRMS.');
  const [apvSchedule, setApvSchedule] = useState('');
  const [editingApproval, setEditingApproval] = useState<any>(null);
  const [editBody, setEditBody] = useState('');

  // Lead scoring state
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [evUrl, setEvUrl] = useState('https://example.com/hrms-rfp');
  const [evSummary, setEvSummary] = useState('Public RFP requesting HRMS attendance & payroll demo.');
  const [scoreResult, setScoreResult] = useState<any>(null);

  // Suppression state
  const [supContact, setSupContact] = useState('');
  const [supChannel, setSupChannel] = useState('all');
  const supReason = 'Prospect opt-out';

  // User Management state
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPass, setNewUserPass] = useState('MindManthan@2026');
  const [newUserRole, setNewUserRole] = useState('Reviewer');

  const notify = (type: 'ok' | 'err', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4500);
  };

  const { data: projectsData } = useQuery({
    queryKey: ['growth-projects'],
    queryFn: async () => (await api.get('/growth/projects')).data,
  });

  const { data: agentsData } = useQuery({
    queryKey: ['growth-agents'],
    queryFn: async () => (await api.get('/growth/agents')).data,
  });

  const { data: tasksData } = useQuery({
    queryKey: ['growth-agent-tasks'],
    queryFn: async () => (await api.get('/growth/agent-tasks')).data,
  });

  const { data: promptVersionsData } = useQuery({
    queryKey: ['growth-prompt-versions', selectedAgent],
    queryFn: async () => (await api.get(`/growth/prompts/${selectedAgent}/versions`)).data,
    enabled: hasPermission('prompts:read'),
  });

  const { data: reportData } = useQuery({
    queryKey: ['growth-report', selectedProjectId],
    queryFn: async () =>
      (await api.get('/growth/reports/growth', { params: selectedProjectId ? { project_id: selectedProjectId } : {} })).data,
  });

  const { data: policiesData } = useQuery({
    queryKey: ['growth-policies'],
    queryFn: async () => (await api.get('/growth/policies')).data,
  });

  const { data: approvalsData } = useQuery({
    queryKey: ['growth-approvals'],
    queryFn: async () => (await api.get('/growth/approvals')).data,
    enabled: hasPermission('approvals:read'),
  });

  const { data: schedulerData } = useQuery({
    queryKey: ['growth-scheduler-status'],
    queryFn: async () => (await api.get('/growth/scheduler/status')).data,
    enabled: hasPermission('scheduler:read'),
  });

  const { data: leadsData } = useQuery({
    queryKey: ['growth-leads-sample'],
    queryFn: async () => (await api.get('/leads', { params: { page: 1, page_size: 25 } })).data,
  });

  const { data: suppressionData } = useQuery({
    queryKey: ['growth-suppression'],
    queryFn: async () => (await api.get('/growth/suppression')).data,
    enabled: hasPermission('approvals:read'),
  });

  const { data: auditData } = useQuery({
    queryKey: ['growth-audit'],
    queryFn: async () => (await api.get('/growth/audit-events')).data,
    enabled: hasPermission('audit:read'),
  });

  const { data: usersData } = useQuery({
    queryKey: ['rbac-users'],
    queryFn: async () => (await api.get('/auth/users')).data,
    enabled: isAdmin,
  });

  const { data: rolesData } = useQuery({
    queryKey: ['rbac-roles'],
    queryFn: async () => (await api.get('/auth/roles')).data,
  });

  const runAgentMut = useMutation({
    mutationFn: async () =>
      (
        await api.post('/growth/agent-tasks', {
          agent_code: selectedAgent,
          objective: taskObjective,
          project_id: selectedProjectId || null,
        })
      ).data,
    onSuccess: (data) => {
      setTaskOutput(data);
      qc.invalidateQueries({ queryKey: ['growth-agent-tasks'] });
      qc.invalidateQueries({ queryKey: ['growth-agents'] });
      qc.invalidateQueries({ queryKey: ['growth-audit'] });
      notify('ok', `Agent ${data.agent_id} task completed!`);
    },
    onError: (e: any) => notify('err', e?.response?.data?.detail || 'Agent execution failed'),
  });

  const previewPromptMut = useMutation({
    mutationFn: async () =>
      (
        await api.post('/growth/prompts/preview', {
          agent_code: selectedAgent,
          project_id: selectedProjectId || null,
        })
      ).data,
    onSuccess: (data) => {
      setPromptPreview(data);
      notify('ok', `Rendered Appendix A prompt for ${data.agent_code} (${data.prompt_version})`);
    },
    onError: (e: any) => notify('err', e?.response?.data?.detail || 'Prompt render failed'),
  });

  const rollbackPromptMut = useMutation({
    mutationFn: async (version: string) =>
      (await api.post(`/growth/prompts/${selectedAgent}/rollback`, { version })).data,
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['growth-prompt-versions', selectedAgent] });
      qc.invalidateQueries({ queryKey: ['growth-agents'] });
      notify('ok', `Rolled back ${d.agent_code} to ${d.version}`);
    },
  });

  const updatePolicyMut = useMutation({
    mutationFn: async (patch: Record<string, any>) => (await api.put('/growth/policies', patch)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['growth-policies'] });
      qc.invalidateQueries({ queryKey: ['growth-audit'] });
      notify('ok', 'Approval policy updated.');
    },
    onError: (e: any) => notify('err', e?.response?.data?.detail || 'Only Admin can change policies'),
  });

  const createApprovalMut = useMutation({
    mutationFn: async () => {
      const actionMap: Record<string, string> = {
        outreach_draft: 'email_send',
        social_post: 'social_publish',
        video_asset: 'video_generate',
        campaign: 'campaign_activate',
      };
      return (
        await api.post('/growth/approvals', {
          entity_type: apvEntityType,
          entity_id: `ent_${Date.now()}`,
          action_type: actionMap[apvEntityType] || 'email_send',
          channel: apvChannel,
          recipient_ref: apvRecipient,
          title: apvTitle,
          preview_text: apvPreview,
          requested_by: apvEntityType === 'video_asset' ? 'AG-12' : apvEntityType === 'social_post' ? 'AG-07' : 'AG-14',
          scheduled_for: apvSchedule ? new Date(apvSchedule).toISOString() : null,
        })
      ).data;
    },
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['growth-approvals'] });
      qc.invalidateQueries({ queryKey: ['growth-report'] });
      qc.invalidateQueries({ queryKey: ['growth-scheduler-status'] });
      notify('ok', `Queued (${d.approval_mode} mode) — Status: ${d.decision}`);
    },
    onError: (e: any) => notify('err', e?.response?.data?.detail || 'Not authorized'),
  });

  const decideMut = useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: string }) =>
      (await api.post(`/growth/approvals/${id}/decision`, { decision })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['growth-approvals'] });
      qc.invalidateQueries({ queryKey: ['growth-report'] });
      qc.invalidateQueries({ queryKey: ['growth-scheduler-status'] });
      qc.invalidateQueries({ queryKey: ['growth-audit'] });
      notify('ok', 'Approval decision recorded.');
    },
    onError: (e: any) => notify('err', e?.response?.data?.detail || 'Permission denied'),
  });

  const resubmitMut = useMutation({
    mutationFn: async () =>
      (
        await api.post(`/growth/approvals/${editingApproval.id}/resubmit`, {
          preview_text: editBody,
        })
      ).data,
    onSuccess: () => {
      setEditingApproval(null);
      qc.invalidateQueries({ queryKey: ['growth-approvals'] });
      notify('ok', 'Old approval revoked & updated draft resubmitted for review.');
    },
  });

  const executeMut = useMutation({
    mutationFn: async ({ token, hash }: { token: string; hash: string }) =>
      (await api.post('/growth/outreach/execute', { approval_token: token, expected_content_hash: hash })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['growth-approvals'] });
      qc.invalidateQueries({ queryKey: ['growth-report'] });
      qc.invalidateQueries({ queryKey: ['growth-scheduler-status'] });
      notify('ok', 'Executed with verified content hash & token!');
    },
    onError: (e: any) => notify('err', e?.response?.data?.detail || 'Execution blocked'),
  });

  const dispatchNowMut = useMutation({
    mutationFn: async () => (await api.post('/growth/scheduler/dispatch-now')).data,
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['growth-scheduler-status'] });
      qc.invalidateQueries({ queryKey: ['growth-approvals'] });
      notify('ok', `Dispatcher ran: ${d.executed_count} executed, ${d.failed_count} failed.`);
    },
    onError: (e: any) => notify('err', e?.response?.data?.detail || 'Admin permission required'),
  });

  const addEvidenceAndScoreMut = useMutation({
    mutationFn: async () => {
      if (!selectedLeadId) throw new Error('Select a lead first');
      await api.post(`/growth/leads/${selectedLeadId}/evidence`, {
        source_url: evUrl,
        evidence_summary: evSummary,
        confidence: 0.9,
        project_id: selectedProjectId || null,
      });
      return (
        await api.post(`/growth/leads/${selectedLeadId}/rescore`, {
          project_id: selectedProjectId || null,
        })
      ).data;
    },
    onSuccess: (data) => {
      setScoreResult(data);
      qc.invalidateQueries({ queryKey: ['growth-report'] });
      qc.invalidateQueries({ queryKey: ['growth-leads-sample'] });
      notify('ok', `Scored ${data.score_total}/100 (${data.disposition})`);
    },
    onError: (e: any) => notify('err', e?.response?.data?.detail || e?.message || 'Scoring failed'),
  });

  const salesQualifyMut = useMutation({
    mutationFn: async (leadId: string) => (await api.post(`/growth/leads/${leadId}/sales-qualify`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['growth-report'] });
      qc.invalidateQueries({ queryKey: ['growth-leads-sample'] });
      notify('ok', 'Lead confirmed as Sales-Qualified Hot!');
    },
    onError: (e: any) => notify('err', e?.response?.data?.detail || 'Permission denied'),
  });

  const addSuppressionMut = useMutation({
    mutationFn: async () =>
      (await api.post('/growth/suppression', { contact_value: supContact, channel: supChannel, reason: supReason })).data,
    onSuccess: () => {
      setSupContact('');
      qc.invalidateQueries({ queryKey: ['growth-suppression'] });
      notify('ok', 'Contact added to suppression hash list.');
    },
  });

  const createUserMut = useMutation({
    mutationFn: async () =>
      (
        await api.post('/auth/users', {
          name: newUserName,
          email: newUserEmail,
          password: newUserPass,
          role_name: newUserRole,
        })
      ).data,
    onSuccess: () => {
      setNewUserName('');
      setNewUserEmail('');
      qc.invalidateQueries({ queryKey: ['rbac-users'] });
      notify('ok', 'RBAC user created.');
    },
    onError: (e: any) => notify('err', e?.response?.data?.detail || 'User creation failed'),
  });

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      await api.put('/growth/brand-settings', {
        company_name: 'MINDMANTHAN SOFTWARE SOLUTIONS',
        tagline: 'AI Business Growth Department',
        logo_data_url: reader.result,
        theme: 'soft_lavender',
      });
      qc.invalidateQueries({ queryKey: ['brand-settings'] });
      notify('ok', 'Official MindManthan logo updated!');
    };
    reader.readAsDataURL(file);
  };

  const projects = projectsData?.items || [];
  const agents = agentsData?.items || [];
  const tasks = tasksData?.items || [];
  const summary = reportData?.summary || {};
  const bdeRows = reportData?.daily_bde_report || [];
  const policies = policiesData || {};
  const approvals = approvalsData?.items || [];
  const leadsList = leadsData?.items || [];

  const filteredApprovals = approvals.filter((a: any) => {
    if (apvFilter === 'ALL') return true;
    if (apvFilter === 'SCHEDULED') return Boolean(a.scheduled_for) && a.decision === 'APPROVED';
    return a.decision === apvFilter;
  });

  const tabs: { id: TabId; label: string; icon: any; show?: boolean }[] = [
    { id: 'overview', label: 'Growth Overview & BDE', icon: Activity, show: true },
    { id: 'projects', label: 'Projects (6 Active)', icon: Briefcase, show: hasPermission('projects:read') },
    { id: 'agents', label: '15-Agent Control Room', icon: Bot, show: hasPermission('agents:read') },
    { id: 'client_crew', label: 'Client Finder Crew', icon: Zap, show: hasPermission('outreach:draft') || isAdmin },
    { id: 'approvals', label: 'Approval Center', icon: ShieldCheck, show: hasPermission('approvals:read') },
    { id: 'scheduler', label: 'Scheduler Monitor', icon: RefreshCw, show: hasPermission('scheduler:read') },
    { id: 'scoring', label: 'Lead Scoring & G1–G6', icon: Target, show: hasPermission('leads:read') },
    { id: 'governance', label: 'Suppression & Audit', icon: Ban, show: hasPermission('audit:read') || hasPermission('approvals:read') },
    { id: 'users', label: 'RBAC & Brand', icon: Users, show: isAdmin },
  ];

  return (
    <div className="space-y-6">
      {/* MindManthan Soft Lavender Brand Header */}
      <div className="mm-card p-6 bg-gradient-to-r from-[#FFFFFF] via-[#F7F5FF] to-[#F0EDFF]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F0EDFF] border border-[#E8E4F3] text-[#7057D9] text-[11px] font-bold uppercase tracking-wider mb-2">
              <Sparkles className="w-3.5 h-3.5" /> MindManthan Software Solutions
            </div>
            <h1 className="text-2xl font-extrabold text-[#171525] tracking-tight">
              AI Business Growth Department
            </h1>
            <p className="text-xs text-[#77738C] mt-1">
              Role: <strong className="text-[#7057D9]">{user?.role}</strong> &bull; 6 Active Projects (HireMind Job Portal excluded) &bull; 15 Agents (AG-01–AG-15) &bull; Celery Beat UTC Scheduler
            </p>
          </div>
          <div className="flex items-center gap-3 w-full lg:w-auto min-w-0">
            <select
              aria-label="Filter by MindManthan Project"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="w-full lg:w-auto max-w-full min-w-0 px-3.5 py-2 bg-white border border-[#E8E4F3] rounded-xl text-xs font-semibold text-[#171525] focus:outline-none focus:border-[#7057D9]"
            >
              <option value="">All MindManthan Projects (6)</option>
              {projects.map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-[#E8E4F3]">
          {tabs
            .filter((t) => t.show !== false)
            .map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                    active
                      ? 'mm-btn-primary shadow-sm'
                      : 'bg-white text-[#77738C] hover:text-[#171525] border border-[#E8E4F3] hover:border-[#7057D9]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
        </div>
      </div>

      {toast && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-bold border ${
            toast.type === 'ok'
              ? 'bg-[#16865C]/10 border-[#16865C]/30 text-[#16865C]'
              : 'bg-[#D84F5B]/10 border-[#D84F5B]/30 text-[#D84F5B]'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* TAB 1: OVERVIEW & DAILY BDE REPORT */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Total Leads', val: summary.total_leads ?? 0, sub: 'In selected scope', color: 'text-[#171525]' },
              { label: 'AI Hot Candidates', val: summary.ai_hot_candidates ?? 0, sub: 'Score >= 80 + G1–G6 pass', color: 'text-[#D69A32]' },
              { label: 'Sales-Qualified Hot', val: summary.sales_qualified_hot ?? 0, sub: 'Human confirmed only', color: 'text-[#16865C]' },
              { label: 'Pending Approvals', val: summary.outreach_approvals_pending ?? 0, sub: 'Outreach / Social / Video', color: 'text-[#7057D9]' },
            ].map((k) => (
              <div key={k.label} className="mm-card p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#77738C]">{k.label}</div>
                <div className={`text-2xl font-extrabold mt-1 ${k.color}`}>{k.val}</div>
                <div className="text-[11px] text-[#77738C] mt-1">{k.sub}</div>
              </div>
            ))}
          </div>

          <div className="mm-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8E4F3] flex items-center justify-between bg-[#F7F5FF]">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#7057D9]" />
                <h2 className="text-sm font-bold text-[#171525]">Daily BDE Report Format (PDF Section 10.1)</h2>
              </div>
              <span className="text-[11px] text-[#77738C]">
                Agent Runs: <strong className="text-[#171525]">{summary.agent_runs ?? 0}</strong> &bull; AI Spend: <strong className="text-[#16865C]">${summary.ai_spend_usd ?? 0}</strong>
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F0EDFF] text-[#77738C] uppercase text-[10px]">
                  <tr>
                    <th className="px-5 py-3">Metric</th>
                    <th className="px-5 py-3">Count</th>
                    <th className="px-5 py-3">Definition</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E4F3] text-[#171525]">
                  {bdeRows.map((r: any) => (
                    <tr key={r.metric} className="hover:bg-[#F7F5FF]">
                      <td className="px-5 py-3 font-semibold">{r.metric}</td>
                      <td className="px-5 py-3 font-bold text-[#7057D9]">{r.value}</td>
                      <td className="px-5 py-3 text-[#77738C]">{r.definition}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PROJECT PORTFOLIO */}
      {activeTab === 'projects' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((p: any) => (
            <div key={p.id} className="mm-card p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-1 rounded-lg bg-[#F0EDFF] border border-[#E8E4F3] text-[#7057D9] text-[10px] font-bold">
                    {p.code}
                  </span>
                  <span className="text-[11px] text-[#16865C] font-semibold">{p.lead_count} Leads</span>
                </div>
                <h3 className="text-base font-bold text-[#171525] mt-3">{p.name}</h3>
                <p className="text-xs text-[#77738C] mt-1">{p.description}</p>
                <div className="mt-3">
                  <div className="text-[10px] font-bold uppercase text-[#77738C] mb-1">Buying Signals</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(p.buying_signals || []).map((s: string) => (
                      <span key={s} className="px-2 py-0.5 rounded bg-[#F7F5FF] border border-[#E8E4F3] text-[#171525] text-[10px]">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              {hasPermission('agents:run') && (
                <button
                  onClick={() => {
                    setSelectedProjectId(p.id);
                    setSelectedAgent('AG-01');
                    setTaskObjective(`Create project-scoped lead discovery & outreach plan for ${p.name}`);
                    setActiveTab('agents');
                  }}
                  className="w-full py-2 rounded-xl bg-[#F0EDFF] hover:bg-[#7057D9] hover:text-white border border-[#E8E4F3] text-[#7057D9] text-xs font-bold transition"
                >
                  Orchestrate with AG-01
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: 15-AGENT CONTROL ROOM & APPENDIX A PROMPT RENDERER */}
      {activeTab === 'agents' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-3">
            {agents.map((a: any) => (
              <div
                key={a.id}
                onClick={() => setSelectedAgent(a.agent_code)}
                className={`cursor-pointer rounded-2xl border p-4 transition ${
                  selectedAgent === a.agent_code
                    ? 'bg-[#F0EDFF] border-[#7057D9] shadow-sm'
                    : 'bg-white border-[#E8E4F3] hover:border-[#7057D9]/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded bg-[#7057D9] text-white text-[10px] font-bold">
                    {a.agent_code} &bull; {a.prompt_version}
                  </span>
                  <span className="text-[10px] text-[#77738C]">{a.runs_count} runs</span>
                </div>
                <h3 className="text-sm font-bold text-[#171525] mt-2">{a.name}</h3>
                <p className="text-[11px] text-[#77738C] mt-1 line-clamp-2">{a.primary_responsibility}</p>
                <div className="text-[10px] text-[#D69A32] font-semibold mt-2">Boundary: {a.permission_boundary}</div>
                <div className="flex flex-wrap gap-1 mt-2">
                  {(a.tool_allowlist || []).map((t: string) => (
                    <span key={t} className="px-1.5 py-0.5 rounded bg-[#F7F5FF] border border-[#E8E4F3] text-[#5275D9] text-[9px] font-mono font-bold">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-4">
            <div className="mm-card p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Play className="w-4 h-4 text-[#7057D9]" />
                <h3 className="text-sm font-bold text-[#171525]">Execute &amp; Preview Appendix A Prompt</h3>
              </div>
              <select
                aria-label="Select Agent"
                value={selectedAgent}
                onChange={(e) => setSelectedAgent(e.target.value)}
                className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs font-semibold text-[#171525]"
              >
                {agents.map((a: any) => (
                  <option key={a.agent_code} value={a.agent_code}>
                    {a.agent_code} — {a.name}
                  </option>
                ))}
              </select>
              <textarea
                rows={3}
                value={taskObjective}
                onChange={(e) => setTaskObjective(e.target.value)}
                className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
              />
              <div className="flex gap-2">
                {hasPermission('agents:run') && (
                  <button
                    onClick={() => runAgentMut.mutate()}
                    disabled={runAgentMut.isPending}
                    className="flex-1 py-2.5 mm-btn-primary text-xs disabled:opacity-50"
                  >
                    {runAgentMut.isPending ? 'Running...' : `Run ${selectedAgent} Task`}
                  </button>
                )}
                {hasPermission('prompts:read') && (
                  <button
                    onClick={() => previewPromptMut.mutate()}
                    className="px-3 py-2.5 rounded-xl bg-[#F0EDFF] border border-[#E8E4F3] text-[#7057D9] text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" /> Preview Prompt
                  </button>
                )}
              </div>

              {taskOutput && (
                <div className="bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl p-3 text-[11px] text-[#171525] space-y-1.5">
                  <div className="font-bold text-[#16865C]">Structured Output ({taskOutput.agent_id})</div>
                  <div>{taskOutput.summary}</div>
                  <div className="text-[10px] text-[#77738C]">Tools: {(taskOutput.tool_allowlist || []).join(', ')}</div>
                </div>
              )}

              {promptPreview && (
                <div className="bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl p-3 text-[10px] space-y-1.5">
                  <div className="font-bold text-[#7057D9]">Appendix A Rendered Prompt ({promptPreview.prompt_version})</div>
                  <pre className="whitespace-pre-wrap font-mono text-[10px] text-[#171525] max-h-40 overflow-y-auto">
                    {promptPreview.rendered_prompt}
                  </pre>
                </div>
              )}
            </div>

            {promptVersionsData?.versions && (
              <div className="mm-card p-4 space-y-2">
                <div className="text-xs font-bold text-[#171525]">Prompt Version History ({selectedAgent})</div>
                {promptVersionsData.versions.map((v: any) => (
                  <div key={v.id} className="p-2 rounded-xl bg-[#F7F5FF] border border-[#E8E4F3] flex items-center justify-between text-[11px]">
                    <div>
                      <span className="font-bold text-[#7057D9]">{v.version}</span>
                      {v.active && <span className="ml-2 text-[10px] font-bold text-[#16865C]">ACTIVE</span>}
                    </div>
                    {!v.active && isAdmin && (
                      <button
                        onClick={() => rollbackPromptMut.mutate(v.version)}
                        className="px-2 py-1 rounded bg-white border border-[#E8E4F3] text-[10px] font-bold text-[#171525] inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> Rollback
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="mm-card p-4 space-y-2">
              <div className="text-xs font-bold text-[#171525]">Recent Agent Tasks</div>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {tasks.slice(0, 8).map((t: any) => (
                  <div key={t.id} className="p-2.5 rounded-xl bg-[#F7F5FF] border border-[#E8E4F3] text-[11px]">
                    <div className="flex justify-between font-bold text-[#7057D9]">
                      <span>{t.agent_code}</span>
                      <span className="text-[#16865C]">{t.status}</span>
                    </div>
                    <div className="text-[#171525] mt-1 line-clamp-2">{t.objective}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: APPROVAL CENTER */}
      {activeTab === 'approvals' && (
        <div className="space-y-6">
          <div className="mm-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <Sliders className="w-4 h-4 text-[#7057D9]" />
              <h2 className="text-sm font-bold text-[#171525]">
                Approval Policy (General = Auto | Outreach, Social Posts, Video Generation = Schedule or Manual)
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {[
                { key: 'general_approval_mode', label: 'General System Approvals' },
                { key: 'outreach_approval_mode', label: 'Outreach (Email / WhatsApp)' },
                { key: 'social_post_approval_mode', label: 'Social Media Posts' },
                { key: 'video_generation_approval_mode', label: 'Video Generation' },
              ].map((item) => (
                <div key={item.key} className="bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl p-3">
                  <label className="block text-[11px] font-bold text-[#77738C] mb-2">{item.label}</label>
                  <select
                    disabled={!isAdmin}
                    value={policies[item.key] || 'manual'}
                    onChange={(e) => updatePolicyMut.mutate({ [item.key]: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-[#E8E4F3] rounded-lg text-xs text-[#171525] disabled:opacity-60"
                  >
                    <option value="auto">Automatic (Auto-Approve)</option>
                    <option value="scheduled">Scheduled Approval</option>
                    <option value="manual">Manual Approval</option>
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {hasPermission('outreach:draft') && (
              <div className="mm-card p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#171525]">
                  <Calendar className="w-4 h-4 text-[#7057D9]" /> Queue Outreach / Social / Video
                </div>
                <select
                  value={apvEntityType}
                  onChange={(e) => setApvEntityType(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
                >
                  <option value="outreach_draft">Outreach Draft</option>
                  <option value="social_post">Social Media Post</option>
                  <option value="video_asset">Video Generation</option>
                  <option value="campaign">General System Action</option>
                </select>
                <input
                  value={apvChannel}
                  onChange={(e) => setApvChannel(e.target.value)}
                  placeholder="Channel"
                  className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
                />
                <input
                  value={apvRecipient}
                  onChange={(e) => setApvRecipient(e.target.value)}
                  placeholder="Recipient"
                  className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
                />
                <input
                  value={apvTitle}
                  onChange={(e) => setApvTitle(e.target.value)}
                  placeholder="Title"
                  className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
                />
                <textarea
                  rows={3}
                  value={apvPreview}
                  onChange={(e) => setApvPreview(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
                />
                <div>
                  <label className="block text-[10px] text-[#77738C] mb-1">Optional Schedule Date/Time (UTC)</label>
                  <input
                    type="datetime-local"
                    value={apvSchedule}
                    onChange={(e) => setApvSchedule(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
                  />
                </div>
                <button
                  onClick={() => createApprovalMut.mutate()}
                  disabled={createApprovalMut.isPending}
                  className="w-full py-2.5 mm-btn-primary text-xs"
                >
                  Submit to Approval Queue
                </button>
              </div>
            )}

            <div className={`${hasPermission('outreach:draft') ? 'lg:col-span-2' : 'lg:col-span-3'} mm-card overflow-hidden`}>
              <div className="px-5 py-4 border-b border-[#E8E4F3] flex flex-wrap items-center justify-between gap-2 bg-[#F7F5FF]">
                <div className="text-sm font-bold text-[#171525]">
                  Approval Queue ({filteredApprovals.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {['ALL', 'PENDING_REVIEW', 'APPROVED', 'SCHEDULED', 'EXECUTED', 'REJECTED', 'REVOKED', 'FAILED', 'EXPIRED'].map((st) => (
                    <button
                      key={st}
                      onClick={() => setApvFilter(st)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold ${
                        apvFilter === st ? 'bg-[#7057D9] text-white' : 'bg-white border border-[#E8E4F3] text-[#77738C]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
              <div className="divide-y divide-[#E8E4F3] max-h-[520px] overflow-y-auto">
                {filteredApprovals.map((a: any) => (
                  <div key={a.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#F0EDFF] text-[#7057D9] text-[10px] font-bold">
                          {a.entity_type} &bull; {a.channel}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#F7F5FF] border border-[#E8E4F3] text-[#77738C] text-[10px]">
                          mode: {a.approval_mode}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            a.decision === 'APPROVED' || a.decision === 'EXECUTED'
                              ? 'bg-[#16865C]/15 text-[#16865C]'
                              : a.decision === 'PENDING_REVIEW'
                              ? 'bg-[#D69A32]/15 text-[#D69A32]'
                              : 'bg-[#D84F5B]/15 text-[#D84F5B]'
                          }`}
                        >
                          {a.decision}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-[#171525]">{a.title}</div>
                      <div className="text-[11px] text-[#77738C] line-clamp-2">{a.preview_text}</div>
                      <div className="text-[10px] font-mono text-[#77738C]">
                        Hash: {a.content_hash?.slice(0, 16)}... {a.scheduled_for ? `• Scheduled: ${a.scheduled_for}` : ''}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      {hasPermission('approvals:decide') && a.decision === 'PENDING_REVIEW' && (
                        <>
                          <button
                            onClick={() => decideMut.mutate({ id: a.id, decision: 'APPROVED' })}
                            className="px-2.5 py-1.5 rounded-lg bg-[#16865C] text-white text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Approve
                          </button>
                          <button
                            onClick={() => decideMut.mutate({ id: a.id, decision: 'REJECTED' })}
                            className="px-2.5 py-1.5 rounded-lg bg-[#D84F5B] text-white text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3 h-3" /> Reject
                          </button>
                        </>
                      )}
                      {hasPermission('approvals:decide') && a.decision === 'APPROVED' && (
                        <>
                          <button
                            onClick={() => executeMut.mutate({ token: a.approval_token, hash: a.content_hash })}
                            className="px-2.5 py-1.5 rounded-lg bg-[#7057D9] text-white text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <Send className="w-3 h-3" /> Execute Now
                          </button>
                          <button
                            onClick={() => decideMut.mutate({ id: a.id, decision: 'REVOKED' })}
                            className="px-2.5 py-1.5 rounded-lg bg-[#F0EDFF] text-[#171525] border border-[#E8E4F3] text-[11px] font-bold"
                          >
                            Revoke
                          </button>
                        </>
                      )}
                      {hasPermission('outreach:draft') && a.decision !== 'EXECUTED' && (
                        <button
                          onClick={() => {
                            setEditingApproval(a);
                            setEditBody(a.preview_text || '');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E8E4F3] text-[#77738C] text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {filteredApprovals.length === 0 && (
                  <div className="p-8 text-center text-xs text-[#77738C]">No items match this filter.</div>
                )}
              </div>
            </div>
          </div>

          {editingApproval && (
            <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
              <div className="bg-white border border-[#E8E4F3] rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl">
                <div className="text-sm font-bold text-[#171525]">
                  Edit &amp; Resubmit (Revokes Prior Approval)
                </div>
                <textarea
                  rows={4}
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setEditingApproval(null)}
                    className="px-4 py-2 rounded-xl border border-[#E8E4F3] text-xs font-bold text-[#77738C]"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => resubmitMut.mutate()}
                    className="px-4 py-2 mm-btn-primary text-xs"
                  >
                    Revoke &amp; Resubmit
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: CELERY BEAT SCHEDULER MONITOR */}
      {activeTab === 'scheduler' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {[
              { label: 'Scheduled Ready', val: schedulerData?.scheduled_ready_count ?? 0, color: 'text-[#7057D9]' },
              { label: 'Pending Review', val: schedulerData?.pending_review_count ?? 0, color: 'text-[#D69A32]' },
              { label: 'Executed', val: schedulerData?.executed_count ?? 0, color: 'text-[#16865C]' },
              { label: 'Failed', val: schedulerData?.failed_count ?? 0, color: 'text-[#D84F5B]' },
              { label: 'Expired', val: schedulerData?.expired_count ?? 0, color: 'text-[#77738C]' },
            ].map((m) => (
              <div key={m.label} className="mm-card p-4">
                <div className="text-[11px] font-bold uppercase text-[#77738C]">{m.label}</div>
                <div className={`text-2xl font-extrabold mt-1 ${m.color}`}>{m.val}</div>
              </div>
            ))}
          </div>

          <div className="mm-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#171525]">Celery Beat UTC Auto-Dispatcher</h2>
                <p className="text-xs text-[#77738C]">
                  Next Due (UTC): <strong>{schedulerData?.next_execution_utc || 'None scheduled'}</strong>
                </p>
              </div>
              {isAdmin && (
                <button
                  onClick={() => dispatchNowMut.mutate()}
                  disabled={dispatchNowMut.isPending}
                  className="px-4 py-2 mm-btn-primary text-xs inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Dispatch Due Jobs Now
                </button>
              )}
            </div>
            <div className="divide-y divide-[#E8E4F3]">
              {(schedulerData?.upcoming_jobs || []).map((j: any) => (
                <div key={j.id} className="py-3 flex justify-between text-xs">
                  <div>
                    <div className="font-bold text-[#171525]">{j.title}</div>
                    <div className="text-[11px] text-[#77738C]">{j.entity_type} &bull; {j.channel}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-[11px] text-[#7057D9]">{j.scheduled_for_utc}</div>
                    <div className="text-[10px] font-bold text-[#16865C]">{j.decision}</div>
                  </div>
                </div>
              ))}
              {(schedulerData?.upcoming_jobs || []).length === 0 && (
                <div className="py-6 text-center text-xs text-[#77738C]">No upcoming scheduled jobs queued.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: DETERMINISTIC SCORING & G1-G6 GATES */}
      {activeTab === 'scoring' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="mm-card p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#171525]">
              <Award className="w-4 h-4 text-[#D69A32]" /> Evidence Provenance &amp; Deterministic Rescore (AG-02)
            </div>
            <select
              aria-label="Select Lead"
              value={selectedLeadId}
              onChange={(e) => setSelectedLeadId(e.target.value)}
              className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
            >
              <option value="">-- Choose a Lead --</option>
              {leadsList.map((l: any) => (
                <option key={l.id} value={l.id}>
                  {l.business_name} ({l.city || 'N/A'}) — {l.qualification_score ?? 0}/100
                </option>
              ))}
            </select>
            <input
              value={evUrl}
              onChange={(e) => setEvUrl(e.target.value)}
              placeholder="Evidence Source URL"
              className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
            />
            <textarea
              rows={2}
              value={evSummary}
              onChange={(e) => setEvSummary(e.target.value)}
              placeholder="Buying signal evidence summary"
              className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
            />
            <div className="flex gap-2">
              {hasPermission('leads:update') && (
                <button
                  onClick={() => addEvidenceAndScoreMut.mutate()}
                  disabled={addEvidenceAndScoreMut.isPending || !selectedLeadId}
                  className="flex-1 py-2.5 mm-btn-primary text-xs disabled:opacity-50"
                >
                  Attach Evidence &amp; Run 100-Pt Rescore
                </button>
              )}
              {selectedLeadId && hasPermission('leads:sales_qualify') && (
                <button
                  onClick={() => salesQualifyMut.mutate(selectedLeadId)}
                  className="px-4 py-2.5 rounded-xl bg-[#16865C] text-white text-xs font-bold"
                >
                  Confirm Sales-Qualified Hot
                </button>
              )}
            </div>
          </div>

          <div className="mm-card p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#171525]">G1–G6 Gates &amp; Score Breakdown</h3>
            {scoreResult ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 rounded-xl bg-[#F7F5FF] border border-[#E8E4F3]">
                  <div>
                    <div className="text-xs text-[#77738C]">Disposition</div>
                    <div className="text-sm font-bold text-[#7057D9]">{scoreResult.disposition}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-[#77738C]">Deterministic Score</div>
                    <div className="text-2xl font-extrabold text-[#171525]">{scoreResult.score_total}/100</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(scoreResult.gates || {}).map(([k, v]: [string, any]) => (
                    <div key={k} className="p-2.5 rounded-xl bg-[#F7F5FF] border border-[#E8E4F3] text-[11px]">
                      <div className="flex items-center justify-between font-bold">
                        <span className="text-[#171525]">{k.split('_')[0]}</span>
                        <span className={v.passed ? 'text-[#16865C]' : 'text-[#D84F5B]'}>
                          {v.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </div>
                      <div className="text-[#77738C] text-[10px] mt-0.5">{v.note}</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-xs text-[#77738C] py-10 text-center">
                Select a lead and click "Attach Evidence &amp; Run 100-Pt Rescore" to inspect G1–G6 gates.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 7: SUPPRESSION & AUDIT LOG */}
      {activeTab === 'governance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="mm-card p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#171525] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#D84F5B]" /> Global &amp; Channel Suppression Registry
            </h3>
            {hasPermission('approvals:decide') && (
              <div className="flex gap-2">
                <input
                  value={supContact}
                  onChange={(e) => setSupContact(e.target.value)}
                  placeholder="Email or phone to suppress..."
                  className="flex-1 px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
                />
                <select
                  value={supChannel}
                  onChange={(e) => setSupChannel(e.target.value)}
                  className="px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
                >
                  <option value="all">All Channels</option>
                  <option value="email">Email</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="social">Social</option>
                </select>
                <button
                  onClick={() => addSuppressionMut.mutate()}
                  disabled={!supContact.trim()}
                  className="px-4 py-2 rounded-xl bg-[#D84F5B] text-white text-xs font-bold disabled:opacity-50"
                >
                  Suppress
                </button>
              </div>
            )}
            <div className="divide-y divide-[#E8E4F3] max-h-64 overflow-y-auto">
              {(suppressionData?.items || []).map((s: any) => (
                <div key={s.id} className="py-2 flex justify-between text-xs">
                  <div>
                    <div className="font-semibold text-[#171525]">{s.contact_display}</div>
                    <div className="text-[10px] font-mono text-[#77738C]">{s.contact_key_hash.slice(0, 20)}...</div>
                  </div>
                  <span className="px-2 py-0.5 h-fit rounded bg-[#D84F5B]/15 text-[#D84F5B] text-[10px] font-bold">
                    {s.channel}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mm-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#171525] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#7057D9]" /> Immutable Audit Events
            </h3>
            <div className="divide-y divide-[#E8E4F3] max-h-80 overflow-y-auto">
              {(auditData?.items || []).map((ev: any) => (
                <div key={ev.id} className="py-2.5 text-[11px]">
                  <div className="flex justify-between font-bold">
                    <span className="text-[#7057D9]">{ev.action}</span>
                    <span className="text-[#77738C]">{ev.actor_id}</span>
                  </div>
                  <div className="text-[#77738C] font-mono text-[10px] mt-0.5">
                    {ev.entity_type}:{ev.entity_id} &bull; {ev.trace_id}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: USER MANAGEMENT (5-ROLE RBAC) & OFFICIAL LOGO UPLOAD */}
      {activeTab === 'users' && isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="mm-card p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#171525]">Create RBAC User</h3>
            <input
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="Full Name"
              className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
            />
            <input
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
              placeholder="Work Email"
              className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
            />
            <input
              type="password"
              value={newUserPass}
              onChange={(e) => setNewUserPass(e.target.value)}
              placeholder="Password"
              className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
            />
            <select
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value)}
              className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
            >
              {(rolesData?.items || []).map((r: any) => (
                <option key={r.name} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>
            <button
              onClick={() => createUserMut.mutate()}
              disabled={!newUserName || !newUserEmail}
              className="w-full py-2.5 mm-btn-primary text-xs disabled:opacity-50"
            >
              Create User
            </button>

            <div className="pt-4 border-t border-[#E8E4F3] space-y-2">
              <div className="text-xs font-bold text-[#171525]">Official MindManthan Logo Upload</div>
              <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#F0EDFF] border border-dashed border-[#7057D9] text-[#7057D9] text-xs font-bold cursor-pointer">
                <Upload className="w-4 h-4" /> Upload Official Logo (PNG/SVG)
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-4">
            <div className="mm-card p-5">
              <h3 className="text-sm font-bold text-[#171525] mb-3">Active Users ({usersData?.items?.length || 0})</h3>
              <div className="divide-y divide-[#E8E4F3]">
                {(usersData?.items || []).map((u: any) => (
                  <div key={u.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-[#171525]">{u.name}</div>
                      <div className="text-[11px] text-[#77738C]">{u.email}</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-[#F0EDFF] text-[#7057D9] font-bold text-[11px]">
                      {u.role}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mm-card p-5">
              <h3 className="text-sm font-bold text-[#171525] mb-3">5-Role RBAC Permission Matrix</h3>
              <div className="space-y-2">
                {(rolesData?.items || []).map((r: any) => (
                  <div key={r.name} className="p-3 rounded-xl bg-[#F7F5FF] border border-[#E8E4F3] text-xs">
                    <div className="font-bold text-[#7057D9]">{r.name}</div>
                    <div className="text-[11px] text-[#77738C] mt-0.5">{r.description}</div>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {r.permissions.map((p: string) => (
                        <span key={p} className="px-1.5 py-0.5 rounded bg-white border border-[#E8E4F3] text-[10px] font-mono text-[#171525]">
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'client_crew' && <ClientCrewTab onNotify={notify} />}
    </div>
  );
};

export default GrowthDepartmentView;
