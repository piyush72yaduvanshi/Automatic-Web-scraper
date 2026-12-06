import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api';
import {
  Sparkles,
  Search,
  MailOpen,
  Bot,
  Webhook,
  Code2,
  ArrowRight,
  ShieldCheck,
  Zap,
  Globe,
  LayoutDashboard,
} from 'lucide-react';

const LandingPage: React.FC = () => {
  const { data: stats } = useQuery<any>({
    queryKey: ['landing_stats'],
    queryFn: async () => (await api.get('/stats')).data,
  });

  const features = [
    {
      icon: Search,
      title: 'Maps Discovery + No-Website Mode',
      desc: 'Scrape local businesses from Google Maps with strict duplicate skipping, plus a dedicated Without-Website filter.',
      to: '/discovery',
    },
    {
      icon: Globe,
      title: 'Email, WhatsApp & Telegram Radar',
      desc: 'Multi-source crawler extracts verified emails, phone numbers, WhatsApp links/numbers, Telegram handles, and socials.',
      to: '/leads',
    },
    {
      icon: MailOpen,
      title: '3-Week Auto Follow-Up & Human Manual',
      desc: 'Tracks email opens, sends 7-day reminders up to 3 weeks, moves replies to Human Manual, and queues cold leads for removal.',
      to: '/email-tracker',
    },
    {
      icon: Bot,
      title: 'Gemini 4 & Multimodal Studio',
      desc: 'Powered by Gemini 4 Hydrogen/Neon/Carbon, OpenRouter, Gemini 2.5 Flash Image, 3.1 Flash TTS audio, and Veo video.',
      to: '/storage',
    },
    {
      icon: Webhook,
      title: 'Real-Time HMAC Webhooks',
      desc: 'Subscribe external CRMs to lead.discovered, email.opened, and email.replied events with SHA-256 verification.',
      to: '/webhooks',
    },
    {
      icon: Code2,
      title: 'Python, JS & PHP SDKs',
      desc: 'Zero-dependency official SDKs for ingesting leads, running AI qualification, and dispatching tracked outreach.',
      to: '/sdk-docs',
    },
  ];

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex flex-col">
      {/* Standalone Top Navbar (No Sidebar) */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B0F19]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/30">
              <Bot className="w-4 h-4" />
            </div>
            <span className="font-bold text-white tracking-tight text-sm">
              AI Sales &amp; CRM OS
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/docs"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white transition"
            >
              <Code2 className="w-3.5 h-3.5 text-indigo-400" /> Docs
            </Link>
            <Link
              to="/panel"
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-indigo-500/25 transition"
            >
              <LayoutDashboard className="w-4 h-4" />
              Dashboard
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 space-y-10">
        {/* Hero */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0E1424] via-[#131B2E] to-[#0B0F19] border border-slate-800 p-8 md:p-12">
          <div className="max-w-3xl space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" /> AI Sales &amp; CRM Operating System v2.5
            </div>
            <h1 className="text-3xl md:text-5xl font-extrabold text-white tracking-tight leading-tight">
              Autonomous Lead Discovery, Outreach &amp; CRM — All in One OS
            </h1>
            <p className="text-sm md:text-base text-slate-400 leading-relaxed">
              Built for agencies and B2B growth teams: discover businesses with or without websites, extract Email/WhatsApp/Telegram, automate 3-week follow-ups, take over replies in Human Manual, and integrate any CRM via Webhooks &amp; SDKs.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/panel"
                className="inline-flex items-center gap-2 px-5 py-3 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-indigo-500/25 transition"
              >
                Open Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/discovery"
                className="inline-flex items-center gap-2 px-5 py-3 bg-[#0B0F19] hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-bold rounded-xl transition"
              >
                <Zap className="w-4 h-4 text-amber-400" /> Launch Discovery Scan
              </Link>
              <Link
                to="/docs"
                className="inline-flex items-center gap-2 px-5 py-3 bg-[#0B0F19] hover:bg-slate-800 text-emerald-300 border border-emerald-500/30 text-xs font-bold rounded-xl transition"
              >
                <Code2 className="w-4 h-4" /> Webhook &amp; SDK Docs
              </Link>
            </div>
          </div>

          {/* Live Telemetry Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8 pt-6 border-t border-slate-800/80">
            <div>
              <div className="text-xs text-slate-500">Discovered Leads</div>
              <div className="text-2xl font-bold text-white tabular-nums">{stats?.total_leads ?? 0}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Verified Emails</div>
              <div className="text-2xl font-bold text-indigo-400 tabular-nums">{stats?.emails_found ?? 0}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Phone Contacts</div>
              <div className="text-2xl font-bold text-emerald-400 tabular-nums">{stats?.phones_found ?? 0}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Security</div>
              <div className="text-sm font-bold text-slate-200 flex items-center gap-1.5 mt-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" /> HMAC-SHA256 Signed
              </div>
            </div>
          </div>
        </div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <Link
                key={f.title}
                to={f.to}
                className="bg-[#0E1424] border border-slate-800 hover:border-indigo-500/50 rounded-xl p-5 space-y-2.5 transition-all group"
              >
                <div className="w-9 h-9 rounded-lg bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-400">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-white group-hover:text-indigo-300 transition">
                  {f.title}
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">{f.desc}</p>
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
};

export default LandingPage;
