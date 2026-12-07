import datetime as dt
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import Session, select

from ..config import now_local, today
from ..db import get_session
from ..models import NutritionDay
from ..services.refuel import refuel
from ..services.yazio_ocr import parse_yazio_text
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
    """Simple format for the iOS Shortcut: one 'YYYY-MM-DD;value' line per day.

    `notification` is a ready-to-show line (empty when there is nothing to say): the evening
    Shortcut displays it, which is how the « Ravitaillement » reminder reaches the iPhone.
    """
    saved = ingest_health_lines(session, body.model_dump())
    r = refuel(session, now_local())
    return {"saved": saved, "notification": r["message"] if r["status"] in ("gap", "ok") else ""}


@router.get("/refuel")
def get_refuel(session: Session = Depends(get_session)) -> dict:
    return refuel(session, now_local())


class ScreenshotIn(BaseModel):
    text: str
    date: dt.date | None = None


@router.post("/screenshot")
def screenshot(body: ScreenshotIn, session: Session = Depends(get_session)) -> dict:
    """Plan B when Apple Health stays empty: the Shortcut posts the OCR text of a Yazio screenshot."""
    found = parse_yazio_text(body.text)
    if not found:
        raise HTTPException(422, "Je n'ai pas reconnu l'écran Yazio. Ouvre le Journal (le résumé en haut) et refais une capture.")
    day = body.date or today()
    saved = ingest_nutrition(session, [{"date": day, **found}], "capture")
    parts = [f"{found['kcal']} kcal"] + [
        f"{label} {found[k]:g} g" for k, label in (("protein_g", "P"), ("carbs_g", "G"), ("fat_g", "L")) if found[k] is not None
    ]
    return {"saved": saved, "date": day.isoformat(), **found, "message": f"Capture lue : {' · '.join(parts)} ({day.strftime('%d/%m')})."}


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
