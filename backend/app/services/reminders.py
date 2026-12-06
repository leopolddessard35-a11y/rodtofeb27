"""Gentle morning nudge to step on the scale, only after a few days without a weight."""
from datetime import date

from sqlmodel import Session, func, select

from ..models import DailyMetric

WEIGHIN_AFTER_DAYS = 3


def weighin_reminder(session: Session, t: date) -> dict:
    last = session.exec(select(func.max(DailyMetric.date)).where(DailyMetric.weight_kg.is_not(None))).one()
    days = (t - last).days if last else None
    due = days is None or days >= WEIGHIN_AFTER_DAYS
    if not due:
        return {"due": False, "days_since": days, "message": ""}
    lead = "Pas encore de pesée" if days is None else f"Pas de pesée depuis {days} jours"
    return {"due": True, "days_since": days,
            "message": f"{lead}. Une pesée ce matin ? À jeun, après les toilettes : 10 secondes."}
