from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any, AsyncIterator
from psycopg import AsyncConnection
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from api.core.config import get_settings


class _ConnectionRunner:
    """Runs queries against a single checked-out psycopg connection."""

    def __init__(self, conn: AsyncConnection[Any]) -> None:
        self._conn = conn

    async def fetch_one(
        self, query: str, params: tuple[Any, ...] | list[Any] | None = None
    ) -> dict[str, Any] | None:
        async with self._conn.cursor() as cur:
            if params is None:
                await cur.execute(query)
            else:
                await cur.execute(query, params)
            row = await cur.fetchone()
            return dict(row) if row is not None else None

    async def fetch_all(
        self, query: str, params: tuple[Any, ...] | list[Any] | None = None
    ) -> list[dict[str, Any]]:
        async with self._conn.cursor() as cur:
            if params is None:
                await cur.execute(query)
            else:
                await cur.execute(query, params)
            rows = await cur.fetchall()
            return [dict(r) for r in rows]

    async def execute(
        self, query: str, params: tuple[Any, ...] | list[Any] | None = None
    ) -> None:
        async with self._conn.cursor() as cur:
            if params is None:
                await cur.execute(query)
            else:
                await cur.execute(query, params)

    async def fetch_val(
        self, query: str, params: tuple[Any, ...] | list[Any] | None = None
    ) -> Any:
        row = await self.fetch_one(query, params)
        if not row:
            return None
        return next(iter(row.values()))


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

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[_ConnectionRunner]:
        """Acquire one connection and wrap all queries inside an atomic transaction."""
        if self.pool is None:
            await self.open()
        assert self.pool is not None
        async with self.pool.connection() as conn:
            async with conn.transaction():
                yield _ConnectionRunner(conn)

    async def fetch_one(
        self, query: str, params: tuple[Any, ...] | list[Any] | None = None
    ) -> dict[str, Any] | None:
        if self.pool is None:
            await self.open()
        assert self.pool is not None
        async with self.pool.connection() as conn:
            return await _ConnectionRunner(conn).fetch_one(query, params)

    async def fetch_all(
        self, query: str, params: tuple[Any, ...] | list[Any] | None = None
    ) -> list[dict[str, Any]]:
        if self.pool is None:
            await self.open()
        assert self.pool is not None
        async with self.pool.connection() as conn:
            return await _ConnectionRunner(conn).fetch_all(query, params)

    async def execute(
        self, query: str, params: tuple[Any, ...] | list[Any] | None = None
    ) -> None:
        if self.pool is None:
            await self.open()
        assert self.pool is not None
        async with self.pool.connection() as conn:
            await _ConnectionRunner(conn).execute(query, params)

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
