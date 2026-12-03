"""Industry-Specific High-Conversion Email Template Engine for MINDMANTHAN SOFTWARE SOLUTIONS.

Tailors outreach copy to each client's exact business category and operational needs
(custom software, web/mobile apps, ERP/CRM, business process automation) using
executive B2B structure with a 15-minute discovery call CTA.
"""

from typing import Dict, Any, Tuple
import hashlib


class IndustryEmailTemplates:
    """Generates need-aware B2B email copy tailored to the prospect's industry."""

    VERTICALS = [
        {
            "keywords": ["car rental", "cab", "taxi", "fleet", "transport", "logistics", "travel", "tours"],
            "subject": "Custom Booking & Fleet Automation for {company_name}",
            "need_pitch": (
                "For growing mobility and rental brands like {company_name} in {city}, "
                "we build custom booking web/mobile portals, automated dispatch & fleet management systems, "
                "and CRM solutions that eliminate manual coordination and boost repeat bookings."
            ),
        },
        {
            "keywords": ["dental", "dentist", "orthodont", "clinic", "hospital", "medical", "doctor", "health", "physio", "derma", "diagnostic", "lab"],
            "subject": "Patient CRM & Appointment Automation for {company_name}",
            "need_pitch": (
                "For healthcare practices like {company_name} in {city}, we develop custom clinic management "
                "software, patient CRM portals, and automated WhatsApp/Email appointment workflows that reduce "
                "no-shows and simplify front-desk operations."
            ),
        },
        {
            "keywords": ["real estate", "property", "realtor", "builder", "housing", "developer", "estate", "broker"],
            "subject": "Custom CRM & Lead Automation for {company_name}",
            "need_pitch": (
                "For real estate teams like {company_name} in {city}, we build custom property portals, "
                "real estate CRM/ERP systems, and automated buyer inquiry & site-visit follow-up workflows "
                "so no warm lead ever slips through the cracks."
            ),
        },
        {
            "keywords": ["manufactur", "textile", "industrial", "factory", "exporter", "wholesale", "pharma", "chemical", "packaging", "hardware"],
            "subject": "Custom ERP & Operations Automation for {company_name}",
            "need_pitch": (
                "For manufacturing and wholesale businesses like {company_name} in {city}, we build tailored "
                "ERP/CRM systems, inventory & order-tracking web applications, and workflow automation that "
                "reduce manual paperwork and give real-time operational visibility."
            ),
        },
        {
            "keywords": ["salon", "spa", "beauty", "hair", "skin", "gym", "fitness", "yoga", "wellness", "studio"],
            "subject": "Web App & Booking Automation for {company_name}",
            "need_pitch": (
                "For wellness and lifestyle brands like {company_name} in {city}, we build custom booking "
                "apps, membership CRM systems, and automated client retention workflows to keep your "
                "calendar full without manual chasing."
            ),
        },
        {
            "keywords": ["restaurant", "cafe", "hotel", "resort", "catering", "bakery", "food", "hospitality"],
            "subject": "Digital Ordering & Guest Automation for {company_name}",
            "need_pitch": (
                "For hospitality brands like {company_name} in {city}, we develop custom web/mobile ordering "
                "platforms, reservation CRM systems, and automated guest engagement workflows that drive "
                "direct bookings and repeat visits."
            ),
        },
        {
            "keywords": ["school", "academy", "coaching", "institute", "education", "training", "college", "classes"],
            "subject": "Admission CRM & Portal Solutions for {company_name}",
            "need_pitch": (
                "For educational institutes like {company_name} in {city}, we build custom student portals, "
                "admission CRM/ERP systems, and automated inquiry & counseling follow-up workflows to "
                "increase enrollments effortlessly."
            ),
        },
        {
            "keywords": ["software", "it ", "tech", "agency", "marketing", "digital", "consulting", "saas", "web", "design"],
            "subject": "Dedicated Engineering & Automation Partner for {company_name}",
            "need_pitch": (
                "We partner with technology and service firms like {company_name} in {city} to deliver "
                "custom web & mobile applications, scalable ERP/CRM platforms, and AI-driven business "
                "process automation tailored to your client and internal roadmaps."
            ),
        },
    ]

    DEFAULT_VERTICAL = {
        "subject": "Custom Software & Automation Solutions for {company_name}",
        "need_pitch": (
            "We help businesses like {company_name} in {city} streamline operations, reduce manual work, "
            "and accelerate growth through custom software development, web & mobile applications, "
            "ERP/CRM solutions, and business process automation."
        ),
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
        sender_name: str = "Piyush Yadav",
        sender_role: str = "Business Development Manager",
        sender_company: str = "MINDMANTHAN SOFTWARE SOLUTIONS",
    ) -> Tuple[str, str]:
        """Return (subject, body_text) in MINDMANTHAN SOFTWARE SOLUTIONS executive format."""
        company = (business_name or "your organization").strip()
        loc = (city or "your region").strip()
        greeting_name = (recipient_name or f"{company} Team").strip()

        v = cls.match_vertical(category)
        subject = v["subject"].format(company_name=company, city=loc)
        need_pitch = v["need_pitch"].format(company_name=company, city=loc)

        # Rotate smoothly across 3 executive variations based on company name hash
        variant_idx = int(hashlib.md5(company.encode("utf-8")).hexdigest(), 16) % 3

        if variant_idx == 0:
            body = (
                f"Hi {greeting_name},\n\n"
                f"I hope you're doing well.\n\n"
                f"I'm {sender_name}, {sender_role} at {sender_company}.\n\n"
                f"{need_pitch}\n\n"
                f"I came across {company} and wanted to explore whether there might be an opportunity "
                f"for us to support your business with technology solutions tailored to your requirements.\n\n"
                f"Would you be available for a brief 15-minute call this week to discuss your current "
                f"business needs and explore how we could add value?\n\n"
                f"Looking forward to connecting with you."
            )
        elif variant_idx == 1:
            body = (
                f"Hi {greeting_name},\n\n"
                f"I hope this email finds you well.\n\n"
                f"I'm reaching out from {sender_company}, where we partner with businesses to build "
                f"technology solutions that improve efficiency, simplify operations, and support long-term growth.\n\n"
                f"{need_pitch}\n\n"
                f"I would love to learn more about {company}'s current priorities and explore whether "
                f"our expertise could be valuable to your team.\n\n"
                f"Would you be open to a short 15-minute introductory call this week?\n\n"
                f"Looking forward to the possibility of working together."
            )
        else:
            body = (
                f"Hi {greeting_name},\n\n"
                f"I hope you're having a great week.\n\n"
                f"I'm {sender_name} from {sender_company}. We work with businesses to develop customized "
                f"technology solutions—including custom software, web & mobile applications, ERP/CRM "
                f"solutions, and business process automation.\n\n"
                f"{need_pitch}\n\n"
                f"I wanted to explore whether {company} has any upcoming technology requirements or "
                f"manual processes that could benefit from automation. If this aligns with your current "
                f"priorities, I'd be happy to arrange a brief 15-minute call at your convenience.\n\n"
                f"Looking forward to hearing from you."
            )

        return subject, body
