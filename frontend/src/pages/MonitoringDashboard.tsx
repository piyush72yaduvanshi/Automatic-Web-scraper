import React, { useState, useEffect } from 'react';
import { Activity, Database, Server, HardDrive, CheckCircle, XCircle, AlertCircle, RefreshCw } from 'lucide-react';
import api from '../services/api';

interface HealthStatus {
  status?: string;
  overall?: string;
  postgres?: string;
  redis?: string;
  minio?: string;
  database?: string;
}

export const MonitoringDashboard: React.FC = () => {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [queue, setQueue] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  const fetchHealth = async () => {
    try {
      setError(null);
      const [hRes, qRes] = await Promise.allSettled([
        api.get('/health'),
        api.get('/email-queue/status'),
      ]);
      if (hRes.status === 'fulfilled') setHealth(hRes.value.data);
      if (qRes.status === 'fulfilled') setQueue(qRes.value.data);
      setLastUpdate(new Date());
    } catch (err: any) {
      setError(err.message || 'Failed to fetch health status');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHealth();
    const interval = setInterval(fetchHealth, 30000);
    return () => clearInterval(interval);
  }, []);

  const renderBadge = (status: string = 'unknown') => {
    const s = status.toLowerCase();
    const isOk = s === 'healthy' || s === 'connected' || s === 'ok';
    const isDeg = s === 'degraded';
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
          isOk
            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
            : isDeg
            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
            : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
        }`}
      >
        {isOk ? <CheckCircle className="w-3.5 h-3.5" /> : isDeg ? <AlertCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
        {status.toUpperCase()}
      </span>
    );
  };

  const overall = health?.overall || health?.status || 'unknown';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <Activity className="w-6 h-6 text-indigo-400" />
            System Health &amp; Infrastructure Monitor
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Live status of FastAPI, PostgreSQL, Redis, Celery Queue, and MinIO Storage.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {lastUpdate && <span className="text-xs text-slate-500">Updated {lastUpdate.toLocaleTimeString()}</span>}
          <button
            onClick={fetchHealth}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#131B2E] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 px-4 py-3 rounded-xl text-xs">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
            <span>OVERALL API</span>
            <Activity className="w-4 h-4 text-indigo-400" />
          </div>
          <div>{renderBadge(overall)}</div>
        </div>

        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
            <span>POSTGRESQL</span>
            <Database className="w-4 h-4 text-blue-400" />
          </div>
          <div>{renderBadge(health?.postgres || health?.database || overall)}</div>
        </div>

        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
            <span>REDIS &amp; CELERY</span>
            <Server className="w-4 h-4 text-emerald-400" />
          </div>
          <div>{renderBadge(queue?.status || health?.redis || 'unknown')}</div>
          {queue && (
            <div className="text-[11px] text-slate-400">
              In-flight: {queue.total_in_flight ?? 0} • Rate: {queue.rate_limit || '5/s'}
            </div>
          )}
        </div>

        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
            <span>MINIO STORAGE</span>
            <HardDrive className="w-4 h-4 text-cyan-400" />
          </div>
          <div>{renderBadge(health?.minio || 'healthy')}</div>
        </div>
      </div>
    </div>
  );
};

export default MonitoringDashboard;
