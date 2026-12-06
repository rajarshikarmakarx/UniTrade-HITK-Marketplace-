from __future__ import annotations

from typing import Any
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from api.core.config import get_settings


class Database:
    """Async PostgreSQL wrapper backed by psycopg_pool."""

    def __init__(self, dsn: str) -> None:
        self.dsn = dsn
        self.pool: AsyncConnectionPool | None = None

    async def open(self) -> None:
        if self.pool is None:
            self.pool = AsyncConnectionPool(
                conninfo=self.dsn,
                min_size=1,
                max_size=10,
                kwargs={"row_factory": dict_row},
                open=False,
            )
            await self.pool.open()

    async def close(self) -> None:
        if self.pool is not None:
            await self.pool.close()
            self.pool = None

    async def fetch_one(
        self, query: str, params: tuple[Any, ...] | list[Any] | None = None
    ) -> dict[str, Any] | None:
        if self.pool is None:
            await self.open()
        assert self.pool is not None
        async with self.pool.connection() as conn:
            async with conn.cursor() as cur:
                await cur.execute(query, params or ())
                row = await cur.fetchone()
                return dict(row) if row is not None else None

    async def fetch_all(
        self, query: str, params: tuple[Any, ...] | list[Any] | None = None
    ) -> list[dict[str, Any]]:
        if self.pool is None:
            await self.open()
        assert self.pool is not None
        async with self.pool.connection() as conn:
            async with conn.cursor() as cur:
                await cur.execute(query, params or ())
                rows = await cur.fetchall()
                return [dict(r) for r in rows]

    async def execute(
        self, query: str, params: tuple[Any, ...] | list[Any] | None = None
    ) -> None:
        if self.pool is None:
            await self.open()
        assert self.pool is not None
        async with self.pool.connection() as conn:
            async with conn.cursor() as cur:
                await cur.execute(query, params or ())

    async def fetch_val(
        self, query: str, params: tuple[Any, ...] | list[Any] | None = None
    ) -> Any:
        row = await self.fetch_one(query, params)
        if not row:
            return None
        return next(iter(row.values()))


_db_instance: Database | None = None


def get_db_instance() -> Database:
    global _db_instance
    if _db_instance is None:
        _db_instance = Database(get_settings().database_url)
    return _db_instance


async def get_db() -> Database:
    return get_db_instance()
