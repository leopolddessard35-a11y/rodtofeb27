"""Muscle fatigue and readiness, from the sets actually done.

Each effective set adds fatigue to the muscles it works (main muscle 1, helpers ½, harder sets a bit more).
Fatigue then fades by half every `HALF_LIFE_H[muscle]` hours. 100 % is a very hard session for that
muscle (about nine effective sets); below 25 % the muscle counts as ready. A model, not a measurement."""
import math
from collections import defaultdict
from datetime import date, datetime, time, timedelta

from sqlmodel import Session, select

from ..config import get_settings
from ..models import MUSCLES, ExerciseMuscle, Workout, WorkoutSet
from .volume import set_weight

HALF_LIFE_H = {"pecs": 30.0, "dos": 30.0, "epaules": 26.0, "bras": 24.0, "abdos": 20.0}
CAP_UNITS = 9.0
READY_BELOW = 25
TIRED_FROM = 55
DEFAULT_START = time(19, 0)   # sessions without a start time: the usual evening slot
GRID_HOUR = time(18, 0)       # readiness shown "just before the evening session"
PAST_DAYS, FORECAST_DAYS = 6, 2
LOOKBACK_DAYS = 12
LABELS = {"pecs": "Pecs", "dos": "Dos", "epaules": "Épaules", "bras": "Bras", "abdos": "Abdos"}


def level(fatigue: float) -> str:
    return "ready" if fatigue < READY_BELOW else "tired" if fatigue >= TIRED_FROM else "recovering"


def _intensity(rpe: float | None) -> float:
    return 1.0 if rpe is None else min(1.3, 1.0 + max(0.0, rpe - 7) * 0.1)


def _local(dt: datetime, zone) -> datetime:
    """Stored times are timezone-aware: back to the wall clock where the sessions happen."""
    return (dt.astimezone(zone) if dt.tzinfo else dt).replace(tzinfo=None)


def _events(session: Session, since: date) -> dict[str, list[tuple[datetime, float]]]:
    rows = session.exec(
        select(WorkoutSet, ExerciseMuscle, Workout)
        .join(Workout, Workout.id == WorkoutSet.workout_id)
        .join(ExerciseMuscle, ExerciseMuscle.exercise_id == WorkoutSet.exercise_id)
        .where(Workout.date >= since)
    ).all()
    zone = get_settings().zone
    out: dict[str, list[tuple[datetime, float]]] = defaultdict(list)
    for s, em, w in rows:
        units = set_weight(s) * em.factor * _intensity(s.rpe)
        if units <= 0 or em.muscle not in HALF_LIFE_H:
            continue
        when = _local(w.started_at, zone) if w.started_at else datetime.combine(w.date, DEFAULT_START)
        out[em.muscle].append((when, units))
    return out


def _fatigue_at(events: list[tuple[datetime, float]], muscle: str, t: datetime) -> float:
    half = HALF_LIFE_H[muscle]
    units = sum(u * 0.5 ** ((t - when).total_seconds() / 3600 / half) for when, u in events if when <= t)
    return min(100.0, units / CAP_UNITS * 100)


def fatigue_overview(session: Session, now: datetime) -> dict:
    events = _events(session, now.date() - timedelta(days=LOOKBACK_DAYS))
    muscles = []
    for m in MUSCLES:
        ev = events.get(m, [])
        f = _fatigue_at(ev, m, now)
        ready_in = None
        if f >= READY_BELOW:
            ready_in = math.ceil(HALF_LIFE_H[m] * math.log2(f / READY_BELOW))
        days = []
        for i in range(-PAST_DAYS, FORECAST_DAYS + 1):
            day = now.date() + timedelta(days=i)
            days.append({
                "date": day.isoformat(),
                "fatigue": round(_fatigue_at(ev, m, datetime.combine(day, GRID_HOUR))),
                "forecast": i > 0,
            })
        last = max((w.date() for w, _ in ev if w <= now), default=None)
        muscles.append({
            "muscle": m, "label": LABELS[m], "fatigue": round(f), "status": level(round(f)),
            "ready_in_h": ready_in,
            "ready_at": (now + timedelta(hours=ready_in)).isoformat(timespec="minutes") if ready_in else None,
            "last_trained": last.isoformat() if last else None,
            "days": days,
        })
    return {"asof": now.isoformat(timespec="minutes"), "muscles": muscles}
