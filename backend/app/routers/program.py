"""The Liftosaur program (Liftoscript text) so the phone can copy it straight into Liftosaur."""
from fastapi import APIRouter

from ..config import REPO_ROOT

router = APIRouter(prefix="/api", tags=["program"])
PROGRAM = REPO_ROOT / "liftosaur" / "programme-roadtofeb27.txt"


def program_days(text: str) -> list[dict]:
    days: list[dict] = []
    for line in text.splitlines():
        if line.startswith("## "):
            days.append({"name": line[3:].strip(), "exercises": []})
        elif days and line.strip() and not line.startswith(("#", "//")):
            days[-1]["exercises"].append(line.split("/")[0].strip())
    return days


@router.get("/program")
def program() -> dict:
    text = PROGRAM.read_text(encoding="utf-8")
    return {"text": text, "days": program_days(text)}
