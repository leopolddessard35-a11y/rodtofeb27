"""Estimated 1RM per session for key lifts, and the gentle stall alert (spec §8.6)."""
from bisect import bisect_right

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
    "incline row": "Rowing incliné sur banc",
    "hanging knee raise": "Relevés de genoux à la barre",
    "arnold press": "Développé Arnold",
    "push up": "Pompes",
    "pike push up": "Pompes piquées",
    "diamond push up": "Pompes diamant",
    "side plank": "Gainage latéral",
}
EQUIPMENT_FR = {"band": "élastique", "barbell": "barre", "cable": "poulie"}


def display_name(name: str) -> str:
    """'Lateral Raise, Band' → 'Élévations latérales (élastique)'. Unknown names stay as they are."""
    base, _, equipment = name.partition(", ")
    fr = FRENCH.get(normalize_lift_name(name)) or FRENCH.get(base.strip().lower())
    if fr is None:
        return name
    extra = EQUIPMENT_FR.get(equipment.strip().lower())
    return f"{fr} ({extra})" if extra else fr


def epley(weight: float, reps: int) -> float:
    return weight * (1 + reps / 30)


class _Bodyweights:
    """All weigh-ins loaded once (one query), looked up by date: no query per set."""

    def __init__(self, session: Session):
        rows = session.exec(
            select(DailyMetric.date, DailyMetric.weight_kg).where(DailyMetric.weight_kg.is_not(None))
            .order_by(DailyMetric.date)
        ).all()
        self.dates = [d for d, _ in rows]
        self.values = [w for _, w in rows]
        self.fallback = float(kv_get(session, "start_weight_kg") or DEFAULT_BW)

    def at(self, day) -> float:
        i = bisect_right(self.dates, day)
        return self.values[i - 1] if i else self.fallback


def _score(s: dict) -> float:
    # Bodyweight sets: more reps is the record, not a heavier body on the scale.
    return s["e1rm"] if s["best_set"].get("weight_kg") else float(s["best_set"]["reps"])


def _set_text(best: dict) -> str:
    kg = best.get("weight_kg")
    return f"{kg:g} kg × {best['reps']}".replace(".", ",") if kg else f"{best['reps']} reps"


def find_records(exercise: str, label: str, sessions: list[dict]) -> list[dict]:
    """Sessions that beat every earlier one. The very first session is a baseline, not a record."""
    out, best = [], None
    for s in sessions:
        score = _score(s)
        if best is not None and score > best:
            out.append({"exercise": exercise, "label": label, "date": s["date"],
                        "text": _set_text(s["best_set"]), "e1rm": s["e1rm"]})
        best = score if best is None else max(best, score)
    return out


# Double progression ranges (matching liftosaur/programme-roadtofeb27.txt): (min reps, max reps, step kg).
RANGES = {
    "incline bench press": (6, 10, 2.0),
    "pull up": (5, 10, 0.0),
    "chin up": (6, 12, 0.0),
    "lateral raise": (10, 15, 1.0),
    "bent over one arm row": (6, 10, 2.0),
}
DEFAULT_RANGE = (6, 10, 2.0)


def lift_range(name: str) -> tuple[int, int, float]:
    return RANGES.get(normalize_lift_name(name), DEFAULT_RANGE)


def _fmt_kg(v: float) -> str:
    return f"{v:g}".replace(".", ",")


MAX_DUMBBELL_KG = 32.0  # the home dumbbells stop here


def next_target(sets: list[tuple[float | None, int]], name: str) -> dict | None:
    """From the last session's working sets [(kg, reps)]: +1 rep inside the range,
    or +step kg back to the bottom of the range once every set at the top weight reaches the max."""
    sets = [(kg or 0.0, reps) for kg, reps in sets if reps]
    if not sets:
        return None
    lo, hi, step = lift_range(name)
    top = max(kg for kg, _ in sets)
    at_top = [r for kg, r in sets if kg == top]
    if top <= 0:  # bodyweight
        best = max(at_top)
        return {"weight_kg": None, "reps": best + 1, "kind": "reps", "text": f"{best + 1} reps"}
    if min(at_top) >= hi and step and top + step > MAX_DUMBBELL_KG:
        reps = max(at_top) + 1  # no heavier dumbbell: keep adding reps, slower
        return {"weight_kg": top, "reps": reps, "kind": "reps", "text": f"{_fmt_kg(top)} kg × {reps} · tempo lent"}
    if min(at_top) >= hi and step:
        w = round(top + step, 2)
        return {"weight_kg": w, "reps": lo, "kind": "weight", "text": f"{_fmt_kg(w)} kg × {lo}"}
    reps = min(max(at_top) + 1, hi)
    return {"weight_kg": top, "reps": reps, "kind": "reps", "text": f"{_fmt_kg(top)} kg × {reps}"}


def key_lift_history(session: Session, names: list[str], limit: int = 12) -> list[dict]:
    exercises = session.exec(select(Exercise)).all()
    bodyweights: _Bodyweights | None = None
    out = []
    for name in names:
        key = normalize_lift_name(name)
        ids = [e.id for e in exercises if normalize_lift_name(e.name) == key]
        bw_based = any(h in key for h in BODYWEIGHT_HINTS)
        rows = session.exec(
            select(WorkoutSet, Workout).join(Workout, Workout.id == WorkoutSet.workout_id)
            .where(WorkoutSet.exercise_id.in_(ids)).order_by(Workout.date, Workout.id)
        ).all() if ids else []
        if bw_based and bodyweights is None:
            bodyweights = _Bodyweights(session)
        by_workout: dict[int, dict] = {}
        last_sets: dict[int, list] = {}
        for s, w in rows:
            if not set_weight(s) or not s.reps:
                continue
            last_sets.setdefault(w.id, []).append((s.weight_kg, s.reps))
            load = (s.weight_kg or 0) + (bodyweights.at(w.date) if bw_based else 0)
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
        lo, hi, _ = lift_range(name)
        last = list(last_sets.values())[-1] if last_sets else []
        out.append({"exercise": name, "label": display_name(name), "sessions": sessions[-limit:],
                    "stalled": stalled, "range": [lo, hi], "next": next_target(last, name),
                    "records": find_records(name, display_name(name), sessions)})
    return out


def stall_alert(lifts: list[dict]) -> dict | None:
    for lift in lifts:
        if lift["stalled"]:
            return {
                "exercise": lift["exercise"],
                "message": f"Plateau sur {lift['label']} : vise +1 rep.",
            }
    return None
