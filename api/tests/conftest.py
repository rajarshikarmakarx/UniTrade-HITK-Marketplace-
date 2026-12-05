from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any
import uuid
import jwt
import pytest
from fastapi.testclient import TestClient

from api.core.config import Settings, get_settings
from api.core.supabase import get_supabase
from api.index import app

TEST_JWT_SECRET = "test-super-secret-jwt-key-at-least-32-chars"


class FakeSupabaseClient:
    """In-memory PostgREST/RPC emulator for fast, deterministic API tests."""

    def __init__(self) -> None:
        self.base_url = "https://fake.supabase.co"
        self.service_key = "fake-service-key"
        self.tables: dict[str, list[dict[str, Any]]] = {
            "profiles": [],
            "categories": [
                {
                    "id": "cat-ed",
                    "name": "Engineering Drawing Kits",
                    "slug": "engineering-drawing-kits",
                    "sort_order": 2,
                },
                {
                    "id": "cat-hostel",
                    "name": "Hostel Essentials",
                    "slug": "hostel-essentials",
                    "sort_order": 1,
                },
            ],
            "listings": [],
            "listing_images": [],
            "conversations": [],
            "messages": [],
            "saved_listings": [],
            "reports": [],
            "admin_audit_log": [],
            "notifications": [],
        }
        self.rate_limits: dict[str, tuple[int, datetime]] = {}
        self.deleted_auth_users: list[str] = []

    def _matches(self, row: dict[str, Any], params: dict[str, str]) -> bool:
        for k, v in params.items():
            if k in ("select", "order", "limit"):
                continue
            if v.startswith("eq."):
                expected = v[3:]
                val = row.get(k)
                if expected == "true":
                    if val is not True:
                        return False
                elif expected == "false":
                    if val is not False:
                        return False
                elif str(val) != expected:
                    return False
            elif v == "is.null":
                if row.get(k) is not None:
                    return False
            elif v.startswith("ilike.*"):
                needle = v[7:-1].lower()
                if needle not in str(row.get(k, "")).lower():
                    return False
            elif v.startswith("lte."):
                val = str(row.get(k, ""))
                if val > v[4:]:
                    return False
        return True

    async def select(
        self, table: str, params: dict[str, str] | None = None, single: bool = False
    ) -> Any:
        rows = [
            dict(r)
            for r in self.tables.get(table, [])
            if self._matches(r, params or {})
        ]
        if single:
            return rows[0] if rows else None
        return rows

    async def count(self, table: str, params: dict[str, str] | None = None) -> int:
        return len(await self.select(table, params=params, single=False))

    async def insert(
        self,
        table: str,
        payload: dict[str, Any] | list[dict[str, Any]],
        upsert: bool = False,
        on_conflict: str | None = None,
    ) -> Any:
        items = payload if isinstance(payload, list) else [payload]
        inserted = []
        for item in items:
            row = dict(item)
            row.setdefault("id", str(uuid.uuid4()))
            row.setdefault("created_at", datetime.now(timezone.utc).isoformat())
            if table == "listings":
                row.setdefault("updated_at", row["created_at"])
            if upsert and on_conflict:
                keys = on_conflict.split(",")
                existing = next(
                    (
                        r
                        for r in self.tables[table]
                        if all(r.get(k) == row.get(k) for k in keys)
                    ),
                    None,
                )
                if existing:
                    existing.update(row)
                    inserted.append(dict(existing))
                    continue
            self.tables[table].append(row)
            inserted.append(dict(row))
        return inserted

    async def update(
        self, table: str, params: dict[str, str], payload: dict[str, Any]
    ) -> Any:
        updated = []
        for row in self.tables.get(table, []):
            if self._matches(row, params):
                row.update(payload)
                updated.append(dict(row))
        return updated

    async def delete(self, table: str, params: dict[str, str]) -> Any:
        kept = []
        deleted = []
        for row in self.tables.get(table, []):
            if self._matches(row, params):
                deleted.append(dict(row))
            else:
                kept.append(row)
        self.tables[table] = kept
        return deleted

    async def rpc(self, fn_name: str, payload: dict[str, Any]) -> Any:
        if fn_name == "check_and_increment_rate_limit":
            key = payload["p_key"]
            max_req = payload["p_max_requests"]
            window = payload["p_window_seconds"]
            now = datetime.now(timezone.utc)
            count, start = self.rate_limits.get(key, (0, now))
            if start + timedelta(seconds=window) <= now:
                count = 1
                start = now
            else:
                count += 1
            self.rate_limits[key] = (count, start)
            return count <= max_req
        return None

    async def delete_auth_user(self, user_id: str) -> None:
        self.deleted_auth_users.append(user_id)


def make_token(user_id: str) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {
            "sub": user_id,
            "aud": "authenticated",
            "exp": int((now + timedelta(hours=1)).timestamp()),
        },
        TEST_JWT_SECRET,
        algorithm="HS256",
    )


@pytest.fixture()
def fake_db() -> FakeSupabaseClient:
    return FakeSupabaseClient()


@pytest.fixture()
def client(fake_db: FakeSupabaseClient) -> TestClient:
    test_settings = Settings(
        supabase_url=fake_db.base_url,
        supabase_anon_key="anon",
        supabase_service_role_key=fake_db.service_key,
        supabase_jwt_secret=TEST_JWT_SECRET,
        allowed_email_domains="heritageit.edu.in",
        cron_secret="cron-secret-123",
    )
    app.dependency_overrides[get_settings] = lambda: test_settings
    app.dependency_overrides[get_supabase] = lambda: fake_db
    with TestClient(app) as tc:
        yield tc
    app.dependency_overrides.clear()
