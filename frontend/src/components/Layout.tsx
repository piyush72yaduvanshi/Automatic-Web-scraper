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
  Bell,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { LoginScreen } from './LoginModal';

const Layout = () => {
  const { user, loading: authLoading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [notifOpen, setNotifOpen] = useState(false);

  const { data: brandData } = useQuery({
    queryKey: ['brand-settings'],
    queryFn: async () => (await api.get('/growth/brand-settings')).data,
    retry: 1,
  });

  const { data: notifData } = useQuery({
    queryKey: ['growth-notifications'],
    queryFn: async () => (await api.get('/growth/notifications')).data,
    enabled: Boolean(user),
    refetchInterval: 30000,
    retry: 1,
  });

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

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F7F5FF] flex items-center justify-center text-sm font-semibold text-[#77738C]">
        Loading MindManthan Workspace...
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <div className="flex h-screen bg-[#F7F5FF] text-[#171525] overflow-hidden font-sans antialiased selection:bg-[#7057D9] selection:text-white">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar Navigation Shell */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-white border-r border-[#E8E4F3] flex flex-col transition-all duration-300 ease-in-out lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-5 border-b border-[#E8E4F3] flex items-center justify-between bg-white">
          <Link to="/growth-department" className="flex items-center space-x-3 group">
            <img
              src={brandData?.logo_data_url || 'https://mindmanthansoftwaresolutions.com/images/mindmanthan-logo.svg'}
              alt="MindManthan Official Logo"
              className="h-7 w-auto max-w-[140px] object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
            <div>
              <div className="text-[10px] font-extrabold text-[#6904F2] uppercase tracking-wider">
                Growth Dept
              </div>
              <div className="text-[10px] text-[#6B6B78] font-medium flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#16865C] inline-block" />
                <span>AI Business Engine</span>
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
              className="w-full bg-[#F7F5FF] border border-[#E8E4F3] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#171525] placeholder-[#77738C] focus:outline-none focus:border-[#7057D9] transition"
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
                              ? 'bg-[#7057D9] text-white shadow-sm font-semibold'
                              : 'text-[#77738C] hover:text-[#171525] hover:bg-[#F7F5FF]'
                          }`}
                        >
                          <div className="flex items-center space-x-2.5 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 transition-colors ${
                                isActive ? 'text-white' : 'text-[#77738C] group-hover:text-[#7057D9]'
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

        {/* Live System Status Footer */}
        <div className="p-3 border-t border-[#E8E4F3] bg-[#F7F5FF]/70">
          <div className="bg-white border border-[#E8E4F3] rounded-lg p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#77738C]">API &amp; PostgreSQL</span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                  healthData?.status === 'healthy'
                    ? 'text-[#16865C] bg-[#16865C]/10 border-[#16865C]/25'
                    : 'text-[#D69A32] bg-[#D69A32]/10 border-[#D69A32]/25'
                }`}
              >
                {healthData?.status === 'healthy' ? 'ONLINE' : 'CHECKING'}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#77738C]">Celery Queue</span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                  queueData?.status === 'healthy'
                    ? 'text-[#7057D9] bg-[#F0EDFF] border-[#E8E4F3]'
                    : 'text-[#77738C] bg-slate-100 border-[#E8E4F3]'
                }`}
              >
                {queueData?.status === 'healthy'
                  ? `${queueData?.total_in_flight ?? 0} IN FLIGHT`
                  : 'READY'}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main App Container */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[#F7F5FF]">
        {/* Top Navbar */}
        <header className="h-16 border-b border-[#E8E4F3] bg-white/95 backdrop-blur-md flex items-center justify-between px-6 shrink-0 z-10">
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 text-[#77738C] hover:text-[#171525] rounded-lg hover:bg-[#F7F5FF] transition"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center space-x-2 text-xs">
              <span className="text-[#77738C] flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" />
                {currentSection.group}
              </span>
              <span className="text-[#E8E4F3]">/</span>
              <span className="font-bold text-[#171525]">{currentSection.item}</span>
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center space-x-2.5 relative">
            <button
              onClick={() => setCommandPaletteOpen(true)}
              className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F7F5FF] border border-[#E8E4F3] text-xs text-[#77738C] hover:border-[#7057D9] hover:text-[#171525] transition"
              title="Open Global Command Palette (Ctrl + K)"
            >
              <Search className="w-3.5 h-3.5 text-[#77738C]" />
              <span>Quick Jump...</span>
              <kbd className="px-1.5 py-0.5 text-[10px] bg-white rounded text-[#77738C] border border-[#E8E4F3] font-mono">
                Ctrl K
              </kbd>
            </button>

            <button
              onClick={() => setNotifOpen((v) => !v)}
              className="relative p-2 rounded-lg bg-[#F7F5FF] border border-[#E8E4F3] text-[#77738C] hover:text-[#7057D9] transition"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {(notifData?.count || 0) > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#D84F5B] text-white text-[9px] font-bold flex items-center justify-center">
                  {notifData.count}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-72 bg-white border border-[#E8E4F3] rounded-xl shadow-lg p-3 z-50 space-y-2">
                <div className="text-xs font-bold text-[#171525]">Notifications</div>
                {(notifData?.items || []).length === 0 ? (
                  <div className="text-[11px] text-[#77738C]">All systems clear.</div>
                ) : (
                  (notifData?.items || []).map((n: any) => (
                    <button
                      key={n.id}
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/growth-department');
                      }}
                      className="w-full text-left p-2 rounded-lg bg-[#F7F5FF] hover:bg-[#F0EDFF] text-[11px] font-medium text-[#171525]"
                    >
                      {n.title}
                    </button>
                  ))
                )}
              </div>
            )}

            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#F0EDFF] border border-[#E8E4F3]">
              <span className="text-[11px] font-bold text-[#171525]">{user.name}</span>
              <span className="px-1.5 py-0.5 rounded bg-[#7057D9] text-white text-[9px] font-bold uppercase">
                {user.role}
              </span>
            </div>

            <button
              onClick={() => logout()}
              className="p-2 rounded-lg bg-[#F7F5FF] border border-[#E8E4F3] text-[#77738C] hover:text-[#D84F5B] transition"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Page Content Body */}
        <main className="mm-workspace flex-1 overflow-y-auto p-6 md:p-8 bg-[#F7F5FF] text-[#171525]">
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
