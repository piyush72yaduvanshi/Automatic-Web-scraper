import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '../services/api';
import {
  BrainCircuit,
  Sparkles,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';

const ResearchIntel: React.FC = () => {
  const [companyName, setCompanyName] = useState('');
  const [website, setWebsite] = useState('');
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [rawText, setRawText] = useState('');
  const [report, setReport] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const { data: leads } = useQuery<any>({
    queryKey: ['quick_leads_select'],
    queryFn: async () => (await api.get('/leads?page=1&page_size=12')).data,
  });

  const researchMutation = useMutation({
    mutationFn: async (payload: any) =>
      (await api.post('/agents/company_research_agent/execute', payload)).data,
    onSuccess: (data) => {
      setErrorMsg('');
      setReport(data.result);
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.detail || err.message || 'Research failed');
    },
  });

  const handleSelectExistingLead = (lead: any) => {
    setCompanyName(lead.business_name);
    setWebsite(lead.website || '');
    setCategory(lead.category || '');
    setLocation(`${lead.city || ''}, ${lead.state || ''}`.trim());
    setRawText(lead.description || '');
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-5">
        <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
          <BrainCircuit className="w-6 h-6 text-indigo-400" />
          Company Intelligence &amp; Deep Research
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Select any discovered lead or enter a company to synthesize verified insights, pain points, and sales hooks.
        </p>
      </div>

      {errorMsg && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 px-4 py-2.5 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">Select Recent Lead</h2>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {(leads?.items || []).map((l: any) => (
              <button
                key={l.id}
                onClick={() => handleSelectExistingLead(l)}
                className="w-full text-left px-3 py-2 rounded-lg bg-[#131B2E] hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 flex justify-between items-center cursor-pointer"
              >
                <span className="truncate font-semibold">{l.business_name}</span>
                <span className="text-[10px] text-slate-500 shrink-0 ml-2">{l.city || ''}</span>
              </button>
            ))}
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-800">
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Company Name"
              className="w-full crm-input px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="Website (optional)"
              className="w-full crm-input px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="w-full crm-input px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location"
              className="w-full crm-input px-3 py-2 text-xs"
            />
            <textarea
              rows={3}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Additional notes or scraped text..."
              className="w-full crm-input px-3 py-2 text-xs"
            />
            <button
              onClick={() =>
                researchMutation.mutate({
                  company_name: companyName,
                  website,
                  category,
                  location,
                  raw_text: rawText,
                })
              }
              disabled={!companyName.trim() || researchMutation.isPending}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {researchMutation.isPending ? 'Researching...' : 'Run AI Company Research'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-2 bg-[#0E1424] border border-slate-800 rounded-xl p-6">
          {report ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-400 text-sm font-bold">
                <ShieldCheck className="w-5 h-5" /> Intelligence Synthesis Complete
              </div>
              <pre className="bg-[#090D16] border border-slate-800 rounded-xl p-4 text-xs text-slate-200 whitespace-pre-wrap overflow-x-auto">
                {typeof report === 'string' ? report : JSON.stringify(report, null, 2)}
              </pre>
            </div>
          ) : (
            <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-slate-500 text-center">
              <BrainCircuit className="w-10 h-10 mb-2 text-slate-700" />
              <p className="text-sm font-medium text-slate-400">Select a lead or enter company details to run deep AI research</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ResearchIntel;
