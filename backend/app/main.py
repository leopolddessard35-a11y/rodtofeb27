"""FastAPI entry point. Serves the API and the compiled frontend on one port."""
import asyncio
import logging
import os
import signal
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import REPO_ROOT, get_settings
from .db import get_engine, init_db
from .routers import (
    auth,
    dashboard,
    export,
    garmin,
    imports,
    notify,
    nutrition,
    program,
    recommendations,
    version,
    weighins,
    widget,
    workouts,
)
from .routers import settings as settings_router
from .services import access

DIST = REPO_ROOT / "frontend" / "dist"


class _ImmutableFiles(StaticFiles):
    """Built assets carry a content hash in their name: the phone can keep them for good."""

    async def get_response(self, path, scope):
        resp = await super().get_response(path, scope)
        if resp.status_code == 200:
            resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp


log = logging.getLogger("roadtofeb27")
UPDATE_HOURS = 6


def _with_session(fn):
    from sqlmodel import Session

    with Session(get_engine()) as s:
        return fn(s)


def _garmin_once() -> None:
    from .services.garmin_sync import run_sync, tokens_present

    if tokens_present():
        _with_session(run_sync)


def _scan_once() -> None:
    from .services.auto_import import scan_folders

    cfg = get_settings()
    _with_session(lambda s: scan_folders(s, [cfg.inbox_dir, cfg.downloads_dir], dedicated=[cfg.inbox_dir]))


def _update_once() -> None:
    from .services.updater import pull_updates

    if pull_updates(REPO_ROOT):
        log.warning("Nouvelle version récupérée : redémarrage.")
        os.kill(os.getpid(), signal.SIGTERM)  # launchd (KeepAlive) relaunches run.sh


def _notify_once() -> None:
    from .services.notify import run_notifications

    _with_session(run_notifications)


def _backup_once() -> None:
    from .config import today
    from .services.backup import backup_db, backup_dir

    backup_db(backup_dir(), today())


async def _every(minutes: float, job) -> None:
    """Run `job` now, then every `minutes`, in a thread. Never crashes the server."""
    while True:
        try:
            await asyncio.to_thread(job)
        except Exception as e:
            log.warning("%s: %s", job.__name__, e)
        await asyncio.sleep(minutes * 60)


def create_app() -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        init_db()
        cfg = get_settings()
        tasks = []
        if not cfg.disable_background:
            tasks.append(asyncio.create_task(_every(cfg.garmin_sync_minutes, _garmin_once)))
            if not cfg.server:  # watched folders live on the Mac (iCloud Drive, Downloads)
                tasks.append(asyncio.create_task(_every(cfg.import_scan_minutes, _scan_once)))
            tasks.append(asyncio.create_task(_every(60, _backup_once)))
            tasks.append(asyncio.create_task(_every(cfg.import_scan_minutes, _notify_once)))
            if cfg.auto_update:
                tasks.append(asyncio.create_task(_every(UPDATE_HOURS * 60, _update_once)))
        yield
        for task in tasks:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task

    hidden = {"docs_url": None, "redoc_url": None, "openapi_url": None} if get_settings().server else {}
    app = FastAPI(title="RoadToFeb27", lifespan=lifespan, **hidden)
    app.add_middleware(GZipMiddleware, minimum_size=500)

    @app.middleware("http")
    async def access_guard(request: Request, call_next):
        if not access.allowed(request):
            return JSONResponse({"detail": "Code d'accès requis."}, status_code=401)
        return await call_next(request)

    app.include_router(auth.router)
    app.include_router(settings_router.router)
    app.include_router(imports.router)
    app.include_router(weighins.router)
    app.include_router(notify.router)
    app.include_router(workouts.router)
    app.include_router(nutrition.router)
    app.include_router(garmin.router)
    app.include_router(recommendations.router)
    app.include_router(dashboard.router)
    app.include_router(program.router)
    app.include_router(export.router)
    app.include_router(widget.router)
    app.include_router(version.router)

    @app.get("/api/health")
    def health() -> dict:
        return {"ok": True}

    if DIST.exists():
        app.mount("/assets", _ImmutableFiles(directory=DIST / "assets"), name="assets")

        @app.get("/{path:path}", include_in_schema=False)
        def spa(path: str):
            if path == "api" or path.startswith("api/"):  # unknown API route: a real 404, not the app page
                raise HTTPException(404, "Route inconnue")
            f = DIST / path
            if path and f.is_file() and DIST in f.resolve().parents:
                return FileResponse(f, headers={"Cache-Control": "no-cache"})
            return FileResponse(DIST / "index.html", headers={"Cache-Control": "no-cache"})

    return app


app = create_app()
