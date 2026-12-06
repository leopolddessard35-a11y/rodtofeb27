"""FastAPI entry point. Serves the API and the compiled frontend on one port."""
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import REPO_ROOT, get_settings
from .db import init_db
from .routers import imports, workouts, settings as settings_router

DIST = REPO_ROOT / "frontend" / "dist"


def create_app() -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        init_db()
        yield

    app = FastAPI(title="RoadToFeb27", lifespan=lifespan)
    app.include_router(settings_router.router)
    app.include_router(imports.router)
    app.include_router(workouts.router)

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
