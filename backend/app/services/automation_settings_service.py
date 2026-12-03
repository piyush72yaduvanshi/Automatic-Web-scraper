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
