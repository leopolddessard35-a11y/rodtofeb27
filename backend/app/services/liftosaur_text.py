"""Liftosaur's end-of-workout "Copy as Text" → workouts/sets.

    2026-12-07 17:16:12 +01:00 / program: "Sport" / dayName: "Haut A · Poussée" / ... / exercises: {
      Incline Bench Press, Dumbbell / 1x9 14kg, 2x9 14kg / warmup: 1x6 6kg / target: 4x6 12.5kg 90s
    }

Work sets are "NxR [W kg|lb] [@RPE]"; "target:" (the plan, not what was done) is ignored.
"""
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime

from sqlmodel import Session

from ..config import get_settings
from ..db import kv_get
from ..models import Workout, WorkoutSet
from .exercises import find_exercise, get_or_create_exercise
from .liftosaur_import import DELETED_KEY, LB_TO_KG, ImportResult, known_workout
from .muscles import guess_muscles

HEAD = re.compile(r"^\s*(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2}(?::\d{2})?)\s*(Z|[+-]\d{2}:?\d{2})?")
SET = re.compile(r"^(\d+)\s*x\s*(\d+)(s)?(?:\s+(\d+(?:[.,]\d+)?)\s*(kg|lb)s?)?(?:\s*@\s*(\d+(?:[.,]\d+)?))?$", re.I)
FIELD = re.compile(r'(\w+):\s*"([^"]*)"')


@dataclass
class TextSet:
    reps: int | None
    weight_kg: float | None
    rpe: float | None = None
    duration_s: int | None = None
    is_warmup: bool = False


@dataclass
class TextExercise:
    name: str
    sets: list[TextSet] = field(default_factory=list)


@dataclass
class TextWorkout:
    started: datetime
    day_name: str | None
    exercises: list[TextExercise] = field(default_factory=list)


def _f(v: str | None) -> float | None:
    return float(v.replace(",", ".")) if v else None


def _sets(spec: str, warm: bool) -> list[TextSet]:
    out: list[TextSet] = []
    for token in spec.split(","):
        m = SET.match(token.strip())
        if not m:
            continue
        count, n, secs, w, unit, rpe = m.groups()
        weight = _f(w)
        if weight is not None and unit.lower() == "lb":
            weight = round(weight * LB_TO_KG, 2)
        for _ in range(int(count)):
            out.append(TextSet(
                reps=None if secs else int(n), duration_s=int(n) if secs else None,
                weight_kg=weight, rpe=_f(rpe), is_warmup=warm))
    return out


def _started(m: re.Match) -> datetime:
    day, clock, tz = m.groups()
    if len(clock) <= 5:
        clock += ":00"
    dt = datetime.fromisoformat(f"{day}T{clock.zfill(8)}")
    if tz in (None, ""):
        return dt.replace(tzinfo=get_settings().zone)
    if tz == "Z":
        return dt.replace(tzinfo=UTC)
    if ":" not in tz:
        tz = tz[:3] + ":" + tz[3:]
    return datetime.fromisoformat(f"{day}T{clock.zfill(8)}{tz}")


def parse_liftosaur_text(text: str) -> list[TextWorkout]:
    workouts: list[TextWorkout] = []
    cur: TextWorkout | None = None
    for raw in text.replace("\r", "").split("\n"):
        line = raw.strip()
        if not line or line == "}":
            continue
        head = HEAD.match(line)
        if head:
            fields = dict(FIELD.findall(line))
            cur = TextWorkout(started=_started(head), day_name=fields.get("dayName") or None)
            workouts.append(cur)
            continue
        if cur is None:
            continue
        parts = [p.strip() for p in line.split(" / ")]
        ex = TextExercise(name=parts[0])
        work: list[TextSet] = []
        for p in parts[1:]:
            low = p.lower()
            if low.startswith("warmup:"):
                ex.sets.extend(_sets(p.split(":", 1)[1], warm=True))
            elif ":" in p:
                continue  # target:, notes… : not what was done
            else:
                work.extend(_sets(p, warm=False))
        ex.sets.extend(work)
        if ex.name and ex.sets:
            cur.exercises.append(ex)
    return [w for w in workouts if w.exercises]


def import_liftosaur_text(session: Session, text: str) -> ImportResult:
    workouts = parse_liftosaur_text(text or "")
    if not workouts:
        raise ValueError("Ce texte ne ressemble pas à une séance Liftosaur (« Copy as Text »).")
    zone = get_settings().zone
    dead = set(kv_get(session, DELETED_KEY, []))
    res = ImportResult()
    lower: set[str] = set()
    for tw in workouts:
        stamp = tw.started.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        key = f"liftosaur:{stamp}"
        started = tw.started.astimezone(zone)
        if known_workout(session, key, started, dead):
            res.workouts_skipped += 1
            continue
        w = Workout(date=started.date(), started_at=started, source="liftosaur", dedup_key=key, label=tw.day_name)
        session.add(w)
        session.flush()
        for te in tw.exercises:
            muscles, legs = guess_muscles(te.name)
            ex = find_exercise(session, te.name) or get_or_create_exercise(session, te.name, muscles, legs)
            if ex.is_lower_body:
                lower.add(ex.name)
            for idx, s in enumerate(te.sets):
                session.add(WorkoutSet(
                    workout_id=w.id, exercise_id=ex.id, set_index=idx, weight_kg=s.weight_kg, reps=s.reps,
                    rpe=s.rpe, duration_s=s.duration_s, is_warmup=s.is_warmup))
                res.sets_added += 1
        res.workouts_added += 1
        res.workout_ids.append(w.id)
    res.lower_body_exercises = sorted(lower)
    session.commit()
    return res
