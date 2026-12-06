from __future__ import annotations

from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Header, HTTPException, status

from api.core.config import Settings, get_settings
from api.core.db import Database, get_db

router = APIRouter(prefix="/cron", tags=["cron"])


@router.post("/housekeeping")
async def run_housekeeping(
    authorization: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
    db: Database = Depends(get_db),
) -> dict:
    if not settings.cron_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="CRON_SECRET is not configured.",
        )
    if authorization != f"Bearer {settings.cron_secret}":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized cron request.",
        )

    now = datetime.now(timezone.utc)
    cutoff_year = now.year - 1 if now.month < 6 else now.year
    flagged = await db.fetch_all(
        """
        UPDATE public.users
        SET reverify_required = true
        WHERE expected_graduation_year <= %s
          AND reverify_required = false
          AND status = 'active'
        RETURNING id
        """,
        (cutoff_year,),
    )

    soon = now + timedelta(days=7)
    expiring_soon = await db.fetch_all(
        """
        SELECT id, seller_id, title, expires_at
        FROM public.listings
        WHERE status = 'available'
          AND moderation_status = 'visible'
          AND deleted_at IS NULL
          AND expires_at <= %s
        LIMIT 100
        """,
        (soon,),
    )

    # Purge expired OTP codes older than 24h
    await db.execute(
        "DELETE FROM public.otp_codes WHERE created_at < %s",
        (now - timedelta(hours=24),),
    )

    return {
        "flagged_for_reverification": len(flagged),
        "expiring_listings_checked": len(expiring_soon),
        "timestamp": now.isoformat(),
    }
