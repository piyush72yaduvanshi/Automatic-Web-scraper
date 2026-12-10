"""Business Lead database model."""

import uuid
from datetime import datetime
from sqlalchemy import Column, String, Text, DateTime, Index, Float, Boolean, Integer
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.core.database import Base


class BusinessLead(Base):
    """Business lead information from discovery providers."""
    
    __tablename__ = "business_leads"
    
    # Primary Key
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    
    # Business Information
    business_name = Column(String(500), nullable=False, index=True)
    category = Column(String(200), index=True)
    description = Column(Text)
    
    # Location
    address = Column(Text)
    city = Column(String(200), index=True)
    state = Column(String(200), index=True)
    country = Column(String(100), index=True)
    
    # Contact
    website = Column(String(500), index=True)
    
    # Source Information
    source_provider = Column(String(100), nullable=False)
    provider_external_id = Column(String(500), unique=True)
    
    # Status & Qualification
    status = Column(String(50), default="discovered", index=True)
    qualification_score = Column(Float, nullable=True, default=50.0)
    qualification_status = Column(String(50), default="New", index=True)
    qualification_reasoning = Column(Text, nullable=True)
    qualification_breakdown = Column(Text, nullable=True)  # JSON
    company_research = Column(Text, nullable=True)  # JSON
    data_confidence_score = Column(Float, default=50.0)
    company_id = Column(UUID(as_uuid=True), nullable=True)
    
    # Automation tracking
    outreach_enrolled = Column(Boolean, default=False, server_default='false', index=True)
    outreach_enrollment_date = Column(DateTime, nullable=True)
    crm_converted = Column(Boolean, default=False, server_default='false', index=True)
    crm_conversion_date = Column(DateTime, nullable=True)
    email_enrichment_status = Column(String(50), default='pending', server_default='pending')
    last_automation_run = Column(DateTime, nullable=True)

    # Email Tracking & 3-Week Follow-up / Human Manual / Remove Lifecycle
    outreach_stage = Column(String(50), default='NEW', server_default='NEW', index=True)
    followup_count = Column(Integer, default=0, server_default='0')
    last_email_sent_at = Column(DateTime, nullable=True)
    next_followup_at = Column(DateTime, nullable=True, index=True)
    last_opened_at = Column(DateTime, nullable=True)
    email_open_count = Column(Integer, default=0, server_default='0')
    replied_at = Column(DateTime, nullable=True)
    reply_snippet = Column(Text, nullable=True)
    human_takeover_at = Column(DateTime, nullable=True)
    moved_to_remove_at = Column(DateTime, nullable=True, index=True)

    # MindManthan AI Business Growth Department fields
    project_id = Column(UUID(as_uuid=True), nullable=True, index=True)
    icp_id = Column(UUID(as_uuid=True), nullable=True)
    lead_disposition = Column(String(64), default='Cold / Unqualified', server_default='Cold / Unqualified', index=True)
    sales_qualified_hot = Column(Boolean, default=False, server_default='false', index=True)
    sales_qualified_at = Column(DateTime, nullable=True)
    sales_qualified_by = Column(String(120), nullable=True)
    gate_results_json = Column(Text, nullable=True)
    
    # Timestamps
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    
    # Relationships
    contacts = relationship(
        "LeadContact",
        back_populates="lead",
        cascade="all, delete-orphan"
    )
    social_profiles = relationship(
        "LeadSocialProfile",
        back_populates="lead",
        cascade="all, delete-orphan"
    )
    source_evidence = relationship(
        "LeadSourceEvidence",
        back_populates="lead",
        cascade="all, delete-orphan"
    )
    
    # Indexes
    __table_args__ = (
        Index("idx_business_name_city", "business_name", "city"),
        Index("idx_category_city", "category", "city"),
        Index("idx_created_at", "created_at"),
    )

    @property
    def email(self):
        """Helper property to access the primary email address from contacts."""
        if hasattr(self, "contacts") and self.contacts:
            for c in self.contacts:
                ctype = getattr(c, "contact_type", None)
                if ctype and (ctype == "EMAIL" or getattr(ctype, "value", "") == "EMAIL"):
                    return getattr(c, "original_value", None) or getattr(c, "normalized_value", None)
        return None

    @property
    def phone(self):
        """Helper property to access the primary phone number from contacts."""
        if hasattr(self, "contacts") and self.contacts:
            for c in self.contacts:
                ctype = getattr(c, "contact_type", None)
                if ctype and (ctype == "PHONE" or getattr(ctype, "value", "") == "PHONE"):
                    return getattr(c, "original_value", None) or getattr(c, "normalized_value", None)
        return None
    
    def __repr__(self):
        return f"<BusinessLead(id={self.id}, name='{self.business_name}', city='{self.city}')>"
