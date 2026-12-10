import { useState, useMemo, useEffect, useCallback } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api';
import {
  LayoutDashboard,
  Search,
  Users,
  Building2,
  Contact2,
  BrainCircuit,
  Kanban,
  Send,
  MessageSquare,
  CheckSquare,
  Bot,
  BookOpen,
  BarChart3,
  Sliders,
  Settings,
  Briefcase,
  Menu,
  X,
  Workflow,
  Mail,
  Target,
  ListOrdered,
  Calendar,
  Share2,
  Globe,
  FileBarChart,
  AlertOctagon,
  Shield,
  HardDrive,
  Cpu,
  Layers,
  Activity,
  Sparkles,
  Command,
  ArrowRight,
  Webhook,
  Inbox,
  MailOpen,
  ChevronDown,
  Code2,
} from 'lucide-react';

const Layout = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Live system health & queue status (replaces static hardcoded badges)
  const { data: healthData } = useQuery({
    queryKey: ['shell-health'],
    queryFn: async () => (await api.get('/health')).data,
    refetchInterval: 30000,
    retry: 1,
  });

  const { data: queueData } = useQuery({
    queryKey: ['shell-email-queue'],
    queryFn: async () => (await api.get('/email-queue/status')).data,
    refetchInterval: 30000,
    retry: 1,
  });

  const { data: lifecycleSummary } = useQuery({
    queryKey: ['shell-lifecycle-summary'],
    queryFn: async () => (await api.get('/outreach-lifecycle/summary')).data,
    refetchInterval: 30000,
    retry: 1,
  });

  const navGroups = [
    {
      label: 'Prospecting',
      items: [
        { path: '/panel', label: 'Command Center', icon: LayoutDashboard },
        { path: '/growth-department', label: 'MindManthan Growth Dept', icon: Sparkles },
        { path: '/discovery', label: 'Lead Discovery', icon: Search },
        { path: '/leads', label: 'Leads Directory', icon: Users },
        { path: '/jobs', label: 'Batch Jobs', icon: Briefcase },
        { path: '/discovery-scheduler', label: 'Discovery Schedules', icon: Target },
      ],
    },
    {
      label: 'Outreach & Replies',
      items: [
        {
          path: '/email-tracker',
          label: 'Email Tracker & Manual',
          icon: MailOpen,
          badge: lifecycleSummary?.human_manual > 0 ? `${lifecycleSummary.human_manual} Reply` : undefined,
        },
        { path: '/outreach', label: 'Approval Queue', icon: Send },
        { path: '/conversations', label: 'Unified Inbox', icon: MessageSquare },
        { path: '/campaigns', label: 'Campaigns', icon: Target },
        { path: '/sequences', label: 'Follow-up Sequences', icon: ListOrdered },
      ],
    },
    {
      label: 'CRM & Pipeline',
      items: [
        { path: '/pipeline', label: 'Deals Pipeline', icon: Kanban },
        { path: '/companies', label: 'Companies', icon: Building2 },
        { path: '/contacts', label: 'Contacts', icon: Contact2 },
        { path: '/tasks', label: 'Tasks & Follow-ups', icon: CheckSquare },
        { path: '/meetings', label: 'Meetings & Calls', icon: Calendar },
      ],
    },
    {
      label: 'Content & Growth',
      items: [
        { path: '/content', label: 'Content & Social', icon: Share2 },
        { path: '/social-leads', label: 'Social Inbound Leads', icon: Inbox },
        { path: '/seo', label: 'SEO & Inbound', icon: Globe },
        { path: '/research', label: 'Research & Intel', icon: BrainCircuit },
        { path: '/storage', label: 'Media & Storage', icon: HardDrive },
      ],
    },
    {
      label: 'System & Ops',
      items: [
        { path: '/workflows', label: 'Native Workflows', icon: Workflow },
        { path: '/workflow-monitor', label: 'Workflow Monitor', icon: Activity },
        { path: '/agents', label: 'AI Agents', icon: Bot },
        { path: '/knowledge', label: 'Knowledge Base', icon: BookOpen },
        { path: '/deliverability', label: 'Deliverability & DNS', icon: Mail },
        { path: '/compliance', label: 'Consent & GDPR', icon: Shield },
        { path: '/webhooks', label: 'Webhooks & Events', icon: Webhook },
        { path: '/exceptions', label: 'Exception Queue', icon: AlertOctagon },
        { path: '/analytics', label: 'Analytics KPIs', icon: BarChart3 },
        { path: '/reports', label: 'Reports', icon: FileBarChart },
        { path: '/monitoring', label: 'System Monitor', icon: Cpu },
        { path: '/integrations', label: 'Integrations', icon: Sliders },
        { path: '/docs', label: 'SDK & Webhook Docs', icon: Code2 },
        { path: '/', label: 'Landing Page', icon: Sparkles },
        { path: '/settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  // Filter navigation items by search query if user types in sidebar
  const filteredNavGroups = useMemo(() => {
    if (!navSearch.trim()) return navGroups;
    const q = navSearch.toLowerCase();
    return navGroups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) => item.label.toLowerCase().includes(q) || item.path.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [navSearch]);

  // Global shortcut: Ctrl+K / Cmd+K to toggle Command Palette
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const allNavItems = useMemo(() => {
    return navGroups.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })));
  }, []);

  const paletteResults = useMemo(() => {
    if (!paletteQuery.trim()) return allNavItems.slice(0, 8);
    const q = paletteQuery.toLowerCase();
    return allNavItems.filter(
      (item) => item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q) || item.path.toLowerCase().includes(q)
    );
  }, [paletteQuery, allNavItems]);

  const handlePaletteSelect = useCallback((path: string) => {
    setCommandPaletteOpen(false);
    setPaletteQuery('');
    navigate(path);
  }, [navigate]);

  // Determine current active section title
  const currentSection = useMemo(() => {
    for (const group of navGroups) {
      for (const item of group.items) {
        if (item.path === '/' && location.pathname === '/') return { group: group.label, item: item.label };
        if (item.path !== '/' && location.pathname.startsWith(item.path)) {
          return { group: group.label, item: item.label };
        }
      }
    }
    return { group: 'Platform', item: 'Command Center' };
  }, [location.pathname]);

  return (
    <div className="flex h-screen bg-[#0B0F19] text-slate-100 overflow-hidden font-sans antialiased selection:bg-indigo-500 selection:text-white">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar Navigation Shell */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-[#0E1322] border-r border-slate-800/80 flex flex-col transition-all duration-300 ease-in-out lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0 shadow-2xl shadow-indigo-950/50' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-5 border-b border-slate-800/80 flex items-center justify-between bg-[#0E1322]/90 backdrop-blur-md">
          <Link to="/" className="flex items-center space-x-3 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-blue-500 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 group-hover:scale-105 transition-transform">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-white tracking-tight text-sm flex items-center gap-1.5">
                <span>AI Sales &amp; CRM</span>
                <span className="px-1.5 py-0.2 text-[9px] font-extrabold uppercase rounded bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  v2.5
                </span>
              </div>
              <div className="text-[10px] text-slate-400 font-medium flex items-center gap-1 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse inline-block" />
                <span>Zero n8n • Native Engine</span>
              </div>
            </div>
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Nav Search Input */}
        <div className="px-4 pt-3.5 pb-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
            <input
              type="text"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder="Search views, tools, RAG..."
              className="w-full bg-slate-900/90 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/80 transition"
            />
            {navSearch && (
              <button
                onClick={() => setNavSearch('')}
                className="absolute right-2.5 top-2 text-[10px] text-slate-500 hover:text-slate-300"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Navigation Groups */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
          {filteredNavGroups.map((group) => {
            const isCollapsed = !navSearch.trim() && Boolean(collapsedGroups[group.label]);
            return (
              <div key={group.label} className="space-y-1">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedGroups((prev) => ({ ...prev, [group.label]: !prev[group.label] }))
                  }
                  className="w-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-300 flex items-center justify-between cursor-pointer"
                >
                  <span>{group.label}</span>
                  <ChevronDown
                    className={`w-3 h-3 transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
                  />
                </button>
                {!isCollapsed && (
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isActive =
                        item.path === '/'
                          ? location.pathname === '/'
                          : location.pathname.startsWith(item.path);

                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          onClick={() => setSidebarOpen(false)}
                          className={`group flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                            isActive
                              ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/25 font-semibold'
                              : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                          }`}
                        >
                          <div className="flex items-center space-x-2.5 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 transition-colors ${
                                isActive ? 'text-white' : 'text-slate-400 group-hover:text-indigo-400'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </div>
                          {item.badge && (
                            <span
                              className={`ml-2 px-1.5 py-0.5 text-[9px] font-bold uppercase rounded tracking-wider ${
                                isActive
                                  ? 'bg-white/20 text-white'
                                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Live System Status Footer (Wired to /health & /email-queue/status) */}
        <div className="p-3 border-t border-slate-800/80 bg-[#0B0F19]/90">
          <div className="bg-slate-900/80 border border-slate-800/80 rounded-lg p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">API &amp; PostgreSQL</span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                  healthData?.status === 'healthy'
                    ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                    : 'text-amber-400 bg-amber-500/10 border-amber-500/20'
                }`}
              >
                {healthData?.status === 'healthy' ? 'ONLINE' : 'CHECKING'}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Celery Email Queue</span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                  queueData?.status === 'healthy'
                    ? 'text-indigo-300 bg-indigo-500/10 border-indigo-500/20'
                    : 'text-slate-400 bg-slate-800 border-slate-700'
                }`}
              >
                {queueData?.status === 'healthy'
                  ? `${queueData?.total_in_flight ?? 0} IN FLIGHT`
                  : 'OFFLINE'}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main App Container */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[#0B0F19]">
        {/* Top Navbar */}
        <header className="h-16 border-b border-slate-800/80 bg-[#0E1322]/80 backdrop-blur-md flex items-center justify-between px-6 shrink-0 z-10">
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center space-x-2 text-xs">
              <span className="text-slate-500 flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" />
                {currentSection.group}
              </span>
              <span className="text-slate-600">/</span>
              <span className="font-semibold text-slate-200">{currentSection.item}</span>
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center space-x-2.5">
            <button
              onClick={() => setCommandPaletteOpen(true)}
              className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-xs text-slate-400 hover:border-slate-700 hover:text-slate-200 transition"
              title="Open Global Command Palette (Ctrl + K)"
            >
              <Search className="w-3.5 h-3.5 text-slate-500" />
              <span>Quick Jump...</span>
              <kbd className="px-1.5 py-0.5 text-[10px] bg-slate-800 rounded text-slate-400 border border-slate-700 font-mono">
                Ctrl K
              </kbd>
            </button>
            <Link
              to="/monitoring"
              className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 rounded-full border border-emerald-500/20 transition-all"
            >
              <span className={`w-1.5 h-1.5 rounded-full ${healthData?.status === 'healthy' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
              <span className="hidden sm:inline font-semibold">
                {healthData?.status === 'healthy' ? 'Systems Live' : 'Connecting...'}
              </span>
            </Link>
            <Link
              to="/discovery"
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg shadow-sm shadow-indigo-500/25 transition-all"
            >
              <Search className="w-3.5 h-3.5" />
              <span>New Scan</span>
            </Link>
          </div>
        </header>

        {/* Page Content Body */}
        <main className="flex-1 overflow-y-auto p-6 md:p-8 bg-[#0B0F19] text-slate-100">
          <Outlet />
        </main>
      </div>

      {/* Global Command Palette Modal (Ctrl + K) */}
      {commandPaletteOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-md transition-opacity"
            onClick={() => setCommandPaletteOpen(false)}
          />
          <div className="relative w-full max-w-xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl shadow-indigo-950/60 overflow-hidden z-10 animate-in fade-in zoom-in-95 duration-150">
            {/* Input Header */}
            <div className="flex items-center px-4 py-3.5 border-b border-slate-800 bg-slate-900/90">
              <Command className="w-4 h-4 text-indigo-400 mr-2.5 shrink-0" />
              <input
                type="text"
                autoFocus
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Jump to views, tools, or type a command... (e.g. Discovery, RAG, Leads)"
                className="w-full bg-transparent text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
              />
              <kbd className="px-1.5 py-0.5 text-[10px] bg-slate-800 rounded text-slate-400 border border-slate-700 font-mono">
                ESC
              </kbd>
            </div>

            {/* Quick Suggestions / Filtered Results */}
            <div className="max-h-80 overflow-y-auto p-2 divide-y divide-slate-800/40">
              {paletteResults.length > 0 ? (
                <div className="space-y-1">
                  {paletteResults.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.path}
                        onClick={() => handlePaletteSelect(item.path)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-300 hover:text-white hover:bg-indigo-600/20 hover:border-indigo-500/30 border border-transparent transition-all group"
                      >
                        <div className="flex items-center space-x-3">
                          <div className="p-1.5 rounded-lg bg-slate-800 group-hover:bg-indigo-600/30 text-slate-400 group-hover:text-indigo-400 transition-colors">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-semibold text-slate-200 group-hover:text-white">
                              {item.label}
                            </span>
                            <span className="text-[10px] text-slate-500 ml-2">
                              {item.group}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-500 group-hover:text-indigo-300 text-[11px]">
                          <span>Jump</span>
                          <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="py-8 text-center text-slate-500 text-xs">
                  No matching command or view found for "{paletteQuery}"
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-4 py-2 bg-slate-950/60 border-t border-slate-800 flex items-center justify-between text-[10px] text-slate-500">
              <span className="flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-indigo-400" /> AI Sales &amp; CRM OS v2.5
              </span>
              <span>Navigation • Fast Switch</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Layout;
