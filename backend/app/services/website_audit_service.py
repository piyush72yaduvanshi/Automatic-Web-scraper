"""Deterministic 10-point Website Gap Auditor (inspired by AI Client Finder Crew audit.py).

Only opens public homepages and inspects HTML structure (no login, no forms, no bypass).
"""

from __future__ import annotations

import datetime
import re
import time
import urllib.error
import urllib.request
from typing import Any, Dict, List, Tuple

UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
)

# gap_code -> (weight, plain-English description)
GAPS: Dict[str, Tuple[int, str]] = {
    "no_site": (8, "No website (only a listing)"),
    "down": (7, "Website doesn't open"),
    "not_mobile": (3, "Not mobile-friendly"),
    "no_https": (2, "Not secure (no https)"),
    "no_whatsapp": (2, "No WhatsApp button"),
    "no_call": (1, "No tap-to-call button"),
    "no_form": (1, "No contact / enquiry form"),
    "no_map": (1, "No Google Maps location"),
    "no_desc": (1, "No Google search description"),
    "old_footer": (1, "Footer year looks outdated"),
    "slow": (1, "Slow to load (over 4s)"),
    "blocked": (0, "Couldn't check (site blocked the check)"),
}


class WebsiteAuditService:
    """Checks a business's public homepage for 10 conversion/SEO gaps and scores 0-10."""

    @staticmethod
    def _fetch_html(url: str, timeout: int = 8) -> Tuple[str, str, float]:
        target = url.strip()
        if not target.startswith(("http://", "https://")):
            target = "https://" + target
        req = urllib.request.Request(target, headers={"User-Agent": UA})
        start = time.time()
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                html = resp.read(1_500_000).decode("utf-8", "ignore")
                return resp.geturl(), html, time.time() - start
        except urllib.error.HTTPError:
            raise
        except (urllib.error.URLError, TimeoutError, ValueError, OSError):
            if target.startswith("https://"):
                http_url = "http://" + target[len("https://"):]
                req_http = urllib.request.Request(http_url, headers={"User-Agent": UA})
                with urllib.request.urlopen(req_http, timeout=timeout) as resp:
                    html = resp.read(1_500_000).decode("utf-8", "ignore")
                    return resp.geturl(), html, time.time() - start
            raise

    @classmethod
    def audit_html(cls, html: str, final_url: str, load_secs: float = 0.5) -> Dict[str, Any]:
        """Deterministic HTML inspection (also directly unit-testable offline)."""
        h = (html or "").lower()
        current_year = datetime.date.today().year
        years = [int(y) for y in re.findall(r"(?:©|&copy;|copyright)[^<]{0,40}?((?:19|20)\d\d)", h)]
        footer_year = max(years) if years else None

        has = lambda *keys: any(k in h for k in keys)
        viewport_rx = r'<meta[^>]+name=["\']viewport["\']'
        desc_a = r'<meta[^>]+name=["\']description["\'][^>]+content=["\'][^"\']{10,}'
        desc_b = r'<meta[^>]+content=["\'][^"\']{10,}["\'][^>]+name=["\']description["\']'

        checks = {
            "loads": "yes",
            "https": final_url.startswith("https://"),
            "mobile_friendly": bool(re.search(viewport_rx, h)),
            "whatsapp": has("wa.me/", "api.whatsapp.com", "whatsapp://", "web.whatsapp.com"),
            "click_to_call": has('href="tel:', "href='tel:"),
            "contact_form": has("<form", "docs.google.com/forms", "typeform.com"),
            "maps": has("google.com/maps", "maps.google", "goo.gl/maps", "maps.app.goo.gl"),
            "meta_description": bool(re.search(desc_a, h) or re.search(desc_b, h)),
            "footer_year": footer_year,
            "load_seconds": round(load_secs, 1),
        }

        gaps: List[str] = []
        if not checks["mobile_friendly"]:
            gaps.append("not_mobile")
        if not checks["https"]:
            gaps.append("no_https")
        if not checks["whatsapp"]:
            gaps.append("no_whatsapp")
        if not checks["click_to_call"]:
            gaps.append("no_call")
        if not checks["contact_form"]:
            gaps.append("no_form")
        if not checks["maps"]:
            gaps.append("no_map")
        if not checks["meta_description"]:
            gaps.append("no_desc")
        if footer_year and footer_year < current_year:
            gaps.append("old_footer")
        if load_secs > 4.0:
            gaps.append("slow")

        return cls._format_result(final_url, True, checks, gaps)

    @classmethod
    def _format_result(
        cls,
        website: str,
        has_website: bool,
        checks: Dict[str, Any],
        gaps: List[str],
    ) -> Dict[str, Any]:
        gaps_sorted = sorted(gaps, key=lambda g: -GAPS[g][0])
        gap_labels = [GAPS[g][1] for g in gaps_sorted]
        if checks.get("footer_year") and "old_footer" in gaps_sorted:
            gap_labels = [
                lbl.replace("Footer year looks outdated", f"Footer still shows {checks['footer_year']}")
                for lbl in gap_labels
            ]
        score = min(10, sum(GAPS[g][0] for g in gaps_sorted))
        return {
            "website": website,
            "has_website": has_website,
            "checks": checks,
            "gap_codes": gaps_sorted,
            "gaps": gap_labels or ["No major gaps found"],
            "biggest_gap": gap_labels[0] if gap_labels else "No major gaps found",
            "gap_score": score,
        }

    @classmethod
    def audit_website(cls, website: Optional[str]) -> Dict[str, Any]:
        """Audit a live public website URL or score no-website/down sites."""
        site = (website or "").strip()
        if not site:
            return cls._format_result("", False, {"loads": "no"}, ["no_site"])
        try:
            final_url, html, secs = cls._fetch_html(site)
            return cls.audit_html(html, final_url, secs)
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 429, 503):
                return cls._format_result(site, True, {"loads": "blocked"}, ["blocked"])
            return cls._format_result(site, True, {"loads": "no"}, ["down"])
        except Exception:
            return cls._format_result(site, True, {"loads": "no"}, ["down"])
