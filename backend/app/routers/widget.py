"""Tiny feeds for the iPhone: home-screen widget and morning weigh-in reminder."""

from fastapi import APIRouter, Depends, Request
from fastapi.responses import PlainTextResponse
from sqlmodel import Session, select

from ..config import REPO_ROOT, get_settings, now_local, today
from ..db import get_session
from ..models import NutritionDay, Workout
from ..services import access
from ..services.consistency import SESSIONS_FOR_HELD
from ..services.plan import today_plan
from ..services.reminders import weighin_reminder
from ..services.user_settings import current_target
from ..services.volume import week_start

router = APIRouter(prefix="/api", tags=["widget"])


@router.get("/reminders/weighin")
def weighin(session: Session = Depends(get_session)) -> dict:
    return weighin_reminder(session, today())


@router.get("/widget")
def widget(session: Session = Depends(get_session)) -> dict:
    t = today()
    plan = today_plan(session, t)
    short = {"done": "Séance faite ✓", "renfo": "Soir léger · renfo 20 min"}.get(plan["kind"], plan["next_day"])
    rows = session.exec(select(Workout.source).where(Workout.date >= week_start(t), Workout.date <= t)).all()
    rescues = sum(1 for s in rows if s == "rescue")
    target = current_target(session)
    eaten = session.get(NutritionDay, t)
    kcal = eaten.kcal if eaten and eaten.kcal else None
    return {
        "days_left": (get_settings().goal_date - t).days,
        "plan": {"kind": plan["kind"], "short": short},
        "week": {"sessions": len(rows) - rescues + min(1, rescues), "goal": SESSIONS_FOR_HELD},
        "kcal": {"today": kcal, "target": target.kcal if target else None,
                 "gap": (target.kcal - kcal) if target and kcal else None},
        "updated": now_local().isoformat(timespec="minutes"),
    }


@router.get("/widget/script", response_class=PlainTextResponse)
def widget_script(request: Request) -> str:
    """The Scriptable widget, with this Mac's address already filled in."""
    text = (REPO_ROOT / "widgets" / "roadtofeb27-widget.js").read_text(encoding="utf-8")
    base = str(request.base_url).rstrip("/")
    return text.replace("http://MON-MAC.local:8000", base).replace("__ACCESS_KEY__", access.automation_key())
