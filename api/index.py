from __future__ import annotations

from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware

from api.core.config import get_settings
from api.core.db import Database, get_db, get_db_instance
from api.core.migrations import run_migrations
from api.routers import admin, auth, conversations, cron, listings, profile, reports

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if get_db in _app.dependency_overrides:
        yield
        return
    db = get_db_instance()
    try:
        await db.open()
        await run_migrations(db)
    except Exception:
        # Allow app startup even if DB isn't reachable yet (e.g., local tooling)
        pass
    yield
    await db.close()


app = FastAPI(
    title="UniTrade Campus Marketplace API",
    version="1.0.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health(db: Database = Depends(get_db)) -> dict[str, str]:
    try:
        ok = await db.fetch_val("SELECT 1")
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database unavailable.",
        ) from exc
    if ok != 1:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database healthcheck failed.",
        )
    return {"status": "ok", "service": "unitrade-api", "database": "ok"}


app.include_router(auth.router, prefix="/api")
app.include_router(profile.router, prefix="/api")
app.include_router(listings.router, prefix="/api")
app.include_router(conversations.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(cron.router, prefix="/api")
