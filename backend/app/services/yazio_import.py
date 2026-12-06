"""Nutrition days from the iOS Shortcut (Apple Health ← Yazio) or manual entry."""
from datetime import date

from sqlmodel import Session

from ..models import NutritionDay, now


def _num(v) -> float | None:
    try:
        return float(str(v).replace(",", ".")) if v not in (None, "") else None
    except ValueError:
        return None


def ingest_nutrition(session: Session, days: list[dict], source: str) -> int:
    """Upsert by date. A day with no/zero kcal is 'not logged' and is skipped."""
    saved = 0
    for d in days:
        kcal = _num(d.get("kcal"))
        if not kcal or kcal <= 0:
            continue
        day = d["date"] if isinstance(d["date"], date) else date.fromisoformat(str(d["date"])[:10])
        row = session.get(NutritionDay, day) or NutritionDay(date=day)
        row.kcal = round(kcal)
        for k in ("protein_g", "carbs_g", "fat_g"):
            v = _num(d.get(k))
            setattr(row, k, round(v, 1) if v is not None else None)
        row.source, row.imported_at = source, now()
        session.add(row)
        saved += 1
    session.commit()
    return saved
