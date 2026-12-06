from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status

from api.core.auth import (
    AuthenticatedUser,
    get_current_active_user,
    get_current_user_allow_incomplete,
)
from api.core.db import Database, get_db
from api.schemas.models import (
    OnboardingRequest,
    ProfileUpdateRequest,
    ReverifyRequest,
)

router = APIRouter(prefix="/profile", tags=["profile"])

YEAR_REMAINING_MAP = {
    "1st Year": 4,
    "2nd Year": 3,
    "3rd Year": 2,
    "4th Year": 1,
    "5th Year": 1,
    "Postgraduate": 2,
}


def compute_expected_graduation_year(academic_year: str, now: datetime | None = None) -> int:
    dt = now or datetime.now(timezone.utc)
    offset = 0 if dt.month < 6 else 1
    remaining = YEAR_REMAINING_MAP[academic_year]
    return dt.year + remaining - 1 + offset


def sanitize_profile(profile: dict) -> dict:
    """Never expose email or internal-only fields."""
    allowed_keys = {
        "id",
        "full_name",
        "department",
        "academic_year",
        "avatar_url",
        "expected_graduation_year",
        "reverify_required",
        "is_admin",
        "status",
        "created_at",
        "updated_at",
    }
    return {
        k: (str(v) if k == "id" else v)
        for k, v in profile.items()
        if k in allowed_keys
    }


@router.get("/me")
async def get_my_profile(
    user: AuthenticatedUser = Depends(get_current_user_allow_incomplete),
) -> dict:
    onboarded = bool(
        user.profile.get("full_name")
        and user.profile.get("department")
        and user.profile.get("academic_year")
    )
    if not onboarded:
        return {"onboarded": False, "profile": None}
    return {"onboarded": True, "profile": sanitize_profile(user.profile)}


@router.post("/onboarding", status_code=status.HTTP_201_CREATED)
async def complete_onboarding(
    payload: OnboardingRequest,
    user: AuthenticatedUser = Depends(get_current_user_allow_incomplete),
    db: Database = Depends(get_db),
) -> dict:
    if user.profile.get("full_name") and user.profile.get("department") and user.profile.get("academic_year"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Profile is already set up.",
        )
    grad_year = compute_expected_graduation_year(payload.academic_year)
    row = await db.fetch_one(
        """
        UPDATE public.users
        SET full_name = %s,
            department = %s,
            academic_year = %s,
            avatar_url = %s,
            expected_graduation_year = %s,
            reverify_required = false
        WHERE id = %s
        RETURNING *
        """,
        (
            payload.full_name,
            payload.department,
            payload.academic_year,
            payload.avatar_url,
            grad_year,
            user.id,
        ),
    )
    assert row is not None
    return {"profile": sanitize_profile(row)}


@router.patch("")
async def update_profile(
    payload: ProfileUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    updates = payload.model_dump(exclude_none=True)
    if not updates:
        return {"profile": sanitize_profile(user.profile)}
    if "academic_year" in updates:
        updates["expected_graduation_year"] = compute_expected_graduation_year(
            updates["academic_year"]
        )

    set_clauses = ", ".join(f"{col} = %s" for col in updates.keys())
    values = list(updates.values()) + [user.id]
    row = await db.fetch_one(
        f"UPDATE public.users SET {set_clauses} WHERE id = %s RETURNING *",
        values,
    )
    assert row is not None
    return {"profile": sanitize_profile(row)}


@router.post("/reverify")
async def reverify_enrolment(
    payload: ReverifyRequest,
    user: AuthenticatedUser = Depends(get_current_user_allow_incomplete),
    db: Database = Depends(get_db),
) -> dict:
    grad_year = compute_expected_graduation_year(payload.academic_year)
    row = await db.fetch_one(
        """
        UPDATE public.users
        SET academic_year = %s,
            expected_graduation_year = %s,
            reverify_required = false
        WHERE id = %s
        RETURNING *
        """,
        (payload.academic_year, grad_year, user.id),
    )
    if not row:
        raise HTTPException(status_code=404, detail="Profile not found.")
    return {"profile": sanitize_profile(row)}


@router.delete("")
async def delete_my_account(
    user: AuthenticatedUser = Depends(get_current_user_allow_incomplete),
    db: Database = Depends(get_db),
) -> dict:
    await db.execute(
        "UPDATE public.listings SET deleted_at = now(), status = 'sold' WHERE seller_id = %s AND deleted_at IS NULL",
        (user.id,),
    )
    await db.execute(
        "UPDATE public.refresh_tokens SET revoked_at = now() WHERE user_id = %s",
        (user.id,),
    )
    await db.execute(
        """
        UPDATE public.users
        SET full_name = 'Deleted Student',
            avatar_url = NULL,
            email = %s,
            status = 'deactivated'
        WHERE id = %s
        """,
        (f"deleted+{user.id}@deleted.local", user.id),
    )
    return {"deleted": True}
