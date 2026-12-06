from __future__ import annotations

from fastapi import HTTPException, status
from api.core.db import Database


async def enforce_rate_limit(
    db: Database,
    key: str,
    max_requests: int,
    window_seconds: int,
    error_message: str,
) -> None:
    allowed = await db.fetch_val(
        "SELECT public.check_and_increment_rate_limit(%s, %s, %s) AS allowed",
        (key, max_requests, window_seconds),
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=error_message,
        )
