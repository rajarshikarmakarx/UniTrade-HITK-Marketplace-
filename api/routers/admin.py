from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status

from api.core.auth import AuthenticatedUser, require_admin
from api.core.supabase import SupabaseClient, get_supabase
from api.routers.profile import sanitize_profile
from api.schemas.models import AdminReasonRequest, AdminResolveReportRequest

router = APIRouter(prefix="/admin", tags=["admin"])


async def _write_audit_log(
    db: SupabaseClient,
    admin_id: str,
    action: str,
    target_type: str,
    target_id: str,
    reason: str | None = None,
    metadata: dict | None = None,
) -> None:
    await db.insert(
        "admin_audit_log",
        {
            "admin_id": admin_id,
            "action": action,
            "target_type": target_type,
            "target_id": target_id,
            "reason": reason,
            "metadata": metadata or {},
        },
    )


@router.get("/stats")
async def get_admin_stats(
    _admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    total_users = await db.count("profiles", params={"select": "id"})
    active_listings = await db.count(
        "listings",
        params={
            "select": "id",
            "status": "eq.available",
            "moderation_status": "eq.visible",
            "deleted_at": "is.null",
        },
    )
    open_reports = await db.count(
        "reports", params={"select": "id", "status": "eq.open"}
    )
    suspended_users = await db.count(
        "profiles", params={"select": "id", "status": "eq.suspended"}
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
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    params: dict[str, str] = {
        "select": "id,seller_id,title,price_inr,condition,status,moderation_status,removed_reason,deleted_at,created_at,categories(name),profiles!listings_seller_id_fkey(id,full_name,department,academic_year,status)",
        "order": "created_at.desc",
        "limit": "100",
    }
    if moderation_status:
        params["moderation_status"] = f"eq.{moderation_status}"
    if q.strip():
        params["title"] = f"ilike.*{q.strip()}*"
    rows = await db.select("listings", params=params)
    return {"listings": rows}


@router.get("/users")
async def list_admin_users(
    q: str = Query(default=""),
    user_status: str = Query(default=""),
    _admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    params: dict[str, str] = {
        "select": "id,full_name,department,academic_year,expected_graduation_year,is_admin,status,suspended_reason,reverify_required,created_at",
        "order": "created_at.desc",
        "limit": "100",
    }
    if user_status:
        params["status"] = f"eq.{user_status}"
    if q.strip():
        params["full_name"] = f"ilike.*{q.strip()}*"
    rows = await db.select("profiles", params=params)
    return {"users": [sanitize_profile(r) | {"suspended_reason": r.get("suspended_reason")} for r in rows]}


@router.get("/reports")
async def list_admin_reports(
    report_status: str = Query(default=""),
    _admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    params: dict[str, str] = {
        "select": "*,reporter:profiles!reports_reporter_id_fkey(id,full_name,department,academic_year)",
        "order": "created_at.desc",
        "limit": "100",
    }
    if report_status:
        params["status"] = f"eq.{report_status}"
    rows = await db.select("reports", params=params)
    return {"reports": rows}


@router.get("/audit-logs")
async def list_audit_logs(
    _admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    rows = await db.select(
        "admin_audit_log",
        params={
            "select": "*,admin:profiles!admin_audit_log_admin_id_fkey(id,full_name)",
            "order": "created_at.desc",
            "limit": "100",
        },
    )
    return {"logs": rows}


@router.post("/listings/{listing_id}/remove")
async def remove_listing(
    listing_id: str,
    payload: AdminReasonRequest,
    admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    listing = await db.select(
        "listings", params={"id": f"eq.{listing_id}", "select": "*"}, single=True
    )
    if not listing:
        raise HTTPException(status_code=404, detail="Listing not found.")

    await db.update(
        "listings",
        params={"id": f"eq.{listing_id}"},
        payload={
            "moderation_status": "removed",
            "removed_reason": payload.reason.strip(),
        },
    )

    # ADM-2: Notify seller in-app
    await db.insert(
        "notifications",
        {
            "user_id": listing["seller_id"],
            "type": "listing_removed",
            "title": "Listing removed by moderator",
            "body": f'Your listing "{listing["title"]}" was removed: {payload.reason.strip()}',
            "link": "/activity",
        },
    )

    await _write_audit_log(
        db,
        admin_id=admin.id,
        action="REMOVE_LISTING",
        target_type="listing",
        target_id=listing_id,
        reason=payload.reason.strip(),
        metadata={"title": listing["title"], "seller_id": listing["seller_id"]},
    )
    return {"removed": True, "listing_id": listing_id}


@router.post("/users/{user_id}/suspend")
async def suspend_user(
    user_id: str,
    payload: AdminReasonRequest,
    admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    if user_id == admin.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot suspend your own administrator account.",
        )
    target = await db.select(
        "profiles", params={"id": f"eq.{user_id}", "select": "*"}, single=True
    )
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    await db.update(
        "profiles",
        params={"id": f"eq.{user_id}"},
        payload={"status": "suspended", "suspended_reason": payload.reason.strip()},
    )
    await _write_audit_log(
        db,
        admin_id=admin.id,
        action="SUSPEND_USER",
        target_type="user",
        target_id=user_id,
        reason=payload.reason.strip(),
    )
    return {"suspended": True, "user_id": user_id}


@router.post("/users/{user_id}/reinstate")
async def reinstate_user(
    user_id: str,
    payload: AdminReasonRequest,
    admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    target = await db.select(
        "profiles", params={"id": f"eq.{user_id}", "select": "*"}, single=True
    )
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    await db.update(
        "profiles",
        params={"id": f"eq.{user_id}"},
        payload={"status": "active", "suspended_reason": None},
    )
    await _write_audit_log(
        db,
        admin_id=admin.id,
        action="REINSTATE_USER",
        target_type="user",
        target_id=user_id,
        reason=payload.reason.strip(),
    )
    return {"reinstated": True, "user_id": user_id}


@router.post("/reports/{report_id}/resolve")
async def resolve_report(
    report_id: str,
    payload: AdminResolveReportRequest,
    admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    report = await db.select(
        "reports", params={"id": f"eq.{report_id}", "select": "*"}, single=True
    )
    if not report:
        raise HTTPException(status_code=404, detail="Report not found.")

    reason_text = payload.resolution_notes.strip() or f"Report {payload.status}"

    if payload.action == "remove_listing" and report["target_type"] == "listing":
        await remove_listing(
            report["target_id"], AdminReasonRequest(reason=reason_text), admin, db
        )
    elif payload.action == "suspend_user":
        target_user_id = report["target_id"]
        if report["target_type"] == "listing":
            listing = await db.select(
                "listings",
                params={"id": f"eq.{report['target_id']}", "select": "seller_id"},
                single=True,
            )
            if listing:
                target_user_id = listing["seller_id"]
        if target_user_id and report["target_type"] in ("user", "listing"):
            await suspend_user(
                target_user_id, AdminReasonRequest(reason=reason_text), admin, db
            )

    now_iso = datetime.now(timezone.utc).isoformat()
    updated = await db.update(
        "reports",
        params={"id": f"eq.{report_id}"},
        payload={
            "status": payload.status,
            "resolved_by": admin.id,
            "resolution_notes": payload.resolution_notes.strip(),
            "resolved_at": now_iso,
        },
    )

    await _write_audit_log(
        db,
        admin_id=admin.id,
        action=f"REPORT_{payload.status.upper()}",
        target_type="report",
        target_id=report_id,
        reason=reason_text,
        metadata={"linked_action": payload.action},
    )
    row = updated[0] if isinstance(updated, list) else updated
    return {"report": row}


@router.get("/reports/{report_id}/conversation")
async def view_reported_conversation(
    report_id: str,
    admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_supabase),
) -> dict:
    report = await db.select(
        "reports", params={"id": f"eq.{report_id}", "select": "*"}, single=True
    )
    if not report:
        raise HTTPException(status_code=404, detail="Report not found.")
    if report["target_type"] != "conversation":
        raise HTTPException(
            status_code=400,
            detail="Reported chat inspection is only permitted for conversation reports.",
        )

    convo = await db.select(
        "conversations",
        params={
            "id": f"eq.{report['target_id']}",
            "select": "*,listing:listings(id,title,price_inr),buyer:profiles!conversations_buyer_id_fkey(id,full_name,department,academic_year),seller:profiles!conversations_seller_id_fkey(id,full_name,department,academic_year)",
        },
        single=True,
    )
    if not convo:
        raise HTTPException(status_code=404, detail="Conversation not found.")

    messages = await db.select(
        "messages",
        params={
            "conversation_id": f"eq.{report['target_id']}",
            "select": "id,sender_id,body,created_at",
            "order": "created_at.asc",
            "limit": "200",
        },
    )

    # ADM-8: Audit-log every admin read of a reported conversation
    await _write_audit_log(
        db,
        admin_id=admin.id,
        action="VIEW_REPORTED_CHAT",
        target_type="conversation",
        target_id=report["target_id"],
        reason=f"Inspection for report {report_id}",
        metadata={"report_id": report_id},
    )
    return {"conversation": convo, "messages": messages}
