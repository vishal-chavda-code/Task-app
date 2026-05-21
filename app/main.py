"""FastAPI app entrypoint."""

from __future__ import annotations

import logging
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.db import init_db
from app.routes import gantt as gantt_routes
from app.routes import ingest as ingest_routes
from app.routes import items as items_routes
from app.routes import projects as projects_routes

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)

settings = get_settings()

app = FastAPI(title="Task-app", version="0.2.0")

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "frontend" / "dist"

init_db()

app.include_router(projects_routes.router)
app.include_router(items_routes.router)
app.include_router(ingest_routes.router)
app.include_router(gantt_routes.router)

if settings.ai_enabled:
    from app.routes import ai as ai_routes  # noqa: WPS433 — conditional import

    app.include_router(ai_routes.router)


@app.get("/healthz")
def healthz() -> dict:
    return {
        "status": "ok",
        "ai_enabled": settings.ai_enabled,
        "ai_status": settings.ai_status,
    }


# ---------- SPA serving ----------
#
# In production: `npm run build` writes the Vite bundle to frontend/dist/.
# This block mounts the assets folder and adds a catch-all that returns
# index.html so client-side routes work. In development, run Vite separately
# (it proxies API calls to this server) — the catch-all just 404s harmlessly
# when dist/ doesn't exist.

if (DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=str(DIST / "assets")), name="assets")


@app.get("/{full_path:path}", include_in_schema=False)
def spa_fallback(full_path: str):
    if not DIST.exists():
        return {"detail": "frontend not built — run `npm run build` in frontend/"}
    candidate = DIST / full_path
    if candidate.is_file():
        return FileResponse(candidate)
    index = DIST / "index.html"
    if index.is_file():
        return FileResponse(index)
    return {"detail": "frontend not built — run `npm run build` in frontend/"}
