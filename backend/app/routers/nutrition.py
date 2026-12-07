import datetime as dt
from datetime import timedelta

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from sqlmodel import Session, select

from ..config import now_local, today
from ..db import get_session
from ..models import NutritionDay
from ..services.refuel import refuel
from ..services.yazio_import import ingest_health_lines, ingest_nutrition
from ..services.yazio_ocr import OcrUnavailable, read_image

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


@router.post("/screenshot")
async def screenshot(image: UploadFile = File(...), date: str | None = Form(None), session: Session = Depends(get_session)) -> dict:
    """Totals of a day read from a Yazio screenshot (plan B when Apple Health stays empty).

    The picture is only read, never stored.
    """
    try:
        day = dt.date.fromisoformat(date) if date else today()
    except ValueError:
        raise HTTPException(422, "Date invalide.") from None
    try:
        found = read_image(await image.read())
    except OcrUnavailable:
        raise HTTPException(
            503, "La lecture de capture demande un petit outil sur le Mac. Dans le Terminal : brew install tesseract"
        ) from None
    if not found:
        raise HTTPException(
            422,
            "Je n'ai pas reconnu le résumé de Yazio. Prends la capture sur l'onglet Journal, "
            "avec Mangées, Glucides, Protéines et Lipides bien visibles.",
        )
    ingest_nutrition(session, [{"date": day, **found}], "capture")
    parts = [f"{found['kcal']} kcal"] + [
        f"{label} {found[k]:g} g" for k, label in (("protein_g", "P"), ("carbs_g", "G"), ("fat_g", "L")) if found[k] is not None
    ]
    return {"saved": 1, "date": day.isoformat(), **found, "message": f"Capture lue : {' · '.join(parts)}."}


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
