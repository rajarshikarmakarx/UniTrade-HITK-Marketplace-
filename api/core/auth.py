from __future__ import annotations

from dataclasses import dataclass
from typing import Any
import jwt
from fastapi import Depends, Header, HTTPException, status

from api.core.config import Settings, get_settings
from api.core.supabase import SupabaseClient, get_supabase


@dataclass
class AuthenticatedUser:
    id: str
    profile: dict[str, Any] | None


def decode_supabase_jwt(token: str, settings: Settings) -> dict[str, Any]:
    if not settings.supabase_jwt_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="SUPABASE_JWT_SECRET is not configured.",
        )
    try:
        payload = jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience="authenticated",
        )
        return payload
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        ) from exc


async def get_token_claims(
    authorization: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token.",
        )
    token = authorization.split(" ", 1)[1].strip()
    return decode_supabase_jwt(token, settings)


async def get_current_user_allow_incomplete(
    claims: dict[str, Any] = Depends(get_token_claims),
    db: SupabaseClient = Depends(get_supabase),
) -> AuthenticatedUser:
    user_id = claims.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token subject.",
        )
    profile = await db.select(
        "profiles",
        params={"id": f"eq.{user_id}", "select": "*"},
        single=True,
    )
    if profile and profile.get("status") == "suspended":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "ACCOUNT_SUSPENDED",
                "message": "Your account has been suspended by a campus moderator.",
                "reason": profile.get("suspended_reason") or "Policy violation",
            },
        )
    if profile and profile.get("status") == "deactivated":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "ACCOUNT_DEACTIVATED",
                "message": "This account has been deactivated.",
            },
        )
    return AuthenticatedUser(id=user_id, profile=profile)


async def get_current_active_user(
    user: AuthenticatedUser = Depends(get_current_user_allow_incomplete),
) -> AuthenticatedUser:
    if not user.profile:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "PROFILE_INCOMPLETE",
                "message": "Complete your student profile setup before continuing.",
            },
        )
    if user.profile.get("reverify_required"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "REVERIFY_REQUIRED",
                "message": "Please re-verify your current academic enrolment.",
            },
        )
    return user


async def require_admin(
    user: AuthenticatedUser = Depends(get_current_active_user),
) -> AuthenticatedUser:
    if not user.profile or not user.profile.get("is_admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required.",
        )
    return user
