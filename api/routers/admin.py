from __future__ import annotations

import json
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, status

from api.core.auth import AuthenticatedUser, require_admin
from api.core.db import Database, get_db
from api.schemas.models import AdminReasonRequest, AdminResolveReportRequest

router = APIRouter(prefix="/admin", tags=["admin"])


async def _write_audit_log(
    db: Database | object,
    admin_id: str,
    action: str,
    target_type: str,
    target_id: str,
    reason: str | None = None,
    metadata: dict | None = None,
) -> None:
    await db.execute(  # type: ignore[attr-defined]
        """
        INSERT INTO public.admin_audit_log (admin_id, action, target_type, target_id, reason, metadata)
        VALUES (%s, %s, %s, %s, %s, %s::jsonb)
        """,
        (admin_id, action, target_type, target_id, reason, json.dumps(metadata or {})),
    )


async def _remove_listing_tx(
    tx: object, listing_id: str, admin_id: str, reason: str
) -> None:
    listing = await tx.fetch_one(  # type: ignore[attr-defined]
        "SELECT id, seller_id, title FROM public.listings WHERE id = %s",
        (listing_id,),
    )
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found.")

    await tx.execute(  # type: ignore[attr-defined]
        "UPDATE public.listings SET moderation_status = 'removed', removed_reason = %s WHERE id = %s",
        (reason, listing_id),
    )
    await tx.execute(  # type: ignore[attr-defined]
        """
        INSERT INTO public.notifications (user_id, type, title, body, link)
        VALUES (%s, 'listing_removed', 'Listing removed by moderator', %s, '/activity')
        """,
        (
            listing["seller_id"],
            f'Your listing "{listing["title"]}" was removed: {reason}',
        ),
    )
    await _write_audit_log(
        tx,
        admin_id=admin_id,
        action="REMOVE_LISTING",
        target_type="listing",
        target_id=listing_id,
        reason=reason,
        metadata={"title": listing["title"], "seller_id": str(listing["seller_id"])},
    )


async def _suspend_user_tx(
    tx: object, user_id: str, admin_id: str, reason: str
) -> None:
    if user_id == admin_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot suspend your own administrator account.",
        )
    target = await tx.fetch_one("SELECT id FROM public.users WHERE id = %s", (user_id,))  # type: ignore[attr-defined]
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    await tx.execute(  # type: ignore[attr-defined]
        "UPDATE public.users SET status = 'suspended', suspended_reason = %s WHERE id = %s",
        (reason, user_id),
    )
    await tx.execute(  # type: ignore[attr-defined]
        "UPDATE public.refresh_tokens SET revoked_at = now() WHERE user_id = %s",
        (user_id,),
    )
    await _write_audit_log(
        tx,
        admin_id=admin_id,
        action="SUSPEND_USER",
        target_type="user",
        target_id=user_id,
        reason=reason,
    )


@router.get("/stats")
async def get_admin_stats(
    _admin: AuthenticatedUser = Depends(require_admin),
    db: Database = Depends(get_db),
) -> dict:
    total_users = await db.fetch_val("SELECT count(*)::int FROM public.users") or 0
    active_listings = (
        await db.fetch_val(
            """
            SELECT count(*)::int FROM public.listings
            WHERE status = 'available' AND moderation_status = 'visible' AND deleted_at IS NULL
            """
        )
        or 0
    )
    open_reports = (
        await db.fetch_val(
            "SELECT count(*)::int FROM public.reports WHERE status = 'open'"
        )
        or 0
    )
    suspended_users = (
        await db.fetch_val(
            "SELECT count(*)::int FROM public.users WHERE status = 'suspended'"
        )
        or 0
    )
    return {
        "total_users": total_users,
        "active_listings": active_listings,
        "open_reports": open_reports,
        "suspended_users": suspended_users,
    }


@router.get("/listings")
async def list_admin_listings(
    q: str = Query(default=""),
    moderation_status: str = Query(default=""),
    _admin: AuthenticatedUser = Depends(require_admin),
    db: Database = Depends(get_db),
) -> dict:
    clauses = ["true"]
    params: list[str] = []
    if moderation_status:
        clauses.append("l.moderation_status = %s")
        params.append(moderation_status)
    if q.strip():
        clauses.append("l.title ILIKE %s")
        params.append(f"%{q.strip()}%")
    where = " AND ".join(clauses)
    rows = await db.fetch_all(
        f"""
        SELECT l.id, l.seller_id, l.title, l.price_inr, l.condition, l.status,
               l.moderation_status, l.removed_reason, l.deleted_at, l.created_at,
               c.name AS category_name,
               u.full_name AS seller_name, u.department AS seller_department
        FROM public.listings l
        JOIN public.categories c ON c.id = l.category_id
        JOIN public.users u ON u.id = l.seller_id
        WHERE {where}
        ORDER BY l.created_at DESC
        LIMIT 100
        """,
        params,
    )
    return {"listings": rows}


@router.get("/users")
async def list_admin_users(
    q: str = Query(default=""),
    user_status: str = Query(default=""),
    _admin: AuthenticatedUser = Depends(require_admin),
    db: Database = Depends(get_db),
) -> dict:
    clauses = ["true"]
    params: list[str] = []
    if user_status:
        clauses.append("status = %s")
        params.append(user_status)
    if q.strip():
        clauses.append("full_name ILIKE %s")
        params.append(f"%{q.strip()}%")
    where = " AND ".join(clauses)
    rows = await db.fetch_all(
        f"""
        SELECT id, full_name, department, academic_year, expected_graduation_year,
               is_admin, status, suspended_reason, reverify_required, created_at
        FROM public.users
        WHERE {where}
        ORDER BY created_at DESC
        LIMIT 100
        """,
        params,
    )
    return {"users": rows}


@router.get("/reports")
async def list_admin_reports(
    report_status: str = Query(default=""),
    _admin: AuthenticatedUser = Depends(require_admin),
    db: Database = Depends(get_db),
) -> dict:
    if report_status:
        rows = await db.fetch_all(
            """
            SELECT r.*, u.full_name AS reporter_name, u.department AS reporter_department, u.academic_year AS reporter_year
            FROM public.reports r
            JOIN public.users u ON u.id = r.reporter_id
            WHERE r.status = %s
            ORDER BY r.created_at DESC
            LIMIT 100
            """,
            (report_status,),
        )
    else:
        rows = await db.fetch_all(
            """
            SELECT r.*, u.full_name AS reporter_name, u.department AS reporter_department, u.academic_year AS reporter_year
            FROM public.reports r
            JOIN public.users u ON u.id = r.reporter_id
            ORDER BY r.created_at DESC
            LIMIT 100
            """
        )
    formatted = [
        {
            **r,
            "reporter": {
                "id": r["reporter_id"],
                "full_name": r.get("reporter_name") or "Student",
                "department": r.get("reporter_department") or "",
                "academic_year": r.get("reporter_year") or "1st Year",
            },
        }
        for r in rows
    ]
    return {"reports": formatted}


@router.get("/audit-logs")
async def list_audit_logs(
    _admin: AuthenticatedUser = Depends(require_admin),
    db: Database = Depends(get_db),
) -> dict:
    rows = await db.fetch_all(
        """
        SELECT a.*, u.full_name AS admin_name
        FROM public.admin_audit_log a
        JOIN public.users u ON u.id = a.admin_id
        ORDER BY a.created_at DESC
        LIMIT 100
        """
    )
    return {"logs": rows}


@router.post("/listings/{listing_id}/remove")
async def remove_listing(
    listing_id: uuid.UUID,
    payload: AdminReasonRequest,
    admin: AuthenticatedUser = Depends(require_admin),
    db: Database = Depends(get_db),
) -> dict:
    lid = str(listing_id)
    async with db.transaction() as tx:
        await _remove_listing_tx(tx, lid, admin.id, payload.reason.strip())
    return {"removed": True, "listing_id": lid}


@router.post("/users/{user_id}/suspend")
async def suspend_user(
    user_id: uuid.UUID,
    payload: AdminReasonRequest,
    admin: AuthenticatedUser = Depends(require_admin),
    db: Database = Depends(get_db),
) -> dict:
    uid = str(user_id)
    async with db.transaction() as tx:
        await _suspend_user_tx(tx, uid, admin.id, payload.reason.strip())
    return {"suspended": True, "user_id": uid}


@router.post("/users/{user_id}/reinstate")
async def reinstate_user(
    user_id: uuid.UUID,
    payload: AdminReasonRequest,
    admin: AuthenticatedUser = Depends(require_admin),
    db: Database = Depends(get_db),
) -> dict:
    uid = str(user_id)
    async with db.transaction() as tx:
        target = await tx.fetch_one("SELECT id FROM public.users WHERE id = %s", (uid,))
        if not target:
            raise HTTPException(status_code=404, detail="User not found.")

        await tx.execute(
            "UPDATE public.users SET status = 'active', suspended_reason = NULL WHERE id = %s",
            (uid,),
        )
        await _write_audit_log(
            tx,
            admin_id=admin.id,
            action="REINSTATE_USER",
            target_type="user",
            target_id=uid,
            reason=payload.reason.strip(),
        )
    return {"reinstated": True, "user_id": uid}


@router.post("/reports/{report_id}/resolve")
async def resolve_report(
    report_id: uuid.UUID,
    payload: AdminResolveReportRequest,
    admin: AuthenticatedUser = Depends(require_admin),
    db: Database = Depends(get_db),
) -> dict:
    rid = str(report_id)
    reason_text = payload.resolution_notes.strip() or f"Report {payload.status}"

    async with db.transaction() as tx:
        report = await tx.fetch_one(
            "SELECT * FROM public.reports WHERE id = %s", (rid,)
        )
        if not report:
            raise HTTPException(status_code=404, detail="Report not found.")

        if payload.action == "remove_listing" and report["target_type"] == "listing":
            await _remove_listing_tx(
                tx, str(report["target_id"]), admin.id, reason_text
            )
        elif payload.action == "suspend_user":
            target_user_id = str(report["target_id"])
            if report["target_type"] == "listing":
                listing = await tx.fetch_one(
                    "SELECT seller_id FROM public.listings WHERE id = %s",
                    (report["target_id"],),
                )
                if listing:
                    target_user_id = str(listing["seller_id"])
            if target_user_id and report["target_type"] in ("user", "listing"):
                await _suspend_user_tx(tx, target_user_id, admin.id, reason_text)

        updated = await tx.fetch_one(
            """
            UPDATE public.reports
            SET status = %s,
                resolved_by = %s,
                resolution_notes = %s,
                resolved_at = now()
            WHERE id = %s
            RETURNING *
            """,
            (payload.status, admin.id, payload.resolution_notes.strip(), rid),
        )

        await _write_audit_log(
            tx,
            admin_id=admin.id,
            action=f"REPORT_{payload.status.upper()}",
            target_type="report",
            target_id=rid,
            reason=reason_text,
            metadata={"linked_action": payload.action},
        )
    return {"report": updated}


@router.get("/reports/{report_id}/conversation")
async def view_reported_conversation(
    report_id: uuid.UUID,
    admin: AuthenticatedUser = Depends(require_admin),
    db: Database = Depends(get_db),
) -> dict:
    rid = str(report_id)
    report = await db.fetch_one(
        "SELECT * FROM public.reports WHERE id = %s", (rid,)
    )
    if not report:
        raise HTTPException(status_code=404, detail="Report not found.")
    if report["target_type"] != "conversation":
        raise HTTPException(
            status_code=400,
            detail="Reported chat inspection is only permitted for conversation reports.",
        )

    convo = await db.fetch_one(
        "SELECT * FROM public.conversations WHERE id = %s",
        (report["target_id"],),
    )
    if not convo:
        raise HTTPException(status_code=404, detail="Conversation not found.")

    messages = await db.fetch_all(
        """
        SELECT id, sender_id, body, created_at
        FROM public.messages
        WHERE conversation_id = %s
        ORDER BY created_at ASC
        LIMIT 200
        """,
        (report["target_id"],),
    )

    await _write_audit_log(
        db,
        admin_id=admin.id,
        action="VIEW_REPORTED_CHAT",
        target_type="conversation",
        target_id=str(report["target_id"]),
        reason=f"Inspection for report {rid}",
        metadata={"report_id": rid},
    )
    return {"conversation": convo, "messages": messages}
