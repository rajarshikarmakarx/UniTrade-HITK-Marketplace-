from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from api.core.auth import AuthenticatedUser, get_current_active_user
from api.core.supabase import SupabaseClient, get_supabase
from api.schemas.models import ReportCreateRequest

router = APIRouter(prefix="/reports", tags=["reports"])


@router.post("", status_code=status.HTTP_201_CREATED)
async def submit_report(
    payload: ReportCreateRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    # Verify target exists and prevent self-reporting
    if payload.target_type == "listing":
        target = await db.select(
            "listings",
            params={"id": f"eq.{payload.target_id}", "select": "id,seller_id"},
            single=True,
        )
        if not target:
            raise HTTPException(status_code=404, detail="Listing not found.")
        if target["seller_id"] == user.id:
            raise HTTPException(
                status_code=400, detail="You cannot report your own listing."
            )
    elif payload.target_type == "user":
        if payload.target_id == user.id:
            raise HTTPException(status_code=400, detail="You cannot report yourself.")
        target = await db.select(
            "profiles",
            params={"id": f"eq.{payload.target_id}", "select": "id"},
            single=True,
        )
        if not target:
            raise HTTPException(status_code=404, detail="User not found.")
    elif payload.target_type == "conversation":
        convo = await db.select(
            "conversations",
            params={"id": f"eq.{payload.target_id}", "select": "id,buyer_id,seller_id"},
            single=True,
        )
        if not convo or user.id not in (convo["buyer_id"], convo["seller_id"]):
            raise HTTPException(status_code=404, detail="Conversation not found.")

    # REP-3: One open report per reporter per target
    existing = await db.select(
        "reports",
        params={
            "reporter_id": f"eq.{user.id}",
            "target_type": f"eq.{payload.target_type}",
            "target_id": f"eq.{payload.target_id}",
            "status": "eq.open",
            "select": "id",
        },
        single=True,
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have an open report for this item.",
        )

    inserted = await db.insert(
        "reports",
        {
            "reporter_id": user.id,
            "target_type": payload.target_type,
            "target_id": payload.target_id,
            "reason": payload.reason,
            "notes": payload.notes.strip(),
            "status": "open",
        },
    )
    row = inserted[0] if isinstance(inserted, list) else inserted
    return {
        "report_id": row["id"],
        "status": row["status"],
        "message": "Report submitted for moderator review.",
    }
