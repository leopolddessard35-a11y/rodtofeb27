"""FastAPI entry point. Serves the API and the compiled frontend on one port."""
import asyncio
import logging
from contextlib import asynccontextmanager, suppress
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import REPO_ROOT, get_settings
from .db import get_engine, init_db
from .routers import dashboard, garmin, imports, nutrition, recommendations, workouts, settings as settings_router

DIST = REPO_ROOT / "frontend" / "dist"


log = logging.getLogger("roadtofeb27")


def _sync_once() -> None:
    from sqlmodel import Session

    from .services.garmin_sync import run_sync, tokens_present

    if tokens_present():
        with Session(get_engine()) as s:
            run_sync(s)


async def _garmin_loop() -> None:
    """Sync at startup, then every `garmin_sync_minutes` while the server runs."""
    while True:
        try:
            await asyncio.to_thread(_sync_once)
        except Exception as e:  # never kill the server for Garmin
            log.warning("Garmin background sync: %s", e)
        await asyncio.sleep(get_settings().garmin_sync_minutes * 60)


def create_app() -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        init_db()
        task = None
        if not get_settings().disable_background:
            task = asyncio.create_task(_garmin_loop())
        yield
        if task:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task

    app = FastAPI(title="RoadToFeb27", lifespan=lifespan)
    app.include_router(settings_router.router)
    app.include_router(imports.router)
    app.include_router(workouts.router)
    app.include_router(nutrition.router)
    app.include_router(garmin.router)
    app.include_router(recommendations.router)
    app.include_router(dashboard.router)

    @app.get("/api/health")
    def health() -> dict:
        return {"ok": True}

    if DIST.exists():
        app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

        @app.get("/{path:path}", include_in_schema=False)
        def spa(path: str):
            f = DIST / path
            if path and f.is_file() and DIST in f.resolve().parents:
                return FileResponse(f)
            return FileResponse(DIST / "index.html")

    return app


app = create_app()
