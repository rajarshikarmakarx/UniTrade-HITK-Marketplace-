from __future__ import annotations

import re
from fastapi import APIRouter, Depends, HTTPException, status

from api.core.config import Settings, get_settings
from api.core.rate_limit import enforce_rate_limit
from api.core.supabase import SupabaseClient, get_supabase
from api.schemas.models import CheckEmailRequest, CheckEmailResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/check-email", response_model=CheckEmailResponse)
async def check_email(
    payload: CheckEmailRequest,
    settings: Settings = Depends(get_settings),
    db: SupabaseClient = Depends(get_supabase),
) -> CheckEmailResponse:
    local_part, domain = payload.email.split("@", 1)
    domain = domain.lower()

    if domain not in settings.allowed_domains_list:
        allowed_str = ", ".join(f"@{d}" for d in settings.allowed_domains_list)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only verified college emails ({allowed_str}) can register or log in.",
        )

    if settings.email_roll_number_regex:
        if not re.match(settings.email_roll_number_regex, local_part):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email format does not match enrolled student ID rules.",
            )

    # Enforce AUTH-3: max 5 OTP requests per email per hour
    if db.base_url and db.service_key:
        await enforce_rate_limit(
            db,
            key=f"otp_req:{payload.email}",
            max_requests=5,
            window_seconds=3600,
            error_message="Too many OTP requests for this email. Please wait an hour and try again.",
        )

    return CheckEmailResponse(
        allowed=True,
        domain=domain,
        message="College email verified. Proceeding to send OTP.",
    )
