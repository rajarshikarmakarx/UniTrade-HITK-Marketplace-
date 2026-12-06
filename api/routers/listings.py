from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
import uuid
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status

from api.core.auth import AuthenticatedUser, get_current_active_user
from api.core.config import Settings, get_settings
from api.core.db import Database, get_db
from api.core.rate_limit import enforce_rate_limit
from api.schemas.models import (
    ListingCreateRequest,
    ListingStatusRequest,
    ListingUpdateRequest,
)

router = APIRouter(tags=["listings"])

MAX_ACTIVE_LISTINGS = 30
MAX_DAILY_LISTINGS = 10
MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}


def _validate_image_paths(user_id: str, images: list) -> None:
    prefix_media = f"/api/media/{user_id}/"
    prefix_rel = f"{user_id}/"
    for img in images:
        if not (
            img.storage_path.startswith(prefix_media)
            or img.storage_path.startswith(prefix_rel)
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid image storage path.",
            )
        if img.thumb_path and not (
            img.thumb_path.startswith(prefix_media)
            or img.thumb_path.startswith(prefix_rel)
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid thumbnail storage path.",
            )


@router.get("/categories")
async def list_categories(db: Database = Depends(get_db)) -> dict:
    rows = await db.fetch_all(
        "SELECT id, name, slug, sort_order FROM public.categories ORDER BY sort_order ASC"
    )
    return {"categories": rows}


@router.get("/listings")
async def search_listings_endpoint(
    q: str | None = Query(default=None),
    category_slug: str | None = Query(default=None),
    condition: str | None = Query(default=None),
    min_price: int | None = Query(default=None, ge=0),
    max_price: int | None = Query(default=None, ge=0),
    sort: str = Query(default="newest"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=24, ge=1, le=48),
    db: Database = Depends(get_db),
) -> dict:
    rows = await db.fetch_all(
        """
        SELECT * FROM public.search_listings(%s, %s, %s, %s, %s, %s, %s, %s)
        """,
        (q, category_slug, condition, min_price, max_price, sort, page, page_size),
    )
    total = int(rows[0]["total_count"]) if rows else 0
    for r in rows:
        r.pop("total_count", None)
    return {"items": rows, "total": total}


@router.get("/listings/{listing_id}")
async def get_listing_detail_endpoint(
    listing_id: str,
    db: Database = Depends(get_db),
) -> dict:
    listing = await db.fetch_one(
        """
        SELECT l.id, l.seller_id, l.category_id, c.name AS category_name, c.slug AS category_slug,
               l.title, l.description, l.price_inr, l.condition, l.status,
               l.moderation_status, l.deleted_at, l.expires_at, l.created_at, l.updated_at,
               coalesce(u.full_name, 'Student') AS seller_name,
               coalesce(u.department, '') AS seller_department,
               coalesce(u.academic_year, '1st Year') AS seller_academic_year,
               u.avatar_url AS seller_avatar_url,
               u.status AS seller_status
        FROM public.listings l
        JOIN public.categories c ON c.id = l.category_id
        JOIN public.users u ON u.id = l.seller_id
        WHERE l.id = %s
        """,
        (listing_id,),
    )
    if (
        not listing
        or listing.get("deleted_at") is not None
        or listing.get("moderation_status") != "visible"
        or listing.get("seller_status") != "active"
    ):
        raise HTTPException(status_code=404, detail="Listing not found.")

    listing.pop("seller_status", None)
    images = await db.fetch_all(
        """
        SELECT id, listing_id, storage_path, thumb_path, position
        FROM public.listing_images
        WHERE listing_id = %s
        ORDER BY position ASC
        """,
        (listing_id,),
    )
    listing["images"] = images
    return {"listing": listing}


@router.get("/my/listings")
async def get_my_listings(
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    rows = await db.fetch_all(
        """
        SELECT l.id, l.seller_id, l.category_id, c.name AS category_name, c.slug AS category_slug,
               l.title, l.description, l.price_inr, l.condition, l.status,
               l.moderation_status, l.removed_reason, l.expires_at, l.created_at, l.updated_at,
               (SELECT li.storage_path FROM public.listing_images li WHERE li.listing_id = l.id ORDER BY li.position ASC LIMIT 1) AS cover_storage_path,
               (SELECT coalesce(li.thumb_path, li.storage_path) FROM public.listing_images li WHERE li.listing_id = l.id ORDER BY li.position ASC LIMIT 1) AS cover_thumb_path,
               (SELECT count(*) FROM public.conversations conv WHERE conv.listing_id = l.id)::int AS conversation_count
        FROM public.listings l
        JOIN public.categories c ON c.id = l.category_id
        WHERE l.seller_id = %s AND l.deleted_at IS NULL
        ORDER BY l.created_at DESC
        """,
        (user.id,),
    )
    return {"listings": rows}


@router.get("/saved")
async def get_saved_listings(
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    rows = await db.fetch_all(
        """
        SELECT l.id, l.seller_id, l.category_id, c.name AS category_name, c.slug AS category_slug,
               l.title, l.description, l.price_inr, l.condition, l.status,
               l.moderation_status, l.deleted_at, l.created_at, l.updated_at,
               coalesce(u.full_name, 'Student') AS seller_name,
               coalesce(u.department, '') AS seller_department,
               coalesce(u.academic_year, '1st Year') AS seller_academic_year,
               (SELECT coalesce(li.thumb_path, li.storage_path) FROM public.listing_images li WHERE li.listing_id = l.id ORDER BY li.position ASC LIMIT 1) AS cover_thumb_path
        FROM public.saved_listings s
        JOIN public.listings l ON l.id = s.listing_id
        JOIN public.categories c ON c.id = l.category_id
        JOIN public.users u ON u.id = l.seller_id
        WHERE s.user_id = %s
        ORDER BY s.created_at DESC
        """,
        (user.id,),
    )
    return {"listings": rows}


@router.post("/saved/{listing_id}")
async def save_listing(
    listing_id: str,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    await db.execute(
        """
        INSERT INTO public.saved_listings (user_id, listing_id)
        VALUES (%s, %s)
        ON CONFLICT (user_id, listing_id) DO NOTHING
        """,
        (user.id, listing_id),
    )
    return {"saved": True}


@router.delete("/saved/{listing_id}")
async def unsave_listing(
    listing_id: str,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    await db.execute(
        "DELETE FROM public.saved_listings WHERE user_id = %s AND listing_id = %s",
        (user.id, listing_id),
    )
    return {"saved": False}


@router.post("/uploads/listing-image")
async def upload_listing_image(
    full: UploadFile = File(...),
    thumb: UploadFile | None = File(default=None),
    user: AuthenticatedUser = Depends(get_current_active_user),
    settings: Settings = Depends(get_settings),
) -> dict:
    if full.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Only JPEG, PNG, or WebP images allowed.")

    full_bytes = await full.read()
    if len(full_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=400, detail="Image exceeds 5 MB limit.")

    ext = ".webp" if full.content_type == "image/webp" else ".jpg"
    user_dir = Path(settings.upload_dir) / user.id
    user_dir.mkdir(parents=True, exist_ok=True)

    file_stem = uuid.uuid4().hex
    full_name = f"{file_stem}_full{ext}"
    (user_dir / full_name).write_bytes(full_bytes)

    thumb_path = None
    if thumb is not None:
        thumb_bytes = await thumb.read()
        if len(thumb_bytes) <= MAX_IMAGE_BYTES:
            thumb_name = f"{file_stem}_thumb{ext}"
            (user_dir / thumb_name).write_bytes(thumb_bytes)
            thumb_path = f"/api/media/{user.id}/{thumb_name}"

    return {
        "storage_path": f"/api/media/{user.id}/{full_name}",
        "thumb_path": thumb_path,
    }


@router.post("/listings", status_code=status.HTTP_201_CREATED)
async def create_listing(
    payload: ListingCreateRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    _validate_image_paths(user.id, payload.images)

    active_count = await db.fetch_val(
        """
        SELECT count(*) FROM public.listings
        WHERE seller_id = %s AND status = 'available'
          AND moderation_status = 'visible' AND deleted_at IS NULL
        """,
        (user.id,),
    )
    if (active_count or 0) >= MAX_ACTIVE_LISTINGS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"You can have at most {MAX_ACTIVE_LISTINGS} active listings at once.",
        )

    await enforce_rate_limit(
        db,
        key=f"listing_daily:{user.id}",
        max_requests=MAX_DAILY_LISTINGS,
        window_seconds=86400,
        error_message=f"Daily limit reached: max {MAX_DAILY_LISTINGS} new listings per 24 hours.",
    )

    category = await db.fetch_one(
        "SELECT id FROM public.categories WHERE id = %s",
        (payload.category_id,),
    )
    if not category:
        raise HTTPException(status_code=400, detail="Invalid category selected.")

    expires_at = datetime.now(timezone.utc) + timedelta(days=90)
    listing = await db.fetch_one(
        """
        INSERT INTO public.listings (
          seller_id, category_id, title, description, price_inr, condition, expires_at
        )
        VALUES (%s, %s, %s, %s, %s, %s, %s)
        RETURNING *
        """,
        (
            user.id,
            payload.category_id,
            payload.title,
            payload.description,
            payload.price_inr,
            payload.condition,
            expires_at,
        ),
    )
    assert listing is not None

    images = []
    for idx, img in enumerate(payload.images):
        row = await db.fetch_one(
            """
            INSERT INTO public.listing_images (listing_id, storage_path, thumb_path, position)
            VALUES (%s, %s, %s, %s)
            RETURNING *
            """,
            (listing["id"], img.storage_path, img.thumb_path, idx),
        )
        images.append(row)

    return {"listing": listing, "images": images}


async def _get_owned_listing(
    listing_id: str, user_id: str, db: Database
) -> dict:
    listing = await db.fetch_one(
        "SELECT * FROM public.listings WHERE id = %s",
        (listing_id,),
    )
    if not listing or listing.get("deleted_at") is not None:
        raise HTTPException(status_code=404, detail="Listing not found.")
    if str(listing.get("seller_id")) != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to modify this listing.",
        )
    if listing.get("moderation_status") == "removed":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This listing was removed by a moderator and cannot be edited.",
        )
    return listing


@router.patch("/listings/{listing_id}")
async def update_listing(
    listing_id: str,
    payload: ListingUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    listing = await _get_owned_listing(listing_id, user.id, db)
    updates = payload.model_dump(exclude_none=True, exclude={"images"})
    if updates:
        set_clauses = ", ".join(f"{k} = %s" for k in updates.keys())
        values = list(updates.values()) + [listing_id]
        listing = await db.fetch_one(
            f"UPDATE public.listings SET {set_clauses} WHERE id = %s RETURNING *",
            values,
        )

    images = None
    if payload.images is not None:
        _validate_image_paths(user.id, payload.images)
        await db.execute(
            "DELETE FROM public.listing_images WHERE listing_id = %s", (listing_id,)
        )
        images = []
        for idx, img in enumerate(payload.images):
            row = await db.fetch_one(
                """
                INSERT INTO public.listing_images (listing_id, storage_path, thumb_path, position)
                VALUES (%s, %s, %s, %s)
                RETURNING *
                """,
                (listing_id, img.storage_path, img.thumb_path, idx),
            )
            images.append(row)

    return {"listing": listing, "images": images}


@router.delete("/listings/{listing_id}")
async def delete_listing(
    listing_id: str,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    await _get_owned_listing(listing_id, user.id, db)
    await db.execute(
        "UPDATE public.listings SET deleted_at = now() WHERE id = %s",
        (listing_id,),
    )
    return {"deleted": True, "id": listing_id}


@router.post("/listings/{listing_id}/status")
async def update_listing_status(
    listing_id: str,
    payload: ListingStatusRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    await _get_owned_listing(listing_id, user.id, db)

    if payload.status == "renew":
        new_expiry = datetime.now(timezone.utc) + timedelta(days=90)
        listing = await db.fetch_one(
            "UPDATE public.listings SET expires_at = %s, status = 'available' WHERE id = %s RETURNING *",
            (new_expiry, listing_id),
        )
    else:
        listing = await db.fetch_one(
            "UPDATE public.listings SET status = %s WHERE id = %s RETURNING *",
            (payload.status, listing_id),
        )
    return {"listing": listing}
