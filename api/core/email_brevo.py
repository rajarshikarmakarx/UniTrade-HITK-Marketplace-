from __future__ import annotations

import logging
import httpx
from fastapi import HTTPException, status

from api.core.config import Settings

logger = logging.getLogger("unitrade.brevo")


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

    payload = {
        "sender": {
            "name": settings.brevo_sender_name,
            "email": settings.brevo_sender_email,
        },
        "to": [{"email": email}],
        "subject": f"{otp_code} is your UniTrade login code",
        "htmlContent": (
            f"<div style='font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;'>"
            f"<h2 style='margin:0 0 12px;'>[U] UniTrade Verification Code</h2>"
            f"<p>Use this one-time passcode to sign in to UniTrade:</p>"
            f"<p style='font-size:28px;font-weight:700;letter-spacing:6px;margin:16px 0;'>{otp_code}</p>"
            f"<p style='color:#666;font-size:13px;'>This code expires in 10 minutes and can only be used once. If you did not request it, ignore this email.</p>"
            f"</div>"
        ),
        "textContent": (
            f"Your UniTrade login code is: {otp_code}\n"
            "It expires in 10 minutes and can only be used once."
        ),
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

    if resp.status_code >= 400:
        logger.error("Brevo send failed (%s): %s", resp.status_code, resp.text)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to send OTP email via Brevo. Please try again.",
        )
