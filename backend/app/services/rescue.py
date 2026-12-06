"""« Jour Sans / Plan de Secours » : valider une journée sans culpabilité.

kind "mini": one set of push-ups + a 30 s plank (a minimum that still counts as volume).
kind "rest": nothing done, the day is simply validated.
One per day (logging twice returns the same entry). For a « semaine tenue » at most one Jour Sans
per week counts (see consistency.SESSIONS_FOR_HELD): two of them never replace training.
"""
from datetime import date

from sqlmodel import Session, select

from ..models import Workout, WorkoutSet
from .exercises import get_or_create_exercise

KINDS = {"mini": "Jour Sans · minimum", "rest": "Jour Sans · repos validé"}


def log_rescue(session: Session, day: date, kind: str = "mini") -> Workout:
    if kind not in KINDS:
        raise KeyError(kind)
    key = f"rescue:{day.isoformat()}"
    existing = session.exec(select(Workout).where(Workout.dedup_key == key)).first()
    if existing:
        return existing
    w = Workout(date=day, source="rescue", dedup_key=key, label=KINDS[kind])
    session.add(w)
    session.flush()
    if kind == "mini":
        push = get_or_create_exercise(session, "Pompes", {"pecs": 1.0, "epaules": 0.5, "bras": 0.5})
        plank = get_or_create_exercise(session, "Gainage", {"abdos": 1.0})
        session.add(WorkoutSet(workout_id=w.id, exercise_id=push.id, set_index=0, reps=10, effort="hard"))
        session.add(WorkoutSet(workout_id=w.id, exercise_id=plank.id, set_index=0, duration_s=30, effort="hard"))
    session.commit()
    session.refresh(w)
    return w
