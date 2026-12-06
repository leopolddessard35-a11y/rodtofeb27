from fastapi import APIRouter, Depends
from fastapi.concurrency import run_in_threadpool
from sqlmodel import Session

from ..db import get_session
from ..services.garmin_sync import garmin_status, run_sync

router = APIRouter(prefix="/api/garmin", tags=["garmin"])


@router.get("/status")
def status(session: Session = Depends(get_session)) -> dict:
    return garmin_status(session)


@router.post("/sync")
async def sync(session: Session = Depends(get_session)) -> dict:
    return await run_in_threadpool(run_sync, session)
