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


# Loads the home dumbbells really come in (same ladder as the Liftosaur equipment); editable in the settings.
DEFAULT_DUMBBELLS = [2, 4, 6, 8, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 32]
STALL_SESSIONS = 3  # sessions of the same type without a new best


def clean_dumbbells(values) -> list[float]:
    out = sorted({round(float(v), 2) for v in values if v and float(v) > 0})
    return [int(v) if v == int(v) else v for v in out]


def next_target(sets: list[tuple[float | None, int]], name: str, dumbbells: list[float] | None = None,
                rng: tuple[int, int, float] | None = None) -> dict | None:
    """From a previous session's working sets [(kg, reps)]: +1 rep on the weakest set inside the range,
    or the next dumbbell you own (back at the bottom of the range) once every set at the top weight hits the max.
    The target is for every set ("4 × 9"), so a best set already at 9 still reads clearly."""
    sets = [(kg or 0.0, reps) for kg, reps in sets if reps]
    if not sets:
        return None
    lo, hi, step = rng or lift_range(name)
    loads = sorted(dumbbells) if dumbbells else DEFAULT_DUMBBELLS
    n = len(sets)
    top = max(kg for kg, _ in sets)
    at_top = [r for kg, r in sets if kg == top]
    weakest = min(at_top)
    if top <= 0:  # bodyweight
        return {"weight_kg": None, "reps": weakest + 1, "sets": n, "kind": "reps", "text": f"{n} × {weakest + 1} reps"}
    if weakest >= hi and step:
        heavier = next((w for w in loads if w > top), None)
        if heavier is None:  # no heavier dumbbell: keep adding reps, slower
            reps = weakest + 1
            return {"weight_kg": top, "reps": reps, "sets": n, "kind": "reps",
                    "text": f"{n} × {reps} à {_fmt_kg(top)} kg · tempo lent"}
        return {"weight_kg": heavier, "reps": lo, "sets": n, "kind": "weight", "text": f"{n} × {lo} à {_fmt_kg(heavier)} kg"}
    reps = min(weakest + 1, hi)
    return {"weight_kg": top, "reps": reps, "sets": n, "kind": "reps", "text": f"{n} × {reps} à {_fmt_kg(top)} kg"}


def _stalled(scores: list[float]) -> bool:
    """No new best over the last STALL_SESSIONS sessions (2 when only 3 exist). Needs 3 sessions."""
    if len(scores) < 3:
        return False
    k = min(STALL_SESSIONS, len(scores) - 1)
    return all(x <= max(scores[:-k]) for x in scores[-k:])


def key_lift_history(session: Session, names: list[str], limit: int = 12,
                     dumbbells: list[float] | None = None) -> list[dict]:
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
        labels: dict[int, str | None] = {}
        for s, w in rows:
            if not set_weight(s) or not s.reps:
                continue
            last_sets.setdefault(w.id, []).append((s.weight_kg, s.reps))
            labels[w.id] = w.label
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
        # Same-type comparison (Haut A vs Haut A): the day's volume and lifts differ between types.
        by_type: dict[str | None, list[float]] = {}
        for wid, s in by_workout.items():
            by_type.setdefault(labels[wid], []).append(s["e1rm"])
        stalled = any(_stalled(v) for v in by_type.values())
        # Last session of each type, in order of recency; the type done longest ago comes next.
        last_by_type: dict[str | None, list] = {}
        for wid in last_sets:
            last_by_type.pop(labels[wid], None)
            last_by_type[labels[wid]] = last_sets[wid]
        targets = {t: next_target(v, name, dumbbells) for t, v in last_by_type.items()}
        nxt = targets[next(iter(last_by_type))] if last_by_type else None
        lo, hi, _ = lift_range(name)
        out.append({"exercise": name, "label": display_name(name), "sessions": sessions[-limit:],
                    "stalled": stalled, "range": [lo, hi], "next": nxt,
                    "next_by_type": {t: v["text"] for t, v in targets.items() if t and v} if len(targets) > 1 else {},
                    "records": find_records(name, display_name(name), sessions)})
    return out


def stall_alert(lifts: list[dict]) -> dict | None:
    for lift in lifts:
        if lift["stalled"]:
            return {
                "exercise": lift["exercise"],
                "message": f"Stable sur {lift['label']} : vise +1 rep à la prochaine séance.",
            }
    return None
