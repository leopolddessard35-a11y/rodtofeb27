from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from sqlmodel import Session

from ..db import get_session
from ..services import access
from ..services.garmin_sync import garmin_status, run_sync

router = APIRouter(prefix="/api/garmin", tags=["garmin"])


@router.get("/status")
def status(session: Session = Depends(get_session)) -> dict:
    return garmin_status(session)


@router.post("/sync")
async def sync(session: Session = Depends(get_session)) -> dict:
    return await run_in_threadpool(run_sync, session)


from fastapi import HTTPException  # noqa: E402
from pydantic import BaseModel  # noqa: E402

from ..services.garmin_login import LoginError, finish_login, start_login  # noqa: E402


class LoginIn(BaseModel):
    email: str
    password: str


class MfaIn(BaseModel):
    code: str


def private_channel(request: Request) -> None:
    """The Garmin password must not cross the Wi-Fi in clear: only from the Mac or over https."""
    if not (access.is_local(request) or access.is_https(request)):
        raise HTTPException(403, "Pour protéger ton mot de passe Garmin, connecte-toi depuis le Mac ou via l'adresse https (Tailscale).")


@router.post("/login", dependencies=[Depends(private_channel)])
async def login(body: LoginIn) -> dict:
    try:
        return await run_in_threadpool(start_login, body.email, body.password)
    except LoginError as e:
        raise HTTPException(400, str(e)) from e


@router.post("/mfa", dependencies=[Depends(private_channel)])
async def mfa(body: MfaIn) -> dict:
    try:
        return await run_in_threadpool(finish_login, body.code)
    except LoginError as e:
        raise HTTPException(400, str(e)) from e
