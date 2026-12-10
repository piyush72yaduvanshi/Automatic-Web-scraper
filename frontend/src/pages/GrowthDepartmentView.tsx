import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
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
} from 'lucide-react';

type TabId = 'overview' | 'projects' | 'agents' | 'approvals' | 'scoring' | 'governance';

const GrowthDepartmentView: React.FC = () => {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Agent runner state
  const [selectedAgent, setSelectedAgent] = useState('AG-01');
  const [taskObjective, setTaskObjective] = useState('Create weekly MindManthan growth priority brief across active projects.');
  const [taskOutput, setTaskOutput] = useState<any>(null);

  // Approval creator state
  const [apvEntityType, setApvEntityType] = useState('social_post');
  const [apvChannel, setApvChannel] = useState('linkedin');
  const [apvRecipient, setApvRecipient] = useState('MindManthan Official Page');
  const [apvTitle, setApvTitle] = useState('HRMS Attendance Automation Launch Post');
  const [apvPreview, setApvPreview] = useState('Streamline multi-location attendance & payroll with MindManthan HRMS.');
  const [apvSchedule, setApvSchedule] = useState('');

  // Lead scoring state
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [evUrl, setEvUrl] = useState('https://example.com/hrms-rfp');
  const [evSummary, setEvSummary] = useState('Public RFP requesting HRMS attendance & payroll demo.');
  const [scoreResult, setScoreResult] = useState<any>(null);

  // Suppression state
  const [supContact, setSupContact] = useState('');
  const [supChannel, setSupChannel] = useState('all');
  const supReason = 'Prospect opt-out';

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
  });

  const { data: leadsData } = useQuery({
    queryKey: ['growth-leads-sample'],
    queryFn: async () => (await api.get('/leads', { params: { page: 1, page_size: 25 } })).data,
  });

  const { data: suppressionData } = useQuery({
    queryKey: ['growth-suppression'],
    queryFn: async () => (await api.get('/growth/suppression')).data,
  });

  const { data: auditData } = useQuery({
    queryKey: ['growth-audit'],
    queryFn: async () => (await api.get('/growth/audit-events')).data,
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

  const updatePolicyMut = useMutation({
    mutationFn: async (patch: Record<string, any>) => (await api.put('/growth/policies', patch)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['growth-policies'] });
      qc.invalidateQueries({ queryKey: ['growth-audit'] });
      notify('ok', 'Approval policy updated.');
    },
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
      notify('ok', `Queued (${d.approval_mode} mode) — Status: ${d.decision}`);
    },
  });

  const decideMut = useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: string }) =>
      (await api.post(`/growth/approvals/${id}/decision`, { decision })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['growth-approvals'] });
      qc.invalidateQueries({ queryKey: ['growth-report'] });
      qc.invalidateQueries({ queryKey: ['growth-audit'] });
      notify('ok', 'Approval decision recorded.');
    },
  });

  const executeMut = useMutation({
    mutationFn: async ({ token, hash }: { token: string; hash: string }) =>
      (await api.post('/growth/outreach/execute', { approval_token: token, expected_content_hash: hash })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['growth-approvals'] });
      qc.invalidateQueries({ queryKey: ['growth-report'] });
      notify('ok', 'Executed with verified content hash & token!');
    },
    onError: (e: any) => notify('err', e?.response?.data?.detail || 'Execution blocked'),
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

  const projects = projectsData?.items || [];
  const agents = agentsData?.items || [];
  const tasks = tasksData?.items || [];
  const summary = reportData?.summary || {};
  const bdeRows = reportData?.daily_bde_report || [];
  const policies = policiesData || {};
  const approvals = approvalsData?.items || [];
  const leadsList = leadsData?.items || [];

  const tabs: { id: TabId; label: string; icon: any }[] = [
    { id: 'overview', label: 'Growth Overview & BDE Report', icon: Activity },
    { id: 'projects', label: 'Project Portfolio (6 Active)', icon: Briefcase },
    { id: 'agents', label: '15-Agent Control Room', icon: Bot },
    { id: 'approvals', label: 'Approval Center (Auto / Schedule / Manual)', icon: ShieldCheck },
    { id: 'scoring', label: 'Lead Scoring & G1–G6 Gates', icon: Target },
    { id: 'governance', label: 'Suppression & Audit Log', icon: Ban },
  ];

  return (
    <div className="space-y-6">
      {/* MindManthan Branded Header (Soft Lavender / Blue-Purple Accents) */}
      <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-[#1A1635] via-[#131B2E] to-[#0E1424] p-6 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 text-[11px] font-bold uppercase tracking-wider mb-2">
              <Sparkles className="w-3.5 h-3.5" /> MindManthan Software Solutions
            </div>
            <h1 className="text-2xl font-extrabold text-white tracking-tight">
              AI Business Growth Department
            </h1>
            <p className="text-xs text-slate-300 mt-1">
              6 Active Product Families (HireMind Job Portal excluded) &bull; 15 Specialist Agents (AG-01–AG-15) &bull; Deterministic 100-Pt Scoring &amp; G1–G6 Gates &bull; Auto + Schedule/Manual Approval Center
            </p>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="px-3.5 py-2 bg-[#0B101D] border border-indigo-500/30 rounded-xl text-xs font-semibold text-white focus:outline-none focus:border-indigo-400"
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
        <div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-slate-800/80">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  active
                    ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-600/25'
                    : 'bg-[#0B101D]/70 text-slate-300 hover:text-white border border-slate-800 hover:border-indigo-500/40'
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
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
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
              { label: 'Total Leads', val: summary.total_leads ?? 0, sub: 'In selected scope', color: 'text-white' },
              { label: 'AI Hot Candidates', val: summary.ai_hot_candidates ?? 0, sub: 'Score >= 80 + G1–G6 pass', color: 'text-amber-300' },
              { label: 'Sales-Qualified Hot', val: summary.sales_qualified_hot ?? 0, sub: 'Human confirmed only', color: 'text-emerald-300' },
              { label: 'Pending Approvals', val: summary.outreach_approvals_pending ?? 0, sub: 'Outreach / Social / Video', color: 'text-purple-300' },
            ].map((k) => (
              <div key={k.label} className="bg-[#0E1424] border border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{k.label}</div>
                <div className={`text-2xl font-extrabold mt-1 ${k.color}`}>{k.val}</div>
                <div className="text-[11px] text-slate-500 mt-1">{k.sub}</div>
              </div>
            ))}
          </div>

          <div className="bg-[#0E1424] border border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-400" />
                <h2 className="text-sm font-bold text-white">Daily BDE Report Format (PDF Section 10.1)</h2>
              </div>
              <span className="text-[11px] text-slate-400">
                Agent Runs: <strong className="text-white">{summary.agent_runs ?? 0}</strong> &bull; AI Spend: <strong className="text-emerald-400">${summary.ai_spend_usd ?? 0}</strong>
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#131B2E] text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="px-5 py-3">Metric</th>
                    <th className="px-5 py-3">Count</th>
                    <th className="px-5 py-3">Definition</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-slate-200">
                  {bdeRows.map((r: any) => (
                    <tr key={r.metric} className="hover:bg-slate-800/30">
                      <td className="px-5 py-3 font-semibold text-white">{r.metric}</td>
                      <td className="px-5 py-3 font-bold text-indigo-300">{r.value}</td>
                      <td className="px-5 py-3 text-slate-400">{r.definition}</td>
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
            <div key={p.id} className="bg-[#0E1424] border border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[10px] font-bold">
                    {p.code}
                  </span>
                  <span className="text-[11px] text-emerald-400 font-semibold">{p.lead_count} Leads</span>
                </div>
                <h3 className="text-base font-bold text-white mt-3">{p.name}</h3>
                <p className="text-xs text-slate-400 mt-1">{p.description}</p>
                <div className="mt-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Buying Signals</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(p.buying_signals || []).map((s: string) => (
                      <span key={s} className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  setSelectedProjectId(p.id);
                  setSelectedAgent('AG-01');
                  setTaskObjective(`Create project-scoped lead discovery & outreach plan for ${p.name}`);
                  setActiveTab('agents');
                }}
                className="w-full py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 text-xs font-bold transition"
              >
                Orchestrate with AG-01
              </button>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: 15-AGENT CONTROL ROOM */}
      {activeTab === 'agents' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-3">
            {agents.map((a: any) => (
              <div
                key={a.id}
                onClick={() => setSelectedAgent(a.agent_code)}
                className={`cursor-pointer rounded-2xl border p-4 transition ${
                  selectedAgent === a.agent_code
                    ? 'bg-[#171B36] border-indigo-500 shadow-lg shadow-indigo-500/10'
                    : 'bg-[#0E1424] border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 text-[10px] font-bold">
                    {a.agent_code} &bull; {a.prompt_version}
                  </span>
                  <span className="text-[10px] text-slate-400">{a.runs_count} runs</span>
                </div>
                <h3 className="text-sm font-bold text-white mt-2">{a.name}</h3>
                <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{a.primary_responsibility}</p>
                <div className="text-[10px] text-amber-300/90 mt-2">Boundary: {a.permission_boundary}</div>
                <div className="flex flex-wrap gap-1 mt-2">
                  {(a.tool_allowlist || []).map((t: string) => (
                    <span key={t} className="px-1.5 py-0.5 rounded bg-slate-800 text-indigo-300 text-[9px] font-mono">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-4">
            <div className="bg-[#0E1424] border border-indigo-500/30 rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Play className="w-4 h-4 text-indigo-400" />
                <h3 className="text-sm font-bold text-white">Execute Bounded Agent Task</h3>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Selected Agent</label>
                <select
                  value={selectedAgent}
                  onChange={(e) => setSelectedAgent(e.target.value)}
                  className="w-full px-3 py-2 bg-[#131B2E] border border-slate-700 rounded-xl text-xs text-white"
                >
                  {agents.map((a: any) => (
                    <option key={a.agent_code} value={a.agent_code}>
                      {a.agent_code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Task Objective</label>
                <textarea
                  rows={3}
                  value={taskObjective}
                  onChange={(e) => setTaskObjective(e.target.value)}
                  className="w-full px-3 py-2 bg-[#131B2E] border border-slate-700 rounded-xl text-xs text-white"
                />
              </div>
              <button
                onClick={() => runAgentMut.mutate()}
                disabled={runAgentMut.isPending}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-xs font-bold hover:opacity-90 disabled:opacity-50"
              >
                {runAgentMut.isPending ? 'Running Agent...' : `Run ${selectedAgent} Task`}
              </button>

              {taskOutput && (
                <div className="bg-[#080C14] border border-slate-800 rounded-xl p-3 text-[11px] text-slate-300 space-y-1.5">
                  <div className="font-bold text-emerald-400">Structured Output ({taskOutput.agent_id})</div>
                  <div>{taskOutput.summary}</div>
                  <div className="text-[10px] text-slate-500">Tools: {(taskOutput.tool_allowlist || []).join(', ')}</div>
                </div>
              )}
            </div>

            <div className="bg-[#0E1424] border border-slate-800 rounded-2xl p-4 space-y-2">
              <div className="text-xs font-bold text-white">Recent Agent Tasks</div>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {tasks.slice(0, 8).map((t: any) => (
                  <div key={t.id} className="p-2.5 rounded-xl bg-[#131B2E] border border-slate-800 text-[11px]">
                    <div className="flex justify-between font-bold text-indigo-300">
                      <span>{t.agent_code}</span>
                      <span className="text-emerald-400">{t.status}</span>
                    </div>
                    <div className="text-slate-300 mt-1 line-clamp-2">{t.objective}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: APPROVAL CENTER (AUTO vs SCHEDULE vs MANUAL) */}
      {activeTab === 'approvals' && (
        <div className="space-y-6">
          <div className="bg-[#0E1424] border border-indigo-500/30 rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <Sliders className="w-4 h-4 text-indigo-400" />
              <h2 className="text-sm font-bold text-white">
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
                <div key={item.key} className="bg-[#131B2E] border border-slate-800 rounded-xl p-3">
                  <label className="block text-[11px] font-bold text-slate-300 mb-2">{item.label}</label>
                  <select
                    value={policies[item.key] || 'manual'}
                    onChange={(e) => updatePolicyMut.mutate({ [item.key]: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-[#0B101D] border border-slate-700 rounded-lg text-xs text-white"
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
            <div className="bg-[#0E1424] border border-slate-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Calendar className="w-4 h-4 text-purple-400" /> Queue Outreach / Social / Video
              </div>
              <select
                value={apvEntityType}
                onChange={(e) => setApvEntityType(e.target.value)}
                className="w-full px-3 py-2 bg-[#131B2E] border border-slate-700 rounded-xl text-xs text-white"
              >
                <option value="outreach_draft">Outreach Draft</option>
                <option value="social_post">Social Media Post</option>
                <option value="video_asset">Video Generation</option>
                <option value="campaign">General System Action</option>
              </select>
              <input
                value={apvChannel}
                onChange={(e) => setApvChannel(e.target.value)}
                placeholder="Channel (email / whatsapp / linkedin / video)"
                className="w-full px-3 py-2 bg-[#131B2E] border border-slate-700 rounded-xl text-xs text-white"
              />
              <input
                value={apvRecipient}
                onChange={(e) => setApvRecipient(e.target.value)}
                placeholder="Recipient / Target"
                className="w-full px-3 py-2 bg-[#131B2E] border border-slate-700 rounded-xl text-xs text-white"
              />
              <input
                value={apvTitle}
                onChange={(e) => setApvTitle(e.target.value)}
                placeholder="Title"
                className="w-full px-3 py-2 bg-[#131B2E] border border-slate-700 rounded-xl text-xs text-white"
              />
              <textarea
                rows={3}
                value={apvPreview}
                onChange={(e) => setApvPreview(e.target.value)}
                className="w-full px-3 py-2 bg-[#131B2E] border border-slate-700 rounded-xl text-xs text-white"
              />
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Optional Schedule Date/Time</label>
                <input
                  type="datetime-local"
                  value={apvSchedule}
                  onChange={(e) => setApvSchedule(e.target.value)}
                  className="w-full px-3 py-2 bg-[#131B2E] border border-slate-700 rounded-xl text-xs text-white"
                />
              </div>
              <button
                onClick={() => createApprovalMut.mutate()}
                disabled={createApprovalMut.isPending}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-xs font-bold"
              >
                Submit to Approval Queue
              </button>
            </div>

            <div className="lg:col-span-2 bg-[#0E1424] border border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800 text-sm font-bold text-white">
                Approval &amp; Schedule Queue ({approvals.length})
              </div>
              <div className="divide-y divide-slate-800 max-h-[520px] overflow-y-auto">
                {approvals.map((a: any) => (
                  <div key={a.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-bold">
                          {a.entity_type} &bull; {a.channel}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">
                          mode: {a.approval_mode}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            a.decision === 'APPROVED' || a.decision === 'EXECUTED'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : a.decision === 'PENDING_REVIEW'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {a.decision}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-white">{a.title}</div>
                      <div className="text-[11px] text-slate-400 line-clamp-2">{a.preview_text}</div>
                      <div className="text-[10px] font-mono text-slate-500">
                        Hash: {a.content_hash?.slice(0, 16)}... {a.scheduled_for ? `• Scheduled: ${a.scheduled_for}` : ''}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      {a.decision === 'PENDING_REVIEW' && (
                        <>
                          <button
                            onClick={() => decideMut.mutate({ id: a.id, decision: 'APPROVED' })}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Approve
                          </button>
                          <button
                            onClick={() => decideMut.mutate({ id: a.id, decision: 'REJECTED' })}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3 h-3" /> Reject
                          </button>
                        </>
                      )}
                      {a.decision === 'APPROVED' && (
                        <>
                          <button
                            onClick={() => executeMut.mutate({ token: a.approval_token, hash: a.content_hash })}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <Send className="w-3 h-3" /> Execute Now
                          </button>
                          <button
                            onClick={() => decideMut.mutate({ id: a.id, decision: 'REVOKED' })}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-[11px] font-bold"
                          >
                            Revoke
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
                {approvals.length === 0 && (
                  <div className="p-8 text-center text-xs text-slate-500">No items in Approval Queue yet.</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: DETERMINISTIC SCORING & G1-G6 GATES */}
      {activeTab === 'scoring' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[#0E1424] border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Award className="w-4 h-4 text-amber-400" /> Evidence Provenance &amp; Deterministic Rescore (AG-02)
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Select Lead</label>
              <select
                value={selectedLeadId}
                onChange={(e) => setSelectedLeadId(e.target.value)}
                className="w-full px-3 py-2 bg-[#131B2E] border border-slate-700 rounded-xl text-xs text-white"
              >
                <option value="">-- Choose a Lead --</option>
                {leadsList.map((l: any) => (
                  <option key={l.id} value={l.id}>
                    {l.business_name} ({l.city || 'N/A'}) — {l.qualification_score ?? 0}/100
                  </option>
                ))}
              </select>
            </div>
            <input
              value={evUrl}
              onChange={(e) => setEvUrl(e.target.value)}
              placeholder="Evidence Source URL"
              className="w-full px-3 py-2 bg-[#131B2E] border border-slate-700 rounded-xl text-xs text-white"
            />
            <textarea
              rows={2}
              value={evSummary}
              onChange={(e) => setEvSummary(e.target.value)}
              placeholder="Buying signal evidence summary"
              className="w-full px-3 py-2 bg-[#131B2E] border border-slate-700 rounded-xl text-xs text-white"
            />
            <div className="flex gap-2">
              <button
                onClick={() => addEvidenceAndScoreMut.mutate()}
                disabled={addEvidenceAndScoreMut.isPending || !selectedLeadId}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-xs font-bold disabled:opacity-50"
              >
                Attach Evidence &amp; Run 100-Pt Rescore
              </button>
              {selectedLeadId && (
                <button
                  onClick={() => salesQualifyMut.mutate(selectedLeadId)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                >
                  Confirm Sales-Qualified Hot
                </button>
              )}
            </div>
          </div>

          <div className="bg-[#0E1424] border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white">G1–G6 Gates &amp; Score Breakdown</h3>
            {scoreResult ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 rounded-xl bg-[#131B2E] border border-slate-800">
                  <div>
                    <div className="text-xs text-slate-400">Disposition</div>
                    <div className="text-sm font-bold text-amber-300">{scoreResult.disposition}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-400">Deterministic Score</div>
                    <div className="text-2xl font-extrabold text-white">{scoreResult.score_total}/100</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(scoreResult.gates || {}).map(([k, v]: [string, any]) => (
                    <div key={k} className="p-2.5 rounded-xl bg-[#131B2E] border border-slate-800 text-[11px]">
                      <div className="flex items-center justify-between font-bold">
                        <span className="text-slate-200">{k.split('_')[0]}</span>
                        <span className={v.passed ? 'text-emerald-400' : 'text-rose-400'}>
                          {v.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </div>
                      <div className="text-slate-400 text-[10px] mt-0.5">{v.note}</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 py-10 text-center">
                Select a lead and click "Attach Evidence &amp; Run 100-Pt Rescore" to inspect G1–G6 gates and score breakdown.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: SUPPRESSION & AUDIT LOG */}
      {activeTab === 'governance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[#0E1424] border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400" /> Global &amp; Channel Suppression Registry
            </h3>
            <div className="flex gap-2">
              <input
                value={supContact}
                onChange={(e) => setSupContact(e.target.value)}
                placeholder="Email or phone to suppress..."
                className="flex-1 px-3 py-2 bg-[#131B2E] border border-slate-700 rounded-xl text-xs text-white"
              />
              <select
                value={supChannel}
                onChange={(e) => setSupChannel(e.target.value)}
                className="px-3 py-2 bg-[#131B2E] border border-slate-700 rounded-xl text-xs text-white"
              >
                <option value="all">All Channels</option>
                <option value="email">Email</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="social">Social</option>
              </select>
              <button
                onClick={() => addSuppressionMut.mutate()}
                disabled={!supContact.trim()}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold disabled:opacity-50"
              >
                Suppress
              </button>
            </div>
            <div className="divide-y divide-slate-800 max-h-64 overflow-y-auto">
              {(suppressionData?.items || []).map((s: any) => (
                <div key={s.id} className="py-2 flex justify-between text-xs">
                  <div>
                    <div className="font-semibold text-white">{s.contact_display}</div>
                    <div className="text-[10px] font-mono text-slate-500">{s.contact_key_hash.slice(0, 20)}...</div>
                  </div>
                  <span className="px-2 py-0.5 h-fit rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">
                    {s.channel}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#0E1424] border border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-400" /> Immutable Audit Events
            </h3>
            <div className="divide-y divide-slate-800 max-h-80 overflow-y-auto">
              {(auditData?.items || []).map((ev: any) => (
                <div key={ev.id} className="py-2.5 text-[11px]">
                  <div className="flex justify-between font-bold">
                    <span className="text-indigo-300">{ev.action}</span>
                    <span className="text-slate-500">{ev.actor_id}</span>
                  </div>
                  <div className="text-slate-400 font-mono text-[10px] mt-0.5">
                    {ev.entity_type}:{ev.entity_id} &bull; {ev.trace_id}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GrowthDepartmentView;
