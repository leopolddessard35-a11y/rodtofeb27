"""Weekly effective sets per muscle group."""
from collections import defaultdict
from datetime import date, timedelta

from sqlmodel import Session, select

from ..models import MUSCLES, ExerciseMuscle, Workout, WorkoutSet

MIN_RPE = 6


def week_start(d: date) -> date:
    return d - timedelta(days=d.weekday())


def set_weight(s: WorkoutSet) -> float:
    """How many effective sets this set counts for (0 if not effective)."""
    if s.is_warmup or not ((s.reps or 0) > 0 or (s.duration_s or 0) > 0):
        return 0.0
    if s.rpe is not None and s.rpe < MIN_RPE:
        return 0.0
    return 0.5 if s.effort == "easy" else 1.0


def volume_between(session: Session, start: date, end: date) -> dict[str, float]:
    """Effective sets per group for workouts with start <= date < end."""
    rows = session.exec(
        select(WorkoutSet, ExerciseMuscle)
        .join(Workout, Workout.id == WorkoutSet.workout_id)
        .join(ExerciseMuscle, ExerciseMuscle.exercise_id == WorkoutSet.exercise_id)
        .where(Workout.date >= start, Workout.date < end)
    ).all()
    out: dict[str, float] = defaultdict(float, {m: 0.0 for m in MUSCLES})
    for s, em in rows:
        out[em.muscle] += set_weight(s) * em.factor
    return {m: round(out[m], 1) for m in MUSCLES}


def weekly_volume(session: Session, start: date) -> dict[str, float]:
    start = week_start(start)
    return volume_between(session, start, start + timedelta(days=7))


def volume_history(session: Session, today: date, weeks: int = 8) -> list[dict]:
    first = week_start(today) - timedelta(weeks=weeks - 1)
    return [
        {"week_start": (ws := first + timedelta(weeks=i)).isoformat(), **weekly_volume(session, ws)}
        for i in range(weeks)
    ]
