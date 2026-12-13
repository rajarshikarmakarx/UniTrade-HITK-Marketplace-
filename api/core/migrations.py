from __future__ import annotations

import asyncio
import logging
from pathlib import Path

from api.core.db import Database, get_db_instance

logger = logging.getLogger("unitrade.migrations")

MIGRATIONS_DIR = Path(__file__).resolve().parents[2] / "db" / "migrations"


async def run_migrations(db: Database, migrations_dir: Path = MIGRATIONS_DIR) -> list[str]:
    """Apply unapplied SQL migrations in filename order inside transactions."""
    if not migrations_dir.is_dir():
        return []

    files = sorted(p for p in migrations_dir.iterdir() if p.suffix == ".sql")
    if not files:
        return []

    await db.execute(
        """
        CREATE TABLE IF NOT EXISTS public.schema_migrations (
          filename text PRIMARY KEY,
          applied_at timestamptz NOT NULL DEFAULT now()
        )
        """
    )
    rows = await db.fetch_all("SELECT filename FROM public.schema_migrations")
    applied = {str(r["filename"]) for r in rows}

    newly_applied: list[str] = []
    for path in files:
        if path.name in applied:
            continue
        sql = path.read_text(encoding="utf-8")
        async with db.transaction() as tx:
            await tx.execute(sql)
            await tx.execute(
                "INSERT INTO public.schema_migrations (filename) VALUES (%s)",
                (path.name,),
            )
        newly_applied.append(path.name)
        logger.info("Applied database migration: %s", path.name)

    return newly_applied


async def _main() -> None:
    db = get_db_instance()
    await db.open()
    try:
        applied = await run_migrations(db)
        print(f"Applied migrations: {applied or 'none (up to date)'}")
    finally:
        await db.close()


if __name__ == "__main__":
    asyncio.run(_main())
