from __future__ import annotations

from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status

from api.core.auth import AuthenticatedUser, get_current_active_user
from api.core.rate_limit import enforce_rate_limit
from api.core.supabase import SupabaseClient, get_supabase
from api.schemas.models import (
    ListingCreateRequest,
    ListingStatusRequest,
    ListingUpdateRequest,
)

router = APIRouter(prefix="/listings", tags=["listings"])

MAX_ACTIVE_LISTINGS = 30
MAX_DAILY_LISTINGS = 10


def _validate_image_paths(user_id: str, images: list) -> None:
    for img in images:
        if not img.storage_path.startswith(f"{user_id}/"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid image storage path.",
            )
        if img.thumb_path and not img.thumb_path.startswith(f"{user_id}/"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid thumbnail storage path.",
            )


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_listing(
    payload: ListingCreateRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    _validate_image_paths(user.id, payload.images)

    active_count = await db.count(
        "listings",
        params={
            "select": "id",
            "seller_id": f"eq.{user.id}",
            "status": "eq.available",
            "moderation_status": "eq.visible",
            "deleted_at": "is.null",
        },
    )
    if active_count >= MAX_ACTIVE_LISTINGS:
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

    category = await db.select(
        "categories",
        params={"id": f"eq.{payload.category_id}", "select": "id"},
        single=True,
    )
    if not category:
        raise HTTPException(status_code=400, detail="Invalid category selected.")

    expires_at = (datetime.now(timezone.utc) + timedelta(days=90)).isoformat()
    created_rows = await db.insert(
        "listings",
        {
            "seller_id": user.id,
            "category_id": payload.category_id,
            "title": payload.title,
            "description": payload.description,
            "price_inr": payload.price_inr,
            "condition": payload.condition,
            "status": "available",
            "moderation_status": "visible",
            "expires_at": expires_at,
        },
    )
    listing = created_rows[0] if isinstance(created_rows, list) else created_rows

    image_rows = [
        {
            "listing_id": listing["id"],
            "storage_path": img.storage_path,
            "thumb_path": img.thumb_path,
            "position": idx,
        }
        for idx, img in enumerate(payload.images)
    ]
    inserted_images = await db.insert("listing_images", image_rows)
    return {"listing": listing, "images": inserted_images}


async def _get_owned_listing(
    listing_id: str, user_id: str, db: SupabaseClient
) -> dict:
    listing = await db.select(
        "listings",
        params={"id": f"eq.{listing_id}", "select": "*"},
        single=True,
    )
    if not listing or listing.get("deleted_at") is not None:
        raise HTTPException(status_code=404, detail="Listing not found.")
    if listing.get("seller_id") != user_id:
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


@router.patch("/{listing_id}")
async def update_listing(
    listing_id: str,
    payload: ListingUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    await _get_owned_listing(listing_id, user.id, db)

    updates = payload.model_dump(exclude_none=True, exclude={"images"})
    if updates:
        updated = await db.update(
            "listings",
            params={"id": f"eq.{listing_id}"},
            payload=updates,
        )
        listing = updated[0] if isinstance(updated, list) else updated
    else:
        listing = await db.select(
            "listings", params={"id": f"eq.{listing_id}", "select": "*"}, single=True
        )

    images = None
    if payload.images is not None:
        _validate_image_paths(user.id, payload.images)
        await db.delete("listing_images", params={"listing_id": f"eq.{listing_id}"})
        image_rows = [
            {
                "listing_id": listing_id,
                "storage_path": img.storage_path,
                "thumb_path": img.thumb_path,
                "position": idx,
            }
            for idx, img in enumerate(payload.images)
        ]
        images = await db.insert("listing_images", image_rows)

    return {"listing": listing, "images": images}


@router.delete("/{listing_id}")
async def delete_listing(
    listing_id: str,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    await _get_owned_listing(listing_id, user.id, db)
    now_iso = datetime.now(timezone.utc).isoformat()
    await db.update(
        "listings",
        params={"id": f"eq.{listing_id}"},
        payload={"deleted_at": now_iso},
    )
    return {"deleted": True, "id": listing_id}


@router.post("/{listing_id}/status")
async def update_listing_status(
    listing_id: str,
    payload: ListingStatusRequest,
    user: AuthenticatedUser = Depends(get_current_active_user),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    await _get_owned_listing(listing_id, user.id, db)

    if payload.status == "renew":
        new_expiry = (datetime.now(timezone.utc) + timedelta(days=90)).isoformat()
        update_data = {"expires_at": new_expiry, "status": "available"}
    else:
        update_data = {"status": payload.status}

    updated = await db.update(
        "listings",
        params={"id": f"eq.{listing_id}"},
        payload=update_data,
    )
    listing = updated[0] if isinstance(updated, list) else updated
    return {"listing": listing}
