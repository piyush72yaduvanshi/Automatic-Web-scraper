import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api';
import {
  BarChart3,
  TrendingUp,
  DollarSign,
  Users,
  Cpu,
  MailOpen,
} from 'lucide-react';

const AnalyticsView: React.FC = () => {
  const { data: analytics, isLoading } = useQuery<any>({
    queryKey: ['analytics_overview'],
    queryFn: async () => (await api.get('/analytics/overview')).data,
    refetchInterval: 15000,
  });

  if (isLoading || !analytics) {
    return <div className="p-12 text-center text-sm text-slate-400">Loading system analytics...</div>;
  }

  const { leads, pipeline, tasks_and_calendar, outreach, ai_telemetry } = analytics;

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-5">
        <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
          <BarChart3 className="w-6 h-6 text-indigo-400" />
          Sales &amp; Platform Analytics
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Objective performance KPIs computed from stored lead records, pipeline deals, outreach, and AI runs.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0E1424] p-5 rounded-xl border border-slate-800">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
            <span>Total Discovered Leads</span>
            <Users className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{leads?.total ?? 0}</div>
          <div className="mt-1 text-xs text-slate-400">
            <span className="font-semibold text-emerald-400">{leads?.qualified ?? 0}</span> Qualified ({leads?.average_qualification_score ?? 0} avg score)
          </div>
        </div>

        <div className="bg-[#0E1424] p-5 rounded-xl border border-slate-800">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
            <span>Open Pipeline Value</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">
            ${(pipeline?.open_pipeline_value ?? 0).toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {pipeline?.total_deals ?? 0} deals • {pipeline?.won_deals ?? 0} won
          </div>
        </div>

        <div className="bg-[#0E1424] p-5 rounded-xl border border-slate-800">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
            <span>Outreach Activity</span>
            <MailOpen className="w-4 h-4 text-blue-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{outreach?.emails_sent ?? 0}</div>
          <div className="mt-1 text-xs text-slate-400">
            {outreach?.replied_count ?? 0} replies • {outreach?.pending_approvals ?? 0} pending
          </div>
        </div>

        <div className="bg-[#0E1424] p-5 rounded-xl border border-slate-800">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold uppercase">
            <span>AI Agent Runs</span>
            <Cpu className="w-4 h-4 text-purple-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{ai_telemetry?.total_runs ?? 0}</div>
          <div className="mt-1 text-xs text-slate-400">
            {tasks_and_calendar?.open_tasks ?? 0} open tasks • {tasks_and_calendar?.upcoming_meetings ?? 0} meetings
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" /> Lead Funnel Breakdown
          </h3>
          <div className="space-y-2.5 text-xs">
            {[
              { label: 'Total Leads', value: leads?.total ?? 0, color: 'bg-indigo-500' },
              { label: 'Qualified Leads', value: leads?.qualified ?? 0, color: 'bg-emerald-500' },
              { label: 'CRM Converted', value: pipeline?.total_deals ?? 0, color: 'bg-blue-500' },
              { label: 'Won Deals', value: pipeline?.won_deals ?? 0, color: 'bg-amber-500' },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between bg-[#131B2E] px-3.5 py-2.5 rounded-lg border border-slate-800">
                <span className="text-slate-300 font-medium">{row.label}</span>
                <span className="text-white font-bold">{row.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">Outreach &amp; Engagement Summary</h3>
          <div className="space-y-2.5 text-xs">
            {[
              { label: 'Outbound Emails Sent', value: outreach?.emails_sent ?? 0 },
              { label: 'Pending Approvals', value: outreach?.pending_approvals ?? 0 },
              { label: 'Prospect Replies', value: outreach?.replied_count ?? 0 },
              { label: 'Open CRM Tasks', value: tasks_and_calendar?.open_tasks ?? 0 },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between bg-[#131B2E] px-3.5 py-2.5 rounded-lg border border-slate-800">
                <span className="text-slate-300 font-medium">{row.label}</span>
                <span className="text-indigo-300 font-bold">{row.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsView;
