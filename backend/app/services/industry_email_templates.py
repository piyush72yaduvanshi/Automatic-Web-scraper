"""Industry-Specific High-Conversion Email Template Engine.

Automatically tailors outreach subjects, opening hooks, pain points, and benefits
to the prospect's exact business category (Dental, Healthcare, Real Estate, Salon,
Restaurant, IT/Agency, Education, etc.) for maximum impression and reply rates.
"""

from typing import Dict, Any, Tuple


class IndustryEmailTemplates:
    """Generates tailored B2B email copy based on business category and city."""

    VERTICALS = [
        {
            "keywords": ["dental", "dentist", "orthodont", "clinic", "hospital", "medical", "doctor", "health", "physio", "derma"],
            "subject": "Reducing missed patient bookings at {company_name}",
            "hook": "I came across {company_name} in {city} and noticed your strong reputation with patients.",
            "value_intro": "We help clinics and healthcare practices turn more inbound inquiries into confirmed appointments without adding front-desk workload:",
            "bullets": [
                "Instant WhatsApp & Email replies to new patient inquiries within 30 seconds",
                "Automated appointment reminders & follow-ups to cut no-shows by up to 40%",
                "Automatic post-visit review requests to grow your Google Maps rating",
            ],
            "cta": "Would you be open to a quick 10-minute chat this week to see how this could work for {company_name}?",
        },
        {
            "keywords": ["real estate", "property", "realtor", "builder", "housing", "developer", "estate", "broker"],
            "subject": "Faster buyer follow-ups for {company_name}",
            "hook": "I came across {company_name} in {city} and wanted to share a quick idea on property lead conversion.",
            "value_intro": "In real estate, buyers usually go with the first team that responds. We help brokerages and developers automate:",
            "bullets": [
                "Instant WhatsApp & Email response to portal/website property inquiries",
                "Automated site-visit scheduling & reminder follow-ups",
                "Smart lead qualification so your agents focus only on serious buyers",
            ],
            "cta": "Open to a brief 10-minute walkthrough this week for {company_name}?",
        },
        {
            "keywords": ["salon", "spa", "beauty", "hair", "skin", "gym", "fitness", "yoga", "wellness", "studio"],
            "subject": "More repeat bookings for {company_name}",
            "hook": "I noticed {company_name} in {city} and loved the vibe of your brand.",
            "value_intro": "We help salons, studios, and wellness brands keep their calendar full without manual chasing:",
            "bullets": [
                "Instant booking replies on WhatsApp, Instagram & Email",
                "Automated reminders for repeat visits, packages, and membership renewals",
                "Win-back campaigns for clients who haven't visited in 60+ days",
            ],
            "cta": "Would you like to see a quick 2-minute demo tailored for {company_name}?",
        },
        {
            "keywords": ["restaurant", "cafe", "hotel", "resort", "catering", "bakery", "food", "hospitality"],
            "subject": "Growing repeat guests & events for {company_name}",
            "hook": "I came across {company_name} in {city} and was impressed by your guest reviews.",
            "value_intro": "We help hospitality brands turn one-time visitors and event inquiries into loyal repeat customers:",
            "bullets": [
                "Instant automated replies to party, catering, and table inquiries",
                "Automated feedback & Google review collection after every visit",
                "Targeted WhatsApp/Email offers for weekends and special occasions",
            ],
            "cta": "Open to a quick 10-minute chat this week?",
        },
        {
            "keywords": ["software", "it ", "tech", "agency", "marketing", "digital", "consulting", "saas", "web", "design"],
            "subject": "Scaling qualified pipeline for {company_name}",
            "hook": "I noticed {company_name} in {city} and have been following the work your team is doing.",
            "value_intro": "We help agencies and B2B tech teams build predictable outbound & inbound pipelines on autopilot:",
            "bullets": [
                "AI-powered prospect discovery & verified decision-maker enrichment",
                "Hyper-personalized multi-touch Email & WhatsApp sequences",
                "Unified CRM tracking with automatic reply detection",
            ],
            "cta": "Worth a quick 10-minute chat to compare notes?",
        },
        {
            "keywords": ["school", "academy", "coaching", "institute", "education", "training", "college", "classes"],
            "subject": "Increasing student admissions at {company_name}",
            "hook": "I came across {company_name} in {city} and noticed your strong academic programs.",
            "value_intro": "We help coaching institutes and academies convert more student inquiries into enrollments:",
            "bullets": [
                "Instant automated responses to admission & demo-class inquiries",
                "Scheduled counseling reminders via WhatsApp & Email",
                "Organized CRM pipeline to track every parent/student follow-up",
            ],
            "cta": "Would you be open to a quick 10-minute call this week?",
        },
    ]

    DEFAULT_VERTICAL = {
        "subject": "Quick growth idea for {company_name}",
        "hook": "I came across {company_name} in {city} and was impressed by your local presence.",
        "value_intro": "We help growing businesses eliminate manual follow-up delays and convert more inquiries into paying customers:",
        "bullets": [
            "Instant automated responses to new leads via Email & WhatsApp",
            "Smart multi-step follow-ups so no warm inquiry ever slips through",
            "Real-time CRM tracking and reply notifications",
        ],
        "cta": "Would you be open to a quick 10-minute chat this week to see if this fits {company_name}?",
    }

    @classmethod
    def match_vertical(cls, category: str = "") -> Dict[str, Any]:
        cat_lower = (category or "").lower()
        for v in cls.VERTICALS:
            if any(kw in cat_lower for kw in v["keywords"]):
                return v
        return cls.DEFAULT_VERTICAL

    @classmethod
    def generate_for_business(
        cls,
        business_name: str,
        category: str = "",
        city: str = "",
        recipient_name: str = "",
    ) -> Tuple[str, str]:
        """Return (subject, body_text) tailored to the lead's specific business vertical."""
        company = (business_name or "your team").strip()
        loc = (city or "your area").strip()
        greeting_name = (recipient_name or f"{company} Team").strip()

        v = cls.match_vertical(category)
        subject = v["subject"].format(company_name=company, city=loc)
        hook = v["hook"].format(company_name=company, city=loc)
        value_intro = v["value_intro"].format(company_name=company, city=loc)
        bullets_str = "\n".join(f"- {b}" for b in v["bullets"])
        cta = v["cta"].format(company_name=company, city=loc)

        body = f"Hi {greeting_name},\n\n{hook}\n\n{value_intro}\n{bullets_str}\n\n{cta}"
        return subject, body
