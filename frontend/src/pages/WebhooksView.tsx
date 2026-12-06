import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import { Webhook, Plus, Trash2, Zap, CheckCircle2, ShieldCheck } from 'lucide-react';

const WebhooksView: React.FC = () => {
  const queryClient = useQueryClient();
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState('lead.discovered,email.opened,email.replied');
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const { data: subs } = useQuery<any[]>({
    queryKey: ['webhook_subscriptions'],
    queryFn: async () => (await api.get('/webhooks/subscriptions')).data,
  });

  const { data: deliveries } = useQuery<any[]>({
    queryKey: ['webhook_deliveries'],
    queryFn: async () => (await api.get('/webhooks/deliveries')).data,
    refetchInterval: 10000,
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/webhooks/subscriptions', {
          target_url: url,
          event_types: events.split(',').map((e) => e.trim()).filter(Boolean),
        })
      ).data,
    onSuccess: () => {
      setUrl('');
      queryClient.invalidateQueries({ queryKey: ['webhook_subscriptions'] });
      notify('Webhook subscription created!');
    },
  });

  const testMutation = useMutation({
    mutationFn: async (id: string) => (await api.post(`/webhooks/subscriptions/${id}/test`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['webhook_deliveries'] });
      notify('Test ping dispatched!');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/webhooks/subscriptions/${id}`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['webhook_subscriptions'] });
      notify('Subscription deleted.');
    },
  });

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-5">
        <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
          <Webhook className="w-6 h-6 text-indigo-400" />
          Webhooks &amp; Real-Time Event Bus
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Subscribe external CRMs, Slack, or custom endpoints to lead, email open, and reply events with HMAC-SHA256 signing.
        </p>
      </div>

      {toast && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {toast}
        </div>
      )}

      {/* Create Subscription */}
      <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">Add Outbound Webhook</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://your-crm.com/webhook"
            className="md:col-span-2 crm-input px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={events}
            onChange={(e) => setEvents(e.target.value)}
            placeholder="lead.discovered,email.replied"
            className="crm-input px-3 py-2 text-xs"
          />
          <button
            onClick={() => url.trim() && createMutation.mutate()}
            disabled={!url.trim() || createMutation.isPending}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" /> Add Webhook
          </button>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          Inbound Webhook Ingest Endpoint: <code className="text-indigo-300">/api/v1/webhooks/ingest</code>
        </div>
      </div>

      {/* Active Subscriptions */}
      <div className="bg-[#0E1424] border border-slate-800 rounded-xl overflow-hidden">
        <div className="p-3.5 border-b border-slate-800 bg-[#131B2E] text-xs font-bold text-slate-300">
          Active Subscriptions ({subs?.length ?? 0})
        </div>
        <div className="divide-y divide-slate-800/70">
          {(subs || []).length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No webhook subscriptions yet.</div>
          ) : (
            (subs || []).map((s: any) => (
              <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-white">{s.target_url}</div>
                  <div className="text-slate-400 mt-0.5">
                    Events: {Array.isArray(s.event_types) ? s.event_types.join(', ') : s.event_types}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => testMutation.mutate(s.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 rounded-lg font-semibold cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" /> Test Ping
                  </button>
                  <button
                    onClick={() => deleteMutation.mutate(s.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 rounded-lg font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Recent Deliveries */}
      <div className="bg-[#0E1424] border border-slate-800 rounded-xl overflow-hidden">
        <div className="p-3.5 border-b border-slate-800 bg-[#131B2E] text-xs font-bold text-slate-300">
          Recent Delivery Audit Log ({deliveries?.length ?? 0})
        </div>
        <div className="divide-y divide-slate-800/70 max-h-72 overflow-y-auto">
          {(deliveries || []).length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No webhook deliveries recorded yet.</div>
          ) : (
            (deliveries || []).map((d: any) => (
              <div key={d.id} className="p-3.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-white">{d.event_type}</span>
                  <span className="text-slate-400 ml-2">Status: {d.status_code || d.status}</span>
                </div>
                <span className="text-[11px] text-slate-500">
                  {d.created_at ? new Date(d.created_at).toLocaleString() : ''}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default WebhooksView;
