import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api';
import {
  Sparkles,
  Search,
  Bot,
  Code2,
  ArrowRight,
  ShieldCheck,
  LayoutDashboard,
  CheckCircle2,
  Target,
  Clock,
  Briefcase,
  Layers,
  Lock,
  Mail,
  Phone,
  MapPin,
} from 'lucide-react';

const LandingPage: React.FC = () => {
  const { data: stats } = useQuery<any>({
    queryKey: ['landing_stats'],
    queryFn: async () => (await api.get('/stats')).data,
  });

  const productFamilies = [
    {
      code: 'MM-HRMS',
      name: 'HRMS & Payroll Automation',
      audience: 'SMEs, multi-location employers & HR teams',
      signals: 'Hiring surges, manual attendance/payroll pain, HRMS demo requests',
    },
    {
      code: 'MM-ERP',
      name: 'ERP & Office Management',
      audience: 'Factories, distributors & multi-branch operations',
      signals: 'Disconnected spreadsheets, manual approvals, inventory bottlenecks',
    },
    {
      code: 'MM-WEB',
      name: 'Website Development',
      audience: 'Startups, local businesses & service providers',
      signals: 'No website found on Maps, outdated UX, redesign RFPs',
    },
    {
      code: 'MM-MOB',
      name: 'Mobile App Development',
      audience: 'Consumer brands, FinTech, EdTech & field-force teams',
      signals: 'Android/iOS app RFPs, launch announcements, mobile initiatives',
    },
    {
      code: 'MM-CUSTOM',
      name: 'Custom Software & AI Automation',
      audience: 'Operations-heavy B2B teams & agencies',
      signals: 'API integration needs, legacy modernization, workflow automation',
    },
    {
      code: 'MM-SEO',
      name: 'Digital Marketing & Technical SEO',
      audience: 'D2C brands, SaaS & multi-city clinics',
      signals: 'Organic traffic decline, SEO agency RFPs, paid acquisition hiring',
    },
  ];

  const agentTeams = [
    { group: 'Executive & Qualification', agents: 'AG-01 Growth Officer • AG-02 Senior BDE Head (25+ yr persona)', role: 'Sets project priorities, ICP rules, G1–G6 gates & Sales-Qualified Hot handoff.' },
    { group: 'Discovery & Intelligence', agents: 'AG-03 Hot Lead Scout • AG-04 Market Intel • AG-05 Account Strategy', role: 'Finds evidence-backed buying signals with source URLs, timestamps & account plans.' },
    { group: 'Marketing, SEO & Content', agents: 'AG-06 Marketing Mgr • AG-07 Social • AG-08 SEO • AG-09 Content • AG-10 Copy', role: 'Builds omnichannel calendars, on-page SEO audits & factual copy from approved claims.' },
    { group: 'Creative, Video & Outreach', agents: 'AG-11 Creative • AG-12 Video • AG-13 Ads • AG-14 Outreach • AG-15 Analyst', role: 'Produces brand visuals, reels, campaign scenarios, personalized drafts & BDE reports.' },
  ];

  const features = [
    {
      icon: Target,
      title: 'Deterministic 100-Pt Scoring & G1–G6 Gates',
      desc: 'Zero AI guesswork: missing budget or timeline scores 0. AI Hot Candidates (>=80) stay strictly separated from human-confirmed Sales-Qualified Hot leads.',
      to: '/growth-department',
    },
    {
      icon: Search,
      title: '2,000-Lead Multi-Hub & No-Website Discovery',
      desc: 'Parallel 30-city India & global Maps radar with strict duplicate skipping, plus a dedicated Without-Website filter for high-conversion web/app prospects.',
      to: '/discovery',
    },
    {
      icon: ShieldCheck,
      title: 'Auto, Scheduled & Manual Approval Center',
      desc: 'General internal actions auto-approve while Outreach, Social Posts, and Video Generation enforce schedule/manual review with SHA-256 content-hash binding.',
      to: '/growth-department',
    },
    {
      icon: Clock,
      title: 'Celery Beat UTC Auto-Dispatcher & 3-Week Follow-Up',
      desc: 'Row-locked idempotent background execution for scheduled approvals, plus 1x1 open tracking, 7-day reminders up to 3 weeks, and Human Manual handoff.',
      to: '/email-tracker',
    },
    {
      icon: Bot,
      title: 'Gemini 4, OpenRouter & Multimodal Studio',
      desc: 'Powered by Gemini 4 Hydrogen/Neon/Carbon, OpenRouter, Gemini Image, 3.1 Flash TTS audio, and Veo video with Appendix A prompt variable validation.',
      to: '/storage',
    },
    {
      icon: Lock,
      title: '5-Role RBAC, Suppression & HMAC Webhooks',
      desc: 'Admin, Management Viewer, Reviewer, Sales Owner, and Developer roles, SHA-256 opt-out suppression, plus Python/JS/PHP SDKs and signed webhooks.',
      to: '/docs',
    },
  ];

  const faqs = [
    {
      q: 'How does MindManthan prevent AI agents from inventing lead facts or sending unapproved emails?',
      a: 'Every agent (AG-01 to AG-15) runs inside a shared system envelope with server-side T01–T15 tool allowlists. External webpages are isolated as untrusted data, unknown fields score 0, and outbound email/social/video actions require a valid, non-expired approval token bound to the exact content SHA-256 hash.',
    },
    {
      q: 'What is the difference between AI Hot Candidate and Sales-Qualified Hot?',
      a: 'An AI Hot Candidate is a lead that scores 80–100 on deterministic criteria and passes all G1–G6 mandatory gates. Sales-Qualified Hot is a separate state set only after a human reviewer or Sales Owner confirms business need, fit, timing, decision path, and lawful contact route.',
    },
    {
      q: 'Which MindManthan services are supported out of the box?',
      a: 'The Growth Department is pre-configured with 6 active MindManthan product families: HRMS, ERP, Website Development, Mobile App Development, Custom Software / Automation, and Digital Marketing / SEO—each with its own versioned ICP and approved value propositions.',
    },
    {
      q: 'Can external CRMs and apps integrate via APIs, Webhooks, and SDKs?',
      a: 'Yes. The platform exposes JWT-authenticated REST APIs (/api/v1/growth/*, /api/v1/leads, /api/v1/auth/*), HMAC-SHA256 signed webhooks for lead.discovered, email.opened, and email.replied, and official Python, JavaScript, and PHP SDK examples.',
    },
  ];

  return (
    <div className="min-h-screen bg-white text-[#171525] flex flex-col">
      {/* Sticky Crisp White Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#E8E4F3] bg-white/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3">
            <img
              src="https://mindmanthansoftwaresolutions.com/images/mindmanthan-logo.svg"
              alt="MindManthan Software Solutions"
              className="h-7 w-auto object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
            <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-[#ECE8FF] text-[#6904F2] text-[10px] font-extrabold uppercase tracking-wider">
              AI Growth Dept
            </span>
          </Link>

          <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-6 text-xs font-semibold text-[#6B6B78]">
            <a href="#products" className="hover:text-[#171525] transition">6 Product Families</a>
            <a href="#agents" className="hover:text-[#171525] transition">15 AI Agents</a>
            <a href="#features" className="hover:text-[#171525] transition">Capabilities</a>
            <a href="#faq" className="hover:text-[#171525] transition">FAQ</a>
            <Link to="/docs" className="hover:text-[#6904F2] transition">SDK &amp; API Docs</Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              to="/growth-department"
              className="px-3.5 py-2 rounded-xl border border-[#E8E4F3] bg-[#F7F5FF] hover:bg-[#ECE8FF] text-xs font-bold text-[#6904F2] transition"
            >
              Growth Dept
            </Link>
            <Link
              to="/panel"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#7057D9] to-[#2F5BFF] text-white text-xs font-bold shadow-sm hover:opacity-95 transition"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Dashboard</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section (White + Soft Lavender Gradient Card Accent) */}
        <section className="bg-gradient-to-b from-[#F7F5FF] via-white to-white border-b border-[#E8E4F3]">
          <div className="max-w-6xl mx-auto px-6 py-16 md:py-22 text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ECE8FF] border border-[#DBD3FF] text-[#6904F2] text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>MindManthan Software Solutions &bull; AI Business Growth Department v1.0</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-[#0B0B0F] leading-[1.1] max-w-4xl mx-auto">
              Autonomous B2B Lead Discovery,{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#6904F2] to-[#2F5BFF]">
                15 Specialist AI Agents
              </span>{' '}
              &amp; Approval-Gated Growth
            </h1>

            <p className="text-base sm:text-lg text-[#6B6B78] max-w-3xl mx-auto leading-relaxed">
              Centralized AI growth engine for MindManthan&apos;s 6 core product families—HRMS, ERP, Website Development,
              Mobile Apps, Custom Automation, and Digital Marketing &amp; SEO. Built with deterministic 100-point scoring,
              G1–G6 qualification gates, Celery Beat scheduled dispatch, and 5-role RBAC security.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                to="/growth-department"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#7057D9] to-[#2F5BFF] text-white text-sm font-bold shadow-md hover:opacity-95 transition"
              >
                <span>Launch Growth Department</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/discovery"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-[#F7F5FF] border border-[#E8E4F3] text-[#171525] text-sm font-bold transition"
              >
                <Search className="w-4 h-4 text-[#7057D9]" />
                <span>Start 2,000-Lead Radar</span>
              </Link>
              <Link
                to="/docs"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#F7F5FF] hover:bg-[#ECE8FF] border border-[#E8E4F3] text-[#6904F2] text-sm font-bold transition"
              >
                <Code2 className="w-4 h-4" />
                <span>API &amp; SDK Docs</span>
              </Link>
            </div>

            {/* Live Platform Stats Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto pt-8">
              {[
                { label: 'Discovered Leads', value: stats?.total_leads ?? '370+' },
                { label: 'Specialist AI Agents', value: '15 (AG-01–AG-15)' },
                { label: 'Active Product ICPs', value: '6 Families' },
                { label: 'RBAC & Gate Control', value: '5 Roles • G1–G6' },
              ].map((s) => (
                <div key={s.label} className="bg-white border border-[#E8E4F3] rounded-2xl p-4 shadow-sm">
                  <div className="text-xl font-extrabold text-[#171525]">{s.value}</div>
                  <div className="text-[11px] font-semibold text-[#6B6B78] mt-0.5">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 6 Active MindManthan Product Families */}
        <section id="products" className="max-w-6xl mx-auto px-6 py-16">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#6904F2] mb-2">
              Project-Agnostic Architecture
            </div>
            <h2 className="font-display text-3xl font-extrabold text-[#171525]">
              6 Active MindManthan Product &amp; Service Portfolios
            </h2>
            <p className="text-sm text-[#6B6B78] mt-2">
              Each product line runs with its own versioned ICP, verified buying signals, approved value propositions, and isolated pipeline analytics.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {productFamilies.map((p) => (
              <article key={p.code} className="bg-white border border-[#E8E4F3] hover:border-[#7057D9] rounded-2xl p-5 shadow-sm transition">
                <div className="flex items-center justify-between mb-3">
                  <span className="px-2.5 py-1 rounded-lg bg-[#ECE8FF] text-[#6904F2] text-[10px] font-extrabold">
                    {p.code}
                  </span>
                  <Briefcase className="w-4 h-4 text-[#7057D9]" />
                </div>
                <h3 className="text-base font-bold text-[#171525]">{p.name}</h3>
                <p className="text-xs text-[#6B6B78] mt-1">
                  <strong className="text-[#171525]">Target:</strong> {p.audience}
                </p>
                <p className="text-xs text-[#6B6B78] mt-1.5">
                  <strong className="text-[#171525]">Verified Signals:</strong> {p.signals}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* 15 Specialist AI Agents Section */}
        <section id="agents" className="bg-[#F7F5FF] border-y border-[#E8E4F3] py-16">
          <div className="max-w-6xl mx-auto px-6">
            <div className="text-center max-w-2xl mx-auto mb-10">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#2F5BFF] mb-2">
                Bounded Orchestration &amp; Tool Allowlists (T01–T15)
              </div>
              <h2 className="font-display text-3xl font-extrabold text-[#171525]">
                15 Specialized AI Growth Agents (AG-01 to AG-15)
              </h2>
              <p className="text-sm text-[#6B6B78] mt-2">
                Every agent operates under a shared system envelope, Appendix A dynamic prompt variables, and strict server-side tool permissions.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {agentTeams.map((t) => (
                <article key={t.group} className="bg-white border border-[#E8E4F3] rounded-2xl p-6 shadow-sm">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#6904F2]">
                    <Layers className="w-4 h-4" /> {t.group}
                  </div>
                  <h3 className="text-sm font-bold text-[#171525] mt-2">{t.agents}</h3>
                  <p className="text-xs text-[#6B6B78] mt-1.5 leading-relaxed">{t.role}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Core Platform Capabilities */}
        <section id="features" className="max-w-6xl mx-auto px-6 py-16">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#6904F2] mb-2">
              Enterprise Architecture
            </div>
            <h2 className="font-display text-3xl font-extrabold text-[#171525]">
              Built for Evidence-Backed B2B Pipeline &amp; Safe Automation
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <Link
                  key={f.title}
                  to={f.to}
                  className="bg-white border border-[#E8E4F3] hover:border-[#7057D9] rounded-2xl p-6 shadow-sm transition group"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#ECE8FF] text-[#6904F2] flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-[#171525] group-hover:text-[#6904F2] transition">
                    {f.title}
                  </h3>
                  <p className="text-xs text-[#6B6B78] mt-2 leading-relaxed">{f.desc}</p>
                </Link>
              );
            })}
          </div>
        </section>

        {/* SEO FAQ Section */}
        <section id="faq" className="bg-[#F7F5FF] border-t border-[#E8E4F3] py-16">
          <div className="max-w-4xl mx-auto px-6 space-y-6">
            <div className="text-center">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#6904F2] mb-2">
                Frequently Asked Questions
              </div>
              <h2 className="font-display text-3xl font-extrabold text-[#171525]">
                Architecture, Governance &amp; Integration FAQ
              </h2>
            </div>
            <div className="space-y-4">
              {faqs.map((item) => (
                <article key={item.q} className="bg-white border border-[#E8E4F3] rounded-2xl p-5 shadow-sm">
                  <h3 className="text-sm font-bold text-[#171525] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#16865C] shrink-0" />
                    {item.q}
                  </h3>
                  <p className="text-xs text-[#6B6B78] mt-2 leading-relaxed pl-6">{item.a}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* MindManthan Multi-Column Enterprise Footer */}
      <footer className="border-t border-[#E8E4F3] bg-[#F7F5FF] text-[#171525]">
        <div className="max-w-6xl mx-auto px-6 py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Column 1: Brand & Contact */}
          <div className="space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <img
                src="https://mindmanthansoftwaresolutions.com/images/mindmanthan-logo.svg"
                alt="MindManthan Software Solutions"
                className="h-7 w-auto object-contain"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            </Link>
            <p className="text-xs text-[#6B6B78] leading-relaxed">
              Centralized AI Business Growth Department by MindManthan Software Solutions — 15 specialist AI agents, deterministic lead scoring, and approval-gated outreach.
            </p>
            <div className="space-y-2 text-xs text-[#6B6B78]">
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-[#6904F2] shrink-0 mt-0.5" />
                <span>A90, A Block, Sector 4, Noida, Uttar Pradesh 201301, India</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-[#6904F2] shrink-0" />
                <a href="tel:+917011502461" className="hover:text-[#6904F2] font-medium">+91 70115 02461</a>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[#6904F2] shrink-0" />
                <a href="mailto:info@mindmanthansoftwaresolutions.com" className="hover:text-[#6904F2] font-medium break-all">
                  info@mindmanthansoftwaresolutions.com
                </a>
              </div>
            </div>
          </div>

          {/* Column 2: MindManthan Solutions */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#171525] mb-4">
              Solutions &amp; Products
            </h3>
            <ul className="space-y-2.5 text-xs text-[#6B6B78]">
              <li><Link to="/growth-department" className="hover:text-[#6904F2] transition">HRMS &amp; Payroll Software</Link></li>
              <li><Link to="/growth-department" className="hover:text-[#6904F2] transition">ERP &amp; Office Management</Link></li>
              <li><Link to="/growth-department" className="hover:text-[#6904F2] transition">Website Development</Link></li>
              <li><Link to="/growth-department" className="hover:text-[#6904F2] transition">Mobile App Development</Link></li>
              <li><Link to="/growth-department" className="hover:text-[#6904F2] transition">Custom Software &amp; Automation</Link></li>
              <li><Link to="/seo" className="hover:text-[#6904F2] transition">Digital Marketing &amp; SEO</Link></li>
            </ul>
          </div>

          {/* Column 3: AI Growth Platform */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#171525] mb-4">
              AI Growth Platform
            </h3>
            <ul className="space-y-2.5 text-xs text-[#6B6B78]">
              <li><Link to="/growth-department" className="hover:text-[#6904F2] transition">15-Agent Control Room</Link></li>
              <li><Link to="/discovery" className="hover:text-[#6904F2] transition">2,000-Lead Maps Discovery</Link></li>
              <li><Link to="/leads" className="hover:text-[#6904F2] transition">Lead Inbox &amp; G1–G6 Gates</Link></li>
              <li><Link to="/campaigns" className="hover:text-[#6904F2] transition">Campaign Management</Link></li>
              <li><Link to="/content" className="hover:text-[#6904F2] transition">Content &amp; Social Studio</Link></li>
              <li><Link to="/analytics" className="hover:text-[#6904F2] transition">BDE Analytics &amp; Reports</Link></li>
            </ul>
          </div>

          {/* Column 4: Developers & Governance */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#171525] mb-4">
              Developers &amp; Governance
            </h3>
            <ul className="space-y-2.5 text-xs text-[#6B6B78]">
              <li><Link to="/docs" className="hover:text-[#6904F2] transition">SDK &amp; Webhook Docs</Link></li>
              <li><Link to="/webhooks" className="hover:text-[#6904F2] transition">HMAC-SHA256 Webhooks</Link></li>
              <li><Link to="/panel" className="hover:text-[#6904F2] transition">Command Center</Link></li>
              <li><Link to="/settings" className="hover:text-[#6904F2] transition">API Keys &amp; Settings</Link></li>
              <li><a href="https://mindmanthansoftwaresolutions.com/" target="_blank" rel="noreferrer" className="hover:text-[#6904F2] transition">Official MindManthan Website</a></li>
              <li><a href="https://mindscrm.mindmanthansoftwaresolutions.com/" target="_blank" rel="noreferrer" className="hover:text-[#6904F2] transition">MindsCRM Ecosystem</a></li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="border-t border-[#E8E4F3] bg-white">
          <div className="max-w-6xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6B6B78]">
            <div>&copy; 2026 MindManthan Software Solutions. All rights reserved.</div>
            <div className="font-semibold text-[#6904F2] tracking-wide">
              Believe &bull; Achieve &bull; Become
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
