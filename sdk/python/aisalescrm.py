"""
AI Sales CRM OS — Official Python SDK.
Zero external dependencies (uses standard library urllib and hmac).
Compatible with Python 3.8 through 3.12+.
"""

import hmac
import hashlib
import json
import urllib.request
import urllib.error
from typing import Dict, Any, List, Optional


class AiSalesCrmException(Exception):
    """Custom exception for AI Sales CRM API errors."""
    def __init__(self, message: str, status_code: Optional[int] = None, response_body: Optional[Any] = None):
        super().__init__(message)
        self.status_code = status_code
        self.response_body = response_body


class AiSalesCrm:
    """Client for AI Sales CRM OS backend."""

    def __init__(self, base_url: str = "http://localhost:8000", api_key: Optional[str] = None, timeout: int = 30):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.timeout = timeout

    # 1. Lead Discovery & Maps Engine
    def discover_leads(self, query: str, location: str, limit: int = 10, provider: str = "local_maps") -> Dict[str, Any]:
        return self._post("/api/v1/discovery/search", {
            "query": query,
            "location": location,
            "limit": limit,
            "provider": provider,
        })

    def get_lead(self, lead_id: str) -> Dict[str, Any]:
        return self._get(f"/api/v1/leads/{lead_id}")

    # 2. Lead Ingestion
    def ingest_lead(self, lead_data: Dict[str, Any]) -> Dict[str, Any]:
        return self._post("/api/v1/webhooks/ingest", lead_data)

    # 3. AI Qualification & Enrichment
    def qualify_lead(self, lead_id: str) -> Dict[str, Any]:
        return self._post(f"/api/v1/leads/{lead_id}/qualify", {})

    def enrich_lead(self, lead_id: str) -> Dict[str, Any]:
        return self._post(f"/api/v1/leads/{lead_id}/enrich", {})

    # 4. Multi-Channel Outreach & SMTP Direct Delivery
    def send_outreach_email(self, lead_id: str, subject: str, body: Optional[str] = None) -> Dict[str, Any]:
        return self._post("/api/v1/outreach/send", {
            "lead_id": lead_id,
            "channel": "EMAIL",
            "subject": subject,
            "body": body,
        })

    def send_smtp_email(
        self,
        to_email: str,
        subject: str,
        body_html: str,
        body_text: Optional[str] = None,
        from_email: Optional[str] = None,
        contact_id: Optional[str] = None,
        company_id: Optional[str] = None,
        personalized_image_url: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Sends an email directly via SMTP with automated tracking token,
        transparent 1x1 open pixel, and dynamic personalized banner injection.
        """
        return self._post("/api/v1/email-tracking/send-smtp", {
            "to_email": to_email,
            "subject": subject,
            "body_html": body_html,
            "body_text": body_text,
            "from_email": from_email,
            "contact_id": contact_id,
            "company_id": company_id,
            "personalized_image_url": personalized_image_url,
        })

    def poll_imap_replies(self, limit: int = 50) -> Dict[str, Any]:
        """
        Polls IMAP mailbox for prospect replies, executes AI intent classification,
        stops sequence follow-ups, and dispatches webhooks.
        """
        return self._post(f"/api/v1/email-tracking/poll-replies?limit={limit}", {})

    def get_email_tracking_stats(self) -> Dict[str, Any]:
        """Retrieves aggregated outreach open rates, replies, and status."""
        return self._get("/api/v1/email-tracking/stats")

    def get_tracking_pixel_url(self, tracking_token: str) -> str:
        """Constructs full URL for 1x1 transparent open pixel."""
        return f"{self.base_url}/api/v1/email-tracking/open/{tracking_token}.png"

    def get_personalized_image_url(self, asset_id: str, tracking_token: Optional[str] = None) -> str:
        """Constructs URL for personalized tracked image."""
        url = f"{self.base_url}/api/v1/email-tracking/image/{asset_id}"
        if tracking_token:
            url += f"?token={tracking_token}"
        return url

    # 5. Webhook Management
    def create_webhook_subscription(self, name: str, target_url: str, events: Optional[List[str]] = None, custom_headers: Optional[Dict[str, str]] = None) -> Dict[str, Any]:
        return self._post("/api/v1/webhooks/subscriptions", {
            "name": name,
            "target_url": target_url,
            "events": events or ["*"],
            "custom_headers": custom_headers or {},
        })

    def list_webhook_subscriptions(self) -> List[Dict[str, Any]]:
        return self._get("/api/v1/webhooks/subscriptions")

    def delete_webhook_subscription(self, subscription_id: str) -> bool:
        self._delete(f"/api/v1/webhooks/subscriptions/{subscription_id}")
        return True

    def test_webhook_subscription(self, subscription_id: str) -> Dict[str, Any]:
        return self._post(f"/api/v1/webhooks/subscriptions/{subscription_id}/test", {})

    # 6. Cryptographic HMAC Verification
    @staticmethod
    def verify_webhook_signature(raw_payload: bytes, signature_header: str, secret_key: str) -> bool:
        if not signature_header or not secret_key:
            return False
        clean_header = signature_header.replace("sha256=", "").strip()
        expected = hmac.new(secret_key.encode("utf-8"), raw_payload, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, clean_header)

    # Internal HTTP helper (zero third-party dependencies)
    def _request(self, method: str, path: str, payload: Optional[Dict[str, Any]] = None) -> Any:
        url = f"{self.base_url}/{path.lstrip('/')}"
        data = json.dumps(payload).encode("utf-8") if payload is not None else None

        headers = {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "User-Agent": "AiSalesCrm-Python-SDK/1.0",
        }
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"

        req = urllib.request.Request(url, data=data, headers=headers, method=method)

        try:
            if "localhost" in self.base_url or "127.0.0.1" in self.base_url:
                opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
                resp_ctx = opener.open(req, timeout=self.timeout)
            else:
                resp_ctx = urllib.request.urlopen(req, timeout=self.timeout)
            with resp_ctx as resp:
                resp_text = resp.read().decode("utf-8")
                return json.loads(resp_text) if resp_text else {}
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8")
            try:
                decoded = json.loads(err_body)
            except Exception:
                decoded = {"raw": err_body}
            raise AiSalesCrmException(f"HTTP {e.code} Error: {err_body[:200]}", status_code=e.code, response_body=decoded)
        except urllib.error.URLError as e:
            raise AiSalesCrmException(f"Connection failed: {e.reason}")

    def _get(self, path: str) -> Any:
        return self._request("GET", path)

    def _post(self, path: str, payload: Optional[Dict[str, Any]] = None) -> Any:
        return self._request("POST", path, payload)

    def _delete(self, path: str) -> Any:
        return self._request("DELETE", path)
