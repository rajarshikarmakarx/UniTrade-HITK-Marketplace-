from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hashlib
from typing import Any
import jwt
from fastapi import Depends, Header, HTTPException, status

from api.core.config import Settings, get_settings
from api.core.db import Database, get_db


@dataclass
class AuthenticatedUser:
    id: str
    profile: dict[str, Any]


def hash_secret(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def create_access_token(user_id: str, settings: Settings) -> str:
    now = datetime.now(timezone.utc)
    exp = now + timedelta(minutes=settings.access_token_minutes)
    return jwt.encode(
        {
            "sub": str(user_id),
            "aud": "unitrade-student",
            "iat": int(now.timestamp()),
            "exp": int(exp.timestamp()),
        },
        settings.jwt_secret,
        algorithm="HS256",
    )


def decode_access_token(token: str, settings: Settings) -> dict[str, Any]:
    try:
        return jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=["HS256"],
            audience="unitrade-student",
        )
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
    return decode_access_token(token, settings)


async def verify_active_user_id(user_id: str, db: Database) -> AuthenticatedUser:
    """Load user profile and enforce existence and active account status."""
    user = await db.fetch_one(
        """
        SELECT id, full_name, department, academic_year, avatar_url,
               expected_graduation_year, reverify_required, is_admin,
               status, suspended_reason, created_at, updated_at
        FROM public.users
        WHERE id = %s
        """,
        (user_id,),
    )
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found.",
        )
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
    return AuthenticatedUser(id=str(user["id"]), profile=user)


async def get_current_user_allow_incomplete(
    claims: dict[str, Any] = Depends(get_token_claims),
    db: Database = Depends(get_db),
) -> AuthenticatedUser:
    user_id = claims.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token subject.",
        )
    return await verify_active_user_id(str(user_id), db)


async def get_current_active_user(
    user: AuthenticatedUser = Depends(get_current_user_allow_incomplete),
) -> AuthenticatedUser:
    if not user.profile.get("full_name") or not user.profile.get("department") or not user.profile.get("academic_year"):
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
    if not user.profile.get("is_admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required.",
        )
    return user
