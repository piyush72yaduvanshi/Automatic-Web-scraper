import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Code2, Webhook, Copy, CheckCircle2, ShieldCheck, Terminal, Play, LayoutDashboard, ArrowRight, Bot } from 'lucide-react';
import { api } from '../services/api';

type SdkLang = 'python' | 'javascript' | 'php' | 'curl';

const SNIPPETS: Record<SdkLang, { label: string; install: string; code: string }> = {
  python: {
    label: 'Python SDK (sdk/python/aisalescrm.py)',
    install: 'sys.path.insert(0, "sdk/python")  # Zero external dependencies!',
    code: `from aisalescrm import AiSalesCrm

crm = AiSalesCrm(base_url="http://localhost:8000")

# 1. Ingest Lead into CRM
res = crm.ingest_lead({
    "business_name": "Apex Digital Labs",
    "category": "Software & Web Development",
    "website": "https://apexdigitallabs.com",
    "phone": "+91 98765 12345",
    "email": "contact@apexdigitallabs.com",
    "city": "Bengaluru",
    "country": "India",
})
lead_id = res["lead_id"]

# 2. Run AI Qualification (Gemini 4 / OpenRouter)
qual = crm.qualify_lead(lead_id)
print("Score:", qual.get("qualification_score"))

# 3. Send Tracked SMTP Outreach (1x1 Open Pixel)
smtp = crm.send_smtp_email(
    to_email="contact@apexdigitallabs.com",
    subject="Custom Automation for Apex Digital Labs",
    body_html="<p>Hi Team, let's connect!</p>",
)
print("Tracking Pixel:", smtp["tracking_pixel_url"])`,
  },
  javascript: {
    label: 'JavaScript / TypeScript SDK (sdk/javascript)',
    install: 'import { AiSalesCrm } from "./sdk/javascript/index.js";',
    code: `const crm = new AiSalesCrm({ baseUrl: "http://localhost:8000" });

// 1. Ingest a new lead
const lead = await crm.ingestLead({
  business_name: "Royal Wheels India",
  email: "info@royalwheels.in",
  phone: "+91 98111 22233",
  city: "Lucknow",
});

// 2. Verify Outbound Webhook HMAC-SHA256 Signature
const isValid = AiSalesCrm.verifyWebhookSignature(
  rawBody,
  req.headers["x-crm-signature"],
  process.env.WEBHOOK_SECRET
);`,
  },
  php: {
    label: 'PHP SDK (sdk/php/src/AiSalesCrm.php)',
    install: 'require_once "sdk/php/src/AiSalesCrm.php";',
    code: `<?php
$crm = new AiSalesCrm("http://localhost:8000");

// Verify incoming HMAC-SHA256 Webhook from AI Sales CRM OS
$rawBody = file_get_contents("php://input");
$sigHeader = $_SERVER["HTTP_X_CRM_SIGNATURE"] ?? "";
$secret = "demo_webhook_secret_key_123456789";

if (!$crm->verifyWebhookSignature($rawBody, $sigHeader, $secret)) {
    http_response_code(401);
    exit(json_encode(["error" => "Invalid signature"]));
}

$event = json_decode($rawBody, true);
http_response_code(200);
echo json_encode(["status" => "acknowledged", "event" => $event["event"] ?? "ok"]);`,
  },
  curl: {
    label: 'REST API (cURL)',
    install: 'Base URL: http://127.0.0.1:8000/api/v1',
    code: `# 1. Ingest Lead via Inbound Webhook
curl -X POST http://127.0.0.1:8000/api/v1/webhooks/ingest \\
  -H "Content-Type: application/json" \\
  -d '{"business_name":"Demo Cars","email":"hello@democars.in","city":"Delhi"}'

# 2. Check Email Tracking & Human Manual Summary
curl http://127.0.0.1:8000/api/v1/outreach-lifecycle/summary`,
  },
};

const WEBHOOK_SERVER_CODE = `# examples/webhook_example.py
import hmac, hashlib
clean_sig = request.headers["X-CRM-Signature"].replace("sha256=", "").strip()
expected = hmac.new(SHARED_SECRET.encode(), raw_body, hashlib.sha256).hexdigest()
assert hmac.compare_digest(expected, clean_sig)`;

const SdkDocsView: React.FC<{ standalone?: boolean }> = ({ standalone = false }) => {
  const [lang, setLang] = useState<SdkLang>('python');
  const [copied, setCopied] = useState('');
  const [verifyPayload, setVerifyPayload] = useState('{"event":"lead.discovered","business_name":"QA Cars"}');
  const [verifySecret, setVerifySecret] = useState('demo_webhook_secret_key_123456789');
  const [verifyResult, setVerifyResult] = useState<any>(null);

  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(''), 2000);
  };

  const testHmacSignature = async () => {
    try {
      const enc = new TextEncoder();
      const key = await window.crypto.subtle.importKey(
        'raw',
        enc.encode(verifySecret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const sigBuf = await window.crypto.subtle.sign('HMAC', key, enc.encode(verifyPayload));
      const hexSig =
        'sha256=' +
        Array.from(new Uint8Array(sigBuf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      const res = await api.post('/webhooks/verify', {
        payload: verifyPayload,
        signature: hexSig,
        secret_key: verifySecret,
      });
      setVerifyResult({ computed_signature: hexSig, ...res.data });
    } catch (err: any) {
      setVerifyResult({ error: err?.response?.data?.detail || 'Verification call failed' });
    }
  };

  const content = (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-slate-800 pb-5">
        <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
          <Code2 className="w-6 h-6 text-indigo-400" />
          Webhook &amp; Official SDK Documentation
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Complete integration guide for Python, JavaScript/TypeScript, PHP SDKs, and HMAC-SHA256 signed Webhooks.
        </p>
      </div>

      {/* SDK Language Switcher */}
      <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex gap-1.5">
            {(['python', 'javascript', 'php', 'curl'] as SdkLang[]).map((k) => (
              <button
                key={k}
                onClick={() => setLang(k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase cursor-pointer ${
                  lang === k ? 'bg-indigo-600 text-white' : 'bg-[#131B2E] text-slate-400 hover:text-white'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
          <button
            onClick={() => copyText(SNIPPETS[lang].code, 'sdk')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#131B2E] hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
          >
            {copied === 'sdk' ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied === 'sdk' ? 'Copied!' : 'Copy Snippet'}
          </button>
        </div>

        <div className="text-xs text-indigo-300 font-mono bg-[#131B2E] px-3 py-2 rounded-lg border border-slate-800">
          {SNIPPETS[lang].label} — {SNIPPETS[lang].install}
        </div>

        <pre className="bg-[#090D16] border border-slate-800 rounded-xl p-4 text-xs text-slate-200 overflow-x-auto leading-relaxed font-mono">
          {SNIPPETS[lang].code}
        </pre>
      </div>

      {/* Webhook Events & Headers Reference */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Webhook className="w-4 h-4 text-emerald-400" /> Outbound Webhook Events &amp; Headers
          </h2>
          <ul className="text-xs text-slate-300 space-y-2">
            <li><code className="text-indigo-300">lead.discovered</code> — Fired when a qualified lead is saved</li>
            <li><code className="text-indigo-300">email.opened</code> — Fired when 1x1 tracking pixel loads</li>
            <li><code className="text-indigo-300">email.replied</code> — Fired when IMAP/Mailpit detects a reply</li>
            <li><code className="text-indigo-300">EMAIL_SENT</code> — Fired after Celery SMTP dispatch</li>
          </ul>
          <div className="pt-2 border-t border-slate-800 text-xs text-slate-400 space-y-1">
            <div>Headers: <code className="text-emerald-300">X-CRM-Signature</code>, <code className="text-emerald-300">X-CRM-Event</code>, <code className="text-emerald-300">X-CRM-Delivery-Id</code></div>
          </div>
          <pre className="bg-[#090D16] border border-slate-800 rounded-lg p-3 text-[11px] text-slate-300 overflow-x-auto font-mono">
            {WEBHOOK_SERVER_CODE}
          </pre>
        </div>

        {/* Live HMAC Tester */}
        <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-400" /> Live HMAC-SHA256 Signature Tester
          </h2>
          <input
            type="text"
            value={verifySecret}
            onChange={(e) => setVerifySecret(e.target.value)}
            className="w-full crm-input px-3 py-2 text-xs font-mono"
            placeholder="Webhook Secret"
          />
          <textarea
            rows={3}
            value={verifyPayload}
            onChange={(e) => setVerifyPayload(e.target.value)}
            className="w-full crm-input px-3 py-2 text-xs font-mono"
          />
          <button
            onClick={testHmacSignature}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" /> Compute &amp; Verify Signature
          </button>
          {verifyResult && (
            <pre className="bg-[#090D16] border border-slate-800 rounded-lg p-3 text-[11px] text-emerald-300 overflow-x-auto font-mono">
              {JSON.stringify(verifyResult, null, 2)}
            </pre>
          )}
        </div>
      </div>

      {/* CLI Quick Test Commands */}
      <div className="bg-[#0E1424] border border-slate-800 rounded-xl p-5 space-y-2">
        <div className="text-xs font-bold text-slate-300 flex items-center gap-2">
          <Terminal className="w-4 h-4 text-amber-400" /> Ready-to-Run Example Scripts in Workspace
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono text-slate-300">
          <div className="bg-[#090D16] p-3 rounded-lg border border-slate-800">
            python examples/sdk_example.py
          </div>
          <div className="bg-[#090D16] p-3 rounded-lg border border-slate-800">
            python examples/webhook_example.py --port 9876
          </div>
        </div>
      </div>
    </div>
  );

  if (!standalone) return content;

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B0F19]/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
              <Bot className="w-4 h-4" />
            </div>
            <span className="font-bold text-white tracking-tight text-sm">AI Sales &amp; CRM Docs</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/" className="text-xs font-semibold text-slate-300 hover:text-white">
              Landing
            </Link>
            <Link
              to="/panel"
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl"
            >
              <LayoutDashboard className="w-4 h-4" /> Open Panel <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-8">{content}</main>
    </div>
  );
};

export default SdkDocsView;
