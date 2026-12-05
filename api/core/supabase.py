from __future__ import annotations

from typing import Any
import httpx
from fastapi import HTTPException, status

from api.core.config import Settings, get_settings


class SupabaseClient:
    """Lightweight async PostgREST + Auth Admin client using httpx."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.base_url = settings.supabase_url.rstrip("/")
        self.service_key = settings.supabase_service_role_key

    def _headers(self, prefer: str | None = None) -> dict[str, str]:
        if not self.base_url or not self.service_key:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Supabase server configuration is missing.",
            )
        headers = {
            "apikey": self.service_key,
            "Authorization": f"Bearer {self.service_key}",
            "Content-Type": "application/json",
        }
        if prefer:
            headers["Prefer"] = prefer
        return headers

    async def select(
        self,
        table: str,
        params: dict[str, str] | None = None,
        single: bool = False,
    ) -> Any:
        headers = self._headers(
            prefer="return=representation" if not single else None
        )
        if single:
            headers["Accept"] = "application/vnd.pgrst.object+json"
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.base_url}/rest/v1/{table}",
                headers=headers,
                params=params or {},
            )
        if single and resp.status_code == 406:
            return None
        if resp.status_code >= 400:
            raise HTTPException(status_code=502, detail=f"Database error: {resp.text}")
        return resp.json()

    async def count(self, table: str, params: dict[str, str] | None = None) -> int:
        headers = self._headers(prefer="count=exact")
        headers["Range"] = "0-0"
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.base_url}/rest/v1/{table}",
                headers=headers,
                params=params or {"select": "id"},
            )
        if resp.status_code >= 400:
            raise HTTPException(status_code=502, detail=f"Database count error: {resp.text}")
        content_range = resp.headers.get("content-range", "0/0")
        total = content_range.split("/")[-1]
        return int(total) if total.isdigit() else 0

    async def insert(
        self,
        table: str,
        payload: dict[str, Any] | list[dict[str, Any]],
        upsert: bool = False,
        on_conflict: str | None = None,
    ) -> Any:
        prefer = "return=representation"
        if upsert:
            prefer = "resolution=merge-duplicates,return=representation"
        params = {"on_conflict": on_conflict} if on_conflict else None
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"{self.base_url}/rest/v1/{table}",
                headers=self._headers(prefer=prefer),
                params=params,
                json=payload,
            )
        if resp.status_code >= 400:
            raise HTTPException(status_code=400, detail=f"Insert failed: {resp.text}")
        return resp.json()

    async def update(
        self,
        table: str,
        params: dict[str, str],
        payload: dict[str, Any],
    ) -> Any:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.patch(
                f"{self.base_url}/rest/v1/{table}",
                headers=self._headers(prefer="return=representation"),
                params=params,
                json=payload,
            )
        if resp.status_code >= 400:
            raise HTTPException(status_code=400, detail=f"Update failed: {resp.text}")
        return resp.json()

    async def delete(self, table: str, params: dict[str, str]) -> Any:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.delete(
                f"{self.base_url}/rest/v1/{table}",
                headers=self._headers(prefer="return=representation"),
                params=params,
            )
        if resp.status_code >= 400:
            raise HTTPException(status_code=400, detail=f"Delete failed: {resp.text}")
        return resp.json()

    async def rpc(self, fn_name: str, payload: dict[str, Any]) -> Any:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"{self.base_url}/rest/v1/rpc/{fn_name}",
                headers=self._headers(),
                json=payload,
            )
        if resp.status_code >= 400:
            raise HTTPException(status_code=502, detail=f"RPC failed: {resp.text}")
        return resp.json()

    async def delete_storage_objects(self, bucket: str, paths: list[str]) -> None:
        if not paths:
            return
        async with httpx.AsyncClient(timeout=10.0) as client:
            await client.request(
                "DELETE",
                f"{self.base_url}/storage/v1/object/{bucket}",
                headers=self._headers(),
                json={"prefixes": paths},
            )

    async def delete_auth_user(self, user_id: str) -> None:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.delete(
                f"{self.base_url}/auth/v1/admin/users/{user_id}",
                headers=self._headers(),
            )
        if resp.status_code >= 400 and resp.status_code != 404:
            raise HTTPException(status_code=502, detail="Failed to delete auth user")


def get_supabase() -> SupabaseClient:
    return SupabaseClient(get_settings())
