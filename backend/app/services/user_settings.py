"""User-editable settings stored in the settings table."""
from datetime import timedelta

from sqlmodel import Session, select

from ..config import today
from ..db import kv_get, kv_set
from ..models import CalorieTarget
from .progression import DEFAULT_DUMBBELLS, clean_dumbbells

DEFAULT_KEY_LIFTS = [
    "Incline Bench Press, Dumbbell",
    "Pull Up",
    "Lateral Raise",
    "Bent Over One Arm Row",
]
KEYS = ("protein_target_g", "start_weight_kg", "key_lifts", "lower_body_rest", "rest_evenings", "dumbbells")


def current_target(session: Session) -> CalorieTarget | None:
    return session.exec(
        select(CalorieTarget)
        .where(CalorieTarget.effective_from <= today())
        .order_by(CalorieTarget.effective_from.desc(), CalorieTarget.id.desc())
    ).first() or session.exec(select(CalorieTarget).order_by(CalorieTarget.id.desc())).first()


def set_kcal_target(session: Session, kcal: int, reason: str) -> None:
    cur = current_target(session)
    if cur and cur.kcal == kcal:
        return
    session.add(CalorieTarget(effective_from=today(), kcal=kcal, reason=reason))


def read_settings(session: Session) -> dict:
    target = current_target(session)
    return {
        "kcal_target": target.kcal if target else None,
        "protein_target_g": kv_get(session, "protein_target_g"),
        "start_weight_kg": kv_get(session, "start_weight_kg"),
        "key_lifts": kv_get(session, "key_lifts", DEFAULT_KEY_LIFTS),
        "lower_body_rest": kv_get(session, "lower_body_rest", True),
        "rest_evenings": kv_get(session, "rest_evenings", [2, 3]),
        "dumbbells": kv_get(session, "dumbbells") or DEFAULT_DUMBBELLS,
        "onboarded": target is not None,
    }


def update_settings(session: Session, data: dict) -> dict:
    if data.get("kcal_target") and kv_get(session, "program_start") is None:
        t = today()
        kv_set(session, "program_start", (t - timedelta(days=t.weekday())).isoformat())
    if data.get("kcal_target"):
        set_kcal_target(session, int(data["kcal_target"]), "Réglage manuel")
    if data.get("dumbbells") is not None:
        data = data | {"dumbbells": clean_dumbbells(data["dumbbells"])}
    for key in KEYS:
        if key in data and data[key] is not None:
            kv_set(session, key, data[key])
    session.commit()
    return read_settings(session)
