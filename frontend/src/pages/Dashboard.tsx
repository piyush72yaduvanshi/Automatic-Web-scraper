import { Link } from 'react-router-dom';
import {
  Users,
  MailOpen,
  UserCheck,
  Send,
  Kanban,
  Search,
  ArrowRight,
  CheckCircle,
  XCircle,
  Clock,
  Activity,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useStats } from '../hooks/useStats';
import { useJobs } from '../hooks/useJobs';
import { useQuery } from '@tanstack/react-query';
import api from '../services/api';

const Dashboard = () => {
  const { data: stats, isLoading: statsLoading } = useStats();
  const { data: recentJobs, isLoading: jobsLoading } = useJobs({ page: 1, page_size: 5 });

  const { data: overview } = useQuery<any>({
    queryKey: ['analytics_dashboard_overview'],
    queryFn: async () => (await api.get('/analytics/overview')).data,
    refetchInterval: 20000,
  });

  const { data: lifecycle } = useQuery<any>({
    queryKey: ['dashboard_lifecycle_summary'],
    queryFn: async () => (await api.get('/outreach-lifecycle/summary')).data,
    refetchInterval: 20000,
  });

  const { data: health } = useQuery<any>({
    queryKey: ['dashboard_health'],
    queryFn: async () => (await api.get('/health')).data,
    refetchInterval: 30000,
  });

  const { data: queueStatus } = useQuery<any>({
    queryKey: ['dashboard_queue_status'],
    queryFn: async () => (await api.get('/email-queue/status')).data,
    refetchInterval: 30000,
  });

  const statCards = [
    {
      title: 'Discovered Leads',
      value: stats?.total_leads ?? 0,
      sub: `${stats?.emails_found ?? 0} emails • ${stats?.phones_found ?? 0} phones`,
      icon: Users,
      accent: 'text-indigo-400',
      border: 'border-indigo-500/25',
      to: '/leads',
    },
    {
      title: 'Emails Tracked',
      value: lifecycle?.total_tracked ?? 0,
      sub: `${lifecycle?.opened_no_reply ?? 0} opened • ${lifecycle?.not_opened ?? 0} unopened`,
      icon: MailOpen,
      accent: 'text-blue-400',
      border: 'border-blue-500/25',
      to: '/email-tracker',
    },
    {
      title: 'Human Manual (Replies)',
      value: lifecycle?.human_manual ?? 0,
      sub: `${lifecycle?.cold_remove ?? 0} in Remove queue`,
      icon: UserCheck,
      accent: 'text-emerald-400',
      border: 'border-emerald-500/25',
      to: '/email-tracker',
    },
    {
      title: 'Pending Approvals',
      value: overview?.tasks_and_calendar?.pending_approvals ?? 0,
      sub: `${queueStatus?.total_in_flight ?? 0} in Celery queue`,
      icon: Send,
      accent: 'text-amber-400',
      border: 'border-amber-500/25',
      to: '/outreach',
    },
    {
      title: 'Open Pipeline Value',
      value: overview?.pipeline?.open_pipeline_value
        ? `$${overview.pipeline.open_pipeline_value.toLocaleString()}`
        : '$0',
      sub: `${overview?.pipeline?.total_deals ?? 0} active deals`,
      icon: Kanban,
      accent: 'text-purple-400',
      border: 'border-purple-500/25',
      to: '/pipeline',
    },
  ];

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return <CheckCircle className="w-4 h-4 text-emerald-400" />;
      case 'FAILED':
        return <XCircle className="w-4 h-4 text-rose-400" />;
      default:
        return <Clock className="w-4 h-4 text-indigo-400 animate-spin" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Executive Hero Bar */}
      <div className="bg-gradient-to-r from-[#0E1424] via-[#131B2E] to-[#0E1424] border border-slate-800 rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[11px] font-semibold mb-2">
            <Sparkles className="w-3 h-3" /> AI-Native Sales &amp; Outreach Command Center
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Lead Discovery, 3-Week Follow-ups &amp; CRM Pipeline
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Discover businesses (with or without websites), extract Email/WhatsApp/Telegram, automate 7-day reminders, and handle replies manually.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/discovery"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl shadow-lg shadow-indigo-500/20 transition"
          >
            <Search className="w-3.5 h-3.5" /> New Discovery Scan
          </Link>
          <Link
            to="/email-tracker"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#0B0F19] hover:bg-slate-800 text-emerald-300 border border-emerald-500/30 text-xs font-semibold rounded-xl transition"
          >
            <UserCheck className="w-3.5 h-3.5" /> Human Manual
          </Link>
          <Link
            to="/settings"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#0B0F19] hover:bg-slate-800 text-slate-300 border border-slate-700 text-xs font-semibold rounded-xl transition"
          >
            <Settings className="w-3.5 h-3.5" /> API Settings
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.title}
              to={card.to}
              className={`bg-[#0E1424] border ${card.border} hover:border-indigo-500/50 rounded-xl p-4 transition-all group`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <span>{card.title}</span>
                <Icon className={`w-4 h-4 ${card.accent}`} />
              </div>
              <div className="text-2xl font-bold text-white mt-2 tabular-nums">
                {statsLoading ? '—' : card.value}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                <span className="truncate">{card.sub}</span>
                <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 text-indigo-400 transition shrink-0" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Main Split: Recent Jobs + Live Infrastructure */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Discovery Jobs */}
        <div className="lg:col-span-2 bg-[#0E1424] border border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-800 bg-[#131B2E] flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Recent Discovery Scans
            </h2>
            <Link to="/jobs" className="text-xs font-semibold text-indigo-400 hover:underline">
              View All Jobs →
            </Link>
          </div>
          <div className="divide-y divide-slate-800/70">
            {jobsLoading ? (
              <div className="p-8 text-center text-xs text-slate-500">Loading recent scans...</div>
            ) : (recentJobs?.items || []).length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No discovery jobs yet. Start a scan from Lead Discovery!
              </div>
            ) : (
              (recentJobs?.items || []).map((job: any) => (
                <div key={job.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-800/30">
                  <div className="flex items-center gap-3 min-w-0">
                    {getStatusIcon(job.status)}
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {job.search_query} — <span className="text-slate-400">{job.location}</span>
                      </div>
                      <div className="text-xs text-slate-500">
                        Provider: {job.provider} • Found {job.total_found} • Qualified {job.total_enriched}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 shrink-0">
                    {job.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Live System Status */}
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-emerald-400" /> Live Infrastructure
            </h2>
            <Link to="/monitoring" className="text-xs font-semibold text-indigo-400 hover:underline">
              Details →
            </Link>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between bg-[#131B2E] px-3.5 py-2.5 rounded-lg border border-slate-800">
              <span className="text-slate-300">FastAPI &amp; PostgreSQL</span>
              <span className={`font-bold ${health?.status === 'healthy' ? 'text-emerald-400' : 'text-amber-400'}`}>
                {health?.status === 'healthy' ? 'HEALTHY' : 'CHECKING'}
              </span>
            </div>
            <div className="flex items-center justify-between bg-[#131B2E] px-3.5 py-2.5 rounded-lg border border-slate-800">
              <span className="text-slate-300">Celery &amp; Redis Queue</span>
              <span className={`font-bold ${queueStatus?.status === 'healthy' ? 'text-emerald-400' : 'text-amber-400'}`}>
                {queueStatus?.status === 'healthy' ? `ACTIVE (${queueStatus?.total_in_flight ?? 0} queued)` : 'CHECKING'}
              </span>
            </div>
            <div className="flex items-center justify-between bg-[#131B2E] px-3.5 py-2.5 rounded-lg border border-slate-800">
              <span className="text-slate-300">Weekly Follow-up Loop</span>
              <span className="font-bold text-indigo-400">
                {lifecycle?.weekly_followups ?? 0} Active
              </span>
            </div>
            <div className="flex items-center justify-between bg-[#131B2E] px-3.5 py-2.5 rounded-lg border border-slate-800">
              <span className="text-slate-300 flex items-center gap-1.5">
                <Trash2 className="w-3.5 h-3.5 text-rose-400" /> Remove Queue (3+ Wks)
              </span>
              <Link to="/email-tracker" className="font-bold text-rose-400 hover:underline">
                {lifecycle?.cold_remove ?? 0} Leads
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
