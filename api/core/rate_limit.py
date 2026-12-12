from __future__ import annotations

from fastapi import HTTPException, status
from api.core.db import Database


async def check_and_increment_limit(
    db: Database,
    key: str,
    max_requests: int,
    window_seconds: int,
) -> bool:
    """Atomically increment a windowed counter and return True if within limit."""
    allowed = await db.fetch_val(
        """
        INSERT INTO public.rate_limits (key, count, window_start)
        VALUES (%s, 1, now())
        ON CONFLICT (key) DO UPDATE
        SET
          count = CASE
            WHEN public.rate_limits.window_start + (%s * interval '1 second') <= now() THEN 1
            ELSE public.rate_limits.count + 1
          END,
          window_start = CASE
            WHEN public.rate_limits.window_start + (%s * interval '1 second') <= now() THEN now()
            ELSE public.rate_limits.window_start
          END
        RETURNING (count <= %s) AS allowed
        """,
        (key, window_seconds, window_seconds, max_requests),
    )
    return bool(allowed)


async def enforce_rate_limit(
    db: Database,
    key: str,
    max_requests: int,
    window_seconds: int,
    error_message: str,
) -> None:
    allowed = await check_and_increment_limit(db, key, max_requests, window_seconds)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=error_message,
        )
