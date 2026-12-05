from __future__ import annotations

from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Header, HTTPException, status

from api.core.config import Settings, get_settings
from api.core.supabase import SupabaseClient, get_supabase

router = APIRouter(prefix="/cron", tags=["cron"])


@router.post("/housekeeping")
async def run_housekeeping(
    authorization: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    if not settings.cron_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="CRON_SECRET is not configured.",
        )
    expected = f"Bearer {settings.cron_secret}"
    if authorization != expected:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unauthorized cron request.")

    now = datetime.now(timezone.utc)
    # 1. Flag accounts past expected graduation year (after June 1 of graduation year)
    cutoff_year = now.year - 1 if now.month < 6 else now.year
    flagged_profiles = await db.update(
        "profiles",
        params={
            "expected_graduation_year": f"lte.{cutoff_year}",
            "reverify_required": "eq.false",
            "status": "eq.active",
        },
        payload={"reverify_required": True},
    )

    # 2. Notify sellers about listings expiring within 7 days (LM-11)
    soon_iso = (now + timedelta(days=7)).isoformat()
    expiring_soon = await db.select(
        "listings",
        params={
            "status": "eq.available",
            "moderation_status": "eq.visible",
            "deleted_at": "is.null",
            "expires_at": f"lte.{soon_iso}",
            "select": "id,seller_id,title,expires_at",
            "limit": "100",
        },
    )

    return {
        "flagged_for_reverification": len(flagged_profiles) if isinstance(flagged_profiles, list) else 0,
        "expiring_listings_checked": len(expiring_soon) if isinstance(expiring_soon, list) else 0,
        "timestamp": now.isoformat(),
    }
