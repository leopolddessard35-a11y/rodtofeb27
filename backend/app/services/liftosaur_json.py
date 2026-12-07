"""Liftosaur full JSON backup ("Export data to JSON file") → workouts/sets.

Same dedup key as the CSV import (the record's `date` is the CSV's "Workout DateTime"),
so a workout imported once from either format is never duplicated.
"""
import hashlib
import json
import re
from datetime import datetime

from sqlmodel import Session, select

from ..config import get_settings
from ..db import kv_get
from ..models import ImportLog, Workout, WorkoutSet
from .exercises import find_exercise, get_or_create_exercise
from .liftosaur_import import DELETED_KEY, LB_TO_KG, ImportResult
from .muscles import guess_muscles


def _exercise_name(exercise: dict, custom: dict) -> str:
    ex_id = str(exercise.get("id") or "")
    if ex_id in custom and custom[ex_id].get("name"):
        base = custom[ex_id]["name"].strip()
    else:  # built-in ids are camelCase names: "bentOverOneArmRow" → "Bent Over One Arm Row"
        base = " ".join(w.capitalize() for w in re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", ex_id).split())
    equipment = exercise.get("equipment")
    if equipment and equipment != "bodyweight" and ex_id not in custom:
        label = {"ezbar": "EZ Bar", "leverageMachine": "Leverage Machine", "smith": "Smith Machine"}.get(
            equipment, equipment.capitalize())
        return f"{base}, {label}"
    return base


def _kg(weight: dict | None) -> float | None:
    if not weight or weight.get("value") is None:
        return None
    v = float(weight["value"])
    return round(v * LB_TO_KG, 2) if weight.get("unit") == "lb" else v


def import_liftosaur_json(session: Session, content: bytes, filename: str | None) -> ImportResult:
    file_hash = hashlib.sha256(content).hexdigest()
    if session.exec(select(ImportLog).where(ImportLog.file_hash == file_hash)).first():
        return ImportResult(already_imported=True)
    try:
        data = json.loads(content.decode("utf-8-sig"))
    except (UnicodeDecodeError, json.JSONDecodeError) as e:
        raise ValueError("Ce fichier JSON est illisible.") from e
    data = data.get("storage", data) if isinstance(data, dict) else {}
    history = data.get("history") if isinstance(data, dict) else None
    if not isinstance(history, list):
        raise ValueError("Ce fichier ne ressemble pas à une sauvegarde JSON Liftosaur.")
    custom = (data.get("settings") or {}).get("exercises") or {}

    zone = get_settings().zone
    res = ImportResult()
    dead = set(kv_get(session, DELETED_KEY, []))
    lower: set[str] = set()
    for record in history:
        stamp = record.get("date")
        if not stamp or record.get("vtype", "history_record") != "history_record":
            continue
        key = f"liftosaur:{stamp}"
        if key in dead or session.exec(select(Workout).where(Workout.dedup_key == key)).first():
            res.workouts_skipped += 1
            continue
        try:
            started = datetime.fromisoformat(str(stamp).replace("Z", "+00:00")).astimezone(zone)
        except ValueError:
            continue
        w = Workout(date=started.date(), started_at=started, source="liftosaur", dedup_key=key,
                    label=record.get("dayName") or None)
        session.add(w)
        session.flush()
        notes: list[str] = []
        for entry in record.get("entries") or []:
            name = _exercise_name(entry.get("exercise") or {}, custom)
            existing = find_exercise(session, name)
            muscles, legs = guess_muscles(name)
            ex = existing or get_or_create_exercise(session, name, muscles, legs)
            if ex.is_lower_body:
                lower.add(ex.name)
            idx = 0
            for warm, sets in ((True, entry.get("warmupSets") or []), (False, entry.get("sets") or [])):
                for s in sets:
                    reps = s.get("completedReps")
                    duration = s.get("completedSetTimer")
                    if not reps and not duration:
                        continue
                    weight = _kg(s.get("completedWeight")) or (_kg(s.get("weight")) if s.get("isCompleted") else None)
                    session.add(WorkoutSet(
                        workout_id=w.id, exercise_id=ex.id, set_index=idx, weight_kg=weight,
                        reps=int(reps) if reps else None, rpe=s.get("completedRpe"),
                        duration_s=int(duration) if duration else None, is_warmup=warm,
                    ))
                    idx += 1
                    res.sets_added += 1
            if entry.get("notes") and entry["notes"] not in notes:
                notes.append(entry["notes"])
        w.notes = " · ".join(notes) or None
        res.workouts_added += 1

    res.lower_body_exercises = sorted(lower)
    session.add(ImportLog(source="liftosaur_json", filename=filename, file_hash=file_hash,
                          rows_added=res.workouts_added, rows_skipped=res.workouts_skipped))
    session.commit()
    return res


def import_liftosaur_any(session: Session, content: bytes, filename: str | None) -> ImportResult:
    """CSV or JSON, decided by the content (an iPhone may rename the file)."""
    from .liftosaur_import import import_liftosaur_csv

    if content.lstrip(b"\xef\xbb\xbf \t\r\n")[:1] == b"{":
        return import_liftosaur_json(session, content, filename)
    return import_liftosaur_csv(session, content, filename)
