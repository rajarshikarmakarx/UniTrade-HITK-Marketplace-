from __future__ import annotations

from fastapi import HTTPException, status
from api.core.supabase import SupabaseClient


async def enforce_rate_limit(
    db: SupabaseClient,
    key: str,
    max_requests: int,
    window_seconds: int,
    error_message: str,
) -> None:
    allowed = await db.rpc(
        "check_and_increment_rate_limit",
        {
            "p_key": key,
            "p_max_requests": max_requests,
            "p_window_seconds": window_seconds,
        },
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=error_message,
        )
