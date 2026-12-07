"""The Liftosaur program (Liftoscript text) so the phone can copy it straight into Liftosaur."""
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlmodel import Session

from ..config import REPO_ROOT
from ..db import get_session
from ..services.program import mark_copied, personalized_program, program_days, program_status

router = APIRouter(prefix="/api", tags=["program"])


@router.get("/program")
def program(session: Session = Depends(get_session)) -> dict:
    text = personalized_program(session)
    return {"text": text, "days": program_days(text), "update": program_status(session, text)}


class CopiedIn(BaseModel):
    text: str = Field(max_length=200_000)


@router.post("/program/copied")
def program_copied(body: CopiedIn, session: Session = Depends(get_session)) -> dict:
    mark_copied(session, body.text)
    return {"ok": True}


CLAUDE_INSTRUCTIONS = REPO_ROOT / "docs" / "claude-projet-roadtofeb27.md"


@router.get("/claude/instructions")
def claude_instructions() -> dict:
    """Instructions for the dedicated Claude project, to paste once into the project settings."""
    return {"text": CLAUDE_INSTRUCTIONS.read_text(encoding="utf-8")}
