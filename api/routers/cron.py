from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hmac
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
    expected = f"Bearer {settings.cron_secret}"
    if not authorization or not hmac.compare_digest(authorization, expected):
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
        SELECT l.id, l.seller_id, l.title, l.expires_at
        FROM public.listings l
        WHERE l.status = 'available'
          AND l.moderation_status = 'visible'
          AND l.deleted_at IS NULL
          AND l.expires_at > %s
          AND l.expires_at <= %s
          AND NOT EXISTS (
            SELECT 1 FROM public.notifications n
            WHERE n.user_id = l.seller_id
              AND n.type = 'listing_expiring'
              AND n.link = '/listings/' || l.id::text
              AND n.created_at > %s
          )
        LIMIT 100
        """,
        (now, soon, now - timedelta(days=7)),
    )

    for item in expiring_soon:
        await db.execute(
            """
            INSERT INTO public.notifications (user_id, type, title, body, link)
            VALUES (%s, 'listing_expiring', 'Listing expiring soon', %s, %s)
            """,
            (
                item["seller_id"],
                f'Your listing "{item["title"]}" expires within 7 days. Renew it from My Activity to keep it visible.',
                f'/listings/{item["id"]}',
            ),
        )

    # Purge expired OTP codes older than 24h, stale rate_limits, and expired/old-revoked refresh tokens
    await db.execute(
        "DELETE FROM public.otp_codes WHERE created_at < %s",
        (now - timedelta(hours=24),),
    )
    await db.execute(
        "DELETE FROM public.rate_limits WHERE window_start < %s",
        (now - timedelta(days=2),),
    )
    await db.execute(
        """
        DELETE FROM public.refresh_tokens
        WHERE expires_at < %s
           OR (revoked_at IS NOT NULL AND revoked_at < %s)
        """,
        (now, now - timedelta(days=7)),
    )

    return {
        "flagged_for_reverification": len(flagged),
        "expiring_listings_notified": len(expiring_soon),
        "timestamp": now.isoformat(),
    }
