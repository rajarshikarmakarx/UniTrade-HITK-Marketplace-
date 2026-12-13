from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import json
import uuid
from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Query,
    WebSocket,
    WebSocketDisconnect,
    status,
)

from api.core.auth import (
    AuthenticatedUser,
    decode_access_token,
    get_current_active_user,
    verify_active_user_id,
)
from api.core.config import Settings, get_settings
from api.core.db import Database, get_db
from api.core.email_brevo import send_pending_messages_email
from api.core.rate_limit import check_and_increment_limit, enforce_rate_limit
from api.core.ws import ws_manager
from api.schemas.models import ConversationCreateRequest, MessageCreateRequest

router = APIRouter(tags=["conversations"])


@router.get("/conversations")
async def list_conversations(
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    rows = await db.fetch_all(
        """
        SELECT c.id, c.listing_id, c.buyer_id, c.seller_id,
               c.last_message_at, c.last_message_preview,
               c.buyer_last_read_at, c.seller_last_read_at, c.created_at,
               l.title AS listing_title, l.price_inr AS listing_price_inr,
               l.status AS listing_status, l.moderation_status AS listing_moderation_status,
               l.deleted_at AS listing_deleted_at,
               (SELECT coalesce(li.thumb_path, li.storage_path) FROM public.listing_images li WHERE li.listing_id = l.id ORDER BY li.position ASC LIMIT 1) AS listing_cover_url,
               ou.id AS other_id, ou.full_name AS other_full_name,
               ou.department AS other_department, ou.academic_year AS other_academic_year,
               ou.avatar_url AS other_avatar_url, ou.status AS other_status,
               (
                 SELECT count(*) FROM public.messages m
                 WHERE m.conversation_id = c.id
                   AND m.sender_id <> %s
                   AND m.created_at > CASE WHEN c.buyer_id = %s THEN c.buyer_last_read_at ELSE c.seller_last_read_at END
               )::int AS unread_count
        FROM public.conversations c
        JOIN public.listings l ON l.id = c.listing_id
        JOIN public.users ou ON ou.id = CASE WHEN c.buyer_id = %s THEN c.seller_id ELSE c.buyer_id END
        WHERE c.buyer_id = %s OR c.seller_id = %s
        ORDER BY coalesce(c.last_message_at, c.created_at) DESC
        """,
        (user.id, user.id, user.id, user.id, user.id),
    )

    conversations = [
        {
            "id": r["id"],
            "listing_id": r["listing_id"],
            "buyer_id": r["buyer_id"],
            "seller_id": r["seller_id"],
            "last_message_at": r["last_message_at"],
            "last_message_preview": r["last_message_preview"],
            "buyer_last_read_at": r["buyer_last_read_at"],
            "seller_last_read_at": r["seller_last_read_at"],
            "created_at": r["created_at"],
            "unread_count": r["unread_count"],
            "listing": {
                "id": r["listing_id"],
                "title": r["listing_title"],
                "price_inr": r["listing_price_inr"],
                "status": r["listing_status"],
                "moderation_status": r["listing_moderation_status"],
                "deleted_at": r["listing_deleted_at"],
                "cover_url": r["listing_cover_url"],
            },
            "other_user": {
                "id": r["other_id"],
                "full_name": r["other_full_name"] or "Student",
                "department": r["other_department"] or "",
                "academic_year": r["other_academic_year"] or "1st Year",
                "avatar_url": r["other_avatar_url"],
                "status": r["other_status"],
            },
        }
        for r in rows
    ]
    return {"conversations": conversations}


@router.post("/conversations")
async def get_or_create_conversation(
    payload: ConversationCreateRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    lid = str(payload.listing_id)
    listing = await db.fetch_one(
        "SELECT * FROM public.listings WHERE id = %s",
        (lid,),
    )
    if (
        not listing
        or listing.get("deleted_at") is not None
        or listing.get("moderation_status") != "visible"
    ):
        raise HTTPException(status_code=404, detail="Listing not found.")

    if str(listing["seller_id"]) == user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot start a conversation on your own listing.",
        )

    existing = await db.fetch_one(
        "SELECT * FROM public.conversations WHERE listing_id = %s AND buyer_id = %s",
        (lid, user.id),
    )
    if existing:
        return {"conversation": existing, "created": False}

    if listing.get("status") != "available":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This item has been sold.",
        )

    seller = await db.fetch_one(
        "SELECT id, status FROM public.users WHERE id = %s",
        (listing["seller_id"],),
    )
    if not seller or seller.get("status") != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Seller account is currently unavailable.",
        )

    row = await db.fetch_one(
        """
        INSERT INTO public.conversations (listing_id, buyer_id, seller_id)
        VALUES (%s, %s, %s)
        ON CONFLICT (listing_id, buyer_id) DO UPDATE SET listing_id = EXCLUDED.listing_id
        RETURNING *
        """,
        (lid, user.id, listing["seller_id"]),
    )
    if row:
        await ws_manager.send_to_users(
            [str(row["buyer_id"]), str(row["seller_id"])],
            {"type": "conversation.updated", "conversation_id": str(row["id"])},
        )
    return {"conversation": row, "created": True}


async def _get_participant_conversation(
    conversation_id: str, user_id: str, db: Database
) -> dict:
    convo = await db.fetch_one(
        "SELECT * FROM public.conversations WHERE id = %s",
        (conversation_id,),
    )
    if not convo:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    if user_id not in (str(convo["buyer_id"]), str(convo["seller_id"])):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a participant in this conversation.",
        )
    return convo


@router.get("/conversations/{conversation_id}/messages")
async def list_messages(
    conversation_id: uuid.UUID,
    before: datetime | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=100),
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    cid = str(conversation_id)
    await _get_participant_conversation(cid, user.id, db)

    if before:
        rows = await db.fetch_all(
            """
            SELECT id, conversation_id, sender_id, body, created_at
            FROM public.messages
            WHERE conversation_id = %s AND created_at < %s
            ORDER BY created_at DESC
            LIMIT %s
            """,
            (cid, before, limit + 1),
        )
    else:
        rows = await db.fetch_all(
            """
            SELECT id, conversation_id, sender_id, body, created_at
            FROM public.messages
            WHERE conversation_id = %s
            ORDER BY created_at DESC
            LIMIT %s
            """,
            (cid, limit + 1),
        )

    has_more = len(rows) > limit
    ordered = list(reversed(rows[:limit]))
    return {"messages": ordered, "has_more": has_more}


@router.post("/conversations/{conversation_id}/messages", status_code=status.HTTP_201_CREATED)
async def send_message(
    conversation_id: uuid.UUID,
    payload: MessageCreateRequest,
    background_tasks: BackgroundTasks,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    cid = str(conversation_id)
    convo = await _get_participant_conversation(cid, user.id, db)

    other_user_id = (
        str(convo["seller_id"])
        if str(convo["buyer_id"]) == user.id
        else str(convo["buyer_id"])
    )
    other_profile = await db.fetch_one(
        "SELECT id, email, status FROM public.users WHERE id = %s",
        (other_user_id,),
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

    # DB trigger trg_message_insert updates conversations metadata & sender read pointer
    msg = await db.fetch_one(
        """
        INSERT INTO public.messages (conversation_id, sender_id, body)
        VALUES (%s, %s, %s)
        RETURNING id, conversation_id, sender_id, body, created_at
        """,
        (cid, user.id, payload.body),
    )
    assert msg is not None

    # Push real-time message notification via WebSocket to both participants
    await ws_manager.send_to_users(
        [str(convo["buyer_id"]), str(convo["seller_id"])],
        {
            "type": "message.created",
            "conversation_id": cid,
            "message": {
                "id": str(msg["id"]),
                "conversation_id": str(msg["conversation_id"]),
                "sender_id": str(msg["sender_id"]),
                "body": msg["body"],
                "created_at": msg["created_at"].isoformat()
                if hasattr(msg["created_at"], "isoformat")
                else str(msg["created_at"]),
            },
        },
    )

    # Notify offline recipients via Brevo once they accumulate >3 pending unread messages
    if not ws_manager.is_online(other_user_id) and other_profile.get("email"):
        total_unread = await db.fetch_val(
            """
            SELECT count(*)::int
            FROM public.messages m
            JOIN public.conversations c ON c.id = m.conversation_id
            WHERE (c.buyer_id = %s OR c.seller_id = %s)
              AND m.sender_id <> %s
              AND m.created_at > CASE
                WHEN c.buyer_id = %s THEN c.buyer_last_read_at
                ELSE c.seller_last_read_at
              END
            """,
            (other_user_id, other_user_id, other_user_id, other_user_id),
        )
        if int(total_unread or 0) > settings.pending_messages_email_threshold:
            within_cooldown = await check_and_increment_limit(
                db,
                key=f"unread_email:{other_user_id}",
                max_requests=1,
                window_seconds=settings.pending_messages_email_cooldown_seconds,
            )
            if within_cooldown:
                inbox_url = f"{settings.app_base_url.rstrip('/')}/inbox"
                background_tasks.add_task(
                    send_pending_messages_email,
                    other_profile["email"],
                    int(total_unread),
                    inbox_url,
                    settings,
                )

    return {"message": msg}


@router.post("/conversations/{conversation_id}/read")
async def mark_conversation_read(
    conversation_id: uuid.UUID,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    cid = str(conversation_id)
    convo = await _get_participant_conversation(cid, user.id, db)
    now_dt = datetime.now(timezone.utc)
    field = (
        "buyer_last_read_at"
        if str(convo["buyer_id"]) == user.id
        else "seller_last_read_at"
    )
    await db.execute(
        f"UPDATE public.conversations SET {field} = %s WHERE id = %s",
        (now_dt, cid),
    )
    return {"conversation_id": cid, "read_at": now_dt.isoformat()}


@router.websocket("/ws/inbox")
async def inbox_websocket(
    websocket: WebSocket,
    token: str = Query(default=""),
    settings: Settings = Depends(get_settings),
    db: Database = Depends(get_db),
) -> None:
    await websocket.accept()
    used_message_auth = False

    if not token:
        used_message_auth = True
        try:
            raw = await asyncio.wait_for(websocket.receive_text(), timeout=5.0)
            msg = json.loads(raw)
            if not isinstance(msg, dict) or msg.get("type") != "auth":
                await websocket.close(code=4401)
                return
            token = str(msg.get("token") or "")
        except Exception:
            await websocket.close(code=4401)
            return

    try:
        claims = decode_access_token(token, settings)
        user_id = str(claims["sub"])
        await verify_active_user_id(user_id, db)
    except HTTPException as exc:
        close_code = 4403 if exc.status_code == status.HTTP_403_FORBIDDEN else 4401
        await websocket.close(code=close_code)
        return
    except Exception:
        await websocket.close(code=4401)
        return

    ws_manager.register(user_id, websocket)
    if used_message_auth:
        await websocket.send_json({"type": "auth.ok"})

    try:
        while True:
            text = await websocket.receive_text()
            if text == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        ws_manager.disconnect(user_id, websocket)
    except Exception:
        ws_manager.disconnect(user_id, websocket)
