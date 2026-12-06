"""Estimated 1RM per session for key lifts, and the gentle stall alert (spec §8.6)."""
from sqlmodel import Session, select

from ..db import kv_get
from ..models import DailyMetric, Exercise, Workout, WorkoutSet
from .exercises import normalize_lift_name
from .volume import set_weight

BODYWEIGHT_HINTS = ("pull up", "chin up", "pull-up", "chin-up", "traction", "dip")
DEFAULT_BW = 65.0
FRENCH = {
    "incline bench press": "Développé incliné haltères",
    "pull up": "Tractions",
    "chin up": "Tractions supination",
    "lateral raise": "Élévations latérales",
    "bent over one arm row": "Rowing haltère",
    "bicep curl": "Curl biceps",
    "crunch": "Crunchs",
    "triceps extension": "Extension triceps",
    "bench press": "Développé couché",
    "shoulder press": "Développé militaire",
    "overhead press": "Développé militaire",
    "chest fly": "Écarté",
    "reverse fly": "Oiseau",
    "hammer curl": "Curl marteau",
    "shrug": "Haussements d'épaules",
    "plank": "Gainage",
}


def display_name(name: str) -> str:
    return FRENCH.get(normalize_lift_name(name), name)


def epley(weight: float, reps: int) -> float:
    return weight * (1 + reps / 30)


def _bodyweight(session: Session, day) -> float:
    row = session.exec(
        select(DailyMetric).where(DailyMetric.date <= day, DailyMetric.weight_kg.is_not(None))
        .order_by(DailyMetric.date.desc())
    ).first()
    return row.weight_kg if row else float(kv_get(session, "start_weight_kg") or DEFAULT_BW)


def key_lift_history(session: Session, names: list[str], limit: int = 12) -> list[dict]:
    exercises = session.exec(select(Exercise)).all()
    out = []
    for name in names:
        key = normalize_lift_name(name)
        ids = [e.id for e in exercises if normalize_lift_name(e.name) == key]
        bw_based = any(h in key for h in BODYWEIGHT_HINTS)
        rows = session.exec(
            select(WorkoutSet, Workout).join(Workout, Workout.id == WorkoutSet.workout_id)
            .where(WorkoutSet.exercise_id.in_(ids)).order_by(Workout.date, Workout.id)
        ).all() if ids else []
        by_workout: dict[int, dict] = {}
        for s, w in rows:
            if not set_weight(s) or not s.reps:
                continue
            load = (s.weight_kg or 0) + (_bodyweight(session, w.date) if bw_based else 0)
            if load <= 0:
                continue
            e1 = epley(load, s.reps)
            cur = by_workout.get(w.id)
            if cur is None or e1 > cur["e1rm"]:
                by_workout[w.id] = {
                    "date": w.date.isoformat(), "e1rm": round(e1, 1),
                    "best_set": {"weight_kg": s.weight_kg, "reps": s.reps},
                }
        sessions = list(by_workout.values())
        stalled = False
        if len(sessions) >= 3:
            prior_best = max(x["e1rm"] for x in sessions[:-2])
            stalled = all(x["e1rm"] <= prior_best for x in sessions[-2:])
        out.append({"exercise": name, "label": display_name(name), "sessions": sessions[-limit:], "stalled": stalled})
    return out


def stall_alert(lifts: list[dict]) -> dict | None:
    for lift in lifts:
        if lift["stalled"]:
            return {
                "exercise": lift["exercise"],
                "message": f"Plateau sur {lift['label']} depuis 2 séances — c'est normal, "
                "ça arrive à tout le monde. Piste : vise +1 rep sur ta dernière série avant "
                "de monter la charge.",
            }
    return None
