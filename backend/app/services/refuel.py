"""« Ravitaillement » : a calm evening nudge when today's calories fall short. Never a reproach."""
from datetime import datetime

from sqlmodel import Session

from ..models import NutritionDay
from .user_settings import current_target

EVENING_HOUR = 17
CLOSE_ENOUGH = 150
# (idea, kcal) — easy, dense, no cooking. Largest first.
IDEAS = [
    ("un shaker lait entier + flocons d'avoine + banane", 550),
    ("un bol de fromage blanc + miel + granola", 350),
    ("2 tartines de pain + beurre de cacahuète", 300),
    ("une poignée d'amandes ou de noix", 180),
    ("un grand verre de lait entier", 130),
    ("une banane", 105),
]


def _ideas(gap: int) -> list[str]:
    out, left = [], gap
    for text, kcal in IDEAS:
        if left <= CLOSE_ENOUGH // 2 or len(out) == 3:
            break
        if kcal <= left + 120:
            out.append(text)
            left -= kcal
    return out or [IDEAS[-1][0]]


def refuel(session: Session, at: datetime) -> dict:
    target = current_target(session)
    if not target:
        return {"status": "no_target", "gap": None, "message": "", "ideas": []}
    if at.hour < EVENING_HOUR:
        return {"status": "early", "gap": None, "message": "", "ideas": []}
    row = session.get(NutritionDay, at.date())
    eaten = row.kcal if row and row.kcal else 0
    gap = target.kcal - eaten
    if not eaten:
        return {"status": "unlogged", "gap": gap, "ideas": [],
                "message": "Rien de noté aujourd'hui dans Yazio. Une estimation rapide suffit."}
    if gap <= CLOSE_ENOUGH:
        return {"status": "ok", "gap": max(gap, 0), "ideas": [], "message": "Objectif du jour atteint ✓"}
    ideas = _ideas(gap)
    return {"status": "gap", "gap": gap, "ideas": ideas,
            "message": f"Ravitaillement : il manque ~{gap} kcal. Idée : {' + '.join(ideas)}."}
