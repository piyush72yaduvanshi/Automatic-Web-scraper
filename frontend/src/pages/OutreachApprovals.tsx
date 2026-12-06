import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { OutreachApprovalItem } from '../types';
import {
  Send,
  CheckCircle2,
  XCircle,
  Edit3,
  ShieldAlert,
  Mail,
  MessageCircle,
  Ban,
  RotateCcw,
  Zap,
  ExternalLink,
} from 'lucide-react';

const OutreachApprovals: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'approvals' | 'suppression'>('approvals');
  const [statusFilter, setStatusFilter] = useState<string>('PENDING');

  const [editingItem, setEditingItem] = useState<OutreachApprovalItem | null>(null);
  const [editSubject, setEditSubject] = useState('');
  const [editBody, setEditBody] = useState('');
  const [rejectingItem, setRejectingItem] = useState<OutreachApprovalItem | null>(null);
  const [rejectReason, setRejectReason] = useState('Prospect not an immediate fit');
  const [suppressInput, setSuppressInput] = useState('');
  const [toast, setToast] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);

  const notify = (text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

  const { data: approvals, isLoading: loadingApprovals } = useQuery<OutreachApprovalItem[]>({
    queryKey: ['outreach_approvals', statusFilter],
    queryFn: async () => (await api.get(`/outreach/approvals${statusFilter ? `?status=${statusFilter}` : ''}`)).data,
    refetchInterval: 8000,
  });

  const { data: suppressionList, refetch: refetchSuppression } = useQuery<any[]>({
    queryKey: ['outreach_suppression'],
    queryFn: async () => (await api.get('/outreach/suppression')).data,
    enabled: activeTab === 'suppression',
  });

  const { data: queueMetrics, refetch: refetchQueue } = useQuery<any>({
    queryKey: ['email_queue_metrics'],
    queryFn: async () => (await api.get('/email-queue/status')).data,
    refetchInterval: 5000,
  });

  const { data: allApprovals } = useQuery<OutreachApprovalItem[]>({
    queryKey: ['outreach_approvals_all_summary'],
    queryFn: async () => (await api.get('/outreach/approvals')).data,
    refetchInterval: 8000,
  });

  const sentTotal = (allApprovals || []).filter((a) => a.status === 'SENT').length;
  const queuedTotal = (allApprovals || []).filter((a) => a.status === 'QUEUED').length;
  const pendingTotal = (allApprovals || []).filter((a) => a.status === 'PENDING').length;
  const failedTotal = (allApprovals || []).filter((a) => a.status === 'FAILED').length;

  const invalidateApprovals = () => {
    queryClient.invalidateQueries({ queryKey: ['outreach_approvals'] });
    queryClient.invalidateQueries({ queryKey: ['outreach_approvals_all_summary'] });
    refetchQueue();
  };

  const approveMutation = useMutation({
    mutationFn: async (id: string) => (await api.post(`/outreach/approvals/${id}/approve`)).data,
    onSuccess: () => {
      invalidateApprovals();
      notify('Message approved and queued for delivery.');
    },
    onError: () => notify('Failed to approve message.', 'err'),
  });

  const sendAllPendingMutation = useMutation({
    mutationFn: async () => (await api.post('/outreach/approvals/send-all-pending')).data,
    onSuccess: (data) => {
      invalidateApprovals();
      notify(`Dispatched ${data?.dispatched ?? 0} emails to Celery queue (${data?.skipped_duplicates ?? 0} duplicates skipped).`);
    },
    onError: () => notify('Failed to dispatch pending emails.', 'err'),
  });

  const retryFailedMutation = useMutation({
    mutationFn: async () => (await api.post('/email-queue/retry-failed')).data,
    onSuccess: (data) => {
      invalidateApprovals();
      notify(`Re-queued ${data?.retried_count ?? 0} failed emails.`);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) =>
      (await api.post(`/outreach/approvals/${id}/reject`, { reason })).data,
    onSuccess: () => {
      setRejectingItem(null);
      invalidateApprovals();
      notify('Outreach item rejected.');
    },
  });

  const editMutation = useMutation({
    mutationFn: async ({ id, subject, body_content }: { id: string; subject: string; body_content: string }) =>
      (await api.patch(`/outreach/approvals/${id}`, { subject, body_content })).data,
    onSuccess: () => {
      setEditingItem(null);
      invalidateApprovals();
      notify('Draft updated.');
    },
  });

  const suppressMutation = useMutation({
    mutationFn: async (recipient: string) =>
      (await api.post('/outreach/suppression', { recipient, channel: 'ALL', reason: 'MANUAL' })).data,
    onSuccess: () => {
      setSuppressInput('');
      refetchSuppression();
      notify('Added to suppression list.');
    },
  });

  const openEdit = (item: OutreachApprovalItem) => {
    setEditingItem(item);
    setEditSubject(item.subject || '');
    setEditBody(item.body_content);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-slate-800 pb-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <Send className="w-6 h-6 text-indigo-400" />
            Outreach Approval Queue
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Review, edit, approve, and dispatch outbound emails &amp; WhatsApp drafts through the Celery queue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveTab('approvals')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              activeTab === 'approvals' ? 'bg-indigo-600 text-white' : 'bg-[#131B2E] text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            Approvals ({pendingTotal} Pending)
          </button>
          <button
            onClick={() => setActiveTab('suppression')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              activeTab === 'suppression' ? 'bg-rose-600 text-white' : 'bg-[#131B2E] text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            Suppression List
          </button>
          <Link
            to="/campaigns"
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#131B2E] text-slate-300 hover:text-white border border-slate-800"
          >
            Campaigns →
          </Link>
        </div>
      </div>

      {toast && (
        <div
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
            toast.type === 'err'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {toast.text}
        </div>
      )}

      {activeTab === 'approvals' && (
        <div className="space-y-4">
          {/* Celery Queue Status & Batch Dispatch */}
          <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-500/15 border border-indigo-500/30 rounded-lg">
                  <Zap className="w-4 h-4 text-indigo-400" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white">Celery &amp; Redis Email Queue</div>
                  <div className="text-[11px] text-slate-400">
                    {queueMetrics?.status === 'healthy' ? 'Connected • 5/s Rate Limit' : 'Connecting...'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-5 text-xs">
                <div><span className="text-slate-500">Sent:</span> <strong className="text-emerald-400">{sentTotal}</strong></div>
                <div><span className="text-slate-500">Queued:</span> <strong className="text-indigo-400">{queuedTotal}</strong></div>
                <div><span className="text-slate-500">Pending:</span> <strong className="text-amber-400">{pendingTotal}</strong></div>
                <div><span className="text-slate-500">Failed:</span> <strong className="text-rose-400">{failedTotal}</strong></div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {pendingTotal > 0 && (
                <button
                  onClick={() => sendAllPendingMutation.mutate()}
                  disabled={sendAllPendingMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sendAllPendingMutation.isPending ? 'Dispatching...' : `Send All Pending (${pendingTotal})`}
                </button>
              )}
              {failedTotal > 0 && (
                <button
                  onClick={() => retryFailedMutation.mutate()}
                  disabled={retryFailedMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Retry Failed
                </button>
              )}
              <a
                href="http://127.0.0.1:8025"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-3 py-2 bg-[#131B2E] hover:bg-slate-800 text-slate-300 border border-slate-700 rounded-lg text-xs font-semibold"
              >
                Mailpit Inbox <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-2 bg-[#0E1424] p-2.5 rounded-xl border border-slate-800">
            {['PENDING', 'QUEUED', 'SENT', 'FAILED', 'REJECTED', ''].map((st) => (
              <button
                key={st || 'ALL'}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  statusFilter === st
                    ? 'bg-indigo-600 text-white'
                    : 'bg-[#131B2E] text-slate-400 hover:text-white'
                }`}
              >
                {st || 'ALL'}
              </button>
            ))}
          </div>

          {/* Approvals List */}
          {loadingApprovals ? (
            <div className="p-10 text-center text-xs text-slate-500">Loading outreach items...</div>
          ) : (approvals || []).length === 0 ? (
            <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-12 text-center text-xs text-slate-400">
              No outreach items with status <strong className="text-white">{statusFilter || 'ANY'}</strong>.
            </div>
          ) : (
            <div className="space-y-3">
              {(approvals || []).map((item) => (
                <div key={item.id} className="bg-[#0E1424] border border-slate-800 rounded-xl p-4 space-y-3 hover:border-slate-700 transition">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        {item.action_type === 'SEND_EMAIL' ? (
                          <Mail className="w-4 h-4 text-indigo-400" />
                        ) : (
                          <MessageCircle className="w-4 h-4 text-emerald-400" />
                        )}
                        <span className="text-sm font-bold text-white">{item.recipient_name}</span>
                        <span className="text-xs text-slate-400">({item.recipient_destination})</span>
                      </div>
                      {item.subject && (
                        <div className="text-xs font-semibold text-indigo-300 mt-1">Subject: {item.subject}</div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          item.status === 'SENT'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : item.status === 'PENDING'
                            ? 'bg-amber-500/15 text-amber-300'
                            : item.status === 'FAILED'
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-indigo-500/15 text-indigo-300'
                        }`}
                      >
                        {item.status}
                      </span>
                      {item.status === 'PENDING' && (
                        <>
                          <button
                            onClick={() => openEdit(item)}
                            className="p-1.5 rounded-lg bg-[#131B2E] hover:bg-slate-800 text-slate-300 border border-slate-700 cursor-pointer"
                            title="Edit Draft"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => approveMutation.mutate(item.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Send
                          </button>
                          <button
                            onClick={() => setRejectingItem(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="bg-[#090D16] border border-slate-800/80 rounded-lg p-3 text-xs text-slate-300 whitespace-pre-wrap max-h-40 overflow-y-auto">
                    {item.body_content}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'suppression' && (
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={suppressInput}
              onChange={(e) => setSuppressInput(e.target.value)}
              placeholder="Enter email or phone to permanently suppress..."
              className="flex-1 crm-input px-3 py-2 text-xs"
            />
            <button
              onClick={() => suppressInput.trim() && suppressMutation.mutate(suppressInput.trim())}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Ban className="w-3.5 h-3.5" /> Add to Do-Not-Contact
            </button>
          </div>
          <div className="divide-y divide-slate-800/70">
            {(suppressionList || []).map((s: any) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                <span className="text-white font-medium flex items-center gap-2">
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-400" /> {s.recipient}
                </span>
                <span className="text-slate-400">{s.reason} • {s.channel}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#0E1424] border border-slate-700 rounded-xl max-w-lg w-full p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Edit Outreach Draft</h3>
            <input
              type="text"
              value={editSubject}
              onChange={(e) => setEditSubject(e.target.value)}
              className="w-full crm-input px-3 py-2 text-xs"
              placeholder="Subject"
            />
            <textarea
              rows={7}
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              className="w-full crm-input px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setEditingItem(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  editMutation.mutate({ id: editingItem.id, subject: editSubject, body_content: editBody })
                }
                className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectingItem && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#0E1424] border border-slate-700 rounded-xl max-w-md w-full p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Reject Outreach Draft</h3>
            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full crm-input px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setRejectingItem(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => rejectMutation.mutate({ id: rejectingItem.id, reason: rejectReason })}
                className="px-4 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OutreachApprovals;
