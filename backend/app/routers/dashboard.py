from datetime import date, timedelta
from statistics import mean

from fastapi import APIRouter, Depends
from sqlmodel import Session, select

from ..config import get_settings, now_local, today
from ..db import get_session, kv_get
from ..models import DailyMetric, Workout
from ..services import access
from ..services.achievements import fresh_record, milestones, records, sources_status, weekly_review
from ..services.backup import last_backup
from ..services.calorie_engine import current_palier, slope_kg_per_week, trend_series
from ..services.consistency import message_of_day, weeks_summary
from ..services.fatigue import fatigue_overview
from ..services.garmin_sync import garmin_status
from ..services.plan import today_plan
from ..services.program import personalized_program, program_status
from ..services.progression import key_lift_history, stall_alert
from ..services.recommendation_service import current_recommendation, load_series
from ..services.refuel import refuel
from ..services.user_settings import read_settings
from ..services.volume import volume_history, weekly_volume

router = APIRouter(prefix="/api", tags=["dashboard"])
POINT_DAYS = 70


def _avg(values) -> float | None:
    values = [v for v in values if v]
    return round(mean(values)) if values else None


@router.get("/dashboard")
def dashboard(session: Session = Depends(get_session)) -> dict:
    t = today()
    cfg = get_settings()
    settings = read_settings(session)
    weights, kcal, _steps = load_series(session, POINT_DAYS + 14)
    trend = trend_series(weights)
    palier = current_palier(trend, t)
    points = [
        {"date": d.isoformat(), "weight": weights.get(d), "trend": trend[d]}
        for d in sorted(trend) if (t - d).days < POINT_DAYS
    ]
    start = date.fromisoformat(kv_get(session, "program_start") or (t - timedelta(days=t.weekday())).isoformat())
    weeks = weeks_summary(session, start, t)
    recent = session.exec(
        select(DailyMetric).where(DailyMetric.date > t - timedelta(days=14)).order_by(DailyMetric.date)
    ).all()
    latest = recent[-1] if recent else session.exec(select(DailyMetric).order_by(DailyMetric.date.desc())).first()
    lifts = key_lift_history(session, settings["key_lifts"], dumbbells=settings["dumbbells"])
    from ..models import NutritionDay

    food = session.exec(select(NutritionDay).where(NutritionDay.date > t - timedelta(days=7))).all()
    eaten = session.get(NutritionDay, t)
    target = settings["kcal_target"]
    today_food = {
        "kcal": eaten.kcal if eaten else None,
        "protein_g": eaten.protein_g if eaten else None,
        "carbs_g": eaten.carbs_g if eaten else None,
        "fat_g": eaten.fat_g if eaten else None,
        "gap": (target - eaten.kcal) if eaten and eaten.kcal and target else None,
    }
    recs = records(lifts)
    trend_vals = [trend[d] for d in sorted(trend) if d >= start]
    start_kg = settings["start_weight_kg"] or (trend_vals[0] if trend_vals else None)
    now_kg = points[-1]["trend"] if points else None
    garmin = garmin_status(session)
    return {
        "sources": sources_status(session, t),
        "new_record": fresh_record(recs, t),
        "records": recs[:10],
        "weekly_review": weekly_review(session, t, trend, lifts, target),
        "milestones": milestones(session, t, start, weeks, start_kg, now_kg, len(recs)),
        "today": t.isoformat(),
        "goal_date": cfg.goal_date.isoformat(),
        "days_left": (cfg.goal_date - t).days,
        "message_of_day": message_of_day(weeks["weeks"][-1], t),
        "consistency": weeks,
        "weight": {
            "trend": points[-1]["trend"] if points else None,
            "slope_kg_per_week": slope_kg_per_week(trend, t),
            "palier": {"level_kg": palier.level_kg, "since": palier.since.isoformat(),
                       "days_held": palier.days_held} if palier else None,
            "points": points,
        },
        "recommendation": current_recommendation(session),
        "nutrition": {
            "avg_kcal_7d": _avg(n.kcal for n in food), "avg_protein_7d": _avg(n.protein_g for n in food),
            "logged_days_7d": len(food), "kcal_target": settings["kcal_target"],
            "protein_target_g": settings["protein_target_g"],
            "avg_carbs_7d": _avg(n.carbs_g for n in food), "avg_fat_7d": _avg(n.fat_g for n in food),
            "today": today_food,
        },
        "refuel": refuel(session, now_local()),
        "today_plan": today_plan(session, t),
        "volume_week": weekly_volume(session, t),
        "volume_history": volume_history(session, t, 8),
        "key_lifts": lifts,
        "stall_alert": stall_alert(lifts),
        "fatigue": fatigue_overview(session, now_local().replace(tzinfo=None)),
        "program_update": _program_update(session, settings["dumbbells"]),
        "latest_metrics": latest.model_dump(mode="json") if latest else None,
        "recent_metrics": [m.model_dump(mode="json") for m in recent],
        "last_backup": last_backup(),
        "garmin": garmin,
        "onboarded": settings["onboarded"],
        "setup": {
            "goals": settings["onboarded"],
            "access": access.is_protected(),
            "garmin": garmin["state"] == "ok",
            "liftosaur": session.exec(select(Workout.id).where(Workout.source == "liftosaur")).first() is not None,
            "yazio": session.exec(
                select(NutritionDay.date)).first() is not None,
        },
    }


def _program_update(session: Session, dumbbells: list[float]) -> dict:
    st = program_status(session, personalized_program(session, dumbbells))
    return {"pending": st["pending"], "count": len(st["changes"])}
