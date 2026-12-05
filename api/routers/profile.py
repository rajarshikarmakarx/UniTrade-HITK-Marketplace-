from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status

from api.core.auth import (
    AuthenticatedUser,
    get_current_active_user,
    get_current_user_allow_incomplete,
)
from api.core.supabase import SupabaseClient, get_supabase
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
    # Academic cycle runs July -> May. Before June, 4th year graduates in current calendar year.
    offset = 0 if dt.month < 6 else 1
    remaining = YEAR_REMAINING_MAP[academic_year]
    return dt.year + remaining - 1 + offset


def sanitize_profile(profile: dict) -> dict:
    """Never expose any email or internal-only secret fields."""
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
    return {k: v for k, v in profile.items() if k in allowed_keys}


@router.get("/me")
async def get_my_profile(
    user: AuthenticatedUser = Depends(get_current_user_allow_incomplete),
) -> dict:
    if not user.profile:
        return {"onboarded": False, "profile": None}
    return {"onboarded": True, "profile": sanitize_profile(user.profile)}


@router.post("/onboarding", status_code=status.HTTP_201_CREATED)
async def complete_onboarding(
    payload: OnboardingRequest,
    user: AuthenticatedUser = Depends(get_current_user_allow_incomplete),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    if user.profile:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Profile is already set up.",
        )
    grad_year = compute_expected_graduation_year(payload.academic_year)
    inserted = await db.insert(
        "profiles",
        {
            "id": user.id,
            "full_name": payload.full_name,
            "department": payload.department,
            "academic_year": payload.academic_year,
            "avatar_url": payload.avatar_url,
            "expected_graduation_year": grad_year,
            "reverify_required": False,
            "is_admin": False,
            "status": "active",
        },
    )
    row = inserted[0] if isinstance(inserted, list) else inserted
    return {"profile": sanitize_profile(row)}


@router.patch("")
async def update_profile(
    payload: ProfileUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    updates = payload.model_dump(exclude_none=True)
    if not updates:
        return {"profile": sanitize_profile(user.profile or {})}
    if "academic_year" in updates:
        updates["expected_graduation_year"] = compute_expected_graduation_year(
            updates["academic_year"]
        )
    updated = await db.update(
        "profiles",
        params={"id": f"eq.{user.id}"},
        payload=updates,
    )
    row = updated[0] if isinstance(updated, list) else updated
    return {"profile": sanitize_profile(row)}


@router.post("/reverify")
async def reverify_enrolment(
    payload: ReverifyRequest,
    user: AuthenticatedUser = Depends(get_current_user_allow_incomplete),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    if not user.profile:
        raise HTTPException(status_code=404, detail="Profile not found.")
    grad_year = compute_expected_graduation_year(payload.academic_year)
    updated = await db.update(
        "profiles",
        params={"id": f"eq.{user.id}"},
        payload={
            "academic_year": payload.academic_year,
            "expected_graduation_year": grad_year,
            "reverify_required": False,
        },
    )
    row = updated[0] if isinstance(updated, list) else updated
    return {"profile": sanitize_profile(row)}


@router.delete("")
async def delete_my_account(
    user: AuthenticatedUser = Depends(get_current_user_allow_incomplete),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    now_iso = datetime.now(timezone.utc).isoformat()
    await db.update(
        "listings",
        params={"seller_id": f"eq.{user.id}", "deleted_at": "is.null"},
        payload={"deleted_at": now_iso, "status": "sold"},
    )
    if user.profile:
        await db.update(
            "profiles",
            params={"id": f"eq.{user.id}"},
            payload={
                "full_name": "Deleted Student",
                "avatar_url": None,
                "status": "deactivated",
            },
        )
    await db.delete_auth_user(user.id)
    return {"deleted": True}
