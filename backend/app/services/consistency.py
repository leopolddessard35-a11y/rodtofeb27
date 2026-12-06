"""Weeks held (≥ 2 sessions, any kind). No daily streak that can break."""
from datetime import date, timedelta

from sqlmodel import Session, select

from ..models import Workout
from .volume import week_start

SESSIONS_FOR_HELD = 2


def weeks_summary(session: Session, start: date, today: date) -> dict:
    first, current = week_start(start), week_start(today)
    dates = session.exec(select(Workout.date).where(Workout.date >= first, Workout.date <= today)).all()
    weeks = []
    ws = first
    while ws <= current:
        n = sum(1 for d in dates if ws <= d < ws + timedelta(days=7))
        weeks.append({
            "start": ws.isoformat(), "sessions": n,
            "held": n >= SESSIONS_FOR_HELD, "current": ws == current,
        })
        ws += timedelta(days=7)
    held = sum(w["held"] for w in weeks)
    total = sum(1 for w in weeks if not w["current"] or w["held"])
    month = {d for d in dates if d.year == today.year and d.month == today.month}
    return {"weeks": weeks, "held_count": held, "total": total, "active_days_month": len(month)}


def message_of_day(this_week: dict, today: date) -> str:
    n = this_week["sessions"]
    if n >= SESSIONS_FOR_HELD:
        return "Semaine tenue ✓"
    if n == 1:
        return "Encore une séance."
    return "Deux séances cette semaine."
