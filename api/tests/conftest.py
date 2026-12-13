from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Any, AsyncIterator
import uuid
import pytest
from fastapi.testclient import TestClient

from api.core.auth import create_access_token
from api.core.config import Settings, get_settings
from api.core.db import get_db
from api.core.storage import _get_cached_storage
from api.index import app

TEST_JWT_SECRET = "test-super-secret-jwt-key-at-least-32-chars"
CAT_ED_ID = "11111111-1111-1111-1111-111111111111"
CAT_HOSTEL_ID = "22222222-2222-2222-2222-222222222222"


class FakePostgresDB:
    """In-memory PostgreSQL query emulator for deterministic FastAPI tests."""

    def __init__(self) -> None:
        self.users: list[dict[str, Any]] = []
        self.otp_codes: list[dict[str, Any]] = []
        self.refresh_tokens: list[dict[str, Any]] = []
        self.categories: list[dict[str, Any]] = [
            {
                "id": CAT_ED_ID,
                "name": "Engineering Drawing Kits",
                "slug": "engineering-drawing-kits",
                "sort_order": 2,
            },
            {
                "id": CAT_HOSTEL_ID,
                "name": "Hostel Essentials",
                "slug": "hostel-essentials",
                "sort_order": 1,
            },
        ]
        self.listings: list[dict[str, Any]] = []
        self.listing_images: list[dict[str, Any]] = []
        self.conversations: list[dict[str, Any]] = []
        self.messages: list[dict[str, Any]] = []
        self.saved_listings: list[dict[str, Any]] = []
        self.reports: list[dict[str, Any]] = []
        self.admin_audit_log: list[dict[str, Any]] = []
        self.notifications: list[dict[str, Any]] = []
        self.rate_limits: dict[str, tuple[int, datetime]] = {}
        self.fail_healthcheck = False

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[FakePostgresDB]:
        yield self

    async def fetch_val(self, query: str, params: tuple | list | None = None) -> Any:
        p = list(params or [])
        q = " ".join(query.split()).lower()
        if q == "select 1":
            if self.fail_healthcheck:
                raise RuntimeError("DB down")
            return 1
        if "check_and_increment_rate_limit" in q or "insert into public.rate_limits" in q:
            if "insert into public.rate_limits" in q:
                key, window, max_req = p[0], int(p[1]), int(p[3])
            else:
                key, max_req, window = p[0], int(p[1]), int(p[2])
            now = datetime.now(timezone.utc)
            count, start = self.rate_limits.get(key, (0, now))
            if start + timedelta(seconds=window) <= now:
                count = 1
                start = now
            else:
                count += 1
            self.rate_limits[key] = (count, start)
            return count <= max_req

        if "select count(*) from public.listings where seller_id" in q:
            uid = str(p[0])
            return sum(
                1
                for l in self.listings
                if l["seller_id"] == uid
                and l["status"] == "available"
                and l["moderation_status"] == "visible"
                and l["deleted_at"] is None
            )
        if "select count(*)::int from public.users where status = 'suspended'" in q:
            return sum(1 for u in self.users if u["status"] == "suspended")
        if "select count(*)::int from public.users" in q:
            return len(self.users)
        if "select count(*)::int from public.listings" in q:
            return sum(
                1
                for l in self.listings
                if l["status"] == "available"
                and l["moderation_status"] == "visible"
                and l["deleted_at"] is None
            )
        if "select count(*)::int from public.reports" in q:
            return sum(1 for r in self.reports if r["status"] == "open")
        if "from public.messages m join public.conversations c" in q:
            uid = str(p[0])
            total = 0
            for conv in self.conversations:
                if conv["buyer_id"] != uid and conv["seller_id"] != uid:
                    continue
                last_read = (
                    conv["buyer_last_read_at"]
                    if conv["buyer_id"] == uid
                    else conv["seller_last_read_at"]
                )
                total += sum(
                    1
                    for m in self.messages
                    if m["conversation_id"] == conv["id"]
                    and m["sender_id"] != uid
                    and m["created_at"] > last_read
                )
            return total
        return 0

    async def fetch_one(
        self, query: str, params: tuple | list | None = None
    ) -> dict[str, Any] | None:
        p = list(params or [])
        q = " ".join(query.split()).lower()

        if "from public.otp_codes where email = %s and consumed_at is null" in q:
            matches = [
                o
                for o in self.otp_codes
                if o["email"] == p[0] and o["consumed_at"] is None
            ]
            return dict(matches[-1]) if matches else None

        if "select * from public.users where email = %s" in q:
            u = next((x for x in self.users if x["email"] == p[0]), None)
            return dict(u) if u else None

        elif "insert into public.users (email)" in q or "insert into public.users" in q:
            u = {
                "id": str(uuid.uuid4()),
                "email": p[0],
                "full_name": None,
                "department": None,
                "academic_year": None,
                "avatar_url": None,
                "expected_graduation_year": None,
                "reverify_required": False,
                "is_admin": False,
                "status": "active",
                "suspended_reason": None,
                "created_at": datetime.now(timezone.utc),
                "updated_at": datetime.now(timezone.utc),
            }
            self.users.append(u)
            return dict(u)

        if "update public.users set is_admin = true where id = %s" in q:
            uid = str(p[0])
            u = next((x for x in self.users if x["id"] == uid), None)
            if u:
                u["is_admin"] = True
            return dict(u) if u else None

        if "from public.refresh_tokens rt join public.users u" in q:
            rt = next((x for x in self.refresh_tokens if x["token_hash"] == p[0]), None)
            if not rt:
                return None
            u = next((x for x in self.users if x["id"] == rt["user_id"]), None)
            if not u:
                return None
            return {**rt, "status": u["status"], "suspended_reason": u["suspended_reason"]}

        if "from public.users where id = %s" in q:
            u = next((x for x in self.users if x["id"] == str(p[0])), None)
            return dict(u) if u else None

        if "update public.users set full_name = %s" in q:
            uid = str(p[5])
            u = next((x for x in self.users if x["id"] == uid), None)
            if not u:
                return None
            u.update(
                {
                    "full_name": p[0],
                    "department": p[1],
                    "academic_year": p[2],
                    "avatar_url": p[3],
                    "expected_graduation_year": p[4],
                    "reverify_required": False,
                }
            )
            return dict(u)

        if "update public.users set academic_year = %s" in q:
            uid = str(p[2])
            u = next((x for x in self.users if x["id"] == uid), None)
            if not u:
                return None
            u.update(
                {
                    "academic_year": p[0],
                    "expected_graduation_year": p[1],
                    "reverify_required": False,
                }
            )
            return dict(u)

        if "select id from public.categories where id = %s" in q:
            c = next((x for x in self.categories if x["id"] == str(p[0])), None)
            return dict(c) if c else None

        if "insert into public.listings" in q:
            now = datetime.now(timezone.utc)
            row = {
                "id": str(uuid.uuid4()),
                "seller_id": str(p[0]),
                "category_id": str(p[1]),
                "title": p[2],
                "description": p[3],
                "price_inr": p[4],
                "condition": p[5],
                "status": "available",
                "moderation_status": "visible",
                "removed_reason": None,
                "deleted_at": None,
                "expires_at": p[6],
                "created_at": now,
                "updated_at": now,
            }
            self.listings.append(row)
            return dict(row)

        if "insert into public.listing_images" in q:
            row = {
                "id": str(uuid.uuid4()),
                "listing_id": str(p[0]),
                "storage_path": p[1],
                "thumb_path": p[2],
                "position": p[3],
            }
            self.listing_images.append(row)
            return dict(row)

        if "from public.listings l join public.categories" in q:
            l = next((x for x in self.listings if x["id"] == str(p[0])), None)
            if not l:
                return None
            c = next((x for x in self.categories if x["id"] == l["category_id"]), {})
            u = next((x for x in self.users if x["id"] == l["seller_id"]), {})
            return {
                **l,
                "category_name": c.get("name", ""),
                "category_slug": c.get("slug", ""),
                "seller_name": u.get("full_name") or "Student",
                "seller_department": u.get("department") or "",
                "seller_academic_year": u.get("academic_year") or "1st Year",
                "seller_avatar_url": u.get("avatar_url"),
                "seller_status": u.get("status", "active"),
            }

        if "select id from public.listings where id = %s and deleted_at is null" in q:
            l = next(
                (
                    x
                    for x in self.listings
                    if x["id"] == str(p[0])
                    and x["deleted_at"] is None
                    and x["moderation_status"] == "visible"
                ),
                None,
            )
            return {"id": l["id"]} if l else None

        if "from public.listings where id = %s" in q:
            l = next((x for x in self.listings if x["id"] == str(p[0])), None)
            return dict(l) if l else None

        if "update public.listings set status = %s where id = %s" in q:
            l = next((x for x in self.listings if x["id"] == str(p[1])), None)
            if l:
                l["status"] = p[0]
            return dict(l) if l else None

        if "update public.listings set " in q and "returning *" in q:
            lid = str(p[-1])
            l = next((x for x in self.listings if x["id"] == lid), None)
            if not l:
                return None
            set_part = q.split("set ", 1)[1].split(" where ", 1)[0]
            cols = [seg.split("=")[0].strip() for seg in set_part.split(",")]
            for col, val in zip(cols, p[:-1]):
                l[col] = val
            return dict(l)

        if "from public.conversations where listing_id = %s and buyer_id = %s" in q:
            c = next(
                (
                    x
                    for x in self.conversations
                    if x["listing_id"] == str(p[0]) and x["buyer_id"] == str(p[1])
                ),
                None,
            )
            return dict(c) if c else None

        if "insert into public.conversations" in q:
            existing = next(
                (
                    x
                    for x in self.conversations
                    if x["listing_id"] == str(p[0]) and x["buyer_id"] == str(p[1])
                ),
                None,
            )
            if existing:
                return dict(existing)
            now = datetime.now(timezone.utc)
            row = {
                "id": str(uuid.uuid4()),
                "listing_id": str(p[0]),
                "buyer_id": str(p[1]),
                "seller_id": str(p[2]),
                "last_message_at": None,
                "last_message_preview": None,
                "buyer_last_read_at": now,
                "seller_last_read_at": now,
                "created_at": now,
            }
            self.conversations.append(row)
            return dict(row)

        if "from public.conversations where id = %s" in q:
            c = next((x for x in self.conversations if x["id"] == str(p[0])), None)
            return dict(c) if c else None

        if "insert into public.messages" in q:
            now = datetime.now(timezone.utc)
            convo_id = str(p[0])
            sender_id = str(p[1])
            msg = {
                "id": str(uuid.uuid4()),
                "conversation_id": convo_id,
                "sender_id": sender_id,
                "body": p[2],
                "created_at": now,
            }
            self.messages.append(msg)
            # Emulate trg_message_insert trigger
            for conv in self.conversations:
                if conv["id"] == convo_id:
                    conv["last_message_at"] = now
                    conv["last_message_preview"] = p[2][:120]
                    if sender_id == conv["buyer_id"]:
                        conv["buyer_last_read_at"] = now
                    elif sender_id == conv["seller_id"]:
                        conv["seller_last_read_at"] = now
            return dict(msg)

        if "from public.reports where reporter_id = %s" in q:
            r = next(
                (
                    x
                    for x in self.reports
                    if x["reporter_id"] == str(p[0])
                    and x["target_type"] == p[1]
                    and x["target_id"] == str(p[2])
                    and x["status"] == "open"
                ),
                None,
            )
            return dict(r) if r else None

        if "insert into public.reports" in q:
            row = {
                "id": str(uuid.uuid4()),
                "reporter_id": str(p[0]),
                "target_type": p[1],
                "target_id": str(p[2]),
                "reason": p[3],
                "notes": p[4],
                "status": "open",
                "resolved_by": None,
                "resolution_notes": None,
                "created_at": datetime.now(timezone.utc),
                "resolved_at": None,
            }
            self.reports.append(row)
            return dict(row)

        if "from public.reports where id = %s" in q:
            r = next((x for x in self.reports if x["id"] == str(p[0])), None)
            return dict(r) if r else None

        if "update public.reports set status = %s" in q:
            r = next((x for x in self.reports if x["id"] == str(p[3])), None)
            if r:
                r["status"] = p[0]
                r["resolved_by"] = p[1]
                r["resolution_notes"] = p[2]
                r["resolved_at"] = datetime.now(timezone.utc)
            return dict(r) if r else None

        return None

    async def fetch_all(
        self, query: str, params: tuple | list | None = None
    ) -> list[dict[str, Any]]:
        p = list(params or [])
        q = " ".join(query.split()).lower()

        if "from public.categories" in q:
            return [dict(c) for c in self.categories]

        if "from public.search_listings" in q or "from public.listings l join public.categories c" in q:
            rows = [
                l
                for l in self.listings
                if l["status"] == "available"
                and l["moderation_status"] == "visible"
                and l["deleted_at"] is None
            ]
            if "from public.search_listings" in q and len(p) >= 8:
                q_str, cat_slug, cond, min_p, max_p, sort_by, page, page_size = p[:8]
                if cat_slug:
                    cat = next((x for x in self.categories if x["slug"] == cat_slug), None)
                    rows = [l for l in rows if cat and l["category_id"] == cat["id"]]
                if cond:
                    rows = [l for l in rows if l["condition"] == cond]
                if min_p is not None:
                    rows = [l for l in rows if l["price_inr"] >= min_p]
                if max_p is not None:
                    rows = [l for l in rows if l["price_inr"] <= max_p]
                if q_str:
                    ql = q_str.lower()
                    rows = [
                        l
                        for l in rows
                        if ql in l["title"].lower() or ql in l["description"].lower()
                    ]
                if sort_by == "price_asc":
                    rows = sorted(rows, key=lambda l: l["price_inr"])
                elif sort_by == "price_desc":
                    rows = sorted(rows, key=lambda l: l["price_inr"], reverse=True)
                total = len(rows)
                start = (max(1, int(page)) - 1) * int(page_size)
                rows = rows[start : start + int(page_size)]
            else:
                total = len(rows)

            out = []
            for l in rows:
                c = next((x for x in self.categories if x["id"] == l["category_id"]), {})
                u = next((x for x in self.users if x["id"] == l["seller_id"]), {})
                out.append(
                    {
                        **l,
                        "category_name": c.get("name", ""),
                        "category_slug": c.get("slug", ""),
                        "seller_name": u.get("full_name") or "Student",
                        "seller_department": u.get("department") or "",
                        "seller_academic_year": u.get("academic_year") or "1st Year",
                        "seller_avatar_url": None,
                        "cover_storage_path": None,
                        "cover_thumb_path": None,
                        "total_count": total,
                    }
                )
            return out

        if "from public.listing_images" in q:
            return [dict(i) for i in self.listing_images if i["listing_id"] == str(p[0])]

        if "from public.messages where conversation_id = %s" in q:
            return [dict(m) for m in self.messages if m["conversation_id"] == str(p[0])]

        if "update public.users set reverify_required = true" in q:
            return []

        if "from public.listings l where l.status = 'available'" in q:
            now, soon, cutoff = p[0], p[1], p[2]
            out = []
            for l in self.listings:
                if (
                    l["status"] == "available"
                    and l["moderation_status"] == "visible"
                    and l["deleted_at"] is None
                    and now < l["expires_at"] <= soon
                ):
                    already = any(
                        n.get("user_id") == l["seller_id"]
                        and n.get("type") == "listing_expiring"
                        and n.get("link") == f"/listings/{l['id']}"
                        and n.get("created_at", now) > cutoff
                        for n in self.notifications
                    )
                    if not already:
                        out.append(dict(l))
            return out

        return []

    async def execute(self, query: str, params: tuple | list | None = None) -> None:
        p = list(params or [])
        q = " ".join(query.split()).lower()

        if "update public.otp_codes set consumed_at = now() where email = %s" in q:
            for o in self.otp_codes:
                if o["email"] == p[0] and o["consumed_at"] is None:
                    o["consumed_at"] = datetime.now(timezone.utc)
        elif "insert into public.otp_codes" in q:
            self.otp_codes.append(
                {
                    "id": str(uuid.uuid4()),
                    "email": p[0],
                    "code_hash": p[1],
                    "attempts": 0,
                    "expires_at": p[2],
                    "consumed_at": None,
                    "created_at": datetime.now(timezone.utc),
                }
            )
        elif "update public.otp_codes set attempts = %s" in q:
            for o in self.otp_codes:
                if o["id"] == p[1]:
                    o["attempts"] = p[0]
        elif "update public.otp_codes set consumed_at = now() where id = %s" in q:
            for o in self.otp_codes:
                if o["id"] == p[0]:
                    o["consumed_at"] = datetime.now(timezone.utc)
        elif "insert into public.refresh_tokens" in q:
            self.refresh_tokens.append(
                {
                    "id": str(uuid.uuid4()),
                    "user_id": str(p[0]),
                    "token_hash": p[1],
                    "expires_at": p[2],
                    "revoked_at": None,
                }
            )
        elif "update public.refresh_tokens set revoked_at = now() where token_hash = %s" in q:
            for rt in self.refresh_tokens:
                if rt["token_hash"] == p[0]:
                    rt["revoked_at"] = datetime.now(timezone.utc)
        elif "update public.refresh_tokens set revoked_at = now() where id = %s" in q:
            for rt in self.refresh_tokens:
                if rt["id"] == p[0]:
                    rt["revoked_at"] = datetime.now(timezone.utc)
        elif "update public.refresh_tokens set revoked_at = now() where user_id = %s" in q:
            for rt in self.refresh_tokens:
                if rt["user_id"] == str(p[0]) and rt["revoked_at"] is None:
                    rt["revoked_at"] = datetime.now(timezone.utc)
        elif "insert into public.saved_listings" in q:
            uid, lid = str(p[0]), str(p[1])
            if not any(
                s["user_id"] == uid and s["listing_id"] == lid
                for s in self.saved_listings
            ):
                self.saved_listings.append({"user_id": uid, "listing_id": lid})
        elif "delete from public.saved_listings" in q:
            uid, lid = str(p[0]), str(p[1])
            self.saved_listings = [
                s
                for s in self.saved_listings
                if not (s["user_id"] == uid and s["listing_id"] == lid)
            ]
        elif "delete from public.listing_images where listing_id = %s" in q:
            self.listing_images = [
                i for i in self.listing_images if i["listing_id"] != str(p[0])
            ]
        elif "update public.listings set deleted_at = now() where id = %s" in q:
            for l in self.listings:
                if l["id"] == str(p[0]):
                    l["deleted_at"] = datetime.now(timezone.utc)
        elif "update public.listings set moderation_status = 'removed'" in q:
            for l in self.listings:
                if l["id"] == str(p[1]):
                    l["moderation_status"] = "removed"
                    l["removed_reason"] = p[0]
        elif "insert into public.notifications" in q:
            notif_type = "listing_removed" if "'listing_removed'" in q else "listing_expiring" if "'listing_expiring'" in q else "general"
            link = p[2] if len(p) > 2 else "/activity"
            self.notifications.append(
                {
                    "id": str(uuid.uuid4()),
                    "user_id": str(p[0]),
                    "type": notif_type,
                    "body": p[1],
                    "link": link,
                    "created_at": datetime.now(timezone.utc),
                }
            )
        elif "insert into public.admin_audit_log" in q:
            self.admin_audit_log.append(
                {
                    "id": str(uuid.uuid4()),
                    "admin_id": str(p[0]),
                    "action": p[1],
                    "target_type": p[2],
                    "target_id": str(p[3]),
                    "reason": p[4],
                }
            )
        elif "update public.users set status = 'suspended'" in q:
            for u in self.users:
                if u["id"] == str(p[1]):
                    u["status"] = "suspended"
                    u["suspended_reason"] = p[0]
        elif "update public.conversations set buyer_last_read_at = %s" in q:
            convo_id = str(p[1])
            for conv in self.conversations:
                if conv["id"] == convo_id:
                    conv["buyer_last_read_at"] = p[0]
        elif "update public.conversations set seller_last_read_at = %s" in q:
            convo_id = str(p[1])
            for conv in self.conversations:
                if conv["id"] == convo_id:
                    conv["seller_last_read_at"] = p[0]
        elif "delete from public.otp_codes where created_at < %s" in q:
            self.otp_codes = [o for o in self.otp_codes if o["created_at"] >= p[0]]
        elif "delete from public.rate_limits where window_start < %s" in q:
            self.rate_limits = {
                k: v for k, v in self.rate_limits.items() if v[1] >= p[0]
            }
        elif "delete from public.refresh_tokens" in q:
            now_dt, revoked_cutoff = p[0], p[1]
            self.refresh_tokens = [
                rt
                for rt in self.refresh_tokens
                if not (
                    rt["expires_at"] < now_dt
                    or (rt["revoked_at"] is not None and rt["revoked_at"] < revoked_cutoff)
                )
            ]


def make_token(user_id: str) -> str:
    return create_access_token(
        user_id,
        Settings(jwt_secret=TEST_JWT_SECRET, access_token_minutes=30),
    )


@pytest.fixture()
def fake_db() -> FakePostgresDB:
    return FakePostgresDB()


@pytest.fixture()
def client(fake_db: FakePostgresDB, tmp_path) -> TestClient:
    _get_cached_storage.cache_clear()
    test_settings = Settings(
        _env_file=None,
        database_url="postgresql://fake/fake",
        jwt_secret=TEST_JWT_SECRET,
        allowed_email_domains="heritageit.edu.in",
        allow_dev_otp_log=True,
        allow_dev_login=False,
        cron_secret="cron-secret-123",
        storage_backend="local",
        upload_dir=str(tmp_path / "uploads"),
    )
    app.dependency_overrides[get_settings] = lambda: test_settings
    app.dependency_overrides[get_db] = lambda: fake_db
    with TestClient(app) as tc:
        yield tc
    app.dependency_overrides.clear()
    _get_cached_storage.cache_clear()
