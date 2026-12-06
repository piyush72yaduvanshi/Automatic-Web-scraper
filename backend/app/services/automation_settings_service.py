"""Central configuration service for automation rules and toggles."""

import json
from typing import Any
from sqlalchemy.orm import Session
from app.models.automation import AutomationSettings


class AutomationSettingsService:
    """Manages automation configuration with type-safe getters."""
    
    @classmethod
    def get_setting(cls, key: str, db: Session, default: Any = None) -> Any:
        """Get automation setting value with type conversion."""
        setting = db.query(AutomationSettings).filter(AutomationSettings.setting_key == key).first()
        if not setting:
            return default
        
        if setting.data_type == 'boolean':
            return setting.setting_value.lower() == 'true'
        elif setting.data_type == 'integer':
            return int(setting.setting_value)
        elif setting.data_type == 'json':
            return json.loads(setting.setting_value)
        return setting.setting_value
    
    @classmethod
    def is_auto_enroll_enabled(cls, db: Session) -> bool:
        """Check if auto-enrollment to outreach is enabled."""
        return cls.get_setting('auto_enroll_to_outreach', db, True)
    
    @classmethod
    def is_auto_approve_enabled(cls, db: Session) -> bool:
        """Check if auto-approval of emails is enabled."""
        return cls.get_setting('auto_approve_emails', db, True)
    
    @classmethod
    def is_auto_crm_enabled(cls, db: Session) -> bool:
        """Check if auto-conversion to CRM is enabled."""
        return cls.get_setting('auto_convert_to_crm', db, True)
    
    @classmethod
    def get_min_score_for_outreach(cls, db: Session) -> int:
        """Get minimum qualification score for auto-enrollment."""
        return cls.get_setting('min_score_for_outreach', db, 70)
    
    @classmethod
    def get_min_score_for_crm(cls, db: Session) -> int:
        """Get minimum qualification score for CRM conversion."""
        return cls.get_setting('min_score_for_crm', db, 60)
    
    @classmethod
    def is_email_enrichment_enabled(cls, db: Session) -> bool:
        """Check if email enrichment is enabled."""
        return cls.get_setting('email_enrichment_enabled', db, True)
    
    @classmethod
    def get_batch_size(cls, db: Session) -> int:
        """Get bulk processing batch size."""
        return cls.get_setting('bulk_processing_batch_size', db, 50)

    @classmethod
    def get_sender_profile(cls, db: Session) -> dict:
        """Get configurable sender contact details (WhatsApp, Phone, Email, Brand, Format) for outreach."""
        return {
            "sender_name": cls.get_setting("sender_name", db, "Piyush Yadav"),
            "sender_role": cls.get_setting("sender_role", db, "Business Development Manager"),
            "sender_company": cls.get_setting("sender_company", db, "MINDMANTHAN SOFTWARE SOLUTIONS"),
            "sender_tagline": cls.get_setting("sender_tagline", db, "Believe Achieve Become"),
            "sender_email": cls.get_setting("sender_email", db, "outreach@mindmanthan.com"),
            "sender_phone": cls.get_setting("sender_phone", db, "+91 98765 43210"),
            "sender_whatsapp": cls.get_setting("sender_whatsapp", db, "+91 98765 43210"),
            "sender_website": cls.get_setting("sender_website", db, "https://mindmanthan.com"),
            "email_delivery_mode": cls.get_setting("email_delivery_mode", db, "multipart"),
        }

    @classmethod
    def update_sender_profile(cls, data: dict, db: Session) -> dict:
        """Upsert sender contact profile keys into AutomationSettings."""
        from datetime import datetime

        allowed_keys = {
            "sender_name": "Sender display name in outreach email signature",
            "sender_role": "Sender title/role in outreach email signature",
            "sender_company": "Sender company/agency name",
            "sender_tagline": "Company tagline shown in email signature",
            "sender_email": "Reply-to / contact email shown in signature",
            "sender_phone": "Direct phone number shown in outreach emails",
            "sender_whatsapp": "WhatsApp number for 1-click wa.me button in emails",
            "sender_website": "Company website URL",
            "email_delivery_mode": "Email format mode: multipart (HTML + Plain Text), plain_text, or html",
        }
        for key, desc in allowed_keys.items():
            if key in data and data[key] is not None:
                val = str(data[key]).strip()
                existing = db.query(AutomationSettings).filter(AutomationSettings.setting_key == key).first()
                if existing:
                    existing.setting_value = val
                    existing.updated_at = datetime.utcnow()
                else:
                    db.add(
                        AutomationSettings(
                            setting_key=key,
                            setting_value=val,
                            data_type="string",
                            description=desc,
                        )
                    )
        db.commit()
        return cls.get_sender_profile(db)

    API_KEY_DEFINITIONS = [
        # AI Providers
        {"key": "GEMINI_API_KEY", "category": "AI Providers", "label": "Google Gemini API Key", "secret": True, "type": "string", "placeholder": "AIzaSy..."},
        {"key": "GEMINI_MODEL", "category": "AI Providers", "label": "Gemini Text Model (gemini-4-hydrogen / gemini-4-neon / gemini-4-carbon / gemini-3.8-flash)", "secret": False, "type": "string", "placeholder": "gemini-4-hydrogen"},
        {"key": "GEMINI_IMAGE_MODEL", "category": "AI Providers", "label": "Gemini Image Model (Nano Banana)", "secret": False, "type": "string", "placeholder": "gemini-2.5-flash-image"},
        {"key": "GEMINI_TTS_MODEL", "category": "AI Providers", "label": "Gemini Audio/TTS Model (gemini-3-1-flash-tts / gemini-2.5-flash-preview-tts)", "secret": False, "type": "string", "placeholder": "gemini-3-1-flash-tts"},
        {"key": "GEMINI_VIDEO_MODEL", "category": "AI Providers", "label": "Gemini Video Model", "secret": False, "type": "string", "placeholder": "veo-2.0-generate-001"},
        {"key": "OPENROUTER_API_KEY", "category": "AI Providers", "label": "OpenRouter API Key", "secret": True, "type": "string", "placeholder": "sk-or-v1-..."},
        {"key": "OPENROUTER_MODEL", "category": "AI Providers", "label": "OpenRouter Model", "secret": False, "type": "string", "placeholder": "google/gemini-4-hydrogen"},
        {"key": "DEFAULT_AI_PROVIDER", "category": "AI Providers", "label": "Default AI Provider (gemini / openrouter)", "secret": False, "type": "string", "placeholder": "gemini"},

        # Discovery & Scraping
        {"key": "SERPAPI_API_KEY", "category": "Discovery & Maps", "label": "SerpAPI Key", "secret": True, "type": "string", "placeholder": "SerpAPI key..."},
        {"key": "APIFY_API_TOKEN", "category": "Discovery & Maps", "label": "Apify API Token", "secret": True, "type": "string", "placeholder": "apify_api_..."},
        {"key": "GOOGLE_PLACES_API_KEY", "category": "Discovery & Maps", "label": "Google Places API Key", "secret": True, "type": "string", "placeholder": "AIzaSy..."},
        {"key": "FIRECRAWL_API_KEY", "category": "Discovery & Maps", "label": "Firecrawl API Key", "secret": True, "type": "string", "placeholder": "fc-..."},
        {"key": "LOCAL_MAPS_SCRAPER_URL", "category": "Discovery & Maps", "label": "Local Maps Scraper URL", "secret": False, "type": "string", "placeholder": "http://localhost:8080"},
        {"key": "DEFAULT_DISCOVERY_PROVIDER", "category": "Discovery & Maps", "label": "Default Discovery Provider", "secret": False, "type": "string", "placeholder": "local_maps"},

        # Email SMTP & IMAP
        {"key": "SMTP_HOST", "category": "Email (SMTP & IMAP)", "label": "SMTP Host", "secret": False, "type": "string", "placeholder": "smtp.gmail.com"},
        {"key": "SMTP_PORT", "category": "Email (SMTP & IMAP)", "label": "SMTP Port", "secret": False, "type": "int", "placeholder": "587"},
        {"key": "SMTP_USER", "category": "Email (SMTP & IMAP)", "label": "SMTP Username / Email", "secret": False, "type": "string", "placeholder": "you@domain.com"},
        {"key": "SMTP_PASSWORD", "category": "Email (SMTP & IMAP)", "label": "SMTP Password / App Password", "secret": True, "type": "string", "placeholder": "App password..."},
        {"key": "SMTP_FROM_EMAIL", "category": "Email (SMTP & IMAP)", "label": "SMTP From Email", "secret": False, "type": "string", "placeholder": "outreach@domain.com"},
        {"key": "SMTP_USE_TLS", "category": "Email (SMTP & IMAP)", "label": "SMTP Use TLS (true/false)", "secret": False, "type": "bool", "placeholder": "true"},
        {"key": "IMAP_HOST", "category": "Email (SMTP & IMAP)", "label": "IMAP Host (Reply Tracking)", "secret": False, "type": "string", "placeholder": "imap.gmail.com"},
        {"key": "IMAP_PORT", "category": "Email (SMTP & IMAP)", "label": "IMAP Port", "secret": False, "type": "int", "placeholder": "993"},
        {"key": "IMAP_USER", "category": "Email (SMTP & IMAP)", "label": "IMAP Username", "secret": False, "type": "string", "placeholder": "you@domain.com"},
        {"key": "IMAP_PASSWORD", "category": "Email (SMTP & IMAP)", "label": "IMAP Password / App Password", "secret": True, "type": "string", "placeholder": "App password..."},
        {"key": "TRACKING_BASE_URL", "category": "Email (SMTP & IMAP)", "label": "Email Tracking Pixel Base URL", "secret": False, "type": "string", "placeholder": "http://localhost:8000"},

        # WhatsApp & Gmail
        {"key": "WHATSAPP_ACCESS_TOKEN", "category": "WhatsApp & Gmail", "label": "Meta WhatsApp Access Token", "secret": True, "type": "string", "placeholder": "EAAG..."},
        {"key": "WHATSAPP_PHONE_NUMBER_ID", "category": "WhatsApp & Gmail", "label": "WhatsApp Phone Number ID", "secret": False, "type": "string", "placeholder": "1092837465..."},
        {"key": "WHATSAPP_BUSINESS_ACCOUNT_ID", "category": "WhatsApp & Gmail", "label": "WhatsApp Business Account ID", "secret": False, "type": "string", "placeholder": "203948576..."},
        {"key": "GMAIL_CLIENT_ID", "category": "WhatsApp & Gmail", "label": "Gmail OAuth Client ID", "secret": False, "type": "string", "placeholder": "...apps.googleusercontent.com"},
        {"key": "GMAIL_CLIENT_SECRET", "category": "WhatsApp & Gmail", "label": "Gmail OAuth Client Secret", "secret": True, "type": "string", "placeholder": "GOCSPX-..."},
        {"key": "GMAIL_SENDER_EMAIL", "category": "WhatsApp & Gmail", "label": "Gmail Sender Email", "secret": False, "type": "string", "placeholder": "you@gmail.com"},

        # Social Media APIs
        {"key": "INSTAGRAM_ACCESS_TOKEN", "category": "Social Media APIs", "label": "Instagram Access Token", "secret": True, "type": "string", "placeholder": "IGQVJ..."},
        {"key": "INSTAGRAM_BUSINESS_ACCOUNT_ID", "category": "Social Media APIs", "label": "Instagram Business Account ID", "secret": False, "type": "string", "placeholder": "178414..."},
        {"key": "FACEBOOK_PAGE_ACCESS_TOKEN", "category": "Social Media APIs", "label": "Facebook Page Access Token", "secret": True, "type": "string", "placeholder": "EAAB..."},
        {"key": "FACEBOOK_PAGE_ID", "category": "Social Media APIs", "label": "Facebook Page ID", "secret": False, "type": "string", "placeholder": "1029384..."},
        {"key": "LINKEDIN_ACCESS_TOKEN", "category": "Social Media APIs", "label": "LinkedIn Access Token", "secret": True, "type": "string", "placeholder": "AQV..."},
        {"key": "TWITTER_BEARER_TOKEN", "category": "Social Media APIs", "label": "X / Twitter Bearer Token", "secret": True, "type": "string", "placeholder": "AAAA..."},
    ]

    @staticmethod
    def _mask_secret(val: str) -> str:
        if not val:
            return ""
        if len(val) <= 8:
            return "••••" + val[-2:]
        return val[:4] + "••••" + val[-4:]

    @staticmethod
    def _coerce_value(val: str, vtype: str) -> Any:
        if vtype == "int":
            return int(val)
        if vtype == "bool":
            return str(val).strip().lower() in ("true", "1", "yes")
        return val

    @classmethod
    def load_api_keys_into_runtime(cls, db: Session) -> int:
        """Apply all DB-stored api_cfg_* keys onto app.core.config.settings at runtime."""
        from app.core.config import settings
        applied = 0
        def_map = {d["key"]: d for d in cls.API_KEY_DEFINITIONS}
        rows = db.query(AutomationSettings).filter(
            AutomationSettings.setting_key.like("api_cfg_%")
        ).all()
        for row in rows:
            raw_key = row.setting_key.replace("api_cfg_", "", 1)
            meta = def_map.get(raw_key)
            if not meta:
                continue
            val = (row.setting_value or "").strip()
            if val:
                try:
                    setattr(settings, raw_key, cls._coerce_value(val, meta["type"]))
                    applied += 1
                except Exception:
                    pass
            else:
                setattr(settings, raw_key, None)
        return applied

    @classmethod
    def get_api_keys_status(cls, db: Session) -> list:
        """Return all configurable API keys with masked secrets & live configured flags."""
        from app.core.config import settings
        db_rows = {
            r.setting_key.replace("api_cfg_", "", 1): r.setting_value
            for r in db.query(AutomationSettings).filter(
                AutomationSettings.setting_key.like("api_cfg_%")
            ).all()
        }
        items = []
        for meta in cls.API_KEY_DEFINITIONS:
            k = meta["key"]
            raw_val = db_rows.get(k)
            if raw_val is None:
                env_val = getattr(settings, k, None)
                raw_val = "" if env_val is None else str(env_val)
                source = "env" if raw_val else "unset"
            else:
                source = "settings_db" if raw_val else "unset"

            is_conf = bool(raw_val and str(raw_val).strip())
            display_val = cls._mask_secret(str(raw_val)) if (meta["secret"] and is_conf) else str(raw_val or "")
            items.append({
                "key": k,
                "category": meta["category"],
                "label": meta["label"],
                "secret": meta["secret"],
                "type": meta["type"],
                "placeholder": meta["placeholder"],
                "is_configured": is_conf,
                "source": source,
                "value": display_val,
            })
        return items

    @classmethod
    def update_api_keys(cls, updates: dict, db: Session) -> list:
        """Save API keys into AutomationSettings and immediately apply them to runtime settings."""
        from datetime import datetime
        from app.core.config import settings

        def_map = {d["key"]: d for d in cls.API_KEY_DEFINITIONS}
        for key, raw_val in (updates or {}).items():
            if key not in def_map or raw_val is None:
                continue
            val = str(raw_val).strip()
            meta = def_map[key]
            # Ignore unchanged masked values
            if meta["secret"] and "••••" in val:
                continue

            db_key = f"api_cfg_{key}"
            existing = db.query(AutomationSettings).filter(AutomationSettings.setting_key == db_key).first()
            if existing:
                existing.setting_value = val
                existing.updated_at = datetime.utcnow()
            else:
                db.add(
                    AutomationSettings(
                        setting_key=db_key,
                        setting_value=val,
                        data_type="string",
                        description=f"UI-configured {meta['label']}",
                    )
                )
            if val:
                try:
                    setattr(settings, key, cls._coerce_value(val, meta["type"]))
                except Exception:
                    pass
            else:
                setattr(settings, key, None)

        db.commit()
        return cls.get_api_keys_status(db)

    @classmethod
    def clear_api_key(cls, key: str, db: Session) -> list:
        """Remove a DB-stored API key override."""
        from app.core.config import settings
        db_key = f"api_cfg_{key}"
        existing = db.query(AutomationSettings).filter(AutomationSettings.setting_key == db_key).first()
        if existing:
            db.delete(existing)
            db.commit()
        if hasattr(settings, key):
            setattr(settings, key, None)
        return cls.get_api_keys_status(db)
