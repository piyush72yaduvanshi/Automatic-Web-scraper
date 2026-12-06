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
  Layers,
  CheckCircle2,
  UserCheck,
  Terminal,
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
      to: '/docs',
    },
  ];

  const steps = [
    {
      num: '01',
      title: 'Discover & Deduplicate',
      desc: 'Target any niche & city (General or Without-Website mode). Duplicate businesses are automatically skipped before enrichment.',
      icon: Search,
    },
    {
      num: '02',
      title: 'Track, Follow Up & Hand Off',
      desc: 'Outbound emails embed 1x1 open tracking. Unreplied leads get 7-day reminders for 3 weeks; replies jump to Human Manual.',
      icon: UserCheck,
    },
    {
      num: '03',
      title: 'Integrate via SDK & Webhooks',
      desc: 'Connect your own PHP, Node.js, or Python apps with HMAC-SHA256 signed webhooks and real-time REST endpoints.',
      icon: Terminal,
    },
  ];

  return (
    <div className="min-h-screen bg-[#070A12] text-slate-100 flex flex-col relative overflow-x-hidden">
      {/* Subtle Ambient Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[900px] h-[420px] rounded-full bg-indigo-600/15 blur-[130px]" />
        <div className="absolute top-1/3 -right-40 w-[500px] h-[400px] rounded-full bg-cyan-500/10 blur-[120px]" />
      </div>

      {/* Standalone Sticky Glass Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070A12]/85 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-blue-500 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-white tracking-tight text-sm leading-none">
                AI Sales &amp; CRM OS
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">MINDMANTHAN Platform</div>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-400">
            <a href="#features" className="hover:text-white transition">Features</a>
            <a href="#workflow" className="hover:text-white transition">How It Works</a>
            <Link to="/docs" className="hover:text-white transition">SDK &amp; Webhooks</Link>
            <Link to="/settings" className="hover:text-white transition">API Settings</Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              to="/docs"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-900/80 border border-slate-800 rounded-xl transition"
            >
              <Code2 className="w-3.5 h-3.5 text-indigo-400" /> Docs
            </Link>
            <Link
              to="/panel"
              className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-indigo-500/25 transition"
            >
              <LayoutDashboard className="w-4 h-4" />
              Dashboard
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-6 py-12 space-y-20">
        {/* Hero Section */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0E1424]/95 via-[#111A2E]/95 to-[#0A0F1C]/95 border border-slate-800/90 p-8 md:p-14 shadow-2xl">
          <div className="max-w-3xl space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" /> Gemini 4 Hydrogen • Native Celery Outreach • Zero n8n
            </div>

            <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight leading-[1.12] bg-gradient-to-r from-white via-slate-100 to-indigo-200 bg-clip-text text-transparent">
              Autonomous Lead Discovery, Outreach &amp; CRM — All in One OS
            </h1>

            <p className="text-sm md:text-base text-slate-400 leading-relaxed max-w-2xl">
              Discover businesses with or without websites, extract verified Email, WhatsApp &amp; Telegram contacts, automate 3-week follow-up reminders, take over replies in Human Manual, and integrate anywhere via Webhooks &amp; SDKs.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/panel"
                className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-indigo-500/30 transition"
              >
                Open Dashboard Panel <ArrowRight className="w-4 h-4" />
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
                <Code2 className="w-4 h-4" /> SDK &amp; Webhook Docs
              </Link>
            </div>
          </div>

          {/* Live Telemetry Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-10 pt-8 border-t border-slate-800/80">
            <div className="bg-[#0B0F19]/60 border border-slate-800/80 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Discovered Leads</div>
              <div className="text-2xl font-bold text-white tabular-nums mt-1">{stats?.total_leads ?? 0}</div>
            </div>
            <div className="bg-[#0B0F19]/60 border border-slate-800/80 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Verified Emails</div>
              <div className="text-2xl font-bold text-indigo-400 tabular-nums mt-1">{stats?.emails_found ?? 0}</div>
            </div>
            <div className="bg-[#0B0F19]/60 border border-slate-800/80 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Phone Contacts</div>
              <div className="text-2xl font-bold text-emerald-400 tabular-nums mt-1">{stats?.phones_found ?? 0}</div>
            </div>
            <div className="bg-[#0B0F19]/60 border border-slate-800/80 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Webhook Security</div>
              <div className="text-sm font-bold text-slate-200 flex items-center gap-1.5 mt-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" /> HMAC-SHA256 Signed
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="workflow" className="space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="text-xs font-bold uppercase tracking-widest text-indigo-400">How It Works</div>
            <h2 className="text-2xl md:text-3xl font-bold text-white">From Raw Map Listing to Closed Deal</h2>
            <p className="text-xs md:text-sm text-slate-400">
              Every stage is automated, deduplicated, and transparent — with full human control whenever a prospect replies.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {steps.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.num} className="bg-[#0E1424] border border-slate-800 rounded-2xl p-6 space-y-3 relative">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-1 rounded-lg">
                      STEP {s.num}
                    </span>
                    <Icon className="w-5 h-5 text-slate-400" />
                  </div>
                  <h3 className="text-base font-bold text-white">{s.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{s.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Feature Grid */}
        <section id="features" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-emerald-400">Platform Capabilities</div>
              <h2 className="text-2xl md:text-3xl font-bold text-white mt-1">Everything Your Growth Team Needs</h2>
            </div>
            <Link to="/panel" className="text-xs font-semibold text-indigo-400 hover:underline inline-flex items-center gap-1">
              Explore Full Panel <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <Link
                  key={f.title}
                  to={f.to}
                  className="bg-[#0E1424] border border-slate-800 hover:border-indigo-500/50 rounded-2xl p-6 space-y-3 transition-all group hover:-translate-y-0.5"
                >
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition">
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
        </section>

        {/* Bottom CTA */}
        <section className="rounded-3xl bg-gradient-to-r from-indigo-950/70 via-[#131B2E] to-slate-900 border border-indigo-500/30 p-8 md:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-xl md:text-2xl font-bold text-white">Ready to launch your next campaign?</h2>
            <p className="text-xs md:text-sm text-slate-300">
              Jump straight into the Command Center Panel to scrape leads, configure API keys, or test Webhooks &amp; SDKs.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/panel"
              className="inline-flex items-center gap-2 px-5 py-3 bg-white text-slate-950 hover:bg-slate-200 text-xs font-extrabold rounded-xl transition"
            >
              <LayoutDashboard className="w-4 h-4" /> Go to Dashboard
            </Link>
            <Link
              to="/docs"
              className="inline-flex items-center gap-2 px-5 py-3 bg-indigo-600/30 hover:bg-indigo-600/40 text-indigo-200 border border-indigo-400/30 text-xs font-bold rounded-xl transition"
            >
              Read API Docs
            </Link>
          </div>
        </section>
      </main>

      {/* Full Multi-Column Footer */}
      <footer className="relative z-10 border-t border-slate-800/80 bg-[#070A12] mt-12">
        <div className="max-w-6xl mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
                <Layers className="w-4 h-4" />
              </div>
              <span className="font-bold text-white text-sm">AI Sales &amp; CRM OS</span>
            </div>
            <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
              MINDMANTHAN SOFTWARE SOLUTIONS — Believe Achieve Become. End-to-end B2B lead discovery, multi-source contact enrichment, 3-week automated follow-ups, and CRM orchestration.
            </p>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" /> All Systems Operational
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-300">Platform</div>
            <ul className="space-y-2 text-xs text-slate-400">
              <li><Link to="/panel" className="hover:text-white transition">Dashboard Panel</Link></li>
              <li><Link to="/discovery" className="hover:text-white transition">Lead Discovery</Link></li>
              <li><Link to="/email-tracker" className="hover:text-white transition">Email Tracker &amp; Manual</Link></li>
              <li><Link to="/storage" className="hover:text-white transition">AI Multimodal Studio</Link></li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-300">Developers</div>
            <ul className="space-y-2 text-xs text-slate-400">
              <li><Link to="/docs" className="hover:text-white transition">SDK &amp; Webhook Docs</Link></li>
              <li><Link to="/webhooks" className="hover:text-white transition">Webhook Subscriptions</Link></li>
              <li><Link to="/settings" className="hover:text-white transition">API Keys &amp; Settings</Link></li>
              <li><Link to="/monitoring" className="hover:text-white transition">Infrastructure Monitor</Link></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800/70">
          <div className="max-w-6xl mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>© {new Date().getFullYear()} MINDMANTHAN SOFTWARE SOLUTIONS. All rights reserved.</span>
            <span>Built with FastAPI, Celery, PostgreSQL, Gemini 4 &amp; React</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
