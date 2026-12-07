from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlmodel import Session

from ..db import get_session
from ..services.user_settings import read_settings, update_settings

router = APIRouter(prefix="/api/settings", tags=["settings"])


class SettingsIn(BaseModel):
    kcal_target: int | None = None
    protein_target_g: int | None = None
    start_weight_kg: float | None = None
    key_lifts: list[str] | None = None
    lower_body_rest: bool | None = None
    rest_evenings: list[int] | None = None
    dumbbells: list[float] | None = None


@router.get("")
def get_settings_route(session: Session = Depends(get_session)) -> dict:
    return read_settings(session)


@router.put("")
def put_settings(body: SettingsIn, session: Session = Depends(get_session)) -> dict:
    return update_settings(session, body.model_dump(exclude_none=True))
