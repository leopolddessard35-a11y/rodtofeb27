from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlmodel import Session

from ..db import get_session
from ..services.notify import NotifyError, get_config, save_config, send_test

router = APIRouter(prefix="/api/notify", tags=["notify"])


class NotifyIn(BaseModel):
    channel: str | None = Field(default=None, pattern="^(none|gmail|ntfy)$")
    gmail_user: str | None = Field(default=None, max_length=200)
    gmail_to: str | None = Field(default=None, max_length=200)
    gmail_password: str | None = Field(default=None, max_length=100)
    ntfy_topic: str | None = Field(default=None, pattern=r"^[A-Za-z0-9_-]{6,64}$")
    events: dict[str, bool] | None = None


@router.get("")
def read(session: Session = Depends(get_session)) -> dict:
    return get_config(session)


@router.put("")
def write(body: NotifyIn, session: Session = Depends(get_session)) -> dict:
    return save_config(session, body.model_dump(exclude_none=True))


@router.post("/test")
def test(session: Session = Depends(get_session)) -> dict:
    try:
        send_test(session)
    except NotifyError as e:
        raise HTTPException(400, str(e)) from e
    return {"ok": True}
