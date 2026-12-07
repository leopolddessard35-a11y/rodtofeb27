"""Manual weigh-ins with their time. The day's weight (trend, calories) is the day's first weigh-in:
the morning one when there is one, which moves less with meals and water."""
from datetime import date, datetime, time, timedelta

from sqlmodel import Session, select

from ..models import DailyMetric, WeighIn


def day_weighins(session: Session, day: date) -> list[WeighIn]:
    start = datetime.combine(day, time())
    return list(session.exec(
        select(WeighIn).where(WeighIn.at >= start, WeighIn.at < start + timedelta(days=1)).order_by(WeighIn.at)
    ).all())


def has_manual(session: Session, day: date) -> bool:
    return bool(day_weighins(session, day))


def _refresh_day(session: Session, day: date) -> None:
    rows = day_weighins(session, day)
    metric = session.get(DailyMetric, day) or DailyMetric(date=day)
    metric.weight_kg = rows[0].weight_kg if rows else None
    session.add(metric)


def add_weighin(session: Session, kg: float, at: datetime) -> WeighIn:
    at = at.replace(tzinfo=None, second=0, microsecond=0)
    kg = round(kg, 2)
    same = session.exec(select(WeighIn).where(WeighIn.at == at, WeighIn.weight_kg == kg)).first()
    if same:  # a double tap, not a second weigh-in
        return same
    w = WeighIn(at=at, weight_kg=kg)
    session.add(w)
    session.flush()
    _refresh_day(session, w.at.date())
    session.commit()
    session.refresh(w)
    return w


def delete_weighin(session: Session, wid: int) -> bool:
    w = session.get(WeighIn, wid)
    if w is None:
        return False
    day = w.at.date()
    session.delete(w)
    session.flush()
    _refresh_day(session, day)
    session.commit()
    return True


def list_weighins(session: Session, days: int = 60) -> list[dict]:
    since = datetime.now() - timedelta(days=days)
    rows = session.exec(select(WeighIn).where(WeighIn.at >= since).order_by(WeighIn.at.desc())).all()
    first: dict[date, int] = {}
    for w in sorted(rows, key=lambda x: x.at):
        first.setdefault(w.at.date(), w.id)
    return [{"id": w.id, "at": w.at.isoformat(timespec="seconds"), "weight_kg": w.weight_kg, "source": w.source,
             "counts": first[w.at.date()] == w.id} for w in rows]
