import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import {
  Mail,
  MailOpen,
  EyeOff,
  UserCheck,
  Clock,
  Trash2,
  RefreshCw,
  Send,
  Search,
  RotateCcw,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';

interface LifecycleLead {
  id: string;
  business_name: string;
  category?: string;
  city?: string;
  country?: string;
  email?: string;
  phone?: string;
  outreach_stage: string;
  followup_count: number;
  opened: boolean;
  email_open_count: number;
  last_opened_at?: string;
  last_email_sent_at?: string;
  next_followup_at?: string;
  replied_at?: string;
  reply_snippet?: string;
  human_takeover_at?: string;
  moved_to_remove_at?: string;
  updated_at?: string;
  messages: Array<{
    id: string;
    direction: string;
    sender: string;
    recipient: string;
    subject?: string;
    body: string;
    ai_classification?: string;
    suggested_reply?: string;
    created_at?: string;
  }>;
  emails: Array<{
    id: string;
    subject?: string;
    status: string;
    followup_number: number;
    open_count: number;
    opened_at?: string;
    replied_at?: string;
    sent_at?: string;
  }>;
}

type TabKey = 'ALL' | 'OPENED' | 'NOT_OPENED' | 'FOLLOWUPS' | 'HUMAN_MANUAL' | 'COLD_REMOVE';

const formatDate = (iso?: string) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const EmailTrackerView: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabKey>('ALL');
  const [search, setSearch] = useState('');
  const [selectedManualLeadId, setSelectedManualLeadId] = useState<string | null>(null);
  const [replySubject, setReplySubject] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [selectedRemoveIds, setSelectedRemoveIds] = useState<string[]>([]);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);

  const notify = (text: string, type: 'ok' | 'err' = 'ok') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const { data: summary } = useQuery({
    queryKey: ['outreach-lifecycle-summary'],
    queryFn: async () => (await api.get('/outreach-lifecycle/summary')).data,
    refetchInterval: 15000,
  });

  const { data: trackingStats } = useQuery({
    queryKey: ['email-tracking-stats'],
    queryFn: async () => (await api.get('/email-tracking/stats')).data,
    refetchInterval: 30000,
  });

  const { data: leadsData, isLoading } = useQuery({
    queryKey: ['outreach-lifecycle-leads', activeTab, search],
    queryFn: async () =>
      (
        await api.get('/outreach-lifecycle/leads', {
          params: { stage: activeTab, search: search || undefined, page: 1, page_size: 100 },
        })
      ).data,
    refetchInterval: 15000,
  });

  const leads: LifecycleLead[] = leadsData?.items || [];

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-summary'] });
    queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-leads'] });
    queryClient.invalidateQueries({ queryKey: ['email-tracking-stats'] });
  };

  const syncMutation = useMutation({
    mutationFn: async () => (await api.post('/outreach-lifecycle/sync-and-run')).data,
    onSuccess: (data) => {
      invalidateAll();
      const f = data?.followups || {};
      const r = data?.replies || {};
      notify(
        `Synced: ${r.matched_replies || 0} replies, ${f.queued_followups || 0} reminders queued, ${f.moved_to_remove || 0} moved to Remove.`
      );
    },
    onError: () => notify('Sync failed. Check backend logs.', 'err'),
  });

  const sendFollowupNowMutation = useMutation({
    mutationFn: async (leadId: string) =>
      (await api.post(`/outreach-lifecycle/leads/${leadId}/send-followup-now`)).data,
    onSuccess: (res) => {
      invalidateAll();
      notify(
        res.status === 'moved_to_remove'
          ? '3 weeks completed — moved to Remove section.'
          : `Reminder Week ${res.week || ''} queued!`
      );
    },
  });

  const markManualMutation = useMutation({
    mutationFn: async (leadId: string) =>
      (await api.post(`/outreach-lifecycle/leads/${leadId}/mark-human-manual`, { note: 'Moved manually for direct follow-up' })).data,
    onSuccess: () => {
      invalidateAll();
      notify('Moved to Human Manual section (automated reminders stopped).');
    },
  });

  const manualReplyMutation = useMutation({
    mutationFn: async ({ leadId, subject, body_text }: { leadId: string; subject: string; body_text: string }) =>
      (await api.post(`/outreach-lifecycle/leads/${leadId}/manual-reply`, { subject, body_text })).data,
    onSuccess: () => {
      invalidateAll();
      setReplyBody('');
      notify('Manual reply sent & logged!');
    },
    onError: () => notify('Failed to send manual reply.', 'err'),
  });

  const removeLeadMutation = useMutation({
    mutationFn: async (leadId: string) =>
      (await api.delete(`/outreach-lifecycle/leads/${leadId}/remove`)).data,
    onSuccess: () => {
      invalidateAll();
      notify('Lead permanently removed.');
    },
  });

  const bulkRemoveMutation = useMutation({
    mutationFn: async (lead_ids: string[]) =>
      (await api.post('/outreach-lifecycle/leads/bulk-remove', { lead_ids })).data,
    onSuccess: (res) => {
      setSelectedRemoveIds([]);
      invalidateAll();
      notify(`Removed ${res.removed_count || 0} leads.`);
    },
  });

  const restoreLeadMutation = useMutation({
    mutationFn: async (leadId: string) =>
      (await api.post(`/outreach-lifecycle/leads/${leadId}/restore`)).data,
    onSuccess: () => {
      invalidateAll();
      notify('Lead restored to Weekly Follow-ups.');
    },
  });

  const activeManualLead =
    activeTab === 'HUMAN_MANUAL'
      ? leads.find((l) => l.id === selectedManualLeadId) || leads[0] || null
      : null;

  const selectManualLead = (lead: LifecycleLead) => {
    setSelectedManualLeadId(lead.id);
    const baseSubj = lead.emails?.[0]?.subject || `Re: ${lead.business_name}`;
    setReplySubject(baseSubj.toLowerCase().startsWith('re:') ? baseSubj : `Re: ${baseSubj}`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <MailOpen className="w-6 h-6 text-indigo-400" />
            Email Tracker, 3-Week Reminders &amp; Human Manual
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Track opens &amp; replies, automate 7-day reminders (up to 3 weeks), handle replies in Human Manual, or remove cold leads.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {trackingStats && (
            <div className="hidden lg:flex items-center gap-3 px-3.5 py-2 rounded-xl bg-[#0E1424] border border-slate-800 text-xs">
              <span className="text-slate-400">
                Open Rate: <strong className="text-blue-400">{trackingStats.open_rate_pct ?? 0}%</strong>
              </span>
              <span className="text-slate-700">|</span>
              <span className="text-slate-400">
                Reply Rate: <strong className="text-emerald-400">{trackingStats.reply_rate_pct ?? 0}%</strong>
              </span>
            </div>
          )}

          <button
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl shadow-lg shadow-indigo-500/20 disabled:opacity-60 cursor-pointer transition"
          >
            <RefreshCw className={`w-4 h-4 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
            {syncMutation.isPending ? 'Checking Replies & Reminders...' : 'Check Replies & Run Reminders Now'}
          </button>
        </div>
      </div>

      {toastMsg && (
        <div
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
            toastMsg.type === 'err'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {toastMsg.text}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <button
          onClick={() => setActiveTab('NOT_OPENED')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            activeTab === 'NOT_OPENED'
              ? 'border-slate-500 bg-[#131B2E] ring-1 ring-slate-500'
              : 'bg-[#0E1424] border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
            <span>NOT OPENED</span>
            <EyeOff className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-2xl font-bold text-white mt-1.5">{summary?.not_opened ?? 0}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Auto-reminded weekly</div>
        </button>

        <button
          onClick={() => setActiveTab('OPENED')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            activeTab === 'OPENED'
              ? 'border-blue-500 bg-blue-500/10 ring-1 ring-blue-500/60'
              : 'bg-[#0E1424] border-slate-800 hover:border-blue-500/40'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-blue-400">
            <span>OPENED / SEEN</span>
            <MailOpen className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-1.5">{summary?.opened_no_reply ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Seen, waiting reply</div>
        </button>

        <button
          onClick={() => setActiveTab('FOLLOWUPS')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            activeTab === 'FOLLOWUPS'
              ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/60'
              : 'bg-[#0E1424] border-slate-800 hover:border-amber-500/40'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-amber-400">
            <span>WEEKLY LOOP (1–3 WKS)</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-1.5">{summary?.weekly_followups ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">7-day reminder cadence</div>
        </button>

        <button
          onClick={() => setActiveTab('HUMAN_MANUAL')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            activeTab === 'HUMAN_MANUAL'
              ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/60'
              : 'bg-[#0E1424] border-slate-800 hover:border-emerald-500/40'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-emerald-400">
            <span>HUMAN MANUAL</span>
            <UserCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-400 mt-1.5">{summary?.human_manual ?? 0}</div>
          <div className="text-[11px] text-emerald-300/70 mt-0.5">Replied — direct chat</div>
        </button>

        <button
          onClick={() => setActiveTab('COLD_REMOVE')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            activeTab === 'COLD_REMOVE'
              ? 'border-rose-500 bg-rose-500/10 ring-1 ring-rose-500/60'
              : 'bg-[#0E1424] border-slate-800 hover:border-rose-500/40'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-rose-400">
            <span>REMOVE SECTION</span>
            <Trash2 className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-bold text-rose-400 mt-1.5">{summary?.cold_remove ?? 0}</div>
          <div className="text-[11px] text-rose-300/70 mt-0.5">No reply after 3 wks</div>
        </button>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#0E1424] p-3 rounded-xl border border-slate-800">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'ALL', label: 'All Tracked Emails' },
            { key: 'OPENED', label: 'Opened / Seen' },
            { key: 'NOT_OPENED', label: 'Not Opened' },
            { key: 'FOLLOWUPS', label: 'Weekly Reminders (1–3 Wks)' },
            { key: 'HUMAN_MANUAL', label: `Human Manual (${summary?.human_manual ?? 0})` },
            { key: 'COLD_REMOVE', label: `Remove Section (${summary?.cold_remove ?? 0})` },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key as TabKey)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === t.key
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-[#131B2E] text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company or city..."
            className="w-full crm-input pl-9 pr-3 py-1.5 text-xs"
          />
        </div>
      </div>

      {/* HUMAN MANUAL SPLIT-PANE VIEW */}
      {activeTab === 'HUMAN_MANUAL' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 min-h-[600px]">
          {/* Left: Replied Clients */}
          <div className="bg-[#0E1424] border border-slate-800 rounded-xl overflow-hidden flex flex-col">
            <div className="p-3.5 border-b border-slate-800 bg-emerald-500/10 flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-300 uppercase tracking-wide">
                Replied Clients — Human Manual
              </span>
              <span className="text-xs font-bold text-emerald-400">{leads.length}</span>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
              {isLoading ? (
                <div className="p-6 text-center text-xs text-slate-500">Loading replies...</div>
              ) : leads.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No client replies yet. Click &quot;Check Replies &amp; Run Reminders Now&quot; to poll IMAP/Mailpit, or move a lead here manually.
                </div>
              ) : (
                leads.map((lead) => {
                  const isSelected = activeManualLead?.id === lead.id;
                  return (
                    <button
                      key={lead.id}
                      onClick={() => selectManualLead(lead)}
                      className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-500/10 border-l-4 border-emerald-500'
                          : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white truncate">{lead.business_name}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                            lead.outreach_stage === 'MANUAL_ACTIVE'
                              ? 'bg-indigo-500/20 text-indigo-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {lead.outreach_stage === 'MANUAL_ACTIVE' ? 'TALKING' : 'NEW REPLY'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 truncate mt-0.5">{lead.email}</div>
                      {lead.reply_snippet && (
                        <p className="text-xs text-slate-300 line-clamp-2 mt-1.5 italic">
                          &quot;{lead.reply_snippet}&quot;
                        </p>
                      )}
                      <div className="text-[10px] text-slate-500 mt-1.5 flex justify-between">
                        <span>Replied: {formatDate(lead.replied_at)}</span>
                        <span>Opens: {lead.email_open_count}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Direct Manual Conversation & Reply Box */}
          <div className="md:col-span-2 bg-[#0E1424] border border-slate-800 rounded-xl flex flex-col overflow-hidden">
            {activeManualLead ? (
              <>
                <div className="p-4 border-b border-slate-800 bg-[#131B2E] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-white">{activeManualLead.business_name}</h3>
                    <div className="text-xs text-slate-400">
                      {activeManualLead.email} {activeManualLead.phone ? `• ${activeManualLead.phone}` : ''} •{' '}
                      {activeManualLead.city || ''}
                    </div>
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    Auto Follow-ups Paused — Human Manual Active
                  </span>
                </div>

                {/* Thread History */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#090D16]/60 max-h-[340px]">
                  {activeManualLead.messages?.length > 0 ? (
                    activeManualLead.messages.map((m) => {
                      const isOut = m.direction === 'OUTBOUND';
                      return (
                        <div key={m.id} className={`flex flex-col ${isOut ? 'items-end' : 'items-start'}`}>
                          <div
                            className={`max-w-lg rounded-xl px-4 py-3 text-xs leading-relaxed ${
                              isOut
                                ? 'bg-indigo-600 text-white'
                                : 'bg-[#131B2E] border border-emerald-500/30 text-slate-200'
                            }`}
                          >
                            <div className={`text-[10px] font-semibold mb-1 ${isOut ? 'text-indigo-200' : 'text-emerald-400'}`}>
                              {isOut ? 'You (Manual / Outreach)' : `Client Reply (${m.sender})`}
                            </div>
                            <div className="whitespace-pre-wrap">{m.body}</div>
                            {m.suggested_reply && !isOut && (
                              <button
                                onClick={() => setReplyBody(m.suggested_reply || '')}
                                className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-300 hover:underline cursor-pointer"
                              >
                                <Sparkles className="w-3 h-3" /> Use AI Suggested Reply
                              </button>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-500 mt-1">{formatDate(m.created_at)}</span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="bg-[#131B2E] border border-emerald-500/30 rounded-xl p-4 text-xs text-slate-200">
                      <div className="font-semibold text-emerald-400 mb-1">Client Reply</div>
                      <div>{activeManualLead.reply_snippet || 'Client marked for Human Manual follow-up.'}</div>
                    </div>
                  )}
                </div>

                {/* Manual Reply Composer */}
                <div className="p-4 border-t border-slate-800 bg-[#0E1424] space-y-3">
                  <div className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <MessageSquare className="w-4 h-4 text-emerald-400" />
                    Direct Human Manual Reply
                  </div>
                  <input
                    type="text"
                    value={replySubject}
                    onChange={(e) => setReplySubject(e.target.value)}
                    placeholder={`Re: ${activeManualLead.business_name}`}
                    className="w-full crm-input px-3 py-2 text-xs"
                  />
                  <textarea
                    rows={4}
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Write your personal reply to start talking directly with the client..."
                    className="w-full crm-input px-3 py-2 text-xs"
                  />
                  <div className="flex justify-end">
                    <button
                      onClick={() =>
                        manualReplyMutation.mutate({
                          leadId: activeManualLead.id,
                          subject: replySubject || `Re: ${activeManualLead.business_name}`,
                          body_text: replyBody,
                        })
                      }
                      disabled={!replyBody.trim() || manualReplyMutation.isPending}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {manualReplyMutation.isPending ? 'Sending...' : 'Send Manual Reply'}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-slate-500">
                <UserCheck className="w-10 h-10 mb-2 text-emerald-500/70" />
                <p className="text-sm font-medium text-slate-400">Select a replied client to start talking manually</p>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* TABLE VIEW */
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl overflow-hidden">
          {activeTab === 'COLD_REMOVE' && selectedRemoveIds.length > 0 && (
            <div className="px-4 py-2.5 bg-rose-500/10 border-b border-rose-500/30 flex items-center justify-between">
              <span className="text-xs font-semibold text-rose-300">
                {selectedRemoveIds.length} lead(s) selected in Remove Section
              </span>
              <button
                onClick={() => bulkRemoveMutation.mutate(selectedRemoveIds)}
                disabled={bulkRemoveMutation.isPending}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove Selected Permanently
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#131B2E] border-b border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  {activeTab === 'COLD_REMOVE' && (
                    <th className="py-3 px-3 w-10">
                      <input
                        type="checkbox"
                        checked={leads.length > 0 && selectedRemoveIds.length === leads.length}
                        onChange={(e) =>
                          setSelectedRemoveIds(e.target.checked ? leads.map((l) => l.id) : [])
                        }
                      />
                    </th>
                  )}
                  <th className="py-3 px-4">Company &amp; Contact</th>
                  <th className="py-3 px-4">Email Open Status</th>
                  <th className="py-3 px-4">Weekly Reminder</th>
                  <th className="py-3 px-4">Last Sent</th>
                  <th className="py-3 px-4">
                    {activeTab === 'COLD_REMOVE' ? 'Moved to Remove (Datewise)' : 'Next Reminder Due'}
                  </th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500 text-xs">
                      Loading tracked emails...
                    </td>
                  </tr>
                ) : leads.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500 text-xs">
                      <AlertCircle className="w-6 h-6 mx-auto mb-2 text-slate-600" />
                      No leads found in this section.
                    </td>
                  </tr>
                ) : (
                  leads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-slate-800/30 transition-colors">
                      {activeTab === 'COLD_REMOVE' && (
                        <td className="py-3 px-3">
                          <input
                            type="checkbox"
                            checked={selectedRemoveIds.includes(lead.id)}
                            onChange={(e) =>
                              setSelectedRemoveIds((prev) =>
                                e.target.checked ? [...prev, lead.id] : prev.filter((id) => id !== lead.id)
                              )
                            }
                          />
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white text-xs">{lead.business_name}</div>
                        <div className="text-xs text-slate-400">{lead.email || 'No email'}</div>
                        <div className="text-[11px] text-slate-500">
                          {[lead.category, lead.city].filter(Boolean).join(' • ')}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {lead.replied_at ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                            <UserCheck className="w-3.5 h-3.5" /> Replied
                          </span>
                        ) : lead.opened ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/25">
                              <MailOpen className="w-3.5 h-3.5" /> Opened ({lead.email_open_count}x)
                            </span>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {formatDate(lead.last_opened_at)}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-800 text-slate-400 border border-slate-700">
                            <Mail className="w-3.5 h-3.5" /> Not Opened
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-xs font-semibold text-slate-200">
                          Week {lead.followup_count}/3
                        </span>
                        <div className="text-[11px] text-slate-500">{lead.outreach_stage}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-400">
                        {formatDate(lead.last_email_sent_at)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-400">
                        {activeTab === 'COLD_REMOVE'
                          ? formatDate(lead.moved_to_remove_at || lead.updated_at)
                          : formatDate(lead.next_followup_at)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {activeTab === 'COLD_REMOVE' ? (
                            <>
                              <button
                                onClick={() => restoreLeadMutation.mutate(lead.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer"
                                title="Restore to Weekly Follow-up"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Restore
                              </button>
                              <button
                                onClick={() => removeLeadMutation.mutate(lead.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg cursor-pointer"
                                title="Permanently Remove"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Remove
                              </button>
                            </>
                          ) : (
                            <>
                              {lead.followup_count < 3 && !lead.replied_at && (
                                <button
                                  onClick={() => sendFollowupNowMutation.mutate(lead.id)}
                                  className="px-2.5 py-1.5 text-xs font-semibold text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/25 rounded-lg cursor-pointer"
                                >
                                  Send Wk {lead.followup_count + 1} Now
                                </button>
                              )}
                              <button
                                onClick={() => markManualMutation.mutate(lead.id)}
                                className="px-2.5 py-1.5 text-xs font-semibold text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 rounded-lg cursor-pointer"
                              >
                                Human Manual
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default EmailTrackerView;
