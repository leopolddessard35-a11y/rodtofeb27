import datetime as dt
from datetime import timedelta

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlmodel import Session, select

from ..config import today
from ..db import get_session
from ..models import NutritionDay
from ..services.yazio_import import ingest_health_lines, ingest_nutrition

router = APIRouter(prefix="/api/nutrition", tags=["nutrition"])


class IngestIn(BaseModel):
    days: list[dict]


class ManualIn(BaseModel):
    date: dt.date
    kcal: float
    protein_g: float | None = None
    carbs_g: float | None = None
    fat_g: float | None = None


@router.post("/ingest")
def ingest(body: IngestIn, session: Session = Depends(get_session)) -> dict:
    return {"saved": ingest_nutrition(session, body.days, "yazio_shortcut")}


class HealthLinesIn(BaseModel):
    kcal: str | None = None
    protein_g: str | None = None
    carbs_g: str | None = None
    fat_g: str | None = None


@router.post("/health")
def health_lines(body: HealthLinesIn, session: Session = Depends(get_session)) -> dict:
    """Simple format for the iOS Shortcut: one 'YYYY-MM-DD;value' line per day."""
    return {"saved": ingest_health_lines(session, body.model_dump())}


@router.post("/manual")
def manual(body: ManualIn, session: Session = Depends(get_session)) -> dict:
    return {"saved": ingest_nutrition(session, [body.model_dump()], "manual")}


@router.get("")
def list_days(days: int = 28, session: Session = Depends(get_session)) -> dict:
    since = today() - timedelta(days=days - 1)
    rows = session.exec(
        select(NutritionDay).where(NutritionDay.date >= since).order_by(NutritionDay.date.desc())
    ).all()
    return {"days": [r.model_dump(mode="json") for r in rows]}
