# Complete Step-by-Step Webhook & SDK Setup Guide

This guide walks you through setting up, running, and testing **Official SDKs (Python, JavaScript/TypeScript, PHP)** and **HMAC-SHA256 Signed Webhooks** with **AI Sales & CRM OS**.

---

## Step 1: Start the Platform & Verify Services

Launch all infrastructure containers (PostgreSQL, Redis, Maps Scraper, MinIO, Mailpit), FastAPI backend, Celery worker/beat, and Vite frontend with **one command**:

- **Git Bash / WSL / Linux / macOS:**
  ```bash
  ./start.sh
  ```
- **Windows PowerShell:**
  ```powershell
  .\start.ps1
  ```

Verify these URLs are live:
- **Landing Page:** `http://127.0.0.1:5173/`
- **Dashboard Panel:** `http://127.0.0.1:5173/panel`
- **Interactive Docs:** `http://127.0.0.1:5173/docs`
- **Backend Swagger API:** `http://127.0.0.1:8000/docs`
- **Mailpit Test Inbox:** `http://127.0.0.1:8025`

Configure your API keys (Gemini 4, OpenRouter, SerpAPI, SMTP/IMAP, WhatsApp, Social) directly in **`http://127.0.0.1:5173/settings`** (no `.env` edits needed).

---

## Step 2: Run the Official Python SDK (5-Minute Quickstart)

The Python SDK (`sdk/python/aisalescrm.py`) has **zero third-party dependencies** (uses Python stdlib `urllib` and `hmac`).

### 2.1 Run the Included Demo Script
```bash
python examples/sdk_example.py
```
This script automatically executes:
1. Connects to `http://localhost:8000`
2. Ingests a sample lead (`Apex Digital Labs`) via `/api/v1/webhooks/ingest`
3. Triggers AI Qualification (`/api/v1/leads/{id}/qualify`)
4. Sends a tracked SMTP email with a 1x1 open pixel (`/api/v1/email-tracking/send-smtp`)
5. Fetches live open & reply stats (`/api/v1/email-tracking/stats`)

### 2.2 Use the Python SDK in Your Own Code
```python
import sys
sys.path.insert(0, "sdk/python")
from aisalescrm import AiSalesCrm

crm = AiSalesCrm(base_url="http://localhost:8000")

# 1. Ingest a Lead
res = crm.ingest_lead({
    "business_name": "Royal Wheels India",
    "category": "Car Rental",
    "email": "info@royalwheels.in",
    "phone": "+91 98765 43210",
    "city": "Lucknow",
    "country": "India",
})
lead_id = res["lead_id"]

# 2. AI Qualify
qual = crm.qualify_lead(lead_id)
print("Score:", qual.get("qualification_score"))

# 3. Send Tracked Email
smtp = crm.send_smtp_email(
    to_email="info@royalwheels.in",
    subject="Automation Proposal",
    body_html="<p>Hi Team, let's connect!</p>",
)
print("Pixel URL:", smtp["tracking_pixel_url"])
```

---

## Step 3: JavaScript / TypeScript & PHP SDKs

### JavaScript / Node.js (`sdk/javascript/index.js`)
```js
import { AiSalesCrm } from "./sdk/javascript/index.js";

const crm = new AiSalesCrm({ baseUrl: "http://localhost:8000" });

const lead = await crm.ingestLead({
  business_name: "Royal Wheels India",
  email: "info@royalwheels.in",
  phone: "+91 98111 22233",
  city: "Lucknow",
});
```

### PHP / WordPress / Laravel (`sdk/php/src/AiSalesCrm.php`)
```php
<?php
require_once "sdk/php/src/AiSalesCrm.php";

$crm = new AiSalesCrm("http://localhost:8000");
$res = $crm->ingestLead([
    "business_name" => "Royal Wheels India",
    "email" => "info@royalwheels.in",
    "phone" => "+91 98111 22233",
    "city" => "Lucknow",
]);
```

---

## Step 4: Set Up & Test Outbound Webhooks

Outbound webhooks notify your external app in real time whenever events occur (`lead.discovered`, `email.opened`, `email.replied`, `EMAIL_SENT`).

### 4.1 Start the Included Webhook Receiver
```bash
python examples/webhook_example.py --port 9876
```
(For PHP, use `sdk/php/examples/webhook_receiver.php`.)

### 4.2 Register Your Webhook Subscription
Open **`http://127.0.0.1:5173/webhooks`** (or use Python/cURL):
- **Target URL:** `http://127.0.0.1:9876/webhook`
- **Events:** `lead.discovered,email.opened,email.replied`
- Click **Add Webhook**, then click **Test Ping**.

### 4.3 Verify HMAC-SHA256 Signatures
Every webhook request includes:
- `X-CRM-Signature`: `sha256=<hex_digest>`
- `X-CRM-Event`: e.g. `lead.discovered`
- `X-CRM-Delivery-Id`: unique UUID

Always verify the signature against the **raw request body bytes** using constant-time comparison:
```python
import hmac, hashlib

def verify_signature(raw_body: bytes, sig_header: str, secret: str) -> bool:
    clean = sig_header.replace("sha256=", "").strip()
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, clean)
```

---

## Step 5: Push Leads via Inbound Webhook (`POST /api/v1/webhooks/ingest`)

```bash
curl -X POST http://127.0.0.1:8000/api/v1/webhooks/ingest \
  -H "Content-Type: application/json" \
  -d '{
    "business_name": "Metro Travels",
    "email": "contact@metrotravels.in",
    "phone": "+91 98111 00099",
    "city": "Delhi",
    "country": "India",
    "source_provider": "website_contact_form"
  }'
```

---

## Step 6: Troubleshooting
- **Signature mismatch (`401`):** Ensure you hash the **exact raw bytes** of the HTTP body before JSON parsing, and strip the `sha256=` prefix if needed.
- **Emails not arriving in live inbox:** During local development, all SMTP emails go to Mailpit (`http://127.0.0.1:8025`). Configure real SMTP/IMAP credentials in **`http://127.0.0.1:5173/settings`** when ready for production.
- **Port 8000 blocked by system proxy:** The Python SDK automatically bypasses proxies for `localhost` / `127.0.0.1`.
