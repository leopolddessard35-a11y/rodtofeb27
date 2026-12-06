from dataclasses import asdict

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from sqlmodel import Session

from ..db import get_session
from ..services.liftosaur_import import import_liftosaur_csv

router = APIRouter(prefix="/api/import", tags=["import"])


@router.post("/liftosaur")
async def import_liftosaur(file: UploadFile, session: Session = Depends(get_session)) -> dict:
    content = await file.read()
    try:
        return asdict(import_liftosaur_csv(session, content, file.filename))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
