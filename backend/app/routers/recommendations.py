from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session

from ..db import get_session
from ..services.recommendation_service import current_recommendation, decide

router = APIRouter(prefix="/api/recommendation", tags=["recommendation"])


@router.get("")
def get_recommendation(session: Session = Depends(get_session)) -> dict:
    return current_recommendation(session)


@router.post("/{rec_id}/{action}")
def act(rec_id: int, action: str, session: Session = Depends(get_session)) -> dict:
    if action not in ("apply", "dismiss"):
        raise HTTPException(404)
    try:
        return decide(session, rec_id, action == "apply")
    except KeyError as e:
        raise HTTPException(404, "Recommandation introuvable ou déjà traitée") from e
