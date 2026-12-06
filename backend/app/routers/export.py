"""Download everything as a zip of CSV files (open in Numbers or Excel)."""
import csv
import io
import zipfile

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from sqlmodel import Session, select

from ..config import today
from ..db import get_session
from ..models import DailyMetric, Exercise, NutritionDay, Workout, WorkoutSet

router = APIRouter(prefix="/api", tags=["export"])

README = """RoadToFeb27 — export de tes données

seances.csv    une ligne par série (date, séance, exercice, charge, reps…)
nutrition.csv  une ligne par jour (kcal, protéines, glucides, lipides)
garmin.csv     une ligne par jour (poids, pas, sommeil, Body Battery)

Séparateur « ; », encodage UTF-8 : s'ouvre directement dans Numbers ou Excel.
"""


def _csv(header: list[str], rows) -> bytes:
    buf = io.StringIO()
    w = csv.writer(buf, delimiter=";")
    w.writerow(header)
    w.writerows(["" if v is None else v for v in r] for r in rows)
    return ("﻿" + buf.getvalue()).encode("utf-8")


@router.get("/export")
def export(session: Session = Depends(get_session)) -> Response:
    sets = session.exec(
        select(Workout, WorkoutSet, Exercise)
        .join(WorkoutSet, WorkoutSet.workout_id == Workout.id)
        .join(Exercise, Exercise.id == WorkoutSet.exercise_id)
        .order_by(Workout.date, Workout.id, WorkoutSet.set_index)
    ).all()
    food = session.exec(select(NutritionDay).order_by(NutritionDay.date)).all()
    metrics = session.exec(select(DailyMetric).order_by(DailyMetric.date)).all()
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("LISEZMOI.txt", README)
        z.writestr("seances.csv", _csv(
            ["date", "seance", "source", "exercice", "serie", "kg", "reps", "rpe", "duree_s", "echauffement"],
            [(w.date, w.label, w.source, e.name, s.set_index + 1, s.weight_kg, s.reps, s.rpe, s.duration_s,
              "oui" if s.is_warmup else "") for w, s, e in sets]))
        z.writestr("nutrition.csv", _csv(
            ["date", "kcal", "proteines_g", "glucides_g", "lipides_g", "source"],
            [(n.date, n.kcal, n.protein_g, n.carbs_g, n.fat_g, n.source) for n in food]))
        z.writestr("garmin.csv", _csv(
            ["date", "poids_kg", "pas", "kcal_actives", "sommeil_s", "score_sommeil", "body_battery_max"],
            [(m.date, m.weight_kg, m.steps, m.active_kcal, m.sleep_seconds, m.sleep_score, m.body_battery_high)
             for m in metrics]))
    name = f"roadtofeb27-export-{today().isoformat()}.zip"
    return Response(out.getvalue(), media_type="application/zip",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})
