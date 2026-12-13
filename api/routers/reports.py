from __future__ import annotations

import uuid
from fastapi import APIRouter, Depends, HTTPException, status

from api.core.auth import AuthenticatedUser, get_current_active_user
from api.core.db import Database, get_db
from api.schemas.models import ReportCreateRequest

router = APIRouter(tags=["reports"])


@router.post("/reports", status_code=status.HTTP_201_CREATED)
async def submit_report(
    payload: ReportCreateRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    target_id = str(payload.target_id)
    if payload.target_type == "listing":
        target = await db.fetch_one(
            "SELECT id, seller_id FROM public.listings WHERE id = %s",
            (target_id,),
        )
        if not target:
            raise HTTPException(status_code=404, detail="Listing not found.")
        if str(target["seller_id"]) == user.id:
            raise HTTPException(
                status_code=400, detail="You cannot report your own listing."
            )
    elif payload.target_type == "user":
        if target_id == user.id:
            raise HTTPException(status_code=400, detail="You cannot report yourself.")
        target = await db.fetch_one(
            "SELECT id FROM public.users WHERE id = %s", (target_id,)
        )
        if not target:
            raise HTTPException(status_code=404, detail="User not found.")
    elif payload.target_type == "conversation":
        convo = await db.fetch_one(
            "SELECT id, buyer_id, seller_id FROM public.conversations WHERE id = %s",
            (target_id,),
        )
        if not convo or user.id not in (str(convo["buyer_id"]), str(convo["seller_id"])):
            raise HTTPException(status_code=404, detail="Conversation not found.")

    existing = await db.fetch_one(
        """
        SELECT id FROM public.reports
        WHERE reporter_id = %s AND target_type = %s AND target_id = %s AND status = 'open'
        """,
        (user.id, payload.target_type, target_id),
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have an open report for this item.",
        )

    row = await db.fetch_one(
        """
        INSERT INTO public.reports (reporter_id, target_type, target_id, reason, notes, status)
        VALUES (%s, %s, %s, %s, %s, 'open')
        RETURNING id, status
        """,
        (
            user.id,
            payload.target_type,
            target_id,
            payload.reason,
            payload.notes.strip(),
        ),
    )
    assert row is not None
    return {
        "report_id": row["id"],
        "status": row["status"],
        "message": "Report submitted for moderator review.",
    }


@router.get("/notifications")
async def list_notifications(
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    rows = await db.fetch_all(
        """
        SELECT id, user_id, type, title, body, link, read_at, created_at
        FROM public.notifications
        WHERE user_id = %s
        ORDER BY created_at DESC
        LIMIT 20
        """,
        (user.id,),
    )
    return {"notifications": rows}


@router.post("/notifications/{notification_id}/read")
async def mark_notification_read(
    notification_id: uuid.UUID,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    await db.execute(
        "UPDATE public.notifications SET read_at = now() WHERE id = %s AND user_id = %s",
        (str(notification_id), user.id),
    )
    return {"read": True}
