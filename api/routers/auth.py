from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hmac
import re
import secrets
from fastapi import APIRouter, Body, Depends, HTTPException, Request, Response, status

from api.core.auth import create_access_token, hash_secret
from api.core.config import Settings, get_settings
from api.core.db import Database, get_db
from api.core.email_brevo import send_otp_email
from api.core.rate_limit import enforce_rate_limit, get_client_ip
from api.routers.profile import sanitize_profile
from api.schemas.models import (
    CheckEmailRequest,
    CheckEmailResponse,
    DevLoginRequest,
    RefreshTokenRequest,
    VerifyOtpRequest,
)

router = APIRouter(prefix="/auth", tags=["auth"])

REFRESH_COOKIE_NAME = "unitrade_refresh_token"
REFRESH_COOKIE_PATH = "/api/auth"


def _is_secure_request(request: Request, settings: Settings) -> bool:
    forwarded_proto = request.headers.get("x-forwarded-proto", "")
    if forwarded_proto.split(",", 1)[0].strip().lower() == "https":
        return True
    if request.url.scheme == "https":
        return True
    return not settings.allow_dev_login and settings.app_base_url.startswith("https://")


def _set_refresh_cookie(
    response: Response,
    refresh_token: str,
    request: Request,
    settings: Settings,
) -> None:
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        max_age=settings.refresh_token_days * 86400,
        httponly=True,
        secure=_is_secure_request(request, settings),
        samesite="lax",
        path=REFRESH_COOKIE_PATH,
    )


def _clear_refresh_cookie(
    response: Response,
    request: Request,
    settings: Settings,
) -> None:
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        httponly=True,
        secure=_is_secure_request(request, settings),
        samesite="lax",
        path=REFRESH_COOKIE_PATH,
    )


def _validate_college_email(email: str, settings: Settings) -> str:
    local_part, domain = email.split("@", 1)
    domain = domain.lower()

    if domain not in settings.allowed_domains_list:
        allowed_str = ", ".join(f"@{d}" for d in settings.allowed_domains_list)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only verified college emails ({allowed_str}) can register or log in.",
        )

    if settings.email_roll_number_regex and not re.match(
        settings.email_roll_number_regex, local_part
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email format does not match enrolled student ID rules.",
        )
    return domain


@router.post("/request-otp", response_model=CheckEmailResponse)
async def request_otp(
    payload: CheckEmailRequest,
    request: Request,
    settings: Settings = Depends(get_settings),
    db: Database = Depends(get_db),
) -> CheckEmailResponse:
    domain = _validate_college_email(payload.email, settings)

    client_ip = get_client_ip(request)
    await enforce_rate_limit(
        db,
        key=f"otp_ip:{client_ip}",
        max_requests=15,
        window_seconds=3600,
        error_message="Too many OTP requests from this network. Please wait and try again.",
    )

    # AUTH-3: max 5 OTP requests per email per hour
    await enforce_rate_limit(
        db,
        key=f"otp_req:{payload.email}",
        max_requests=5,
        window_seconds=3600,
        error_message="Too many OTP requests for this email. Please wait an hour and try again.",
    )

    otp_code = f"{secrets.randbelow(1_000_000):06d}"
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)

    # Invalidate prior unused OTPs and store the new OTP atomically
    async with db.transaction() as tx:
        await tx.execute(
            "UPDATE public.otp_codes SET consumed_at = now() WHERE email = %s AND consumed_at IS NULL",
            (payload.email,),
        )
        await tx.execute(
            """
            INSERT INTO public.otp_codes (email, code_hash, expires_at)
            VALUES (%s, %s, %s)
            """,
            (payload.email, hash_secret(otp_code), expires_at),
        )

    await send_otp_email(payload.email, otp_code, settings)

    return CheckEmailResponse(
        allowed=True,
        domain=domain,
        message="OTP sent to your college email. Valid for 10 minutes.",
    )


async def _get_or_create_user(email: str, db: Database) -> dict:
    user = await db.fetch_one(
        "SELECT * FROM public.users WHERE email = %s",
        (email,),
    )
    if not user:
        user = await db.fetch_one(
            "INSERT INTO public.users (email) VALUES (%s) RETURNING *",
            (email,),
        )
    assert user is not None
    return user


def _assert_user_can_authenticate(user: dict) -> None:
    if user.get("status") == "suspended":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "ACCOUNT_SUSPENDED",
                "message": "Your account has been suspended by a campus moderator.",
                "reason": user.get("suspended_reason") or "Policy violation",
            },
        )
    if user.get("status") == "deactivated":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "ACCOUNT_DEACTIVATED",
                "message": "This account has been deactivated.",
            },
        )


async def _issue_session_response(
    user: dict,
    request: Request,
    response: Response,
    settings: Settings,
    db: Database,
) -> dict:
    _assert_user_can_authenticate(user)

    now = datetime.now(timezone.utc)
    user_id = str(user["id"])
    access_token = create_access_token(user_id, settings)
    refresh_raw = secrets.token_urlsafe(48)
    refresh_exp = now + timedelta(days=settings.refresh_token_days)

    await db.execute(
        """
        INSERT INTO public.refresh_tokens (user_id, token_hash, expires_at)
        VALUES (%s, %s, %s)
        """,
        (user_id, hash_secret(refresh_raw), refresh_exp),
    )

    _set_refresh_cookie(response, refresh_raw, request, settings)

    onboarded = bool(
        user.get("full_name") and user.get("department") and user.get("academic_year")
    )
    return {
        "access_token": access_token,
        "refresh_token": refresh_raw,
        "is_new_user": not onboarded,
        "profile": sanitize_profile(user) if onboarded else None,
    }


@router.get("/config")
async def get_auth_config(settings: Settings = Depends(get_settings)) -> dict:
    return {"dev_login_enabled": settings.allow_dev_login}


@router.post("/dev-login")
async def dev_login(
    payload: DevLoginRequest,
    request: Request,
    response: Response,
    settings: Settings = Depends(get_settings),
    db: Database = Depends(get_db),
) -> dict:
    """Password-based login for local development without sending OTP emails."""
    if not settings.allow_dev_login:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Developer quick login is disabled.",
        )

    client_ip = get_client_ip(request)
    await enforce_rate_limit(
        db,
        key=f"dev_login_ip:{client_ip}",
        max_requests=20,
        window_seconds=900,
        error_message="Too many login attempts. Please wait a few minutes.",
    )

    _validate_college_email(payload.email, settings)

    if not settings.dev_login_password or not hmac.compare_digest(
        payload.password, settings.dev_login_password
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid developer password.",
        )

    user = await _get_or_create_user(payload.email, db)
    if payload.is_admin and not user.get("is_admin"):
        updated = await db.fetch_one(
            "UPDATE public.users SET is_admin = true WHERE id = %s RETURNING *",
            (user["id"],),
        )
        if updated:
            user = updated

    return await _issue_session_response(user, request, response, settings, db)


# Backwards-compatible alias
@router.post("/check-email", response_model=CheckEmailResponse)
async def check_email_alias(
    payload: CheckEmailRequest,
    request: Request,
    settings: Settings = Depends(get_settings),
    db: Database = Depends(get_db),
) -> CheckEmailResponse:
    return await request_otp(payload, request, settings, db)


@router.post("/verify-otp")
async def verify_otp(
    payload: VerifyOtpRequest,
    request: Request,
    response: Response,
    settings: Settings = Depends(get_settings),
    db: Database = Depends(get_db),
) -> dict:
    _validate_college_email(payload.email, settings)

    client_ip = get_client_ip(request)
    await enforce_rate_limit(
        db,
        key=f"otp_verify_ip:{client_ip}",
        max_requests=20,
        window_seconds=900,
        error_message="Too many verification attempts. Please wait a few minutes.",
    )

    record = await db.fetch_one(
        """
        SELECT id, code_hash, attempts, expires_at, consumed_at
        FROM public.otp_codes
        WHERE email = %s AND consumed_at IS NULL
        ORDER BY created_at DESC
        LIMIT 1
        """,
        (payload.email,),
    )
    if not record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active OTP found. Please request a new code.",
        )

    now = datetime.now(timezone.utc)
    expires_at = record["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at <= now:
        await db.execute(
            "UPDATE public.otp_codes SET consumed_at = now() WHERE id = %s",
            (record["id"],),
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This OTP has expired. Please request a new code.",
        )

    if record["attempts"] >= 5:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Maximum verification attempts reached. Please request a new OTP.",
        )

    if not hmac.compare_digest(record["code_hash"], hash_secret(payload.otp)):
        new_attempts = record["attempts"] + 1
        await db.execute(
            "UPDATE public.otp_codes SET attempts = %s WHERE id = %s",
            (new_attempts, record["id"]),
        )
        remaining = max(0, 5 - new_attempts)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Incorrect OTP code. {remaining} attempts remaining.",
        )

    # Consume single-use OTP
    await db.execute(
        "UPDATE public.otp_codes SET consumed_at = now() WHERE id = %s",
        (record["id"],),
    )

    user = await _get_or_create_user(payload.email, db)
    return await _issue_session_response(user, request, response, settings, db)


@router.post("/refresh")
async def refresh_session(
    request: Request,
    response: Response,
    payload: RefreshTokenRequest | None = Body(default=None),
    settings: Settings = Depends(get_settings),
    db: Database = Depends(get_db),
) -> dict:
    raw_token = (
        payload.refresh_token
        if payload and payload.refresh_token
        else request.cookies.get(REFRESH_COOKIE_NAME)
    )
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing refresh token.",
        )

    token_hash = hash_secret(raw_token)
    now = datetime.now(timezone.utc)

    async with db.transaction() as tx:
        token_row = await tx.fetch_one(
            """
            SELECT rt.id, rt.user_id, rt.expires_at, rt.revoked_at, u.status, u.suspended_reason
            FROM public.refresh_tokens rt
            JOIN public.users u ON u.id = rt.user_id
            WHERE rt.token_hash = %s
            FOR UPDATE OF rt
            """,
            (token_hash,),
        )
        if not token_row:
            _clear_refresh_cookie(response, request, settings)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid refresh token.",
            )

        if token_row["revoked_at"] is not None:
            # Refresh token reuse detected — revoke all active sessions for this user
            await tx.execute(
                "UPDATE public.refresh_tokens SET revoked_at = now() WHERE user_id = %s AND revoked_at IS NULL",
                (token_row["user_id"],),
            )
            _clear_refresh_cookie(response, request, settings)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid refresh token.",
            )

        exp = token_row["expires_at"]
        if isinstance(exp, str):
            exp = datetime.fromisoformat(exp)
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp <= now:
            await tx.execute(
                "UPDATE public.refresh_tokens SET revoked_at = now() WHERE id = %s",
                (token_row["id"],),
            )
            _clear_refresh_cookie(response, request, settings)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session expired. Please log in again.",
            )

        _assert_user_can_authenticate(token_row)

        # Rotate refresh token atomically
        new_refresh_raw = secrets.token_urlsafe(48)
        new_refresh_exp = now + timedelta(days=settings.refresh_token_days)
        await tx.execute(
            "UPDATE public.refresh_tokens SET revoked_at = now() WHERE id = %s",
            (token_row["id"],),
        )
        await tx.execute(
            """
            INSERT INTO public.refresh_tokens (user_id, token_hash, expires_at)
            VALUES (%s, %s, %s)
            """,
            (str(token_row["user_id"]), hash_secret(new_refresh_raw), new_refresh_exp),
        )

    _set_refresh_cookie(response, new_refresh_raw, request, settings)
    return {
        "access_token": create_access_token(str(token_row["user_id"]), settings),
        "refresh_token": new_refresh_raw,
    }


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    payload: RefreshTokenRequest | None = Body(default=None),
    settings: Settings = Depends(get_settings),
    db: Database = Depends(get_db),
) -> dict:
    raw_token = (
        payload.refresh_token
        if payload and payload.refresh_token
        else request.cookies.get(REFRESH_COOKIE_NAME)
    )
    if raw_token:
        await db.execute(
            "UPDATE public.refresh_tokens SET revoked_at = now() WHERE token_hash = %s",
            (hash_secret(raw_token),),
        )
    _clear_refresh_cookie(response, request, settings)
    return {"logged_out": True}
