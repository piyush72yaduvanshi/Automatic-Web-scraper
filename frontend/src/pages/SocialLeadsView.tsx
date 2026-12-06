import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import { Inbox, Plus, MessageSquare, Users, CheckCircle2 } from 'lucide-react';

const SocialLeadsView: React.FC = () => {
  const queryClient = useQueryClient();
  const [platform, setPlatform] = useState('INSTAGRAM');
  const [handle, setHandle] = useState('');
  const [notes, setNotes] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const { data: stats } = useQuery<any>({
    queryKey: ['social_leads_stats'],
    queryFn: async () => (await api.get('/social-leads/stats')).data,
  });

  const { data: leadsData } = useQuery<any>({
    queryKey: ['social_leads_list'],
    queryFn: async () => (await api.get('/social-leads/')).data,
    refetchInterval: 15000,
  });

  const { data: inboundData } = useQuery<any>({
    queryKey: ['social_inbound_messages'],
    queryFn: async () => (await api.get('/social-leads/inbound-messages')).data,
    refetchInterval: 15000,
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/social-leads/manual', {
          platform,
          username_or_handle: handle,
          notes,
        })
      ).data,
    onSuccess: () => {
      setHandle('');
      setNotes('');
      queryClient.invalidateQueries({ queryKey: ['social_leads_list'] });
      queryClient.invalidateQueries({ queryKey: ['social_leads_stats'] });
      setToast('Social lead captured!');
      setTimeout(() => setToast(null), 3000);
    },
  });

  const socialLeads = leadsData?.items || leadsData || [];
  const inboundMsgs = inboundData?.items || inboundData || [];

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-5">
        <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
          <Inbox className="w-6 h-6 text-indigo-400" />
          Social Inbound Leads &amp; Engagement Capture
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Leads and inbound DMs/comments captured from Instagram, Facebook, LinkedIn, X, and WhatsApp webhooks.
        </p>
      </div>

      {toast && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {toast}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 font-semibold flex items-center justify-between">
            <span>CAPTURED SOCIAL LEADS</span>
            <Users className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-1">{stats?.total_leads ?? socialLeads.length}</div>
        </div>
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 font-semibold flex items-center justify-between">
            <span>INBOUND MESSAGES</span>
            <MessageSquare className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-1">{inboundMsgs.length}</div>
        </div>
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-4 space-y-2">
          <div className="text-xs text-slate-400 font-semibold">QUICK CAPTURE LEAD</div>
          <div className="flex gap-2">
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="crm-input px-2 py-1.5 text-xs"
            >
              <option value="INSTAGRAM">IG</option>
              <option value="FACEBOOK">FB</option>
              <option value="LINKEDIN">LI</option>
              <option value="WHATSAPP">WA</option>
            </select>
            <input
              type="text"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="@handle or phone"
              className="flex-1 crm-input px-2.5 py-1.5 text-xs"
            />
            <button
              onClick={() => handle.trim() && createMutation.mutate()}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl overflow-hidden">
          <div className="p-3.5 border-b border-slate-800 bg-[#131B2E] text-xs font-bold text-slate-300">
            Social Leads ({socialLeads.length})
          </div>
          <div className="divide-y divide-slate-800/70 max-h-96 overflow-y-auto">
            {socialLeads.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No social leads captured yet.</div>
            ) : (
              socialLeads.map((l: any) => (
                <div key={l.id} className="p-3.5 text-xs flex justify-between items-center">
                  <div>
                    <div className="font-semibold text-white">{l.full_name || l.username_or_handle || l.handle}</div>
                    <div className="text-slate-400">{l.platform} • {l.status || 'NEW'}</div>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {l.created_at ? new Date(l.created_at).toLocaleDateString() : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-[#0E1424] border border-slate-800 rounded-xl overflow-hidden">
          <div className="p-3.5 border-b border-slate-800 bg-[#131B2E] text-xs font-bold text-slate-300">
            Inbound Messages Feed ({inboundMsgs.length})
          </div>
          <div className="divide-y divide-slate-800/70 max-h-96 overflow-y-auto">
            {inboundMsgs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No inbound social messages yet.</div>
            ) : (
              inboundMsgs.map((m: any) => (
                <div key={m.id} className="p-3.5 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="font-semibold text-emerald-400">{m.sender_contact}</span>
                    <span className="text-slate-500">{m.channel}</span>
                  </div>
                  <div className="text-slate-300">{m.message_body}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SocialLeadsView;
