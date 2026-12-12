import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import {
  Zap,
  Globe,
  MessageCircle,
  Calendar,
  Ban,
  CheckCircle2,
  Sliders,
  ExternalLink,
  Copy,
} from 'lucide-react';

export const ClientCrewTab: React.FC<{ onNotify: (type: 'ok' | 'err', msg: string) => void }> = ({ onNotify }) => {
  const qc = useQueryClient();
  const { hasPermission } = useAuth();
  const isAdmin = hasPermission('*');

  const [cityFilter, setCityFilter] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [limit, setLimit] = useState(7);
  const [liveAudit, setLiveAudit] = useState(false);
  const [crewResults, setCrewResults] = useState<any[]>([]);
  const [bookerDraft, setBookerDraft] = useState<any>(null);

  // Profile form state
  const [pitchLang, setPitchLang] = useState('Hinglish');
  const [bookingLink, setBookingLink] = useState('');
  const [primaryService, setPrimaryService] = useState('');

  const { data: profileData } = useQuery({
    queryKey: ['client-crew-profile'],
    queryFn: async () => (await api.get('/growth/client-crew/profile')).data,
  });

  const { data: trackerData } = useQuery({
    queryKey: ['client-crew-report'],
    queryFn: async () => (await api.get('/growth/client-crew/report')).data,
  });

  useEffect(() => {
    if (profileData) {
      setPitchLang(profileData.pitch_language || 'Hinglish');
      setBookingLink(profileData.booking_link || '');
      setPrimaryService((profileData.services && profileData.services[0]) || '');
    }
  }, [profileData]);

  const saveProfileMut = useMutation({
    mutationFn: async () =>
      (
        await api.put('/growth/client-crew/profile', {
          pitch_language: pitchLang,
          booking_link: bookingLink,
          services: primaryService ? [primaryService, ...(profileData?.services?.slice(1) || [])] : profileData?.services,
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['client-crew-profile'] });
      onNotify('ok', 'Client Crew profile & booking link saved.');
    },
    onError: (e: any) => onNotify('err', e?.response?.data?.detail || 'Failed to save profile'),
  });

  const runCrewMut = useMutation({
    mutationFn: async () =>
      (
        await api.post('/growth/client-crew/run', {
          limit,
          city: cityFilter.trim() || null,
          category: catFilter.trim() || null,
          run_live_audit: liveAudit,
        })
      ).data,
    onSuccess: (data) => {
      setCrewResults(data.items || []);
      qc.invalidateQueries({ queryKey: ['client-crew-report'] });
      onNotify('ok', data.message || `Audited ${data.items?.length || 0} leads!`);
    },
    onError: (e: any) => onNotify('err', e?.response?.data?.detail || 'Crew run failed'),
  });

  const bookerMut = useMutation({
    mutationFn: async (leadId: string) => (await api.post('/growth/client-crew/book', { lead_id: leadId })).data,
    onSuccess: (data) => {
      setBookerDraft(data);
      qc.invalidateQueries({ queryKey: ['client-crew-report'] });
      onNotify('ok', `Booker drafted calendar reply for ${data.business_name}`);
    },
  });

  const markStatusMut = useMutation({
    mutationFn: async ({ leadId, action }: { leadId: string; action: string }) =>
      (await api.post('/growth/client-crew/mark-status', { lead_id: leadId, status_action: action })).data,
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['client-crew-report'] });
      onNotify('ok', `Lead status updated: ${d.outreach_stage}`);
    },
  });

  const totals = trackerData?.totals || {};

  return (
    <div className="space-y-6">
      {/* Tracker Summary */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: 'Total Leads', val: totals.total ?? 0, color: 'text-[#171525]' },
          { label: 'Pitches Sent', val: totals.sent ?? 0, color: 'text-[#7057D9]' },
          { label: 'Replied', val: totals.replied ?? 0, color: 'text-[#2F5BFF]' },
          { label: 'Booked / Hot', val: totals.booked_or_hot ?? 0, color: 'text-[#16865C]' },
          { label: 'Stopped (Opt-Out)', val: totals.stopped ?? 0, color: 'text-[#D84F5B]' },
        ].map((m) => (
          <div key={m.label} className="mm-card p-4">
            <div className="text-[11px] font-bold uppercase text-[#77738C]">{m.label}</div>
            <div className={`text-2xl font-extrabold mt-1 ${m.color}`}>{m.val}</div>
          </div>
        ))}
      </div>

      {/* Crew Controls & Profile */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="mm-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#171525]">
            <Sliders className="w-4 h-4 text-[#7057D9]" /> Pitcher &amp; Booker Profile
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-[#77738C] mb-1">Pitch Language</label>
            <select
              aria-label="Pitch Language"
              value={pitchLang}
              onChange={(e) => setPitchLang(e.target.value)}
              className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
            >
              <option value="Hinglish">Hinglish (Local India B2B)</option>
              <option value="English">English (Formal)</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-[#77738C] mb-1">Google Calendar Booking Link</label>
            <input
              value={bookingLink}
              onChange={(e) => setBookingLink(e.target.value)}
              placeholder="https://calendar.app.google/..."
              className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-[#77738C] mb-1">Primary Offer + Price</label>
            <input
              value={primaryService}
              onChange={(e) => setPrimaryService(e.target.value)}
              className="w-full px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
            />
          </div>
          {isAdmin && (
            <button
              onClick={() => saveProfileMut.mutate()}
              disabled={saveProfileMut.isPending}
              className="w-full py-2 rounded-xl bg-[#ECE8FF] hover:bg-[#7057D9] hover:text-white text-[#7057D9] text-xs font-bold transition"
            >
              Save Crew Profile
            </button>
          )}
        </div>

        <div className="lg:col-span-2 mm-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#171525] flex items-center gap-2">
                <Zap className="w-4 h-4 text-[#7057D9]" /> Run 6-Agent AI Client Finder Crew
              </h2>
              <p className="text-xs text-[#77738C]">
                Scout &rarr; Auditor (10 HTML Checks) &rarr; Pitcher (wa.me + Email) &rarr; Chaser (Day 3/7/14). Max 20/day for WhatsApp safety; drafts only.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              placeholder="Category (e.g. Car Rental)"
              className="px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
            />
            <input
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              placeholder="City (e.g. Pune, Lucknow)"
              className="px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
            />
            <input
              type="number"
              min={1}
              max={20}
              value={limit}
              onChange={(e) => setLimit(Math.min(20, Math.max(1, Number(e.target.value))))}
              className="px-3 py-2 bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl text-xs text-[#171525]"
            />
            <button
              onClick={() => runCrewMut.mutate()}
              disabled={runCrewMut.isPending}
              className="py-2 mm-btn-primary text-xs disabled:opacity-50"
            >
              {runCrewMut.isPending ? 'Auditing...' : 'Run Crew (Drafts Only)'}
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#6B6B78] cursor-pointer">
            <input
              type="checkbox"
              checked={liveAudit}
              onChange={(e) => setLiveAudit(e.target.checked)}
              className="rounded border-[#E8E4F3]"
            />
            <span>Run live HTTP 10-point website check on each lead&apos;s URL (slower on large batches)</span>
          </label>
        </div>
      </div>

      {/* Booker Draft Banner */}
      {bookerDraft && (
        <div className="mm-card p-5 bg-[#ECE8FF]/50 border-[#7057D9] space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-sm font-bold text-[#6904F2] flex items-center gap-2">
              <Calendar className="w-4 h-4" /> Booker Reply Ready for {bookerDraft.business_name}
            </div>
            {bookerDraft.wa_link && (
              <a
                href={bookerDraft.wa_link}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-lg bg-[#16865C] text-white text-xs font-bold inline-flex items-center gap-1"
              >
                <MessageCircle className="w-3.5 h-3.5" /> Open in WhatsApp <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
          <p className="text-xs text-[#171525] bg-white p-3 rounded-xl border border-[#E8E4F3]">{bookerDraft.reply_text}</p>
        </div>
      )}

      {/* Audited Leads & Today's Top 20 Pitches */}
      <div className="space-y-3">
        {crewResults.map((item, idx) => (
          <div key={item.lead_id} className="mm-card p-5 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#7057D9] text-white text-[10px] font-extrabold">
                    #{idx + 1} &bull; Gap Score {item.gap_score}/10
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#D69A32]/15 text-[#D69A32] text-[10px] font-bold">
                    {item.biggest_gap}
                  </span>
                  <span className="text-[11px] text-[#77738C] flex items-center gap-1">
                    <Globe className="w-3 h-3" /> {item.website || 'No Website'} &bull; {item.city || 'India'}
                  </span>
                </div>
                <h3 className="text-base font-bold text-[#171525] mt-1.5">{item.business_name}</h3>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                {item.wa_link && (
                  <a
                    href={item.wa_link}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-[#16865C] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Tap to Send WhatsApp
                  </a>
                )}
                <button
                  onClick={() => markStatusMut.mutate({ leadId: item.lead_id, action: 'sent' })}
                  className="px-3 py-1.5 rounded-xl bg-[#F0EDFF] text-[#7057D9] text-xs font-bold inline-flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Mark Sent
                </button>
                <button
                  onClick={() => bookerMut.mutate(item.lead_id)}
                  className="px-3 py-1.5 rounded-xl bg-[#2F5BFF] text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <Calendar className="w-3.5 h-3.5" /> Yes &rarr; Booker
                </button>
                <button
                  onClick={() => markStatusMut.mutate({ leadId: item.lead_id, action: 'no' })}
                  className="px-3 py-1.5 rounded-xl bg-[#D84F5B]/15 text-[#D84F5B] text-xs font-bold inline-flex items-center gap-1"
                >
                  <Ban className="w-3.5 h-3.5" /> Stop
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl p-3 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[#7057D9]">
                  <span>WhatsApp Pitch</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(item.whatsapp_text);
                      onNotify('ok', 'WhatsApp pitch copied!');
                    }}
                    className="inline-flex items-center gap-1 text-[#6B6B78] hover:text-[#171525]"
                  >
                    <Copy className="w-3 h-3" /> Copy
                  </button>
                </div>
                <p className="text-xs text-[#171525] leading-relaxed">{item.whatsapp_text}</p>
              </div>

              <div className="bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl p-3 space-y-1">
                <div className="text-[10px] font-bold uppercase text-[#2F5BFF]">
                  Chaser Plan (Day 3 / 7 / 14)
                </div>
                <ul className="space-y-1 text-[11px] text-[#6B6B78]">
                  {(item.followups || []).map((f: any) => (
                    <li key={f.day}>
                      <strong className="text-[#171525]">{f.day} ({f.date}):</strong> {f.message}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ))}

        {crewResults.length === 0 && (
          <div className="mm-card p-10 text-center text-xs text-[#77738C]">
            Click <strong>Run Crew (Drafts Only)</strong> above to audit leads, rank by Website Gap Score (0–10), and generate personalized Hinglish/English WhatsApp + Email pitches with Day 3/7/14 follow-ups.
          </div>
        )}
      </div>
    </div>
  );
};
