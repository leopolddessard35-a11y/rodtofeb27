"""Daily SQLite snapshot (consistent online copy via sqlite3 backup API), keeping the last N."""
import logging
import sqlite3
from datetime import date
from pathlib import Path

from ..config import get_settings

log = logging.getLogger(__name__)
KEEP = 14


def backup_dir() -> Path:
    cfg = get_settings()
    return cfg.inbox_dir / "Sauvegardes" if cfg.inbox_dir.parent.is_dir() else cfg.data_dir / "backups"


def backup_db(dest: Path, day: date, keep: int = KEEP) -> Path | None:
    """Write today's snapshot if missing. Returns its path, or None if it already existed."""
    dest.mkdir(parents=True, exist_ok=True)
    target = dest / f"roadtofeb27-{day.isoformat()}.sqlite"
    if target.exists():
        return None
    src = sqlite3.connect(get_settings().db_path)
    out = sqlite3.connect(target)
    try:
        src.backup(out)
    finally:
        out.close()
        src.close()
    for old in sorted(dest.glob("roadtofeb27-*.sqlite"))[:-keep]:
        old.unlink()
    log.info("Sauvegarde : %s", target)
    return target


def last_backup() -> str | None:
    files = sorted(backup_dir().glob("roadtofeb27-*.sqlite")) if backup_dir().is_dir() else []
    return files[-1].stem.removeprefix("roadtofeb27-") if files else None
