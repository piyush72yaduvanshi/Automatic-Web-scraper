import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Mail,
  Phone,
  ExternalLink,
  Instagram,
  Linkedin,
  Facebook,
  Twitter,
  MessageCircle,
  Zap,
  Loader2,
  Copy,
  Check,
  Sparkles,
  Layers,
  Globe,
  MapPin,
  Share2,
  Building2,
  Clock,
  Send,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  FileText,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useLead } from '../hooks/useLeads';
import api from '../services/api';

interface LeadActivity {
  id: string;
  activity_type: string;
  title: string;
  description?: string;
  created_at: string;
}

interface LeadOutreachRecord {
  id: string;
  action_type: string;
  recipient_name?: string;
  recipient_destination: string;
  subject: string;
  body_content: string;
  status: string;
  created_at: string;
  sent_at?: string;
  error_message?: string;
}

const LeadDetail = () => {
  const { id } = useParams<{ id: string }>();
  const { data: lead, isLoading, isError, error, refetch } = useLead(id!);

  const [isScanning, setIsScanning] = useState(false);
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [scanMessage, setScanMessage] = useState<string | null>(null);

  const [activities, setActivities] = useState<LeadActivity[]>([]);
  const [outreachRecords, setOutreachRecords] = useState<LeadOutreachRecord[]>([]);
  const [isLoadingTimeline, setIsLoadingTimeline] = useState(false);
  const [expandedEmailId, setExpandedEmailId] = useState<string | null>(null);

  const fetchTimeline = async () => {
    if (!id) return;
    try {
      setIsLoadingTimeline(true);
      const [actRes, outRes] = await Promise.all([
        api.get(`/crm/activities?lead_id=${id}`),
        api.get(`/outreach/approvals?lead_id=${id}`),
      ]);
      setActivities(actRes.data || []);
      setOutreachRecords(outRes.data || []);
    } catch (e) {
      console.error('Failed to load timeline:', e);
    } finally {
      setIsLoadingTimeline(false);
    }
  };

  useEffect(() => {
    fetchTimeline();
  }, [id]);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const handleDeepScan = async () => {
    if (!id) return;
    setIsScanning(true);
    setScanMessage('⚡ Initiating multi-source deep extraction across Firecrawl, Google Search Radar, and AI...');

    try {
      await api.post(`/leads/${id}/scan`);
      await refetch();
      setScanMessage('✅ Multi-source scan completed and data updated!');
      setTimeout(() => setScanMessage(null), 3000);
    } catch (err: any) {
      setScanMessage(`❌ Scan failed: ${err.response?.data?.detail || err.message}`);
    } finally {
      setIsScanning(false);
    }
  };

  const getSocialIcon = (platform: string) => {
    switch (platform.toUpperCase()) {
      case 'INSTAGRAM':
        return Instagram;
      case 'LINKEDIN':
        return Linkedin;
      case 'FACEBOOK':
        return Facebook;
      case 'X':
      case 'TWITTER':
        return Twitter;
      case 'WHATSAPP':
        return MessageCircle;
      case 'TELEGRAM':
        return Send;
      default:
        return ExternalLink;
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3 bg-[#0E1424] rounded-2xl border border-slate-800">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-indigo-500 border-t-transparent" />
        <p className="text-xs text-slate-400 font-medium">Loading lead details...</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-8 bg-red-950/40 border border-red-500/30 rounded-2xl text-center space-y-4 max-w-lg mx-auto mt-12">
        <h3 className="text-lg font-bold text-red-200">Failed to load lead details</h3>
        <p className="text-xs text-red-300">{(error as any)?.message || 'Lead could not be loaded.'}</p>
        <div className="flex justify-center gap-3">
          <button
            onClick={() => refetch()}
            className="px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-semibold hover:bg-red-700 shadow-md"
          >
            Retry
          </button>
          <Link
            to="/leads"
            className="px-4 py-2 bg-[#131B2E] text-slate-300 border border-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-800"
          >
            &larr; Back to Leads
          </Link>
        </div>
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="text-center py-16 bg-[#0E1424] rounded-2xl border border-slate-800">
        <h3 className="text-base font-bold text-white">Lead not found</h3>
        <Link to="/leads" className="text-indigo-400 hover:text-indigo-300 mt-2 inline-block font-semibold text-xs">
          &larr; Back to Leads
        </Link>
      </div>
    );
  }

  const emails = (lead.contacts || []).filter((c) => c.contact_type === 'EMAIL');
  const phones = (lead.contacts || []).filter((c) => c.contact_type === 'PHONE');
  const evidence = lead.source_evidence || [];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Top Navigation & Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
        <Link
          to="/leads"
          className="inline-flex items-center text-xs font-semibold text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
          Back to Leads Directory
        </Link>

        {/* Deep Scan, Qualify & CRM Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={async () => {
              try {
                setScanMessage('Evaluating lead qualification against Ideal Customer Profile...');
                const res = await api.post(`/leads/${id}/qualify`);
                await refetch();
                setScanMessage(`🎯 Qualified with Score ${res.data.qualification_score}/100 (${res.data.qualification_status})`);
              } catch (e: any) {
                alert(`Qualification error: ${e.response?.data?.detail || e.message}`);
              }
            }}
            className="inline-flex items-center px-3.5 py-2 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 font-semibold rounded-xl text-xs transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 mr-1.5 text-indigo-400" />
            AI Qualify Lead
          </button>

          <button
            onClick={async () => {
              try {
                const res = await api.post(`/crm/companies/convert-from-lead/${id}`);
                await refetch();
                alert(`Successfully converted to CRM Company '${res.data.company_name}' with initial deal!`);
              } catch (e: any) {
                alert(`Conversion error: ${e.response?.data?.detail || e.message}`);
              }
            }}
            className="inline-flex items-center px-3.5 py-2 bg-[#131B2E] hover:bg-slate-800 text-slate-200 border border-slate-700 font-semibold rounded-xl text-xs transition-colors"
          >
            <Building2 className="w-3.5 h-3.5 mr-1.5 text-slate-400" />
            Convert to CRM
          </button>

          <button
            onClick={async () => {
              try {
                const res = await api.post(`/outreach/drafts/lead/${id}`);
                await refetch();
                await fetchTimeline();
                alert(`Personalized outreach draft created and enqueued! Approval ID: ${res.data.approval_id}`);
              } catch (e: any) {
                alert(`Draft error: ${e.response?.data?.detail || e.message}`);
              }
            }}
            className="inline-flex items-center px-3.5 py-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-semibold rounded-xl text-xs transition-colors"
          >
            <Mail className="w-3.5 h-3.5 mr-1.5 text-emerald-400" />
            Draft Outreach
          </button>

          <button
            onClick={handleDeepScan}
            disabled={isScanning}
            className="inline-flex items-center px-4 py-2 bg-gradient-to-r from-indigo-500 to-blue-600 hover:from-indigo-600 hover:to-blue-700 text-white font-semibold rounded-xl shadow-lg shadow-indigo-500/20 text-xs transition-all disabled:opacity-50"
          >
            {isScanning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                Scanning...
              </>
            ) : (
              <>
                <Zap className="w-3.5 h-3.5 mr-1.5 fill-white" />
                Deep AI Scan
              </>
            )}
          </button>
        </div>
      </div>

      {scanMessage && (
        <div className="p-3.5 bg-indigo-500/10 border border-indigo-500/30 rounded-xl text-xs font-semibold text-indigo-300 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-400 flex-shrink-0" />
          <span>{scanMessage}</span>
        </div>
      )}

      {/* Business Hero Card */}
      <div className="bg-[#0E1424] rounded-2xl shadow-sm border border-slate-800 p-6 sm:p-8 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">{lead.business_name}</h1>
              <span className="px-2.5 py-0.5 bg-indigo-500/10 text-indigo-400 text-xs font-bold rounded-full border border-indigo-500/20">
                {lead.source_provider}
              </span>
            </div>
            {lead.category && <p className="text-xs font-semibold text-slate-400 mt-1">{lead.category}</p>}
          </div>
        </div>

        {lead.description && (
          <div className="p-4 bg-[#131B2E] rounded-xl border border-slate-700/80 text-xs text-slate-300 leading-relaxed">
            <span className="font-semibold text-white block mb-1">Business Overview / AI Insights:</span>
            {lead.description}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs pt-4 border-t border-slate-800">
          {lead.address && (
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-slate-500 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-slate-500 font-semibold uppercase tracking-wider text-[10px]">Address</p>
                <p className="text-slate-200 font-medium mt-0.5">{lead.address}</p>
              </div>
            </div>
          )}

          {(lead.city || lead.state || lead.country) && (
            <div className="flex items-start gap-2.5">
              <Globe className="w-4 h-4 text-slate-500 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-slate-500 font-semibold uppercase tracking-wider text-[10px]">Territory</p>
                <p className="text-slate-200 font-medium mt-0.5">
                  {[lead.city, lead.state, lead.country].filter(Boolean).join(', ')}
                </p>
              </div>
            </div>
          )}

          {lead.website && (
            <div className="flex items-start gap-2.5">
              <ExternalLink className="w-4 h-4 text-indigo-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-slate-500 font-semibold uppercase tracking-wider text-[10px]">Official Website</p>
                <a
                  href={lead.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-400 hover:text-indigo-300 font-semibold mt-0.5 block truncate max-w-xs transition-colors"
                >
                  {lead.website}
                </a>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Contacts Grid: Emails & Phones */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Email Addresses */}
        <div className="bg-[#0E1424] rounded-2xl shadow-sm border border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-xl border border-indigo-500/20">
                <Mail className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-bold text-white">Verified Email Addresses</h2>
            </div>
            <span className="px-2.5 py-0.5 bg-indigo-500/10 text-indigo-400 text-xs font-bold rounded-full border border-indigo-500/20">
              {emails.length} Found
            </span>
          </div>

          {emails.length > 0 ? (
            <div className="space-y-2.5">
              {emails.map((email) => {
                const val = email.normalized_value || email.original_value;
                return (
                  <div
                    key={email.id}
                    className="p-3.5 bg-[#131B2E] border border-slate-700/80 rounded-xl flex items-center justify-between gap-3 hover:border-indigo-500/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <a href={`mailto:${val}`} className="text-xs font-bold text-indigo-400 hover:text-indigo-300 truncate block">
                        {val}
                      </a>
                      {email.source_url && (
                        <p className="text-[10px] text-slate-500 mt-0.5 truncate max-w-xs">
                          Source: {email.source_url}
                        </p>
                      )}
                    </div>

                    <button
                      onClick={() => handleCopy(val)}
                      title="Copy email"
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors flex-shrink-0"
                    >
                      {copiedText === val ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-8 text-slate-500 text-xs space-y-2">
              <Mail className="w-7 h-7 mx-auto opacity-40" />
              <p>No email addresses discovered yet.</p>
              <button
                onClick={handleDeepScan}
                className="text-xs font-semibold text-indigo-400 hover:text-indigo-300"
              >
                Run Multi-Source Scan to search
              </button>
            </div>
          )}
        </div>

        {/* Phone Numbers */}
        <div className="bg-[#0E1424] rounded-2xl shadow-sm border border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20">
                <Phone className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-bold text-white">Verified Phone Numbers</h2>
            </div>
            <span className="px-2.5 py-0.5 bg-emerald-500/10 text-emerald-400 text-xs font-bold rounded-full border border-emerald-500/20">
              {phones.length} Found
            </span>
          </div>

          {phones.length > 0 ? (
            <div className="space-y-2.5">
              {phones.map((phone) => {
                const val = phone.normalized_value || phone.original_value;
                return (
                  <div
                    key={phone.id}
                    className="p-3.5 bg-[#131B2E] border border-slate-700/80 rounded-xl flex items-center justify-between gap-3 hover:border-emerald-500/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <a href={`tel:${val}`} className="text-xs font-bold text-emerald-400 hover:text-emerald-300 truncate block">
                        {val}
                      </a>
                      {phone.source_url && (
                        <p className="text-[10px] text-slate-500 mt-0.5 truncate max-w-xs">
                          Source: {phone.source_url}
                        </p>
                      )}
                    </div>

                    <button
                      onClick={() => handleCopy(val)}
                      title="Copy phone"
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors flex-shrink-0"
                    >
                      {copiedText === val ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-8 text-slate-500 text-xs space-y-2">
              <Phone className="w-7 h-7 mx-auto opacity-40" />
              <p>No phone numbers discovered yet.</p>
              <button
                onClick={handleDeepScan}
                className="text-xs font-semibold text-indigo-400 hover:text-indigo-300"
              >
                Run Multi-Source Scan to search
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Activity Timeline & Outreach Dispatch History */}
      <div className="bg-[#0E1424] rounded-2xl shadow-sm border border-slate-800 p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-500/10 text-indigo-400 rounded-xl border border-indigo-500/20">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">Outreach & Activity Timeline</h2>
                <span className="px-2 py-0.5 bg-indigo-500/10 text-indigo-400 text-[10px] font-bold rounded-full border border-indigo-500/20">
                  {outreachRecords.length + activities.length} Events
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Live chronological record of automated Celery outreach emails, responses, and CRM interactions.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <a
              href="http://localhost:8025"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center px-3 py-1.5 bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg text-xs font-semibold transition-colors gap-1.5"
            >
              <Mail className="w-3.5 h-3.5 text-indigo-400" />
              Open Mailpit (8025)
              <ExternalLink className="w-3 h-3 text-slate-500" />
            </a>

            <button
              onClick={fetchTimeline}
              disabled={isLoadingTimeline}
              className="inline-flex items-center px-3 py-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 rounded-lg text-xs font-semibold transition-colors gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingTimeline ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Section 1: Outreach Emails Sent / Queued */}
        {outreachRecords.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <Send className="w-3.5 h-3.5 text-indigo-400" />
              Automated Outreach Emails ({outreachRecords.length})
            </h3>

            <div className="space-y-3">
              {outreachRecords.map((rec) => {
                const isSent = rec.status === 'SENT';
                const isQueued = rec.status === 'QUEUED';
                const isPending = rec.status === 'PENDING';
                const isFailed = rec.status === 'FAILED';
                const isExpanded = expandedEmailId === rec.id;

                return (
                  <div
                    key={rec.id}
                    className={`p-4 rounded-xl border transition-all ${
                      isSent
                        ? 'bg-emerald-950/20 border-emerald-500/30'
                        : isQueued
                        ? 'bg-cyan-950/20 border-cyan-500/30'
                        : isFailed
                        ? 'bg-rose-950/20 border-rose-500/30'
                        : 'bg-[#131B2E] border-slate-700/80'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-md uppercase border flex items-center gap-1 ${
                              isSent
                                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                                : isQueued
                                ? 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30'
                                : isFailed
                                ? 'bg-rose-500/20 text-rose-400 border-rose-500/30'
                                : 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                            }`}
                          >
                            {isSent && <CheckCircle2 className="w-3 h-3" />}
                            {isQueued && <RefreshCw className="w-3 h-3 animate-spin" />}
                            {isFailed && <AlertCircle className="w-3 h-3" />}
                            {isPending && <Clock className="w-3 h-3" />}
                            {rec.status}
                          </span>

                          <span className="text-xs font-bold text-white truncate">
                            {rec.subject || 'Outreach Email'}
                          </span>

                          <span className="px-1.5 py-0.5 bg-slate-800 text-[10px] text-slate-400 rounded">
                            {rec.action_type}
                          </span>
                        </div>

                        <div className="text-xs text-slate-300 flex items-center gap-3 flex-wrap">
                          <span className="text-slate-400">
                            To:{' '}
                            <span className="font-semibold text-indigo-300">
                              {rec.recipient_destination}
                            </span>
                          </span>
                          <span className="text-slate-500">•</span>
                          <span className="text-slate-400">
                            {rec.sent_at
                              ? `Sent: ${new Date(rec.sent_at).toLocaleString()}`
                              : `Created: ${new Date(rec.created_at).toLocaleString()}`}
                          </span>
                          <span className="text-slate-500">•</span>
                          <span className="text-emerald-400 text-[11px] font-medium flex items-center gap-1">
                            ⚡ Celery & Redis Dispatch
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        {isPending && (
                          <button
                            onClick={async () => {
                              try {
                                await api.post(`/outreach/approvals/${rec.id}/approve`);
                                await fetchTimeline();
                                await refetch();
                                alert('Email approved and queued into Celery!');
                              } catch (e: any) {
                                alert(`Approval failed: ${e.response?.data?.detail || e.message}`);
                              }
                            }}
                            className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
                          >
                            Approve & Send
                          </button>
                        )}

                        <button
                          onClick={() => setExpandedEmailId(isExpanded ? null : rec.id)}
                          className="px-2.5 py-1 text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-700 rounded-lg text-xs font-medium flex items-center gap-1 transition-colors"
                        >
                          <FileText className="w-3 h-3" />
                          {isExpanded ? 'Hide Body' : 'View Email'}
                          {isExpanded ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-3.5 pt-3.5 border-t border-slate-700/60 text-xs text-slate-200 bg-[#0A0E1A] p-4 rounded-lg space-y-2 font-mono whitespace-pre-wrap leading-relaxed">
                        <div className="text-[11px] font-sans text-slate-400 border-b border-slate-800 pb-2 mb-2 flex items-center justify-between">
                          <span>
                            <strong>Recipient:</strong> {rec.recipient_destination}
                          </span>
                          <span>
                            <strong>Subject:</strong> {rec.subject}
                          </span>
                        </div>
                        <div dangerouslySetInnerHTML={{ __html: rec.body_content }} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Section 2: CRM Activity Events */}
        {activities.length > 0 && (
          <div className="space-y-3 pt-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-indigo-400" />
              CRM Timeline Events ({activities.length})
            </h3>

            <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-800">
              {activities.map((act) => (
                <div key={act.id} className="relative group">
                  <div className="absolute -left-6 top-1.5 w-3.5 h-3.5 rounded-full bg-indigo-500/20 border-2 border-indigo-400 flex items-center justify-center group-hover:scale-125 transition-transform" />
                  <div className="p-3 bg-[#131B2E] border border-slate-700/70 rounded-xl space-y-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold text-white">{act.title}</span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(act.created_at).toLocaleString()}
                      </span>
                    </div>
                    {act.description && (
                      <p className="text-xs text-slate-300 leading-relaxed font-sans whitespace-pre-wrap">
                        {act.description}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Empty State */}
        {outreachRecords.length === 0 && activities.length === 0 && (
          <div className="text-center py-8 text-slate-500 text-xs space-y-2 bg-[#131B2E]/50 rounded-xl border border-dashed border-slate-800">
            <Clock className="w-8 h-8 mx-auto opacity-40 text-slate-400" />
            <p className="font-semibold text-slate-400">No outreach or timeline activities recorded yet.</p>
            <p className="text-[11px] text-slate-500">
              When an automated Celery outreach email is sent or qualified, events will appear here in real-time.
            </p>
            <button
              onClick={async () => {
                try {
                  const res = await api.post(`/outreach/drafts/lead/${id}`);
                  await refetch();
                  await fetchTimeline();
                  alert(`Personalized outreach draft created! Approval ID: ${res.data.approval_id}`);
                } catch (e: any) {
                  alert(`Draft error: ${e.response?.data?.detail || e.message}`);
                }
              }}
              className="mt-2 inline-flex items-center px-3 py-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 rounded-lg text-xs font-semibold transition-colors"
            >
              <Mail className="w-3.5 h-3.5 mr-1.5" />
              Generate & Send First Outreach
            </button>
          </div>
        )}
      </div>

      {/* Social Profiles */}
      <div className="bg-[#0E1424] rounded-2xl shadow-sm border border-slate-800 p-6 space-y-4">
        <h2 className="text-sm font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
          <Share2 className="w-4 h-4 text-purple-400" />
          Social Footprint & Profiles
        </h2>

        {(lead.social_profiles || []).length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            {(lead.social_profiles || []).map((profile) => {
              const Icon = getSocialIcon(profile.platform);
              return (
                <a
                  key={profile.id}
                  href={profile.profile_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center p-3.5 bg-[#131B2E] border border-slate-700/80 rounded-xl hover:border-purple-500/50 hover:bg-[#18223a] transition-all group"
                >
                  <Icon className="w-4 h-4 mr-3 text-purple-400 group-hover:scale-110 transition-transform flex-shrink-0" />
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-white block">{profile.platform}</span>
                    <span className="text-[10px] text-slate-400 block truncate max-w-[120px]">{profile.profile_url}</span>
                  </div>
                  <ExternalLink className="w-3 h-3 ml-auto text-slate-500 group-hover:text-purple-400" />
                </a>
              );
            })}
          </div>
        ) : (
          <p className="text-slate-500 text-xs text-center py-6">
            No social media profiles discovered yet. Run a Deep Scan to extract social profiles via Google Search Radar.
          </p>
        )}
      </div>

      {/* Source Evidence Audit Trail */}
      {evidence.length > 0 && (
        <div className="bg-[#0E1424] rounded-2xl shadow-sm border border-slate-800 p-6 space-y-3">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-400" />
              Multi-Source Evidence Audit Trail
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Full transparent attribution for every data point extracted across discovery sources.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-800/80 text-xs">
              <thead className="bg-[#131B2E]/70">
                <tr>
                  <th className="px-4 py-2.5 text-left font-bold text-slate-400 uppercase text-[10px]">Field</th>
                  <th className="px-4 py-2.5 text-left font-bold text-slate-400 uppercase text-[10px]">Extracted Value</th>
                  <th className="px-4 py-2.5 text-left font-bold text-slate-400 uppercase text-[10px]">Provider Source</th>
                  <th className="px-4 py-2.5 text-left font-bold text-slate-400 uppercase text-[10px]">Source URL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                {evidence.map((ev, i) => (
                  <tr key={i} className="hover:bg-[#131B2E]/60 transition-colors">
                    <td className="px-4 py-2.5 font-semibold text-slate-200 uppercase text-[10px]">{ev.field_name}</td>
                    <td className="px-4 py-2.5 text-indigo-400 font-medium">{ev.extracted_value}</td>
                    <td className="px-4 py-2.5 text-slate-400 font-sans text-xs">{ev.provider || 'Radar'}</td>
                    <td className="px-4 py-2.5 text-slate-400 truncate max-w-xs text-xs">
                      <a href={ev.source_url} target="_blank" rel="noopener noreferrer" className="hover:underline text-indigo-400">
                        {ev.source_url}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default LeadDetail;
