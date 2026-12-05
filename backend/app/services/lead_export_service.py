"""Backend Lead Export Service (CSV with UTF-8 BOM, Real XLSX, and Landscape PDF)."""

import csv
import io
import re
from datetime import datetime
from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session

EXPORT_HEADERS = [
    "Business Name",
    "Category",
    "Primary Phone",
    "All Phones",
    "Primary Email",
    "All Emails",
    "Website",
    "LinkedIn",
    "Instagram",
    "Facebook",
    "Twitter / X",
    "WhatsApp",
    "Telegram",
    "Address",
    "City",
    "State",
    "Country",
    "Source",
    "Created At",
]

# Strip illegal XML 1.0 control characters so Excel (.xlsx) never shows corruption warnings
_ILLEGAL_XML_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def _clean_cell(val: Any) -> str:
    if val is None:
        return ""
    s = str(val)
    s = _ILLEGAL_XML_RE.sub("", s)
    # Collapse embedded newlines/tabs so CSV rows never split across lines
    s = re.sub(r"[\r\n\t]+", " ", s).strip()
    return s


class LeadExportService:
    """Generates properly formatted CSV, XLSX, and PDF exports from backend DB records."""

    @classmethod
    def build_rows(
        cls,
        db: Session,
        lead_ids: Optional[List[str]] = None,
        search: Optional[str] = None,
        category: Optional[str] = None,
        city: Optional[str] = None,
        has_email: Optional[bool] = None,
        has_phone: Optional[bool] = None,
    ) -> List[List[str]]:
        from app.services.lead_service import LeadService
        from app.models.business_lead import BusinessLead
        from app.models.lead_contact import LeadContact, ContactType
        from app.models.lead_social_profile import LeadSocialProfile, SocialPlatform
        import uuid

        if lead_ids:
            valid_uuids = []
            for lid in lead_ids:
                try:
                    valid_uuids.append(uuid.UUID(str(lid)))
                except Exception:
                    continue
            lead_objs = (
                db.query(BusinessLead)
                .filter(BusinessLead.id.in_(valid_uuids))
                .order_by(BusinessLead.created_at.desc())
                .all()
            )
            leads = [
                {
                    "id": l.id,
                    "business_name": l.business_name,
                    "category": l.category,
                    "website": l.website,
                    "address": l.address,
                    "city": l.city,
                    "state": l.state,
                    "country": l.country,
                    "source_provider": l.source_provider,
                    "created_at": l.created_at.isoformat() if l.created_at else "",
                }
                for l in lead_objs
            ]
        else:
            leads, _ = LeadService.list_leads(
                db,
                skip=0,
                limit=10000,
                search=search,
                category=category,
                city=city,
                has_email=has_email,
                has_phone=has_phone,
            )

        from collections import defaultdict
        all_ids = [lead_dict["id"] for lead_dict in leads]
        contacts_by_lead = defaultdict(list)
        socials_by_lead = defaultdict(list)

        if all_ids:
            for c in db.query(LeadContact).filter(LeadContact.lead_id.in_(all_ids)).all():
                contacts_by_lead[c.lead_id].append(c)
            for s in db.query(LeadSocialProfile).filter(LeadSocialProfile.lead_id.in_(all_ids)).all():
                socials_by_lead[s.lead_id].append(s)

        rows: List[List[str]] = []
        for lead_dict in leads:
            lead_id = lead_dict["id"]
            contacts = contacts_by_lead[lead_id]
            socials = socials_by_lead[lead_id]

            phones = [c.normalized_value or c.original_value for c in contacts if c.contact_type == ContactType.PHONE]
            emails = [c.normalized_value or c.original_value for c in contacts if c.contact_type == ContactType.EMAIL]

            linkedin = next((s.profile_url for s in socials if s.platform == SocialPlatform.LINKEDIN), "")
            instagram = next((s.profile_url for s in socials if s.platform == SocialPlatform.INSTAGRAM), "")
            facebook = next((s.profile_url for s in socials if s.platform == SocialPlatform.FACEBOOK), "")
            twitter_x = next((s.profile_url for s in socials if s.platform == SocialPlatform.X), "")
            whatsapp = next((s.profile_url for s in socials if s.platform == SocialPlatform.WHATSAPP), "")
            telegram = next((s.profile_url for s in socials if s.platform == SocialPlatform.TELEGRAM), "")

            rows.append([
                _clean_cell(lead_dict.get("business_name")),
                _clean_cell(lead_dict.get("category")),
                _clean_cell(phones[0] if phones else ""),
                _clean_cell(", ".join(phones)),
                _clean_cell(emails[0] if emails else ""),
                _clean_cell(", ".join(emails)),
                _clean_cell(lead_dict.get("website")),
                _clean_cell(linkedin),
                _clean_cell(instagram),
                _clean_cell(facebook),
                _clean_cell(twitter_x),
                _clean_cell(whatsapp),
                _clean_cell(telegram),
                _clean_cell(lead_dict.get("address")),
                _clean_cell(lead_dict.get("city")),
                _clean_cell(lead_dict.get("state")),
                _clean_cell(lead_dict.get("country")),
                _clean_cell(lead_dict.get("source_provider")),
                _clean_cell(lead_dict.get("created_at")),
            ])
        return rows

    @staticmethod
    def to_csv_bytes(rows: List[List[str]]) -> bytes:
        """Generate UTF-8 with BOM CSV so Excel on every OS opens columns & Unicode cleanly."""
        output = io.StringIO()
        writer = csv.writer(output, quoting=csv.QUOTE_MINIMAL, lineterminator="\r\n")
        writer.writerow(EXPORT_HEADERS)
        for row in rows:
            writer.writerow(row)
        return ("\ufeff" + output.getvalue()).encode("utf-8")

    @staticmethod
    def to_excel_bytes(rows: List[List[str]]) -> bytes:
        """Generate a strict OOXML .xlsx workbook compatible with all Excel/LibreOffice versions."""
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

        wb = Workbook()
        ws = wb.active
        ws.title = "Qualified Leads"

        header_fill = PatternFill(start_color="4F46E5", end_color="4F46E5", fill_type="solid")
        header_font = Font(bold=True, color="FFFFFF", size=11)
        alt_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
        thin_border = Border(
            bottom=Side(style="thin", color="E2E8F0"),
        )

        ws.append(EXPORT_HEADERS)
        ws.row_dimensions[1].height = 24
        for cell in ws[1]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="left", vertical="center")

        for idx, row in enumerate(rows, start=2):
            ws.append(row)
            ws.row_dimensions[idx].height = 20
            for cell in ws[idx]:
                cell.alignment = Alignment(horizontal="left", vertical="center")
                cell.border = thin_border
                if idx % 2 == 0:
                    cell.fill = alt_fill

        ws.freeze_panes = "A2"
        for col in ws.columns:
            max_len = max((len(str(c.value or "")) for c in col), default=12)
            ws.column_dimensions[col[0].column_letter].width = min(max(max_len + 4, 14), 45)

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        return buf.getvalue()

    @staticmethod
    def to_pdf_bytes(rows: List[List[str]], title: str = "Qualified Business Leads Report") -> bytes:
        """Generate a clean Landscape A4 PDF report using ReportLab."""
        import html as html_lib
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import A4, landscape
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer

        buf = io.BytesIO()
        doc = SimpleDocTemplate(
            buf,
            pagesize=landscape(A4),
            leftMargin=24,
            rightMargin=24,
            topMargin=24,
            bottomMargin=24,
        )

        styles = getSampleStyleSheet()
        title_style = ParagraphStyle(
            "ReportTitle",
            parent=styles["Heading1"],
            fontSize=14,
            textColor=colors.HexColor("#1e293b"),
            spaceAfter=4,
        )
        sub_style = ParagraphStyle(
            "ReportSub",
            parent=styles["Normal"],
            fontSize=9,
            textColor=colors.HexColor("#64748b"),
            spaceAfter=12,
        )
        cell_style = ParagraphStyle(
            "CellStyle",
            parent=styles["Normal"],
            fontSize=8,
            leading=10,
            textColor=colors.HexColor("#0f172a"),
        )
        hdr_style = ParagraphStyle(
            "HdrStyle",
            parent=styles["Normal"],
            fontSize=8,
            leading=10,
            textColor=colors.white,
            fontName="Helvetica-Bold",
        )

        elements = [
            Paragraph(html_lib.escape(title), title_style),
            Paragraph(
                f"MINDMANTHAN SOFTWARE SOLUTIONS &bull; Total Leads: {len(rows)} &bull; Generated: {datetime.now().strftime('%d %b %Y, %I:%M %p')}",
                sub_style,
            ),
        ]

        pdf_headers = ["#", "Business Name", "Category", "City / State", "Phone", "Email", "Website"]
        table_data = [[Paragraph(h, hdr_style) for h in pdf_headers]]

        for idx, r in enumerate(rows, start=1):
            # r indices: 0=name, 1=cat, 2=primary_phone, 4=primary_email, 6=website, 11=whatsapp, 14=city, 15=state
            loc_str = ", ".join(p for p in [r[14], r[15]] if p)
            phone_disp = r[2] + (f" (WA: {r[11]})" if r[11] else "")
            table_data.append([
                Paragraph(str(idx), cell_style),
                Paragraph(html_lib.escape(r[0][:70]), cell_style),
                Paragraph(html_lib.escape(r[1][:40]), cell_style),
                Paragraph(html_lib.escape(loc_str[:40]), cell_style),
                Paragraph(html_lib.escape(phone_disp[:42]), cell_style),
                Paragraph(html_lib.escape(r[4][:50]), cell_style),
                Paragraph(html_lib.escape(r[6][:55]), cell_style),
            ])

        col_widths = [24, 155, 95, 95, 90, 145, 185]
        table = Table(table_data, colWidths=col_widths, repeatRows=1)
        table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#4F46E5")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ("LEFTPADDING", (0, 0), (-1, -1), 5),
            ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ]))
        elements.append(table)

        doc.build(elements)
        buf.seek(0)
        return buf.getvalue()
