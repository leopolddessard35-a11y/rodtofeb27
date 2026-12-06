"""Weeks held (≥ 2 sessions, any kind; at most one Jour Sans counts). No daily streak that can break."""
from datetime import date, timedelta

from sqlmodel import Session, select

from ..models import Workout
from .volume import week_start

SESSIONS_FOR_HELD = 2


def weeks_summary(session: Session, start: date, today: date) -> dict:
    first, current = week_start(start), week_start(today)
    rows = session.exec(
        select(Workout.date, Workout.source).where(Workout.date >= first, Workout.date <= today)
    ).all()
    dates = [d for d, _ in rows]
    weeks = []
    ws = first
    while ws <= current:
        in_week = [src for d, src in rows if ws <= d < ws + timedelta(days=7)]
        rescues = sum(1 for src in in_week if src == "rescue")
        n = len(in_week) - rescues + min(1, rescues)
        weeks.append({
            "start": ws.isoformat(), "sessions": n,
            "held": n >= SESSIONS_FOR_HELD, "current": ws == current,
        })
        ws += timedelta(days=7)
    held = sum(w["held"] for w in weeks)
    total = sum(1 for w in weeks if not w["current"] or w["held"])
    month = {d for d in dates if d.year == today.year and d.month == today.month}
    active = {d for d in dates if d >= start}
    return {"weeks": weeks, "held_count": held, "total": total, "active_days_month": len(month),
            "active_days_total": len(active)}


def message_of_day(this_week: dict, today: date) -> str:
    n = this_week["sessions"]
    if n >= SESSIONS_FOR_HELD:
        return "Semaine tenue ✓"
    if n == 1:
        return "Encore une séance."
    return "Deux séances cette semaine."
