from dataclasses import asdict

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from sqlmodel import Session

from ..config import get_settings
from ..db import get_session, kv_get
from ..services.auto_import import MAX_BYTES, scan_folders
from ..services.liftosaur_json import import_liftosaur_any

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


@router.get("/status")
def import_status(session: Session = Depends(get_session)) -> dict:
    cfg = get_settings()
    return {"inbox_ready": cfg.inbox_dir.is_dir(), "last_auto_import": kv_get(session, "last_auto_import")}


@router.post("/scan")
def scan_now(session: Session = Depends(get_session)) -> dict:
    cfg = get_settings()
    res = scan_folders(session, [cfg.inbox_dir, cfg.downloads_dir], dedicated=[cfg.inbox_dir], force=True)
    return {**res, "inbox_ready": cfg.inbox_dir.is_dir()}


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
                info["files"] = sorted(p.name for p in path.iterdir())[:30]
            except OSError as e:
                info["error"] = f"{type(e).__name__}: {e.strerror or e}"
        folders.append(info)
    return {"python": os.path.realpath(sys.executable), "folders": folders}
