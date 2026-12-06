"""Remplit une base de DÉMO (6 semaines fictives) pour essayer l'app sans Garmin.

Usage : ROADTOFEB27_DATA_DIR=demo-data python backend/scripts/seed_demo.py
(Refuse d'écrire dans une base qui contient déjà des séances.)
"""
import random
import sys
from datetime import timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlmodel import Session, select  # noqa: E402

from app.config import today  # noqa: E402
from app.db import get_engine, init_db, kv_set  # noqa: E402
from app.models import CalorieTarget, DailyMetric, NutritionDay, Workout, WorkoutSet  # noqa: E402
from app.services.compensation import log_compensation  # noqa: E402
from app.services.plan import PROGRAM_CYCLE  # noqa: E402
from app.services.rescue import log_rescue  # noqa: E402
from app.services.exercises import get_or_create_exercise  # noqa: E402

LIFTS = {  # name: (muscles, start kg, reps)
    "Incline Bench Press, Dumbbell": ({"pecs": 1.0, "epaules": 0.5, "bras": 0.5}, 20, 8),
    "Pull Up": ({"dos": 1.0, "bras": 0.5}, 0, 6),
    "Lateral Raise": ({"epaules": 1.0}, 8, 12),
    "Bent Over One Arm Row": ({"dos": 1.0, "bras": 0.5}, 24, 10),
    "Bicep Curl, Dumbbell": ({"bras": 1.0}, 12, 10),
    "Crunch": ({"abdos": 1.0}, 0, 15),
}


def main() -> None:
    random.seed(27)
    init_db()
    t = today()
    start = t - timedelta(days=41)
    start -= timedelta(days=start.weekday())
    with Session(get_engine()) as s:
        if s.exec(select(Workout)).first():
            sys.exit("La base contient déjà des séances : démo annulée.")
        kv_set(s, "program_start", start.isoformat())
        kv_set(s, "protein_target_g", 125)
        s.add(CalorieTarget(effective_from=start, kcal=2650, reason="Départ"))
        s.add(CalorieTarget(effective_from=start + timedelta(days=21), kcal=2800, reason="+150 : stagnation"))
        d, i = start, 0
        while d <= t:
            base = 63.2 + (0.05 if d < start + timedelta(days=21) else 0.32) * (d - start).days / 7 * (1 if d < start + timedelta(days=21) else 1)
            if d >= start + timedelta(days=21):
                base = 63.35 + 0.32 * (d - start - timedelta(days=21)).days / 7
            if random.random() < 0.85:
                weight = round(base + random.uniform(-0.45, 0.45), 1)
            else:
                weight = None
            s.add(DailyMetric(
                date=d, weight_kg=weight, steps=random.randint(5000, 11000),
                active_kcal=random.randint(250, 650), sleep_seconds=random.randint(22000, 30000),
                sleep_score=random.randint(60, 90), body_battery_high=random.randint(55, 95),
                body_battery_low=random.randint(5, 30),
            ))
            if random.random() < 0.8:
                target = 2650 if d < start + timedelta(days=21) else 2800
                s.add(NutritionDay(date=d, kcal=target + random.randint(-250, 150),
                                   protein_g=random.randint(105, 140), carbs_g=random.randint(280, 360),
                                   fat_g=random.randint(70, 100), source="yazio_shortcut"))
            if d.weekday() in (0, 1, 4) and not (d.weekday() == 4 and (d - start).days in (18,)):
                w = Workout(date=d, source="liftosaur", dedup_key=f"demo:{d}", label=PROGRAM_CYCLE[i % 3])
                s.add(w)
                s.flush()
                for name, (muscles, kg, reps) in LIFTS.items():
                    ex = get_or_create_exercise(s, name, muscles)
                    prog = i * (0.5 if name != "Lateral Raise" else 0.0)
                    load = kg + (round(prog / 2) * 2 if kg else 0)
                    r = reps + (i % 3 if name != "Lateral Raise" else 0)
                    if name == "Pull Up":
                        r = reps + i // 3
                    for k in range(3):
                        s.add(WorkoutSet(workout_id=w.id, exercise_id=ex.id, set_index=k,
                                         weight_kg=load or None, reps=max(1, r - k), rpe=8))
                i += 1
            d += timedelta(days=1)
        s.commit()
        log_compensation(s, "express", start + timedelta(days=19))
        log_compensation(s, "renfo20", start + timedelta(days=23))
        log_rescue(s, start + timedelta(days=30), "rest")
    print(f"Démo prête : 6 semaines depuis {start}.")


if __name__ == "__main__":
    main()
