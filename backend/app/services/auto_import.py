"""Automatic Liftosaur import (CSV export or JSON backup) from watched folders (iCloud Drive/RoadToFeb27, Downloads).

Already-imported files are recognised by their content hash, so scanning is idempotent. On top of that the
size and modification time of every file seen are remembered: a file that has not changed is not read again,
so months of full exports do not get re-read every five minutes.
"""
import errno
import logging
import shutil
import subprocess
import sys
from pathlib import Path

from sqlalchemy import func
from sqlmodel import Session, select

from ..db import kv_get, kv_set
from ..models import Workout, now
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


def _is_unreadable(folder: Path) -> bool:
    """The folder exists but macOS (privacy rules) refuses to list it: the app must be allowed in Réglages Système."""
    try:
        if not folder.is_dir():
            return False
        next(iter(folder.iterdir()), None)
        return False
    except PermissionError:
        return True
    except OSError:
        return False


def _icloud_placeholders(folder: Path, dedicated: bool) -> list[Path]:
    """Files iCloud lists but has not downloaded to the Mac yet (« .name.json.icloud »)."""
    try:
        names = [p for p in folder.iterdir() if p.is_file() and p.name.startswith(".") and p.suffix == ".icloud"]
    except OSError:
        return []
    out = []
    for p in names:
        real = p.name[1:-len(".icloud")]
        if Path(real).suffix.lower() in (".csv", ".json") and (dedicated or "liftosaur" in real.lower()):
            out.append(p.with_name(real))
    return out


def _allow_materialize() -> None:
    """Let this process read iCloud files that are not downloaded yet (macOS refuses with EDEADLK otherwise)."""
    if sys.platform != "darwin":
        return
    try:
        import ctypes

        libc = ctypes.CDLL(None)
        # IOPOL_TYPE_VFS_MATERIALIZE_DATALESS_FILES = 3, IOPOL_SCOPE_PROCESS = 0, IOPOL_MATERIALIZE_DATALESS_FILES_ON = 2
        libc.setiopolicy_np(3, 0, 2)
    except Exception:  # noqa: BLE001 - best effort, the brctl fallback below still applies
        pass


def _ask_icloud_to_download(path: Path) -> None:
    brctl = shutil.which("brctl")
    if brctl:  # macOS only; harmless if it fails: the next scan retries
        try:
            subprocess.run([brctl, "download", str(path)], timeout=10, check=False, capture_output=True)
        except (OSError, subprocess.SubprocessError):
            pass


SEEN_KEY = "auto_import_seen"


def _signature(path: Path) -> list[int]:
    st = path.stat()
    return [st.st_size, st.st_mtime_ns]


def scan_folders(session: Session, folders: list[Path], dedicated: list[Path] | None = None, force: bool = False) -> dict:
    """`force` re-reads every file (the « Vérifier maintenant » button); the background scan skips unchanged ones."""
    _allow_materialize()
    seen: dict[str, list[int]] = kv_get(session, SEEN_KEY, {})
    seen_now: dict[str, list[int]] = {}
    dedicated_set = {Path(d).resolve() for d in (dedicated if dedicated is not None else folders[:1])}
    files = added = looked = known = waiting = unreadable = 0
    problems: list[str] = []
    for folder in folders:
        folder = Path(folder)
        is_dedicated = folder.exists() and folder.resolve() in dedicated_set
        if _is_unreadable(folder):
            unreadable += 1
            continue
        for pending in _icloud_placeholders(folder, is_dedicated):
            waiting += 1
            _ask_icloud_to_download(pending)
        for path in _candidates(folder, is_dedicated):
            key = str(path)
            try:
                sig = _signature(path)
            except OSError:
                continue
            if not force and seen.get(key) == sig:
                seen_now[key] = sig
                looked += 1
                known += 1
                continue
            try:
                res = import_liftosaur_any(session, path.read_bytes(), path.name)
            except ValueError as e:  # not a Liftosaur export: not worth retrying until the file changes
                log.info("Auto-import: %s ignoré (%s)", path.name, e)
                problems.append(f"{path.name} : pas reconnu comme export Liftosaur ({e})")
                seen_now[key] = sig
                continue
            except OSError as e:  # may be temporary (iCloud still downloading): try again next time
                log.info("Auto-import: %s ignoré (%s)", path.name, e)
                if e.errno in (errno.EDEADLK, errno.ETIMEDOUT):  # iCloud file not downloaded yet
                    waiting += 1
                    _ask_icloud_to_download(path)
                    continue
                problems.append(f"{path.name} : lecture impossible ({e.strerror or e})")
                continue
            seen_now[key] = sig
            looked += 1
            if res.already_imported:
                known += 1
                continue
            files += 1
            added += res.workouts_added
            log.info("Auto-import: %s → %s séance(s)", path.name, res.workouts_added)
    if files:
        kv_set(session, "last_auto_import", {"at": now().isoformat(), "workouts_added": added})
    if seen_now != seen:
        kv_set(session, SEEN_KEY, seen_now)
    session.commit()
    latest = session.exec(select(func.max(Workout.date)).where(Workout.source == "liftosaur")).one()
    return {"files": files, "workouts_added": added, "seen": looked, "known": known, "waiting_icloud": waiting,
            "unreadable": unreadable, "problems": problems,
            "latest_workout": latest.isoformat() if latest else None}
