"""Automatic Liftosaur import (CSV export or JSON backup) from watched folders (iCloud Drive/RoadToFeb27, Downloads).

Already-imported files are recognised by their content hash, so scanning is idempotent.
"""
import logging
from pathlib import Path

from sqlmodel import Session

from ..db import kv_set
from ..models import now
from .liftosaur_json import import_liftosaur_any

log = logging.getLogger(__name__)
MAX_BYTES = 20 * 1024 * 1024


def _candidates(folder: Path, dedicated: bool) -> list[Path]:
    try:
        if not folder.is_dir():
            return []
        files = [p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in (".csv", ".json")]
    except OSError as e:  # e.g. macOS privacy refusal on Downloads / iCloud Drive
        log.info("Dossier %s illisible : %s", folder, e)
        return []
    if not dedicated:
        files = [p for p in files if "liftosaur" in p.name.lower()]
    return sorted(f for f in files if f.stat().st_size <= MAX_BYTES)


def scan_folders(session: Session, folders: list[Path], dedicated: list[Path] | None = None) -> dict:
    dedicated_set = {Path(d).resolve() for d in (dedicated if dedicated is not None else folders[:1])}
    files = added = 0
    for folder in folders:
        folder = Path(folder)
        is_dedicated = folder.exists() and folder.resolve() in dedicated_set
        for path in _candidates(folder, is_dedicated):
            try:
                res = import_liftosaur_any(session, path.read_bytes(), path.name)
            except (ValueError, OSError) as e:
                log.info("Auto-import: %s ignoré (%s)", path.name, e)
                continue
            if res.already_imported:
                continue
            files += 1
            added += res.workouts_added
            log.info("Auto-import: %s → %s séance(s)", path.name, res.workouts_added)
    if files:
        kv_set(session, "last_auto_import", {"at": now().isoformat(), "workouts_added": added})
        session.commit()
    return {"files": files, "workouts_added": added}
