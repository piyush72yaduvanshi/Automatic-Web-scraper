import { useState, useEffect, useMemo } from 'react';
import {
  Settings as SettingsIcon,
  Shield,
  Sliders,
  CheckCircle2,
  Save,
  Zap,
  AlertCircle,
  User,
  Key,
  Eye,
  EyeOff,
  Trash2,
} from 'lucide-react';
import api from '../services/api';

interface ApiKeyItem {
  key: string;
  category: string;
  label: string;
  secret: boolean;
  type: string;
  placeholder: string;
  is_configured: boolean;
  source: string;
  value: string;
}

const SettingsView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'api_keys' | 'sender' | 'automation'>('api_keys');

  // API Keys state
  const [apiKeyItems, setApiKeyItems] = useState<ApiKeyItem[]>([]);
  const [apiKeyEdits, setApiKeyEdits] = useState<Record<string, string>>({});
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [savingKeys, setSavingKeys] = useState(false);

  // ICP Weights
  const [icpFit, setIcpFit] = useState(25);
  const [businessPain, setBusinessPain] = useState(25);
  const [timingIntent, setTimingIntent] = useState(20);
  const [reachability, setReachability] = useState(15);
  const [evidenceQuality, setEvidenceQuality] = useState(15);

  // Automation settings
  const [autoEnroll, setAutoEnroll] = useState(true);
  const [autoApprove, setAutoApprove] = useState(true);
  const [autoCRM, setAutoCRM] = useState(true);
  const [minScoreOutreach, setMinScoreOutreach] = useState(70);
  const [minScoreCRM, setMinScoreCRM] = useState(60);
  const [emailEnrichment, setEmailEnrichment] = useState(true);

  // Sender Contact Profile
  const [senderName, setSenderName] = useState('');
  const [senderRole, setSenderRole] = useState('');
  const [senderCompany, setSenderCompany] = useState('');
  const [senderTagline, setSenderTagline] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [senderWhatsapp, setSenderWhatsapp] = useState('');
  const [senderWebsite, setSenderWebsite] = useState('');
  const [emailDeliveryMode, setEmailDeliveryMode] = useState('multipart');

  const [savingProfile, setSavingProfile] = useState(false);
  const [savedMessage, setSavedMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const totalWeight = icpFit + businessPain + timingIntent + reachability + evidenceQuality;

  useEffect(() => {
    loadApiKeys();
    loadAutomationSettings();
    loadSenderProfile();
  }, []);

  const showToast = (msg: string) => {
    setSavedMessage(msg);
    setTimeout(() => setSavedMessage(''), 3500);
  };

  const loadApiKeys = async () => {
    try {
      const res = await api.get('/automation/api-keys');
      const items: ApiKeyItem[] = res.data?.items || [];
      setApiKeyItems(items);
      const initialEdits: Record<string, string> = {};
      items.forEach((it) => {
        initialEdits[it.key] = it.value || '';
      });
      setApiKeyEdits(initialEdits);
    } catch (err) {
      console.error('Failed to load API keys:', err);
    }
  };

  const saveAllApiKeys = async () => {
    setSavingKeys(true);
    setErrorMessage('');
    try {
      const res = await api.put('/automation/api-keys', apiKeyEdits);
      const items: ApiKeyItem[] = res.data?.items || [];
      setApiKeyItems(items);
      const updatedEdits: Record<string, string> = {};
      items.forEach((it) => {
        updatedEdits[it.key] = it.value || '';
      });
      setApiKeyEdits(updatedEdits);
      showToast('All API keys saved & applied to live backend immediately!');
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.detail || 'Failed to save API keys');
    } finally {
      setSavingKeys(false);
    }
  };

  const clearSingleKey = async (key: string) => {
    try {
      const res = await api.delete(`/automation/api-keys/${key}`);
      const items: ApiKeyItem[] = res.data?.items || [];
      setApiKeyItems(items);
      setApiKeyEdits((prev) => ({ ...prev, [key]: '' }));
      showToast(`Cleared ${key}`);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.detail || 'Failed to clear key');
    }
  };

  const groupedApiKeys = useMemo(() => {
    const groups: Record<string, ApiKeyItem[]> = {};
    apiKeyItems.forEach((it) => {
      if (!groups[it.category]) groups[it.category] = [];
      groups[it.category].push(it);
    });
    return groups;
  }, [apiKeyItems]);

  const loadSenderProfile = async () => {
    try {
      const res = await api.get('/automation/sender-profile');
      if (res.data) {
        setSenderName(res.data.sender_name || '');
        setSenderRole(res.data.sender_role || '');
        setSenderCompany(res.data.sender_company || '');
        setSenderTagline(res.data.sender_tagline || '');
        setSenderEmail(res.data.sender_email || '');
        setSenderPhone(res.data.sender_phone || '');
        setSenderWhatsapp(res.data.sender_whatsapp || '');
        setSenderWebsite(res.data.sender_website || '');
        setEmailDeliveryMode(res.data.email_delivery_mode || 'multipart');
      }
    } catch (error) {
      console.error('Failed to load sender profile:', error);
    }
  };

  const saveSenderProfile = async () => {
    setSavingProfile(true);
    setErrorMessage('');
    try {
      await api.put('/automation/sender-profile', {
        sender_name: senderName,
        sender_role: senderRole,
        sender_company: senderCompany,
        sender_tagline: senderTagline,
        sender_email: senderEmail,
        sender_phone: senderPhone,
        sender_whatsapp: senderWhatsapp,
        sender_website: senderWebsite,
        email_delivery_mode: emailDeliveryMode,
      });
      showToast('Sender contact profile saved!');
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.detail || 'Failed to save sender profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const loadAutomationSettings = async () => {
    try {
      const response = await api.get('/automation/settings');
      const settings = Array.isArray(response.data)
        ? response.data
        : response.data?.settings || [];
      settings.forEach((s: any) => {
        switch (s.setting_key) {
          case 'auto_enroll_outreach':
            setAutoEnroll(s.parsed_value);
            break;
          case 'auto_approve_emails':
            setAutoApprove(s.parsed_value);
            break;
          case 'auto_convert_crm':
            setAutoCRM(s.parsed_value);
            break;
          case 'min_score_for_outreach':
            setMinScoreOutreach(s.parsed_value);
            break;
          case 'min_score_for_crm':
            setMinScoreCRM(s.parsed_value);
            break;
          case 'email_enrichment_enabled':
            setEmailEnrichment(s.parsed_value);
            break;
          case 'icp_weights':
            if (s.parsed_value && typeof s.parsed_value === 'object') {
              setIcpFit(s.parsed_value.icpFit ?? 25);
              setBusinessPain(s.parsed_value.businessPain ?? 25);
              setTimingIntent(s.parsed_value.timingIntent ?? 20);
              setReachability(s.parsed_value.reachability ?? 15);
              setEvidenceQuality(s.parsed_value.evidenceQuality ?? 15);
            }
            break;
        }
      });
    } catch (error) {
      console.error('Failed to load automation settings:', error);
    }
  };

  const updateAutomationSetting = async (key: string, value: any) => {
    setLoading(true);
    setErrorMessage('');
    try {
      await api.put(`/automation/settings/${key}`, { value: String(value) });
      showToast(`Saved ${key}`);
    } catch (error: any) {
      setErrorMessage(error?.response?.data?.detail || 'Failed to save setting');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveWeights = async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      await api.put('/automation/settings/icp_weights', {
        value: JSON.stringify({ icpFit, businessPain, timingIntent, reachability, evidenceQuality }),
      });
      showToast('ICP Scoring Weights saved to database!');
    } catch (error: any) {
      setErrorMessage(error?.response?.data?.detail || 'Failed to save ICP weights');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="border-b border-slate-800 pb-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <SettingsIcon className="w-6 h-6 text-indigo-400" />
            Platform Settings &amp; API Keys
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Configure all API keys (AI, Maps, SMTP/IMAP, WhatsApp, Social), sender signature, and automation rules directly without editing .env.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'api_keys', label: 'API Keys & Credentials', icon: Key },
            { key: 'sender', label: 'Sender Profile', icon: User },
            { key: 'automation', label: 'Automation & ICP', icon: Sliders },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key as any)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  activeTab === t.key
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-[#131B2E] text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {savedMessage && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {savedMessage}
        </div>
      )}

      {errorMessage && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {errorMessage}
        </div>
      )}

      {/* TAB 1: API KEYS & CREDENTIALS */}
      {activeTab === 'api_keys' && (
        <div className="space-y-5">
          <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-300">
              <strong className="text-white">Database-Backed Configuration:</strong> Keys saved here override <code className="text-indigo-300">.env</code> immediately and persist across restarts.
            </div>
            <button
              onClick={saveAllApiKeys}
              disabled={savingKeys}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {savingKeys ? 'Saving & Applying...' : 'Save All API Keys'}
            </button>
          </div>

          {Object.entries(groupedApiKeys).map(([category, items]) => (
            <div key={category} className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Key className="w-4 h-4 text-indigo-400" /> {category}
                </h2>
                <span className="text-[11px] text-slate-400">
                  {items.filter((i) => i.is_configured).length}/{items.length} configured
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {items.map((item) => {
                  const isRevealed = Boolean(revealedKeys[item.key]);
                  return (
                    <div key={item.key} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-slate-300">{item.label}</label>
                        <div className="flex items-center gap-1.5">
                          {item.is_configured ? (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                              {item.source === 'settings_db' ? 'SAVED IN UI' : 'ENV'}
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-slate-500">
                              NOT SET
                            </span>
                          )}
                          {item.source === 'settings_db' && (
                            <button
                              type="button"
                              onClick={() => clearSingleKey(item.key)}
                              className="text-slate-500 hover:text-rose-400 cursor-pointer"
                              title={`Clear ${item.key}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="relative">
                        <input
                          type={item.secret && !isRevealed ? 'password' : 'text'}
                          value={apiKeyEdits[item.key] ?? ''}
                          onChange={(e) =>
                            setApiKeyEdits((prev) => ({ ...prev, [item.key]: e.target.value }))
                          }
                          placeholder={item.placeholder}
                          className="w-full crm-input px-3 py-2 pr-9 text-xs"
                        />
                        {item.secret && (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedKeys((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                            }
                            className="absolute right-2.5 top-2 text-slate-500 hover:text-slate-200 cursor-pointer"
                          >
                            {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: SENDER PROFILE */}
      {activeTab === 'sender' && (
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <User className="w-5 h-5 text-indigo-400" />
              <div>
                <h2 className="text-sm font-bold text-white">Sender Profile &amp; Email Signature</h2>
                <p className="text-xs text-slate-400">Used on every outreach and weekly reminder email.</p>
              </div>
            </div>
            <button
              onClick={saveSenderProfile}
              disabled={savingProfile}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" /> {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { label: 'Sender Name', val: senderName, set: setSenderName },
              { label: 'Role / Title', val: senderRole, set: setSenderRole },
              { label: 'Company Brand', val: senderCompany, set: setSenderCompany },
              { label: 'Tagline', val: senderTagline, set: setSenderTagline },
              { label: 'Reply-To Email', val: senderEmail, set: setSenderEmail },
              { label: 'Phone Number', val: senderPhone, set: setSenderPhone },
              { label: 'WhatsApp Number', val: senderWhatsapp, set: setSenderWhatsapp },
              { label: 'Website URL', val: senderWebsite, set: setSenderWebsite },
            ].map((f) => (
              <div key={f.label}>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">{f.label}</label>
                <input
                  type="text"
                  value={f.val}
                  onChange={(e) => f.set(e.target.value)}
                  className="w-full crm-input px-3 py-2 text-xs"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: AUTOMATION & ICP WEIGHTS */}
      {activeTab === 'automation' && (
        <div className="space-y-6">
          <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <Zap className="w-5 h-5 text-amber-400" />
              <h2 className="text-sm font-bold text-white">Autonomous Pipeline Controls</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  title: 'Auto-Enroll in Outreach',
                  desc: 'Automatically queue initial outreach for qualified leads',
                  checked: autoEnroll,
                  onToggle: (v: boolean) => { setAutoEnroll(v); updateAutomationSetting('auto_enroll_outreach', v); },
                },
                {
                  title: 'Auto-Approve & Dispatch Emails',
                  desc: 'Send validated drafts immediately via Celery queue',
                  checked: autoApprove,
                  onToggle: (v: boolean) => { setAutoApprove(v); updateAutomationSetting('auto_approve_emails', v); },
                },
                {
                  title: 'Auto-Convert to CRM',
                  desc: 'Create Company, Contact & Deal records automatically',
                  checked: autoCRM,
                  onToggle: (v: boolean) => { setAutoCRM(v); updateAutomationSetting('auto_convert_crm', v); },
                },
                {
                  title: 'Email Enrichment Engine',
                  desc: 'Run website crawl & DNS MX pattern verification',
                  checked: emailEnrichment,
                  onToggle: (v: boolean) => { setEmailEnrichment(v); updateAutomationSetting('email_enrichment_enabled', v); },
                },
              ].map((item) => (
                <label
                  key={item.title}
                  className="flex items-center justify-between p-3.5 rounded-xl bg-[#131B2E] border border-slate-800 cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-bold text-white">{item.title}</div>
                    <div className="text-[11px] text-slate-400">{item.desc}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => item.onToggle(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Min Score for Outreach ({minScoreOutreach})
                </label>
                <input
                  type="range"
                  min={30}
                  max={100}
                  value={minScoreOutreach}
                  onChange={(e) => setMinScoreOutreach(Number(e.target.value))}
                  onMouseUp={() => updateAutomationSetting('min_score_for_outreach', minScoreOutreach)}
                  className="w-full accent-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Min Score for CRM ({minScoreCRM})
                </label>
                <input
                  type="range"
                  min={30}
                  max={100}
                  value={minScoreCRM}
                  onChange={(e) => setMinScoreCRM(Number(e.target.value))}
                  onMouseUp={() => updateAutomationSetting('min_score_for_crm', minScoreCRM)}
                  className="w-full accent-indigo-500"
                />
              </div>
            </div>
          </div>

          <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-emerald-400" />
                <div>
                  <h2 className="text-sm font-bold text-white">ICP Lead Scoring Weights</h2>
                  <p className="text-xs text-slate-400">Total weight: {totalWeight}% (recommended 100%)</p>
                </div>
              </div>
              <button
                onClick={handleSaveWeights}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" /> Save Weights
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { label: 'ICP Fit', val: icpFit, set: setIcpFit },
                { label: 'Business Pain Signals', val: businessPain, set: setBusinessPain },
                { label: 'Timing & Intent', val: timingIntent, set: setTimingIntent },
                { label: 'Contact Reachability', val: reachability, set: setReachability },
                { label: 'Evidence Quality', val: evidenceQuality, set: setEvidenceQuality },
              ].map((w) => (
                <div key={w.label} className="bg-[#131B2E] p-3 rounded-xl border border-slate-800">
                  <div className="flex justify-between text-xs font-semibold text-slate-200 mb-1.5">
                    <span>{w.label}</span>
                    <span className="text-indigo-400">{w.val}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    value={w.val}
                    onChange={(e) => w.set(Number(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SettingsView;
