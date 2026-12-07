import datetime as dt

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import Session, select

from ..config import today
from ..db import get_session, kv_get, kv_set
from ..models import Exercise, Workout, WorkoutSet
from ..services.claude_brief import session_brief
from ..services.compensation import list_presets, log_compensation
from ..services.liftosaur_import import DELETED_KEY
from ..services.progression import display_name
from ..services.rescue import log_rescue
from ..services.volume import set_weight

router = APIRouter(prefix="/api", tags=["workouts"])


class CompensationIn(BaseModel):
    preset_id: str
    date: dt.date | None = None
    effort: str = "hard"
    adjustments: dict[str, int] | None = None


def workout_summary(session: Session, w: Workout) -> dict:
    rows = session.exec(
        select(WorkoutSet, Exercise).join(Exercise, Exercise.id == WorkoutSet.exercise_id)
        .where(WorkoutSet.workout_id == w.id).order_by(WorkoutSet.id)
    ).all()
    exercises: dict[str, dict] = {}
    for s, ex in rows:
        e = exercises.setdefault(ex.name, {"name": display_name(ex.name), "sets": 0, "best": None})
        if set_weight(s):
            e["sets"] += 1
            if s.weight_kg and (e["best"] is None or s.weight_kg > e["best"]["weight_kg"]):
                e["best"] = {"weight_kg": s.weight_kg, "reps": s.reps}
    return {
        "id": w.id, "date": w.date.isoformat(), "source": w.source, "label": w.label,
        "exercises": [e for e in exercises.values() if e["sets"]],
    }


@router.get("/compensation/presets")
def presets() -> list[dict]:
    return list_presets()


@router.post("/compensation")
def post_compensation(body: CompensationIn, session: Session = Depends(get_session)) -> dict:
    try:
        w = log_compensation(session, body.preset_id, body.date or today(), body.effort, body.adjustments)
    except KeyError as e:
        raise HTTPException(404, "Séance inconnue") from e
    return workout_summary(session, w)


class RescueIn(BaseModel):
    date: dt.date | None = None
    kind: str = "mini"


@router.post("/rescue")
def post_rescue(body: RescueIn, session: Session = Depends(get_session)) -> dict:
    try:
        w = log_rescue(session, body.date or today(), body.kind)
    except KeyError as e:
        raise HTTPException(400, "Type de Jour Sans inconnu") from e
    return workout_summary(session, w) | {"label": w.label}


@router.get("/workouts")
def list_workouts(limit: int = 30, session: Session = Depends(get_session)) -> list[dict]:
    ws = session.exec(select(Workout).order_by(Workout.date.desc(), Workout.id.desc()).limit(limit)).all()
    return [workout_summary(session, w) for w in ws]


@router.get("/workouts/{workout_id}/claude")
def claude_brief(workout_id: int, session: Session = Depends(get_session)) -> dict:
    text = session_brief(session, workout_id)
    if text is None:
        raise HTTPException(404, "Séance introuvable")
    return {"text": text}


@router.delete("/workouts/{workout_id}")
def delete_workout(workout_id: int, session: Session = Depends(get_session)) -> dict:
    w = session.get(Workout, workout_id)
    if not w:
        raise HTTPException(404, "Séance introuvable")
    if w.source == "liftosaur":  # an export that still contains it must not bring it back
        kv_set(session, DELETED_KEY, sorted({*kv_get(session, DELETED_KEY, []), w.dedup_key}))
    for s in session.exec(select(WorkoutSet).where(WorkoutSet.workout_id == workout_id)):
        session.delete(s)
    session.delete(w)
    session.commit()
    return {"deleted": workout_id}
