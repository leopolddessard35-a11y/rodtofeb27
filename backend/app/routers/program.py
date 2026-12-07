"""The Liftosaur program (Liftoscript text) so the phone can copy it straight into Liftosaur."""
import re

from fastapi import APIRouter

from ..config import REPO_ROOT
from ..services.progression import display_name

router = APIRouter(prefix="/api", tags=["program"])
PROGRAM = REPO_ROOT / "liftosaur" / "programme-roadtofeb27.txt"


def _scheme(parts: list[str]) -> str:
    """'4x6', '20kg' → '4 × 6 · 20 kg'; '3x1 45s|60s' → '3 × 45 s'."""
    if len(parts) < 2:
        return ""
    sets = parts[1]
    timed = re.match(r"(\d+)x1 (\d+)s", sets)
    out = f"{timed[1]} × {timed[2]} s" if timed else sets.replace("x", " × ").replace("-", "–")
    weight = next((p for p in parts[2:] if re.fullmatch(r"[\d.]+kg", p)), None)
    return f"{out} · {weight[:-2]} kg" if weight else out


def program_days(text: str) -> list[dict]:
    days: list[dict] = []
    for line in text.splitlines():
        if line.startswith("## "):
            days.append({"name": line[3:].strip(), "exercises": []})
        elif days and line.strip() and not line.startswith(("#", "//")):
            parts = [p.strip() for p in line.split("/")]
            days[-1]["exercises"].append({"name": parts[0], "label": display_name(parts[0]), "scheme": _scheme(parts)})
    return days


@router.get("/program")
def program() -> dict:
    text = PROGRAM.read_text(encoding="utf-8")
    return {"text": text, "days": program_days(text)}
