"""The Liftosaur program (Liftoscript text), kept in step with the real sessions.

Each weighted line of a day takes the next target of that same day (last "Haut A" session → "Haut A"
lines): sets × reps and load, with the double progression range written on the line itself.
The phone copies the result back into Liftosaur; until then the app flags the update as pending.
"""
import re

from sqlmodel import Session, select

from ..config import REPO_ROOT
from ..db import kv_get, kv_set
from ..models import Exercise, Workout, WorkoutSet
from .exercises import normalize_lift_name
from .progression import display_name, lift_range, next_target
from .user_settings import read_settings
from .volume import set_weight

PROGRAM = REPO_ROOT / "liftosaur" / "programme-roadtofeb27.txt"
BASE_PROGRAM = PROGRAM.read_text(encoding="utf-8")
COPIED_KEY = "program_copied_text"
DP = re.compile(r"dp\(\s*([\d.]+)\s*kg\s*,\s*(\d+)\s*,\s*(\d+)\s*\)")
SETS = re.compile(r"(\d+)x(\d+)")
KG = re.compile(r"[\d.]+kg")


def _scheme(parts: list[str]) -> str:
    """'4x6', '20kg' → '4 × 6 · 20 kg'; '3x1 45s|60s' → '3 × 45 s'."""
    if len(parts) < 2:
        return ""
    sets = parts[1]
    timed = re.match(r"(\d+)x1 (\d+)s", sets)
    out = f"{timed[1]} × {timed[2]} s" if timed else sets.replace("x", " × ").replace("-", "–")
    weight = next((p for p in parts[2:] if re.fullmatch(r"[\d.]+kg", p)), None)
    return f"{out} · {weight[:-2].replace('.', ',')} kg" if weight else out


def program_days(text: str) -> list[dict]:
    days: list[dict] = []
    for line in text.splitlines():
        if line.startswith("## "):
            days.append({"name": line[3:].strip(), "exercises": []})
        elif days and line.strip() and not line.startswith(("#", "//")):
            parts = [p.strip() for p in line.split("/")]
            days[-1]["exercises"].append({"name": parts[0], "label": display_name(parts[0]), "scheme": _scheme(parts)})
    return days


def _last_sets(session: Session) -> dict[tuple[str | None, str], list[tuple[float | None, int]]]:
    """Working sets of the most recent session of each (day label, exercise)."""
    rows = session.exec(
        select(WorkoutSet, Workout, Exercise)
        .join(Workout, Workout.id == WorkoutSet.workout_id)
        .join(Exercise, Exercise.id == WorkoutSet.exercise_id)
        .order_by(Workout.date, Workout.id, WorkoutSet.set_index)
    ).all()
    by_workout: dict[tuple[str | None, str], tuple[int, list]] = {}
    for s, w, ex in rows:
        if not set_weight(s) or not s.reps:
            continue
        key = (w.label, normalize_lift_name(ex.name))
        cur = by_workout.get(key)
        if cur is None or cur[0] != w.id:
            by_workout[key] = (w.id, [])
        by_workout[key][1].append((s.weight_kg, s.reps))
    return {k: v for k, (_, v) in by_workout.items()}


def line_range(day: str | None, name: str) -> tuple[int, int, float] | None:
    """Double progression range written on that day's line of the base program, if any."""
    cur, key = None, normalize_lift_name(name)
    for line in BASE_PROGRAM.splitlines():
        if line.startswith("## "):
            cur = line[3:].strip()
        elif cur == day and normalize_lift_name(line.split(" / ")[0]) == key:
            dp = DP.search(line)
            if dp:
                return int(dp[2]), int(dp[3]), float(dp[1])
    return None


def _kg(v: float) -> str:
    return f"{v:g}kg"


def personalized_program(session: Session, dumbbells: list[float] | None = None) -> str:
    last = _last_sets(session)
    if not last:
        return BASE_PROGRAM
    if dumbbells is None:
        dumbbells = read_settings(session)["dumbbells"]
    out, day = [], None
    for line in BASE_PROGRAM.splitlines(keepends=True):
        body = line.rstrip("\n")
        if body.startswith("## "):
            day = body[3:].strip()
        elif day and body.strip() and not body.startswith(("#", "//")):
            parts = [p.strip() for p in body.split(" / ")]
            sets = SETS.fullmatch(parts[1]) if len(parts) > 1 else None
            w_i = next((i for i, p in enumerate(parts) if KG.fullmatch(p)), None)
            done = last.get((day, normalize_lift_name(parts[0])))
            if sets and w_i is not None and done:
                dp = DP.search(body)
                rng = (int(dp[2]), int(dp[3]), float(dp[1])) if dp else lift_range(parts[0])
                t = next_target(done, parts[0], dumbbells, rng)
                if t and t["weight_kg"]:
                    parts[1] = f"{sets[1]}x{t['reps']}"
                    parts[w_i] = _kg(t["weight_kg"])
                    line = " / ".join(parts) + ("\n" if line.endswith("\n") else "")
        out.append(line)
    return "".join(out)


def program_status(session: Session, current: str | None = None) -> dict:
    """What changed since the program last copied into Liftosaur (the base one if never)."""
    current = current if current is not None else personalized_program(session)
    copied = kv_get(session, COPIED_KEY) or BASE_PROGRAM
    before = {(d["name"], e["name"]): e["scheme"] for d in program_days(copied) for e in d["exercises"]}
    changes = []
    for d in program_days(current):
        for e in d["exercises"]:
            old = before.get((d["name"], e["name"]))
            if old is not None and old != e["scheme"]:
                changes.append({"day": d["name"], "label": e["label"], "before": old, "after": e["scheme"]})
    return {"pending": bool(changes), "changes": changes}


def mark_copied(session: Session, text: str) -> None:
    kv_set(session, COPIED_KEY, text)
    session.commit()
