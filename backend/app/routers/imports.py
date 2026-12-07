from dataclasses import asdict

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlmodel import Session

from ..config import get_settings
from ..db import get_session, kv_get
from ..services.auto_import import MAX_BYTES, scan_folders
from ..services.liftosaur_json import import_liftosaur_any
from ..services.liftosaur_text import import_liftosaur_text

router = APIRouter(prefix="/api/import", tags=["import"])


@router.post("/liftosaur")
async def import_liftosaur(file: UploadFile, session: Session = Depends(get_session)) -> dict:
    content = await file.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="Fichier trop gros (20 Mo maximum).")
    try:
        return asdict(import_liftosaur_any(session, content, file.filename))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


class TextIn(BaseModel):
    text: str = Field(max_length=200_000)


@router.post("/liftosaur-text")
def import_liftosaur_pasted(body: TextIn, tasks: BackgroundTasks, session: Session = Depends(get_session)) -> dict:
    try:
        res = asdict(import_liftosaur_text(session, body.text))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    if res["workouts_added"]:
        tasks.add_task(_notify_now)
    return res


def _notify_now() -> None:
    """Mail/push right away rather than at the next 5-minute check."""
    from sqlmodel import Session as S

    from ..db import get_engine
    from ..services.notify import run_notifications

    with S(get_engine()) as s:
        run_notifications(s)


@router.get("/status")
def import_status(session: Session = Depends(get_session)) -> dict:
    cfg = get_settings()
    return {
        "inbox_ready": not cfg.server and cfg.inbox_dir.is_dir(),
        "last_auto_import": kv_get(session, "last_auto_import"),
        "server": cfg.server,
    }


@router.post("/scan")
def scan_now(session: Session = Depends(get_session)) -> dict:
    cfg = get_settings()
    res = scan_folders(session, [cfg.inbox_dir, cfg.downloads_dir], dedicated=[cfg.inbox_dir], force=True)
    return {**res, "inbox_ready": cfg.inbox_dir.is_dir()}


def _probe(p) -> str:
    """Name, plus the reason when a Liftosaur-looking file cannot actually be read."""
    if p.suffix.lower() not in (".csv", ".json"):
        return p.name
    try:
        with p.open("rb") as f:
            f.read(1)
        return p.name
    except OSError as e:
        return f"{p.name} (lecture impossible : {e.strerror or e})"


@router.get("/diagnose")
def diagnose() -> dict:
    """What this server process can really see (names only): helps with macOS privacy refusals."""
    import os
    import sys

    cfg = get_settings()
    folders = []
    for path in (cfg.inbox_dir, cfg.downloads_dir):
        info: dict = {"path": str(path), "exists": path.is_dir(), "error": None, "files": []}
        if info["exists"]:
            try:
                info["files"] = [_probe(p) for p in sorted(path.iterdir())[:30]]
            except OSError as e:
                info["error"] = f"{type(e).__name__}: {e.strerror or e}"
        folders.append(info)
    return {"python": os.path.realpath(sys.executable), "folders": folders}
