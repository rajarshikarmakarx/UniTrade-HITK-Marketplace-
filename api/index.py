from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from api.core.config import get_settings
from api.core.db import get_db_instance
from api.routers import admin, auth, conversations, cron, listings, profile, reports

settings = get_settings()
upload_path = Path(settings.upload_dir)
upload_path.mkdir(parents=True, exist_ok=True)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db = get_db_instance()
    try:
        await db.open()
    except Exception:
        # Allow app startup even if DB isn't reachable yet (e.g., unit tests overriding get_db)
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

app.mount("/api/media", StaticFiles(directory=str(upload_path)), name="media")


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "unitrade-api"}


app.include_router(auth.router, prefix="/api")
app.include_router(profile.router, prefix="/api")
app.include_router(listings.router, prefix="/api")
app.include_router(conversations.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(cron.router, prefix="/api")
