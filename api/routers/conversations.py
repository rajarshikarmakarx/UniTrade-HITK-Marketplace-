from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status

from api.core.auth import AuthenticatedUser, get_current_active_user
from api.core.rate_limit import enforce_rate_limit
from api.core.supabase import SupabaseClient, get_supabase
from api.schemas.models import ConversationCreateRequest, MessageCreateRequest

router = APIRouter(prefix="/conversations", tags=["conversations"])


@router.post("")
async def get_or_create_conversation(
    payload: ConversationCreateRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    listing = await db.select(
        "listings",
        params={"id": f"eq.{payload.listing_id}", "select": "*"},
        single=True,
    )
    if (
        not listing
        or listing.get("deleted_at") is not None
        or listing.get("moderation_status") != "visible"
    ):
        raise HTTPException(status_code=404, detail="Listing not found.")

    if listing["seller_id"] == user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot start a conversation on your own listing.",
        )

    # Check if conversation already exists (MSG-2 idempotency)
    existing = await db.select(
        "conversations",
        params={
            "listing_id": f"eq.{payload.listing_id}",
            "buyer_id": f"eq.{user.id}",
            "select": "*",
        },
        single=True,
    )
    if existing:
        return {"conversation": existing, "created": False}

    if listing.get("status") != "available":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This item has been sold.",
        )

    seller = await db.select(
        "profiles",
        params={"id": f"eq.{listing['seller_id']}", "select": "id,status"},
        single=True,
    )
    if not seller or seller.get("status") != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Seller account is currently unavailable.",
        )

    inserted = await db.insert(
        "conversations",
        {
            "listing_id": payload.listing_id,
            "buyer_id": user.id,
            "seller_id": listing["seller_id"],
        },
        upsert=True,
        on_conflict="listing_id,buyer_id",
    )
    row = inserted[0] if isinstance(inserted, list) else inserted
    return {"conversation": row, "created": True}


async def _get_participant_conversation(
    conversation_id: str, user_id: str, db: SupabaseClient
) -> dict:
    convo = await db.select(
        "conversations",
        params={"id": f"eq.{conversation_id}", "select": "*"},
        single=True,
    )
    if not convo:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    if user_id not in (convo["buyer_id"], convo["seller_id"]):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a participant in this conversation.",
        )
    return convo


@router.post("/{conversation_id}/messages", status_code=status.HTTP_201_CREATED)
async def send_message(
    conversation_id: str,
    payload: MessageCreateRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    convo = await _get_participant_conversation(conversation_id, user.id, db)

    other_user_id = (
        convo["seller_id"] if convo["buyer_id"] == user.id else convo["buyer_id"]
    )
    other_profile = await db.select(
        "profiles",
        params={"id": f"eq.{other_user_id}", "select": "id,status"},
        single=True,
    )
    if not other_profile or other_profile.get("status") != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Messaging is disabled because the other participant's account is unavailable.",
        )

    await enforce_rate_limit(
        db,
        key=f"msg_rate:{user.id}",
        max_requests=30,
        window_seconds=60,
        error_message="You are sending messages too quickly. Please wait a moment.",
    )

    inserted = await db.insert(
        "messages",
        {
            "conversation_id": conversation_id,
            "sender_id": user.id,
            "body": payload.body,
        },
    )
    msg = inserted[0] if isinstance(inserted, list) else inserted
    return {"message": msg}


@router.post("/{conversation_id}/read")
async def mark_conversation_read(
    conversation_id: str,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    convo = await _get_participant_conversation(conversation_id, user.id, db)
    now_iso = datetime.now(timezone.utc).isoformat()
    field = (
        "buyer_last_read_at"
        if convo["buyer_id"] == user.id
        else "seller_last_read_at"
    )
    await db.update(
        "conversations",
        params={"id": f"eq.{conversation_id}"},
        payload={field: now_iso},
    )
    return {"conversation_id": conversation_id, "read_at": now_iso}
