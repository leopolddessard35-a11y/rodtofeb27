"""One-tap bodyweight / band sessions for days away from the home gym."""
import uuid
from datetime import date
from functools import lru_cache
from pathlib import Path

import yaml
from sqlmodel import Session

from ..models import Workout, WorkoutSet
from .exercises import get_or_create_exercise


@lru_cache
def list_presets() -> list[dict]:
    path = Path(__file__).resolve().parents[1] / "data" / "compensation_presets.yaml"
    return yaml.safe_load(path.read_text())


def get_preset(preset_id: str) -> dict:
    for p in list_presets():
        if p["id"] == preset_id:
            return p
    raise KeyError(preset_id)


def log_compensation(
    session: Session, preset_id: str, day: date,
    effort: str = "hard", adjustments: dict[str, int] | None = None,
) -> Workout:
    preset = get_preset(preset_id)
    adjustments = adjustments or {}
    w = Workout(
        date=day, source="compensation", dedup_key=f"compensation:{uuid.uuid4()}",
        label=f"{preset['name']} · {preset['duration']}",
    )
    session.add(w)
    session.flush()
    for item in preset["exercises"]:
        ex = get_or_create_exercise(session, item["name"], item["muscles"])
        for i in range(max(0, adjustments.get(item["name"], item["sets"]))):
            session.add(WorkoutSet(
                workout_id=w.id, exercise_id=ex.id, set_index=i,
                reps=item.get("reps"), duration_s=item.get("seconds"),
                effort="easy" if effort == "easy" else "hard",
            ))
    session.commit()
    session.refresh(w)
    return w
