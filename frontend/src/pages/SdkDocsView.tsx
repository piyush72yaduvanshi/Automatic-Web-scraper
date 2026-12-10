import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Code2,
  Webhook,
  Copy,
  CheckCircle2,
  ShieldCheck,
  Terminal,
  Play,
  LayoutDashboard,
  ArrowRight,
  BookOpen,
  AlertCircle,
} from 'lucide-react';
import { api } from '../services/api';

type SdkLang = 'python' | 'javascript' | 'php' | 'curl';

const SNIPPETS: Record<SdkLang, { label: string; install: string; code: string }> = {
  python: {
    label: 'Python SDK (sdk/python/aisalescrm.py)',
    install: 'Zero external dependencies (Python 3.8+ stdlib)',
    code: `import sys
sys.path.insert(0, "sdk/python")
from aisalescrm import AiSalesCrm

crm = AiSalesCrm(base_url="http://localhost:8000")

# 1. Ingest a new Lead into CRM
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

# 3. Send Tracked SMTP Outreach (with 1x1 Open Pixel)
smtp = crm.send_smtp_email(
    to_email="contact@apexdigitallabs.com",
    subject="Custom Automation for Apex Digital Labs",
    body_html="<p>Hi Team, let's connect!</p>",
)
print("Tracking Pixel:", smtp["tracking_pixel_url"])

# 4. Fetch Live Open & Reply Metrics
print(crm.get_email_tracking_stats())`,
  },
  javascript: {
    label: 'JavaScript / TypeScript SDK (sdk/javascript/index.js)',
    install: 'Works in Node.js 18+, Express, Next.js',
    code: `import { AiSalesCrm } from "./sdk/javascript/index.js";

const crm = new AiSalesCrm({ baseUrl: "http://localhost:8000" });

// 1. Ingest a new lead from your web form or app
const lead = await crm.ingestLead({
  business_name: "Royal Wheels India",
  email: "info@royalwheels.in",
  phone: "+91 98111 22233",
  city: "Lucknow",
  country: "India",
});

// 2. Verify Outbound Webhook HMAC-SHA256 Signature (Express middleware)
const isValid = AiSalesCrm.verifyWebhookSignature(
  rawBodyBuffer,
  req.headers["x-crm-signature"],
  process.env.WEBHOOK_SECRET
);
if (!isValid) return res.status(401).json({ error: "Invalid signature" });`,
  },
  php: {
    label: 'PHP SDK (sdk/php/src/AiSalesCrm.php)',
    install: 'Compatible with PHP 8+, Laravel & WordPress',
    code: `<?php
require_once "sdk/php/src/AiSalesCrm.php";

$crm = new AiSalesCrm("http://localhost:8000");

// 1. Push Lead from WordPress / PHP Form
$res = $crm->ingestLead([
    "business_name" => "Royal Wheels India",
    "email"         => "info@royalwheels.in",
    "phone"         => "+91 98111 22233",
    "city"          => "Lucknow",
]);

// 2. Verify incoming HMAC-SHA256 Webhook
$rawBody   = file_get_contents("php://input");
$sigHeader = $_SERVER["HTTP_X_CRM_SIGNATURE"] ?? "";
$secret    = "demo_webhook_secret_key_123456789";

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
    code: `# 1. Push Lead via Inbound Webhook
curl -X POST http://127.0.0.1:8000/api/v1/webhooks/ingest \\
  -H "Content-Type: application/json" \\
  -d '{"business_name":"Metro Travels","email":"hello@metrotravels.in","phone":"+919811100099","city":"Delhi"}'

# 2. Register Outbound Webhook Subscription
curl -X POST http://127.0.0.1:8000/api/v1/webhooks/subscriptions \\
  -H "Content-Type: application/json" \\
  -d '{"target_url":"http://127.0.0.1:9876/webhook","event_types":["lead.discovered","email.opened","email.replied"]}'

# 3. Check Email Tracking & Human Manual Summary
curl http://127.0.0.1:8000/api/v1/outreach-lifecycle/summary`,
  },
};

const WEBHOOK_VERIFY_PY = `import hmac, hashlib

def verify_webhook_signature(raw_body: bytes, sig_header: str, secret: str) -> bool:
    clean_sig = sig_header.replace("sha256=", "").strip()
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, clean_sig)`;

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
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
      {/* Left Sticky Guide TOC */}
      <aside className="lg:col-span-1 space-y-2 lg:sticky lg:top-24 h-fit bg-white border border-[#E8E4F3] rounded-2xl p-4 shadow-sm">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#6904F2] flex items-center gap-1.5 pb-2 border-b border-[#E8E4F3]">
          <BookOpen className="w-3.5 h-3.5" /> Step-by-Step Guide
        </div>
        <nav className="space-y-1 text-xs text-[#6B6B78]">
          <a href="#step-1" className="block py-1.5 px-2 rounded-lg hover:bg-[#F7F5FF] hover:text-[#171525] font-medium transition">
            Step 1: Start &amp; Configure Keys
          </a>
          <a href="#step-2" className="block py-1.5 px-2 rounded-lg hover:bg-[#F7F5FF] hover:text-[#171525] font-medium transition">
            Step 2: SDK Integration (Py/JS/PHP)
          </a>
          <a href="#step-3" className="block py-1.5 px-2 rounded-lg hover:bg-[#F7F5FF] hover:text-[#171525] font-medium transition">
            Step 3: Outbound Webhooks
          </a>
          <a href="#step-4" className="block py-1.5 px-2 rounded-lg hover:bg-[#F7F5FF] hover:text-[#171525] font-medium transition">
            Step 4: Live HMAC Tester
          </a>
          <a href="#step-5" className="block py-1.5 px-2 rounded-lg hover:bg-[#F7F5FF] hover:text-[#171525] font-medium transition">
            Step 5: Run Demo Scripts
          </a>
          <a href="#step-6" className="block py-1.5 px-2 rounded-lg hover:bg-[#F7F5FF] hover:text-[#171525] font-medium transition">
            Step 6: Troubleshooting
          </a>
        </nav>
      </aside>

      {/* Main Step-by-Step Documentation */}
      <div className="lg:col-span-3 space-y-8">
        <div className="border-b border-[#E8E4F3] pb-5">
          <h1 className="font-display text-2xl md:text-3xl font-extrabold text-[#171525] tracking-tight flex items-center gap-2.5">
            <Code2 className="w-7 h-7 text-[#7057D9]" />
            Step-by-Step Webhook &amp; SDK Documentation
          </h1>
          <p className="text-sm text-[#6B6B78] mt-1.5">
            Complete developer guide to start the platform, connect Python / JS / PHP SDKs, receive HMAC-SHA256 webhooks, and push leads from any external website or CRM.
          </p>
        </div>

        {/* STEP 1 */}
        <section id="step-1" className="bg-white border border-[#E8E4F3] rounded-2xl p-6 space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-[10px] font-bold bg-[#ECE8FF] text-[#6904F2] rounded">STEP 1</span>
            <h2 className="text-base font-bold text-[#171525]">Start All Services &amp; Configure API Keys</h2>
          </div>
          <p className="text-xs text-[#6B6B78] leading-relaxed">
            Run the one-command launcher from the project root to start Docker (PostgreSQL, Redis, Maps Scraper, MinIO, Mailpit), FastAPI backend (<code className="text-[#6904F2] font-semibold">:8000</code>), Celery worker/beat, and Frontend (<code className="text-[#6904F2] font-semibold">:5173</code>).
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
            <div className="bg-[#F7F5FF] border border-[#E8E4F3] rounded-lg p-3 flex justify-between items-center">
              <span className="text-[#16865C] font-bold">./start.sh</span>
              <span className="text-[10px] text-[#6B6B78]">Git Bash / Linux</span>
            </div>
            <div className="bg-[#F7F5FF] border border-[#E8E4F3] rounded-lg p-3 flex justify-between items-center">
              <span className="text-[#16865C] font-bold">.\start.ps1</span>
              <span className="text-[10px] text-[#6B6B78]">Windows PowerShell</span>
            </div>
          </div>
          <p className="text-xs text-[#6B6B78]">
            Then open <Link to="/settings" className="text-[#6904F2] hover:underline font-semibold">/settings</Link> to save your Gemini 4, OpenRouter, SerpAPI, SMTP/IMAP, or WhatsApp keys directly into PostgreSQL (no <code className="text-[#171525] font-semibold">.env</code> edits required).
          </p>
        </section>

        {/* STEP 2 */}
        <section id="step-2" className="bg-white border border-[#E8E4F3] rounded-2xl p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8E4F3] pb-3">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 text-[10px] font-bold bg-[#ECE8FF] text-[#6904F2] rounded">STEP 2</span>
              <h2 className="text-base font-bold text-[#171525]">Use Official SDKs (Python, JS, PHP, cURL)</h2>
            </div>
            <div className="flex gap-1.5">
              {(['python', 'javascript', 'php', 'curl'] as SdkLang[]).map((k) => (
                <button
                  key={k}
                  onClick={() => setLang(k)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase cursor-pointer transition ${
                    lang === k ? 'bg-[#7057D9] text-white' : 'bg-[#F7F5FF] border border-[#E8E4F3] text-[#6B6B78] hover:text-[#171525]'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-[#6904F2] font-mono bg-[#F7F5FF] px-3 py-2 rounded-lg border border-[#E8E4F3]">
            <span>{SNIPPETS[lang].label} • {SNIPPETS[lang].install}</span>
            <button
              onClick={() => copyText(SNIPPETS[lang].code, 'sdk')}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#E8E4F3] hover:bg-[#ECE8FF] text-[#171525] rounded text-[11px] font-sans font-semibold cursor-pointer"
            >
              {copied === 'sdk' ? <CheckCircle2 className="w-3 h-3 text-[#16865C]" /> : <Copy className="w-3 h-3" />}
              {copied === 'sdk' ? 'Copied' : 'Copy'}
            </button>
          </div>

          <pre className="bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl p-4 text-xs text-[#171525] overflow-x-auto leading-relaxed font-mono">
            {SNIPPETS[lang].code}
          </pre>
        </section>

        {/* STEP 3 */}
        <section id="step-3" className="bg-white border border-[#E8E4F3] rounded-2xl p-6 space-y-4 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-[10px] font-bold bg-[#16865C]/15 text-[#16865C] rounded">STEP 3</span>
            <h2 className="text-base font-bold text-[#171525] flex items-center gap-2">
              <Webhook className="w-4 h-4 text-[#16865C]" /> Set Up Outbound Webhooks (4 Simple Steps)
            </h2>
          </div>

          <ol className="list-decimal list-inside space-y-2 text-xs text-[#6B6B78] leading-relaxed">
            <li>Start your webhook receiver server (e.g. <code className="text-[#16865C] font-semibold">python examples/webhook_example.py --port 9876</code>).</li>
            <li>Go to <Link to="/webhooks" className="text-[#6904F2] hover:underline font-semibold">/webhooks</Link> in the panel and enter your Target URL (<code className="text-[#6904F2] font-semibold">http://127.0.0.1:9876/webhook</code>).</li>
            <li>Select events: <code className="text-[#6904F2] font-semibold">lead.discovered</code>, <code className="text-[#6904F2] font-semibold">email.opened</code>, <code className="text-[#6904F2] font-semibold">email.replied</code>, <code className="text-[#6904F2] font-semibold">EMAIL_SENT</code>.</li>
            <li>Click <strong className="text-[#171525]">Test Ping</strong> and verify <code className="text-[#16865C] font-semibold">200 OK</code> in both your receiver terminal and the Delivery Audit Log.</li>
          </ol>

          <div className="text-xs text-[#6B6B78]">
            Every delivery sends headers <code className="text-[#16865C] font-semibold">X-CRM-Signature</code>, <code className="text-[#16865C] font-semibold">X-CRM-Event</code>, and <code className="text-[#16865C] font-semibold">X-CRM-Delivery-Id</code>. Always verify using raw request body bytes:
          </div>

          <pre className="bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl p-4 text-xs text-[#171525] overflow-x-auto font-mono">
            {WEBHOOK_VERIFY_PY}
          </pre>
        </section>

        {/* STEP 4: LIVE HMAC TESTER */}
        <section id="step-4" className="bg-white border border-[#E8E4F3] rounded-2xl p-6 space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-[10px] font-bold bg-[#ECE8FF] text-[#6904F2] rounded">STEP 4</span>
            <h2 className="text-base font-bold text-[#171525] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#7057D9]" /> Live HMAC-SHA256 Signature Tester
            </h2>
          </div>
          <p className="text-xs text-[#6B6B78]">
            Test signature generation &amp; backend verification live right here against <code className="text-[#6904F2] font-semibold">POST /api/v1/webhooks/verify</code>.
          </p>
          <input
            type="text"
            value={verifySecret}
            onChange={(e) => setVerifySecret(e.target.value)}
            className="w-full bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl px-3 py-2 text-xs font-mono text-[#171525]"
            placeholder="Webhook Secret"
          />
          <textarea
            rows={3}
            value={verifyPayload}
            onChange={(e) => setVerifyPayload(e.target.value)}
            className="w-full bg-[#F7F5FF] border border-[#E8E4F3] rounded-xl px-3 py-2 text-xs font-mono text-[#171525]"
          />
          <button
            onClick={testHmacSignature}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-[#7057D9] to-[#2F5BFF] text-white text-xs font-bold rounded-xl cursor-pointer hover:opacity-95"
          >
            <Play className="w-3.5 h-3.5" /> Compute &amp; Verify Signature
          </button>
          {verifyResult && (
            <pre className="bg-[#F7F5FF] border border-[#E8E4F3] rounded-lg p-3 text-[11px] text-[#16865C] overflow-x-auto font-mono">
              {JSON.stringify(verifyResult, null, 2)}
            </pre>
          )}
        </section>

        {/* STEP 5 */}
        <section id="step-5" className="bg-white border border-[#E8E4F3] rounded-2xl p-6 space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-[10px] font-bold bg-[#D69A32]/15 text-[#D69A32] rounded">STEP 5</span>
            <h2 className="text-base font-bold text-[#171525] flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#D69A32]" /> Run Included Example Scripts End-to-End
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono text-[#171525]">
            <div className="bg-[#F7F5FF] p-3.5 rounded-lg border border-[#E8E4F3] space-y-1">
              <div className="text-[10px] text-[#6B6B78] font-sans uppercase font-bold">SDK Full Lifecycle Demo</div>
              <div className="font-semibold">python examples/sdk_example.py</div>
            </div>
            <div className="bg-[#F7F5FF] p-3.5 rounded-lg border border-[#E8E4F3] space-y-1">
              <div className="text-[10px] text-[#6B6B78] font-sans uppercase font-bold">Webhook Receiver Demo</div>
              <div className="font-semibold">python examples/webhook_example.py --port 9876</div>
            </div>
          </div>
        </section>

        {/* STEP 6 */}
        <section id="step-6" className="bg-white border border-[#E8E4F3] rounded-2xl p-6 space-y-2.5 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-[10px] font-bold bg-[#D84F5B]/15 text-[#D84F5B] rounded">STEP 6</span>
            <h2 className="text-base font-bold text-[#171525] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#D84F5B]" /> Troubleshooting Checklist
            </h2>
          </div>
          <ul className="text-xs text-[#6B6B78] space-y-1.5 list-disc list-inside">
            <li><strong className="text-[#171525]">401 Unauthorized on Webhook:</strong> Make sure you compute HMAC-SHA256 on raw body bytes before parsing JSON.</li>
            <li><strong className="text-[#171525]">Emails in dev mode:</strong> Check Mailpit at <code className="text-[#6904F2] font-semibold">http://127.0.0.1:8025</code>, or configure live SMTP/IMAP in <Link to="/settings" className="text-[#6904F2] hover:underline font-semibold">/settings</Link>.</li>
            <li><strong className="text-[#171525]">Full Markdown Guide:</strong> Also available in repo at <code className="text-[#6904F2] font-semibold">docs/WEBHOOK_AND_SDK_GUIDE.md</code>.</li>
          </ul>
        </section>
      </div>
    </div>
  );

  if (!standalone) return content;

  return (
    <div className="min-h-screen bg-[#F7F5FF] text-[#171525] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[#E8E4F3] bg-white/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <img
              src="https://mindmanthansoftwaresolutions.com/images/mindmanthan-logo.svg"
              alt="MindManthan Software Solutions"
              className="h-7 w-auto object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
            <span className="px-2 py-0.5 rounded-full bg-[#ECE8FF] text-[#6904F2] text-[10px] font-extrabold uppercase tracking-wider">
              SDK &amp; Webhook Docs
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/" className="text-xs font-semibold text-[#6B6B78] hover:text-[#171525]">
              Landing
            </Link>
            <Link to="/growth-department" className="text-xs font-semibold text-[#6904F2] hover:underline">
              Growth Dept
            </Link>
            <Link
              to="/panel"
              className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#7057D9] to-[#2F5BFF] text-white text-xs font-bold rounded-xl shadow-sm hover:opacity-95"
            >
              <LayoutDashboard className="w-4 h-4" /> Open Panel <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8">{content}</main>
    </div>
  );
};

export default SdkDocsView;
