from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlmodel import Session

from ..config import now_local
from ..db import get_session
from ..services.weighins import add_weighin, delete_weighin, list_weighins

router = APIRouter(prefix="/api", tags=["weighins"])


class WeighInIn(BaseModel):
    weight_kg: float = Field(ge=30, le=200)
    at: datetime | None = None  # local wall-clock time; now when omitted


@router.post("/weighins")
def post_weighin(body: WeighInIn, session: Session = Depends(get_session)) -> dict:
    at = body.at or now_local()
    if at.tzinfo:
        at = at.astimezone(now_local().tzinfo)
    w = add_weighin(session, body.weight_kg, at)
    return {"id": w.id, "at": w.at.isoformat(timespec="seconds"), "weight_kg": w.weight_kg}


@router.get("/weighins")
def get_weighins(days: int = 60, session: Session = Depends(get_session)) -> list[dict]:
    return list_weighins(session, days)


@router.delete("/weighins/{wid}")
def remove_weighin(wid: int, session: Session = Depends(get_session)) -> dict:
    if not delete_weighin(session, wid):
        raise HTTPException(404, "Pesée introuvable")
    return {"ok": True}
