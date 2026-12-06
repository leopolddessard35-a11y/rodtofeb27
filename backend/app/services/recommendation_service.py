"""Loads engine inputs from the DB and manages the recommendation lifecycle."""
from datetime import timedelta

from sqlmodel import Session, select

from ..config import today
from ..models import DailyMetric, NutritionDay, Recommendation as RecRow
from .calorie_engine import Recommendation, evaluate
from .user_settings import current_target, set_kcal_target

ACTIONABLE = ("increase", "decrease", "consolidate")
DISMISS_DAYS = 7
HISTORY_DAYS = 60


def load_series(session: Session, days: int = HISTORY_DAYS):
    since = today() - timedelta(days=days)
    metrics = session.exec(select(DailyMetric).where(DailyMetric.date >= since)).all()
    food = session.exec(select(NutritionDay).where(NutritionDay.date >= since)).all()
    weights = {m.date: m.weight_kg for m in metrics if m.weight_kg}
    steps = {m.date: m.steps for m in metrics if m.steps}
    kcal = {n.date: n.kcal for n in food if n.kcal}
    return weights, kcal, steps


def _last_applied(session: Session):
    row = session.exec(
        select(RecRow).where(RecRow.status == "applied").order_by(RecRow.decided_on.desc())
    ).first()
    return row.decided_on if row else None


def current_recommendation(session: Session) -> dict:
    t = today()
    weights, kcal, steps = load_series(session)
    target = current_target(session)
    rec = evaluate(t, weights, kcal, steps, target.kcal if target else None, _last_applied(session))
    out = rec.as_dict() | {"id": None, "kcal_target": target.kcal if target else None}
    if rec.kind not in ACTIONABLE:
        return out

    dismissed = session.exec(
        select(RecRow).where(
            RecRow.kind == rec.kind, RecRow.status == "dismissed",
            RecRow.decided_on >= t - timedelta(days=DISMISS_DAYS),
        )
    ).first()
    if dismissed:
        return Recommendation(
            "hold", 0, rec.trend_kg_per_week,
            "Ok, on garde ton objectif actuel. On refera le point dans quelques jours.", rec.notes,
        ).as_dict() | {"id": None, "kcal_target": out["kcal_target"]}

    pending = session.exec(
        select(RecRow).where(RecRow.status == "pending", RecRow.kind == rec.kind)
        .order_by(RecRow.id.desc())
    ).first()
    if not pending:
        for old in session.exec(select(RecRow).where(RecRow.status == "pending")):
            old.status = "expired"
        pending = RecRow(
            created_on=t, kind=rec.kind, delta_kcal=rec.delta_kcal,
            trend_kg_per_week=rec.trend_kg_per_week, message=rec.message,
        )
        session.add(pending)
        session.commit()
        session.refresh(pending)
    return out | {"id": pending.id}


def decide(session: Session, rec_id: int, apply: bool) -> dict:
    row = session.get(RecRow, rec_id)
    if not row or row.status != "pending":
        raise KeyError(rec_id)
    row.status, row.decided_on = ("applied" if apply else "dismissed"), today()
    if apply:
        target = current_target(session)
        base = target.kcal if target else 2500
        set_kcal_target(session, base + row.delta_kcal, row.message[:120])
    session.commit()
    return {"status": row.status}
