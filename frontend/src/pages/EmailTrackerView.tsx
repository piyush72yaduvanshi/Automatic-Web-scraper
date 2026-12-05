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
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const { data: summary } = useQuery({
    queryKey: ['outreach-lifecycle-summary'],
    queryFn: async () => (await api.get('/outreach-lifecycle/summary')).data,
    refetchInterval: 15000,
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

  const syncMutation = useMutation({
    mutationFn: async () => (await api.post('/outreach-lifecycle/sync-and-run')).data,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-summary'] });
      queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-leads'] });
      const f = data?.followups || {};
      const r = data?.replies || {};
      notify(
        `Synced: ${r.matched_replies || 0} replies, ${f.queued_followups || 0} reminders queued, ${f.moved_to_remove || 0} moved to Remove.`
      );
    },
  });

  const sendFollowupNowMutation = useMutation({
    mutationFn: async (leadId: string) =>
      (await api.post(`/outreach-lifecycle/leads/${leadId}/send-followup-now`)).data,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-summary'] });
      queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-leads'] });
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
      queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-summary'] });
      queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-leads'] });
      notify('Moved to Human Manual section (automated reminders stopped).');
    },
  });

  const manualReplyMutation = useMutation({
    mutationFn: async ({ leadId, subject, body_text }: { leadId: string; subject: string; body_text: string }) =>
      (await api.post(`/outreach-lifecycle/leads/${leadId}/manual-reply`, { subject, body_text })).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-summary'] });
      queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-leads'] });
      setReplyBody('');
      notify('Manual reply sent & logged!');
    },
  });

  const removeLeadMutation = useMutation({
    mutationFn: async (leadId: string) =>
      (await api.delete(`/outreach-lifecycle/leads/${leadId}/remove`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-summary'] });
      queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-leads'] });
      notify('Lead permanently removed.');
    },
  });

  const bulkRemoveMutation = useMutation({
    mutationFn: async (lead_ids: string[]) =>
      (await api.post('/outreach-lifecycle/leads/bulk-remove', { lead_ids })).data,
    onSuccess: (res) => {
      setSelectedRemoveIds([]);
      queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-summary'] });
      queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-leads'] });
      notify(`Removed ${res.removed_count || 0} leads.`);
    },
  });

  const restoreLeadMutation = useMutation({
    mutationFn: async (leadId: string) =>
      (await api.post(`/outreach-lifecycle/leads/${leadId}/restore`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-summary'] });
      queryClient.invalidateQueries({ queryKey: ['outreach-lifecycle-leads'] });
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
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <MailOpen className="w-6 h-6 text-indigo-600" />
            Email Tracker, 3-Week Reminders & Human Manual
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Track email opens, auto-follow up every 7 days (up to 3 weeks), handle replies in Human Manual, or remove cold leads.
          </p>
        </div>

        <button
          onClick={() => syncMutation.mutate()}
          disabled={syncMutation.isPending}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg shadow-xs disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
          {syncMutation.isPending ? 'Checking Replies & Reminders...' : 'Check Replies & Run Reminders Now'}
        </button>
      </div>

      {toastMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-lg text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          {toastMsg}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <button
          onClick={() => setActiveTab('NOT_OPENED')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            activeTab === 'NOT_OPENED' ? 'border-slate-800 bg-slate-50 ring-1 ring-slate-800' : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>NOT OPENED</span>
            <EyeOff className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{summary?.not_opened ?? 0}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Auto-reminded weekly</div>
        </button>

        <button
          onClick={() => setActiveTab('OPENED')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            activeTab === 'OPENED' ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600' : 'bg-white border-slate-200 hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-blue-600">
            <span>OPENED / SEEN</span>
            <MailOpen className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{summary?.opened_no_reply ?? 0}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Seen, waiting reply</div>
        </button>

        <button
          onClick={() => setActiveTab('FOLLOWUPS')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            activeTab === 'FOLLOWUPS' ? 'border-amber-600 bg-amber-50/50 ring-1 ring-amber-600' : 'bg-white border-slate-200 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-amber-600">
            <span>WEEKLY LOOP (1–3 WKS)</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{summary?.weekly_followups ?? 0}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">7-day reminder cadence</div>
        </button>

        <button
          onClick={() => setActiveTab('HUMAN_MANUAL')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            activeTab === 'HUMAN_MANUAL' ? 'border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-600' : 'bg-white border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
            <span>HUMAN MANUAL (REPLIED)</span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{summary?.human_manual ?? 0}</div>
          <div className="text-[11px] text-emerald-600 mt-0.5">Direct human chat</div>
        </button>

        <button
          onClick={() => setActiveTab('COLD_REMOVE')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            activeTab === 'COLD_REMOVE' ? 'border-rose-600 bg-rose-50/60 ring-1 ring-rose-600' : 'bg-white border-slate-200 hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-rose-600">
            <span>REMOVE SECTION</span>
            <Trash2 className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-rose-700 mt-1">{summary?.cold_remove ?? 0}</div>
          <div className="text-[11px] text-rose-600 mt-0.5">No reply after 3 wks</div>
        </button>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200">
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
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company or city..."
            className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* HUMAN MANUAL SPLIT-PANE VIEW */}
      {activeTab === 'HUMAN_MANUAL' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 min-h-[620px]">
          {/* Left: Replied Clients */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="p-3.5 border-b bg-emerald-50/60 flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-900 uppercase tracking-wide">
                Replied Clients — Human Manual
              </span>
              <span className="text-xs font-semibold text-emerald-700">{leads.length}</span>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {isLoading ? (
                <div className="p-6 text-center text-xs text-slate-400">Loading replies...</div>
              ) : leads.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No client replies yet. Click "Check Replies & Run Reminders Now" to poll IMAP/Mailpit, or move a lead here manually.
                </div>
              ) : (
                leads.map((lead) => {
                  const isSelected = activeManualLead?.id === lead.id;
                  return (
                    <button
                      key={lead.id}
                      onClick={() => selectManualLead(lead)}
                      className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                        isSelected ? 'bg-emerald-50 border-l-4 border-emerald-600' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-900 truncate">{lead.business_name}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            lead.outreach_stage === 'MANUAL_ACTIVE'
                              ? 'bg-indigo-100 text-indigo-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {lead.outreach_stage === 'MANUAL_ACTIVE' ? 'TALKING' : 'NEW REPLY'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 truncate mt-0.5">{lead.email}</div>
                      {lead.reply_snippet && (
                        <p className="text-xs text-slate-600 line-clamp-2 mt-1.5 italic">
                          "{lead.reply_snippet}"
                        </p>
                      )}
                      <div className="text-[10px] text-slate-400 mt-1.5 flex justify-between">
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
          <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
            {activeManualLead ? (
              <>
                <div className="p-4 border-b bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{activeManualLead.business_name}</h3>
                    <div className="text-xs text-slate-500">
                      {activeManualLead.email} {activeManualLead.phone ? `• ${activeManualLead.phone}` : ''} •{' '}
                      {activeManualLead.city || ''}
                    </div>
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                    Auto Follow-ups Paused — Human Manual Active
                  </span>
                </div>

                {/* Thread History */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/40 max-h-[340px]">
                  {activeManualLead.messages?.length > 0 ? (
                    activeManualLead.messages.map((m) => {
                      const isOut = m.direction === 'OUTBOUND';
                      return (
                        <div key={m.id} className={`flex flex-col ${isOut ? 'items-end' : 'items-start'}`}>
                          <div
                            className={`max-w-lg rounded-xl px-4 py-3 text-xs leading-relaxed shadow-xs ${
                              isOut
                                ? 'bg-indigo-600 text-white'
                                : 'bg-white border border-emerald-200 text-slate-800'
                            }`}
                          >
                            <div className={`text-[10px] font-semibold mb-1 ${isOut ? 'text-indigo-100' : 'text-emerald-700'}`}>
                              {isOut ? 'You (Manual / Outreach)' : `Client Reply (${m.sender})`}
                            </div>
                            <div className="whitespace-pre-wrap">{m.body}</div>
                            {m.suggested_reply && !isOut && (
                              <button
                                onClick={() => setReplyBody(m.suggested_reply || '')}
                                className="mt-2 text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer"
                              >
                                Use AI Suggested Reply
                              </button>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400 mt-1">{formatDate(m.created_at)}</span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="bg-white border border-emerald-200 rounded-xl p-4 text-xs text-slate-700">
                      <div className="font-semibold text-emerald-700 mb-1">Client Reply</div>
                      <div>{activeManualLead.reply_snippet || 'Client marked for Human Manual follow-up.'}</div>
                    </div>
                  )}
                </div>

                {/* Manual Reply Composer */}
                <div className="p-4 border-t bg-white space-y-3">
                  <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <MessageSquare className="w-4 h-4 text-emerald-600" />
                    Direct Human Manual Reply
                  </div>
                  <input
                    type="text"
                    value={replySubject}
                    onChange={(e) => setReplySubject(e.target.value)}
                    placeholder={`Re: ${activeManualLead.business_name}`}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <textarea
                    rows={4}
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Write your personal reply to start talking directly with the client..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
                      className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      {manualReplyMutation.isPending ? 'Sending...' : 'Send Manual Reply'}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-slate-400">
                <UserCheck className="w-10 h-10 mb-2 text-emerald-500" />
                <p className="text-sm font-medium text-slate-600">Select a replied client to start talking manually</p>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* TABLE VIEW FOR ALL / OPENED / NOT_OPENED / FOLLOWUPS / REMOVE SECTION */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {activeTab === 'COLD_REMOVE' && selectedRemoveIds.length > 0 && (
            <div className="px-4 py-2.5 bg-rose-50 border-b border-rose-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-rose-800">
                {selectedRemoveIds.length} lead(s) selected in Remove Section
              </span>
              <button
                onClick={() => bulkRemoveMutation.mutate(selectedRemoveIds)}
                disabled={bulkRemoveMutation.isPending}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove Selected Permanently
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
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
                  <th className="py-3 px-4">Company & Contact</th>
                  <th className="py-3 px-4">Email Open Status</th>
                  <th className="py-3 px-4">Weekly Reminder</th>
                  <th className="py-3 px-4">Last Sent</th>
                  <th className="py-3 px-4">
                    {activeTab === 'COLD_REMOVE' ? 'Moved to Remove (Datewise)' : 'Next Reminder Due'}
                  </th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400 text-xs">
                      Loading tracked emails...
                    </td>
                  </tr>
                ) : leads.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 text-xs">
                      <AlertCircle className="w-6 h-6 mx-auto mb-2 text-slate-300" />
                      No leads found in this section.
                    </td>
                  </tr>
                ) : (
                  leads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-slate-50/70">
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
                        <div className="font-semibold text-slate-900">{lead.business_name}</div>
                        <div className="text-xs text-slate-500">{lead.email || 'No email'}</div>
                        <div className="text-[11px] text-slate-400">
                          {[lead.category, lead.city].filter(Boolean).join(' • ')}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {lead.replied_at ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                            <UserCheck className="w-3.5 h-3.5" /> Replied
                          </span>
                        ) : lead.opened ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800">
                              <MailOpen className="w-3.5 h-3.5" /> Opened ({lead.email_open_count}x)
                            </span>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {formatDate(lead.last_opened_at)}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                            <Mail className="w-3.5 h-3.5" /> Not Opened
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-xs font-semibold text-slate-700">
                          Week {lead.followup_count}/3
                        </span>
                        <div className="text-[11px] text-slate-400">{lead.outreach_stage}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {formatDate(lead.last_email_sent_at)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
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
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                                title="Restore to Weekly Follow-up"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Restore
                              </button>
                              <button
                                onClick={() => removeLeadMutation.mutate(lead.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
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
                                  className="px-2.5 py-1.5 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
                                >
                                  Send Wk {lead.followup_count + 1} Now
                                </button>
                              )}
                              <button
                                onClick={() => markManualMutation.mutate(lead.id)}
                                className="px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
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
