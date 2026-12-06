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


HEALTH_FIELDS = ("kcal", "protein_g", "carbs_g", "fat_g")


def _health_number(raw: str) -> float | None:
    cleaned = "".join(ch for ch in raw if ch.isdigit() or ch in ",.-")
    return _num(cleaned)


def ingest_health_lines(session: Session, metrics: dict[str, str | None]) -> int:
    """Lines 'YYYY-MM-DD;value' per metric (format produced by the iOS Shortcut).

    Each metric only updates its own column, so kcal and protein can be sent separately.
    Zero or unparsable values are ignored. Returns the number of (date, metric) values saved.
    """
    saved = 0
    for fld in HEALTH_FIELDS:
        for line in (metrics.get(fld) or "").splitlines():
            if ";" not in line:
                continue
            raw_date, raw_value = line.split(";", 1)
            try:
                day = date.fromisoformat(raw_date.strip()[:10])
            except ValueError:
                continue
            value = _health_number(raw_value)
            if not value or value <= 0:
                continue
            row = session.get(NutritionDay, day) or NutritionDay(date=day)
            setattr(row, fld, round(value) if fld == "kcal" else round(value, 1))
            row.source, row.imported_at = "yazio_shortcut", now()
            session.add(row)
            saved += 1
    session.commit()
    return saved
