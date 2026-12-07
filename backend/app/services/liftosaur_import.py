"""Liftosaur CSV export → workouts/sets (one CSV row per set)."""
import csv
import hashlib
import io
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from sqlmodel import Session, select

from ..config import get_settings
from ..db import kv_get
from ..models import ImportLog, Workout, WorkoutSet
from .exercises import get_or_create_exercise
from .muscles import is_lower_body, map_muscles

DELETED_KEY = "deleted_workouts"  # dedup keys of removed Liftosaur sessions: imports skip them
LB_TO_KG = 0.45359237
REQUIRED = {"Workout DateTime", "Exercise", "Completed Reps"}


@dataclass
class ImportResult:
    workouts_added: int = 0
    workouts_skipped: int = 0
    sets_added: int = 0
    lower_body_exercises: list[str] = field(default_factory=list)
    already_imported: bool = False
    workout_ids: list[int] = field(default_factory=list)


def _num(v: str | None) -> float | None:
    try:
        return float(v) if v not in (None, "") else None
    except ValueError:
        return None


def _split(v: str | None) -> list[str]:
    return [p.strip() for p in (v or "").split(",") if p.strip()]


def _parse_dt(v: str) -> datetime:
    return datetime.fromisoformat(v.replace("Z", "+00:00"))


SAME_WORKOUT = timedelta(seconds=90)


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=get_settings().zone)


def known_workout(session: Session, key: str, started: datetime, dead: set[str]) -> bool:
    """Already imported (or deleted on purpose)? Matched by key, or by start time: the pasted text
    drops the milliseconds the CSV/JSON exports carry, so the same session may come with another key."""
    if key in dead or session.exec(select(Workout).where(Workout.dedup_key == key)).first():
        return True
    for k in dead:
        if k.startswith("liftosaur:"):
            try:
                if abs(_aware(_parse_dt(k.split(":", 1)[1])) - started) <= SAME_WORKOUT:
                    return True
            except ValueError:
                pass
    day = started.astimezone(get_settings().zone).date()
    rows = session.exec(select(Workout).where(
        Workout.source == "liftosaur", Workout.date >= day - timedelta(days=1), Workout.date <= day + timedelta(days=1)))
    return any(w.started_at and abs(_aware(w.started_at) - started) <= SAME_WORKOUT for w in rows)


def import_liftosaur_csv(session: Session, content: bytes, filename: str | None) -> ImportResult:
    file_hash = hashlib.sha256(content).hexdigest()
    if session.exec(select(ImportLog).where(ImportLog.file_hash == file_hash)).first():
        return ImportResult(already_imported=True)

    text = content.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames or not REQUIRED.issubset(reader.fieldnames):
        raise ValueError("Ce fichier ne ressemble pas à un export CSV Liftosaur.")

    groups: dict[str, list[dict]] = {}
    for r in reader:
        if r.get("Workout DateTime") and r.get("Exercise"):
            groups.setdefault(r["Workout DateTime"], []).append(r)

    zone = get_settings().zone
    res = ImportResult()
    dead = set(kv_get(session, DELETED_KEY, []))
    lower: set[str] = set()
    for stamp, rows in groups.items():
        key = f"liftosaur:{stamp}"
        try:
            started = _parse_dt(stamp).astimezone(zone)
        except ValueError:
            continue
        if known_workout(session, key, started, dead):
            res.workouts_skipped += 1
            continue
        w = Workout(
            date=started.date(), started_at=started, source="liftosaur",
            dedup_key=key, label=rows[0].get("Day Name") or None,
        )
        session.add(w)
        session.flush()
        counters: dict[int, int] = {}
        notes: list[str] = []
        for r in rows:
            target = _split(r.get("Target Muscles"))
            lb = is_lower_body(target)
            ex = get_or_create_exercise(
                session, r["Exercise"].strip(), map_muscles(target, _split(r.get("Synergist Muscles"))), lb
            )
            if ex.is_lower_body:
                lower.add(ex.name)
            idx = counters.get(ex.id, 0)
            counters[ex.id] = idx + 1
            reps = _num(r.get("Completed Reps"))
            duration = _num(r.get("Completed Set Time Seconds"))
            if not reps and not duration:
                continue
            weight = _num(r.get("Completed Weight Value"))
            if weight is not None and (r.get("Completed Weight Unit") or "").lower() == "lb":
                weight = round(weight * LB_TO_KG, 2)
            session.add(WorkoutSet(
                workout_id=w.id, exercise_id=ex.id, set_index=idx, weight_kg=weight,
                reps=int(reps) if reps else None, rpe=_num(r.get("Completed RPE")),
                duration_s=int(duration) if duration else None,
                is_warmup=(r.get("Is Warmup Set?") or "0").strip() in ("1", "true", "TRUE"),
            ))
            res.sets_added += 1
            if r.get("Notes") and r["Notes"] not in notes:
                notes.append(r["Notes"])
        w.notes = " · ".join(notes) or None
        res.workouts_added += 1

    res.lower_body_exercises = sorted(lower)
    session.add(ImportLog(
        source="liftosaur", filename=filename, file_hash=file_hash,
        rows_added=res.workouts_added, rows_skipped=res.workouts_skipped,
    ))
    session.commit()
    return res
