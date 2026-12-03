"""Professional Email HTML & Plain-Text Formatting Engine.

Transforms plain-text or partial HTML outreach drafts into responsive,
executive-grade multipart emails optimized for deliverability and readability.
"""

import html
import re
from typing import Optional


class EmailFormatter:
    """Formats outbound outreach emails with clean, responsive HTML and plain-text fallback."""

    @staticmethod
    def _is_full_html_document(content: str) -> bool:
        lowered = (content or "").lstrip().lower()
        return lowered.startswith("<!doctype html") or lowered.startswith("<html")

    @staticmethod
    def _format_body_blocks(raw_body: str) -> str:
        """Convert plain-text paragraphs and bullet lists into clean styled HTML blocks."""
        if not raw_body:
            return ""

        # If caller already supplied HTML tags like <p>, <div>, <ul>, preserve inner structure
        # while ensuring clean spacing.
        has_html_tags = bool(re.search(r"<(p|div|ul|ol|li|br|h[1-6]|table)\b", raw_body, re.IGNORECASE))
        if has_html_tags:
            return raw_body

        lines = raw_body.strip().splitlines()
        html_parts = []
        in_list = False
        paragraph_buffer = []

        def flush_paragraph():
            if paragraph_buffer:
                text = " ".join(paragraph_buffer).strip()
                if text:
                    escaped = html.escape(text)
                    html_parts.append(
                        f'<p style="margin: 0 0 15px 0; color: #1e293b; font-size: 15px; line-height: 1.68;">{escaped}</p>'
                    )
                paragraph_buffer.clear()

        def close_list():
            nonlocal in_list
            if in_list:
                html_parts.append("</ul>")
                in_list = False

        for line in lines:
            stripped = line.strip()
            if not stripped:
                flush_paragraph()
                close_list()
                continue

            # Bullet point detection (- , * , • )
            bullet_match = re.match(r"^[-*•]\s+(.*)$", stripped)
            if bullet_match:
                flush_paragraph()
                if not in_list:
                    html_parts.append(
                        '<ul style="margin: 0 0 16px 0; padding-left: 20px; color: #1e293b;">'
                    )
                    in_list = True
                item_text = html.escape(bullet_match.group(1).strip())
                html_parts.append(
                    f'<li style="margin: 0 0 8px 0; font-size: 15px; line-height: 1.6; color: #334155;">{item_text}</li>'
                )
            else:
                close_list()
                paragraph_buffer.append(stripped)

        flush_paragraph()
        close_list()
        return "\n".join(html_parts)

    @classmethod
    def wrap_professional_html(
        cls,
        body_content: str,
        subject: str = "",
        sender_name: str = "Piyush Yadav",
        sender_role: str = "Business Development Manager",
        sender_email: str = "outreach@mindmanthan.com",
        sender_phone: str = "+91 98765 43210",
        sender_whatsapp: str = "+91 98765 43210",
        sender_website: str = "https://mindmanthan.com",
        company_brand: str = "MINDMANTHAN SOFTWARE SOLUTIONS",
        sender_tagline: str = "Believe Achieve Become",
        cta_text: Optional[str] = None,
        cta_url: Optional[str] = None,
        unsubscribe_url: Optional[str] = None,
    ) -> str:
        """Wrap an outreach message in a clean, responsive, executive-grade HTML email layout with WhatsApp, Phone & Email contact card."""
        if cls._is_full_html_document(body_content):
            return body_content

        formatted_body = cls._format_body_blocks(body_content)
        safe_subject = html.escape(subject or "Quick Question")
        safe_sender_name = html.escape(sender_name or "Piyush Yadav")
        safe_sender_role = html.escape(sender_role or "Business Development Manager")
        safe_sender_email = html.escape(sender_email or "outreach@mindmanthan.com")
        safe_sender_phone = html.escape(sender_phone or "")
        safe_sender_whatsapp = html.escape(sender_whatsapp or "")
        safe_sender_website = html.escape(sender_website or "")
        safe_brand = html.escape(company_brand or "MINDMANTHAN SOFTWARE SOLUTIONS")
        safe_tagline = html.escape(sender_tagline or "Believe Achieve Become")

        wa_digits = re.sub(r"[^\d]", "", sender_whatsapp or "")
        phone_digits = re.sub(r"[^\d+]", "", sender_phone or "")

        contact_pills = []
        if wa_digits:
            contact_pills.append(
                f'<a href="https://wa.me/{wa_digits}" target="_blank" '
                f'style="display: inline-block; margin: 4px 8px 4px 0; padding: 7px 14px; background-color: #16a34a; color: #ffffff; text-decoration: none; font-size: 12px; font-weight: 600; border-radius: 6px;">'
                f'&#128172; WhatsApp: {safe_sender_whatsapp}</a>'
            )
        if phone_digits:
            contact_pills.append(
                f'<a href="tel:{phone_digits}" '
                f'style="display: inline-block; margin: 4px 8px 4px 0; padding: 7px 14px; background-color: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; text-decoration: none; font-size: 12px; font-weight: 600; border-radius: 6px;">'
                f'&#128222; Call: {safe_sender_phone}</a>'
            )
        if safe_sender_email:
            contact_pills.append(
                f'<a href="mailto:{safe_sender_email}" '
                f'style="display: inline-block; margin: 4px 0 4px 0; padding: 7px 14px; background-color: #f8fafc; color: #334155; border: 1px solid #cbd5e1; text-decoration: none; font-size: 12px; font-weight: 600; border-radius: 6px;">'
                f'&#9993; {safe_sender_email}</a>'
            )

        contact_bar_html = "".join(contact_pills)
        website_html = (
            f' &middot; <a href="{safe_sender_website}" target="_blank" style="color: #4f46e5; text-decoration: none;">{safe_sender_website}</a>'
            if safe_sender_website
            else ""
        )

        cta_block = ""
        if cta_text and cta_url:
            cta_block = f"""
            <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin: 22px 0 8px 0;">
              <tr>
                <td style="border-radius: 8px; background-color: #4f46e5;">
                  <a href="{html.escape(cta_url)}" target="_blank"
                     style="display: inline-block; padding: 11px 22px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 8px;">
                    {html.escape(cta_text)}
                  </a>
                </td>
              </tr>
            </table>
            """

        opt_out_html = (
            f'<a href="{html.escape(unsubscribe_url)}" style="color: #64748b; text-decoration: underline;">Unsubscribe</a>'
            if unsubscribe_url
            else 'Simply reply with <span style="color: #64748b; font-weight: 500;">"unsubscribe"</span> to opt out.'
        )

        return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{safe_subject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f1f5f9; padding: 28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 600px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);">
          <!-- Top Accent Bar -->
          <tr>
            <td style="height: 4px; background: linear-gradient(90deg, #4f46e5 0%, #2563eb 100%); font-size: 0; line-height: 0;">&nbsp;</td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding: 32px 34px 20px 34px;">
              {formatted_body}
              {cta_block}
            </td>
          </tr>

          <!-- Signature & Direct Contact Card -->
          <tr>
            <td style="padding: 0 34px 26px 34px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top: 1px solid #e2e8f0; padding-top: 18px;">
                <tr>
                  <td>
                    <p style="margin: 0 0 6px 0; font-size: 13px; color: #475569;">Best regards,</p>
                    <p style="margin: 0 0 2px 0; font-size: 15px; font-weight: 700; color: #0f172a;">{safe_sender_name}</p>
                    <p style="margin: 0 0 2px 0; font-size: 13px; color: #475569;">{safe_sender_role}</p>
                    <p style="margin: 0 0 2px 0; font-size: 13px; font-weight: 700; color: #1e293b; letter-spacing: 0.3px;">{safe_brand}</p>
                    <p style="margin: 0 0 10px 0; font-size: 12px; font-style: italic; color: #4f46e5;">{safe_tagline}{website_html}</p>
                    <div style="margin-top: 8px;">
                      {contact_bar_html}
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Subtle Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 14px 34px; border-top: 1px solid #e2e8f0;">
              <p style="margin: 0; font-size: 11px; line-height: 1.5; color: #94a3b8;">
                You are receiving this note because we researched your business and saw a strong fit. {opt_out_html}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""

    @staticmethod
    def html_to_plain_text(content: str) -> str:
        """Convert HTML email content into clean, readable plain text."""
        if not content:
            return ""
        text = re.sub(r"<style[^>]*>.*?</style>", "", content, flags=re.DOTALL | re.IGNORECASE)
        text = re.sub(r"<script[^>]*>.*?</script>", "", text, flags=re.DOTALL | re.IGNORECASE)
        # Preserve anchor URLs in plain text: <a href="url">label</a> -> label (url)
        text = re.sub(
            r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>(.*?)</a>',
            lambda m: f"{m.group(2).strip()} ({m.group(1).strip()})" if m.group(1).strip() not in m.group(2) else m.group(2).strip(),
            text,
            flags=re.DOTALL | re.IGNORECASE,
        )
        text = re.sub(r"<br\s*/?>", "\n", text, flags=re.IGNORECASE)
        text = re.sub(r"</(p|div|h[1-6]|tr)\s*>", "\n\n", text, flags=re.IGNORECASE)
        text = re.sub(r"<li[^>]*>", "- ", text, flags=re.IGNORECASE)
        text = re.sub(r"</li\s*>", "\n", text, flags=re.IGNORECASE)
        text = re.sub(r"<[^>]+>", "", text)
        text = html.unescape(text)
        text = re.sub(r"[ \t]+\n", "\n", text)
        text = re.sub(r"\n{3,}", "\n\n", text)
        return text.strip()

    @classmethod
    def format_plain_text(cls, body_content: str, sender_profile: Optional[dict] = None) -> str:
        """Build a clean, complete plain-text email with WhatsApp, Phone, Email & Website signature."""
        profile = sender_profile or {}
        base_plain = cls.html_to_plain_text(body_content) or "Please view this email in an HTML-compatible client."

        sender_name = profile.get("sender_name", "Piyush Yadav")
        sender_role = profile.get("sender_role", "Business Development Manager")
        sender_company = profile.get("sender_company", "MINDMANTHAN SOFTWARE SOLUTIONS")
        sender_tagline = profile.get("sender_tagline", "Believe Achieve Become")
        sender_email = profile.get("sender_email", "outreach@mindmanthan.com")
        sender_phone = profile.get("sender_phone", "+91 98765 43210")
        sender_whatsapp = profile.get("sender_whatsapp", "+91 98765 43210")
        sender_website = profile.get("sender_website", "https://mindmanthan.com")

        wa_digits = re.sub(r"[^\d]", "", sender_whatsapp or "")
        wa_line = f"WhatsApp: {sender_whatsapp} (https://wa.me/{wa_digits})" if wa_digits else f"WhatsApp: {sender_whatsapp}"

        sig_lines = [
            "",
            "Best regards,",
            f"{sender_name}",
            f"{sender_role}",
            f"{sender_company}",
            f"{sender_tagline}",
            f"{sender_website} | {sender_phone}",
            wa_line,
            f"Email: {sender_email}",
            "",
            'Reply with "unsubscribe" anytime to opt out.',
        ]
        return base_plain + "\n" + "\n".join(sig_lines)
