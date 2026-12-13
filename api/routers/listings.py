from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Literal
import uuid
from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status

from api.core.auth import AuthenticatedUser, get_current_active_user
from api.core.config import Settings, get_settings
from api.core.db import Database, get_db
from api.core.rate_limit import enforce_rate_limit
from api.core.storage import (
    StorageBackend,
    delete_media_paths,
    get_storage,
    validate_image_magic_bytes,
)
from api.schemas.models import (
    ListingCreateRequest,
    ListingStatusRequest,
    ListingUpdateRequest,
)

router = APIRouter(tags=["listings"])

MAX_ACTIVE_LISTINGS = 30
MAX_DAILY_LISTINGS = 10
MAX_HOURLY_IMAGE_UPLOADS = 30
MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
ALLOWED_LISTING_UPDATE_COLS = {"category_id", "title", "description", "price_inr", "condition"}


def _is_valid_user_path(path: str, user_id: str, settings: Settings) -> bool:
    allowed_prefixes = [f"/api/media/{user_id}/", f"{user_id}/"]
    if settings.r2_public_base_url:
        allowed_prefixes.append(f"{settings.r2_public_base_url.rstrip('/')}/{user_id}/")
    return any(path.startswith(prefix) for prefix in allowed_prefixes)


def _validate_image_paths(user_id: str, images: list, settings: Settings) -> None:
    for img in images:
        if not _is_valid_user_path(img.storage_path, user_id, settings):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid image storage path.",
            )
        if img.thumb_path and not _is_valid_user_path(img.thumb_path, user_id, settings):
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
    sort: Literal["newest", "price_asc", "price_desc", "relevance"] = Query(default="newest"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=24, ge=1, le=48),
    db: Database = Depends(get_db),
) -> dict:
    cleaned_q = q.strip() if q and q.strip() else None
    effective_sort = sort
    if cleaned_q and sort == "newest":
        effective_sort = sort

    rows = await db.fetch_all(
        """
        SELECT *
        FROM public.search_listings(%s, %s, %s, %s, %s, %s, %s, %s)
        """,
        (
            cleaned_q,
            category_slug.strip() if category_slug and category_slug.strip() else None,
            condition.strip() if condition and condition.strip() else None,
            min_price,
            max_price,
            effective_sort,
            page,
            page_size,
        ),
    )
    total = int(rows[0]["total_count"]) if rows else 0
    for r in rows:
        r.pop("total_count", None)
    return {"items": rows, "total": total}


@router.get("/listings/{listing_id}")
async def get_listing_detail_endpoint(
    listing_id: uuid.UUID,
    db: Database = Depends(get_db),
) -> dict:
    lid = str(listing_id)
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
        (lid,),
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
        (lid,),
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
    listing_id: uuid.UUID,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    lid = str(listing_id)
    listing = await db.fetch_one(
        """
        SELECT id FROM public.listings
        WHERE id = %s AND deleted_at IS NULL AND moderation_status = 'visible'
        """,
        (lid,),
    )
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found.")

    await db.execute(
        """
        INSERT INTO public.saved_listings (user_id, listing_id)
        VALUES (%s, %s)
        ON CONFLICT (user_id, listing_id) DO NOTHING
        """,
        (user.id, lid),
    )
    return {"saved": True}


@router.delete("/saved/{listing_id}")
async def unsave_listing(
    listing_id: uuid.UUID,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    await db.execute(
        "DELETE FROM public.saved_listings WHERE user_id = %s AND listing_id = %s",
        (user.id, str(listing_id)),
    )
    return {"saved": False}


@router.post("/uploads/listing-image")
async def upload_listing_image(
    full: UploadFile = File(...),
    thumb: UploadFile | None = File(default=None),
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
    storage: StorageBackend = Depends(get_storage),
) -> dict:
    if full.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Only JPEG, PNG, or WebP images allowed.")

    await enforce_rate_limit(
        db,
        key=f"upload_img:{user.id}",
        max_requests=MAX_HOURLY_IMAGE_UPLOADS,
        window_seconds=3600,
        error_message=f"Upload limit reached: max {MAX_HOURLY_IMAGE_UPLOADS} images per hour.",
    )

    full_bytes = await full.read()
    if len(full_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=400, detail="Image exceeds 5 MB limit.")
    validate_image_magic_bytes(full_bytes, full.content_type)

    ext = ".webp" if full.content_type == "image/webp" else ".png" if full.content_type == "image/png" else ".jpg"
    file_stem = uuid.uuid4().hex
    full_key = f"{user.id}/{file_stem}_full{ext}"

    thumb_url = None
    if thumb is not None and thumb.content_type in ALLOWED_IMAGE_TYPES:
        thumb_bytes = await thumb.read()
        if len(thumb_bytes) <= MAX_IMAGE_BYTES:
            validate_image_magic_bytes(thumb_bytes, thumb.content_type)
            thumb_ext = ".webp" if thumb.content_type == "image/webp" else ".png" if thumb.content_type == "image/png" else ".jpg"
            thumb_key = f"{user.id}/{file_stem}_thumb{thumb_ext}"
            thumb_url = await storage.put_object(thumb_key, thumb_bytes, thumb.content_type)

    storage_url = await storage.put_object(full_key, full_bytes, full.content_type)

    return {
        "storage_path": storage_url,
        "thumb_path": thumb_url,
    }


@router.get("/media/{user_id}/{filename}")
async def serve_media(
    user_id: uuid.UUID,
    filename: str,
    storage: StorageBackend = Depends(get_storage),
) -> Response:
    if "/" in filename or ".." in filename or "\\" in filename:
        raise HTTPException(status_code=400, detail="Invalid media path.")
    data, mime = await storage.get_object(f"{user_id}/{filename}")
    return Response(
        content=data,
        media_type=mime,
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


@router.post("/listings", status_code=status.HTTP_201_CREATED)
async def create_listing(
    payload: ListingCreateRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    _validate_image_paths(user.id, payload.images, settings)

    await enforce_rate_limit(
        db,
        key=f"listing_daily:{user.id}",
        max_requests=MAX_DAILY_LISTINGS,
        window_seconds=86400,
        error_message=f"Daily limit reached: max {MAX_DAILY_LISTINGS} new listings per 24 hours.",
    )

    expires_at = datetime.now(timezone.utc) + timedelta(days=90)
    category_id_str = str(payload.category_id)

    async with db.transaction() as tx:
        active_count = await tx.fetch_val(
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

        category = await tx.fetch_one(
            "SELECT id FROM public.categories WHERE id = %s",
            (category_id_str,),
        )
        if not category:
            raise HTTPException(status_code=400, detail="Invalid category selected.")

        listing = await tx.fetch_one(
            """
            INSERT INTO public.listings (
              seller_id, category_id, title, description, price_inr, condition, expires_at
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            RETURNING *
            """,
            (
                user.id,
                category_id_str,
                payload.title,
                payload.description,
                payload.price_inr,
                payload.condition,
                expires_at,
            ),
        )
        assert listing is not None
        listing.pop("search_vector", None)

        images = []
        for idx, img in enumerate(payload.images):
            row = await tx.fetch_one(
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
    listing_id: uuid.UUID,
    payload: ListingUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
    settings: Settings = Depends(get_settings),
    storage: StorageBackend = Depends(get_storage),
) -> dict:
    lid = str(listing_id)
    listing = await _get_owned_listing(lid, user.id, db)

    raw_updates = payload.model_dump(exclude_none=True, exclude={"images"})
    updates = {
        k: (str(v) if k == "category_id" else v)
        for k, v in raw_updates.items()
        if k in ALLOWED_LISTING_UPDATE_COLS
    }
    if payload.images is not None:
        _validate_image_paths(user.id, payload.images, settings)

    old_paths_to_delete: list[str | None] = []
    images = None

    async with db.transaction() as tx:
        if "category_id" in updates:
            category = await tx.fetch_one(
                "SELECT id FROM public.categories WHERE id = %s",
                (updates["category_id"],),
            )
            if not category:
                raise HTTPException(status_code=400, detail="Invalid category selected.")

        if updates:
            set_clauses = ", ".join(f"{k} = %s" for k in updates.keys())
            values = list(updates.values()) + [lid]
            listing = await tx.fetch_one(
                f"UPDATE public.listings SET {set_clauses} WHERE id = %s RETURNING *",
                values,
            )
        if listing:
            listing.pop("search_vector", None)

        if payload.images is not None:
            existing_imgs = await tx.fetch_all(
                "SELECT storage_path, thumb_path FROM public.listing_images WHERE listing_id = %s",
                (lid,),
            )
            new_paths = {
                p
                for img in payload.images
                for p in (img.storage_path, img.thumb_path)
                if p
            }
            for old_img in existing_imgs:
                for p in (old_img.get("storage_path"), old_img.get("thumb_path")):
                    if p and p not in new_paths:
                        old_paths_to_delete.append(p)

            await tx.execute(
                "DELETE FROM public.listing_images WHERE listing_id = %s", (lid,)
            )
            images = []
            for idx, img in enumerate(payload.images):
                row = await tx.fetch_one(
                    """
                    INSERT INTO public.listing_images (listing_id, storage_path, thumb_path, position)
                    VALUES (%s, %s, %s, %s)
                    RETURNING *
                    """,
                    (lid, img.storage_path, img.thumb_path, idx),
                )
                images.append(row)

    if old_paths_to_delete:
        await delete_media_paths(storage, old_paths_to_delete, user.id, settings)

    return {"listing": listing, "images": images}


@router.delete("/listings/{listing_id}")
async def delete_listing(
    listing_id: uuid.UUID,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
    settings: Settings = Depends(get_settings),
    storage: StorageBackend = Depends(get_storage),
) -> dict:
    lid = str(listing_id)
    await _get_owned_listing(lid, user.id, db)

    old_paths: list[str | None] = []
    async with db.transaction() as tx:
        existing_imgs = await tx.fetch_all(
            "SELECT storage_path, thumb_path FROM public.listing_images WHERE listing_id = %s",
            (lid,),
        )
        for img in existing_imgs:
            old_paths.extend([img.get("storage_path"), img.get("thumb_path")])

        await tx.execute(
            "DELETE FROM public.listing_images WHERE listing_id = %s",
            (lid,),
        )
        await tx.execute(
            "UPDATE public.listings SET deleted_at = now() WHERE id = %s",
            (lid,),
        )

    if old_paths:
        await delete_media_paths(storage, old_paths, user.id, settings)

    return {"deleted": True, "id": lid}


@router.post("/listings/{listing_id}/status")
async def update_listing_status(
    listing_id: uuid.UUID,
    payload: ListingStatusRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: Database = Depends(get_db),
) -> dict:
    lid = str(listing_id)
    await _get_owned_listing(lid, user.id, db)

    if payload.status == "renew":
        new_expiry = datetime.now(timezone.utc) + timedelta(days=90)
        listing = await db.fetch_one(
            "UPDATE public.listings SET expires_at = %s, status = 'available' WHERE id = %s RETURNING *",
            (new_expiry, lid),
        )
    else:
        listing = await db.fetch_one(
            "UPDATE public.listings SET status = %s WHERE id = %s RETURNING *",
            (payload.status, lid),
        )
    if listing:
        listing.pop("search_vector", None)
    return {"listing": listing}
