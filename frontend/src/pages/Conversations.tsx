import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import { ConversationItem, MessageItem } from '../types';
import {
  MessageSquare,
  Mail,
  MessageCircle,
  Sparkles,
  Send,
  CheckCircle2,
} from 'lucide-react';

const Conversations: React.FC = () => {
  const queryClient = useQueryClient();
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const { data: conversations, isLoading } = useQuery<ConversationItem[]>({
    queryKey: ['conversations_list'],
    queryFn: async () => (await api.get('/outreach/conversations')).data,
    refetchInterval: 10000,
  });

  const activeId = selectedConvId || (conversations && conversations.length > 0 ? conversations[0].id : null);

  const { data: activeConv } = useQuery<any>({
    queryKey: ['conversation_detail', activeId],
    queryFn: async () => {
      if (!activeId) return null;
      return (await api.get(`/outreach/conversations/${activeId}`)).data;
    },
    enabled: Boolean(activeId),
  });

  const sendMessageMutation = useMutation({
    mutationFn: async (body: string) =>
      (await api.post(`/outreach/conversations/${activeId}/messages`, { body })).data,
    onSuccess: () => {
      setReplyText('');
      queryClient.invalidateQueries({ queryKey: ['conversation_detail', activeId] });
      queryClient.invalidateQueries({ queryKey: ['conversations_list'] });
      setToast('Reply sent!');
      setTimeout(() => setToast(null), 3000);
    },
  });

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <MessageSquare className="w-6 h-6 text-indigo-400" />
            Unified Multi-Channel Inbox
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Email &amp; WhatsApp conversation threads with AI intent classification and instant reply composer.
          </p>
        </div>
        {toast && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" /> {toast}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 h-[680px]">
        {/* Left: Threads List */}
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl overflow-hidden flex flex-col">
          <div className="p-3.5 border-b border-slate-800 bg-[#131B2E] text-xs font-bold text-slate-300 flex justify-between items-center">
            <span>Conversations Inbox</span>
            <span className="text-[11px] text-slate-400">{conversations?.length || 0} threads</span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
            {isLoading ? (
              <div className="p-6 text-center text-xs text-slate-500">Loading inbox...</div>
            ) : conversations?.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No active conversations yet. Once approved emails or WhatsApp messages are sent, threads appear here.
              </div>
            ) : (
              conversations?.map((c) => {
                const isSelected = c.id === activeId;
                return (
                  <button
                    key={c.id}
                    onClick={() => setSelectedConvId(c.id)}
                    className={`w-full p-3.5 cursor-pointer text-left transition-colors ${
                      isSelected ? 'bg-indigo-500/15 border-l-4 border-indigo-500' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {c.channel === 'EMAIL' ? (
                          <Mail className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        ) : (
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        )}
                        <span className="text-xs font-semibold text-white truncate">{c.subject || 'No Subject'}</span>
                      </div>
                      <span className="text-[10px] text-slate-500 shrink-0 ml-2">
                        {new Date(c.last_message_at).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 flex justify-between">
                      <span>{c.channel}</span>
                      <span>{c.messages_count} messages</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Messages Thread View + Reply Composer */}
        <div className="md:col-span-2 bg-[#0E1424] border border-slate-800 rounded-xl flex flex-col overflow-hidden">
          {activeConv ? (
            <>
              <div className="p-4 border-b border-slate-800 bg-[#131B2E] flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">{activeConv.subject}</h3>
                  <span className="text-xs text-slate-400">Channel: {activeConv.channel}</span>
                </div>
                <span className="text-xs bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold px-2.5 py-0.5 rounded-full">
                  {activeConv.status}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#090D16]/60">
                {activeConv.messages?.map((msg: MessageItem) => {
                  const isOutbound = msg.direction === 'OUTBOUND';
                  return (
                    <div key={msg.id} className={`flex flex-col ${isOutbound ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-lg p-3.5 rounded-xl text-xs leading-relaxed ${
                          isOutbound
                            ? 'bg-indigo-600 text-white'
                            : 'bg-[#131B2E] border border-slate-700 text-slate-200'
                        }`}
                      >
                        <div className={`text-[10px] font-semibold mb-1 ${isOutbound ? 'text-indigo-200' : 'text-emerald-400'}`}>
                          {isOutbound ? 'You' : msg.sender}
                        </div>
                        <div className="whitespace-pre-wrap">{msg.body}</div>
                        {msg.ai_classification && (
                          <div className="mt-2 pt-2 border-t border-slate-700/60 flex items-center justify-between gap-2 text-[10px] text-indigo-300">
                            <span>Intent: {msg.ai_classification}</span>
                            {msg.suggested_reply && (
                              <button
                                onClick={() => setReplyText(msg.suggested_reply || '')}
                                className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:underline cursor-pointer"
                              >
                                <Sparkles className="w-3 h-3" /> Use Suggested Reply
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500 mt-1">
                        {new Date(msg.created_at).toLocaleTimeString()}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Interactive Reply Composer */}
              <div className="p-3.5 border-t border-slate-800 bg-[#0E1424] flex items-end gap-2">
                <textarea
                  rows={2}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a reply to this thread..."
                  className="flex-1 crm-input px-3 py-2 text-xs resize-none"
                />
                <button
                  onClick={() => replyText.trim() && sendMessageMutation.mutate(replyText)}
                  disabled={!replyText.trim() || sendMessageMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sendMessageMutation.isPending ? 'Sending...' : 'Send'}
                </button>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 p-8">
              <MessageSquare className="w-10 h-10 mb-2 text-slate-700" />
              <p className="text-sm font-medium">Select a conversation thread to view &amp; reply</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Conversations;
