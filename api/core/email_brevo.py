from __future__ import annotations

import logging
import httpx
from fastapi import HTTPException, status

from api.core.config import Settings

logger = logging.getLogger("unitrade.brevo")


async def _post_brevo_email(
    *,
    to_email: str,
    subject: str,
    html_content: str,
    text_content: str,
    settings: Settings,
) -> tuple[int, str]:
    payload = {
        "sender": {
            "name": settings.brevo_sender_name,
            "email": settings.brevo_sender_email,
        },
        "to": [{"email": to_email}],
        "subject": subject,
        "htmlContent": html_content,
        "textContent": text_content,
    }

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            "https://api.brevo.com/v3/smtp/email",
            headers={
                "api-key": settings.brevo_api_key,
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            json=payload,
        )
    return resp.status_code, resp.text


async def send_otp_email(email: str, otp_code: str, settings: Settings) -> None:
    """Deliver a 6-digit OTP via Brevo Transactional Email API."""
    if not settings.brevo_api_key:
        if settings.allow_dev_otp_log:
            logger.warning("[DEV OTP] Email=%s Code=%s (expires in 10 min)", email, otp_code)
            return
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Email delivery (BREVO_API_KEY) is not configured.",
        )

    status_code, resp_text = await _post_brevo_email(
        to_email=email,
        subject=f"{otp_code} is your UniTrade login code",
        html_content=(
            f"<div style='font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;'>"
            f"<h2 style='margin:0 0 12px;color:#202235;'>UniTrade Verification Code</h2>"
            f"<p>Use this one-time passcode to sign in to UniTrade:</p>"
            f"<p style='font-size:28px;font-weight:700;letter-spacing:6px;margin:16px 0;color:#202235;'>{otp_code}</p>"
            f"<p style='color:#666;font-size:13px;'>This code expires in 10 minutes and can only be used once. If you did not request it, ignore this email.</p>"
            f"</div>"
        ),
        text_content=(
            f"Your UniTrade login code is: {otp_code}\n"
            "It expires in 10 minutes and can only be used once."
        ),
        settings=settings,
    )

    if status_code >= 400:
        logger.error("Brevo send failed (%s): %s", status_code, resp_text)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to send OTP email via Brevo. Please try again.",
        )


async def send_pending_messages_email(
    email: str,
    unread_count: int,
    inbox_url: str,
    settings: Settings,
) -> None:
    """Notify an offline student via Brevo when they have >3 pending unread messages."""
    subject = f"You have {unread_count} unread messages on UniTrade"
    html_content = (
        f"<div style='font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#FAF9F4;color:#202235;'>"
        f"<h2 style='margin:0 0 12px;'>You have {unread_count} pending messages</h2>"
        f"<p style='margin:0 0 18px;color:#454759;font-size:14px;line-height:1.5;'>"
        f"Fellow students have sent you messages about campus listings on UniTrade. "
        f"Open your inbox to reply and coordinate your campus meetup."
        f"</p>"
        f"<a href='{inbox_url}' style='display:inline-block;background:#DEF38E;color:#202235;font-weight:600;text-decoration:none;padding:12px 20px;border-radius:10px;font-size:14px;'>"
        f"Open Messages"
        f"</a>"
        f"<p style='color:#6B6D7C;font-size:12px;margin-top:20px;'>"
        f"Meet in a public spot on campus and pay in person, never online."
        f"</p>"
        f"</div>"
    )
    text_content = (
        f"You have {unread_count} unread messages on UniTrade.\n"
        f"Open your inbox to reply: {inbox_url}\n"
    )

    if not settings.brevo_api_key:
        if settings.allow_dev_otp_log:
            logger.warning(
                "\n[DEV PENDING MESSAGES EMAIL]\nTo: %s\nSubject: %s\nBody:\n%s",
                email,
                subject,
                text_content.strip(),
            )
        return

    try:
        status_code, resp_text = await _post_brevo_email(
            to_email=email,
            subject=subject,
            html_content=html_content,
            text_content=text_content,
            settings=settings,
        )
        if status_code >= 400:
            logger.error("Brevo pending-messages email failed (%s): %s", status_code, resp_text)
    except Exception:
        logger.exception("Unexpected error sending pending-messages email via Brevo")
