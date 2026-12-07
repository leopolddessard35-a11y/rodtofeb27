"""Third wave: sources health, data export, personal records, Sunday review, milestones."""
import csv
import io
import zipfile
from datetime import date, timedelta

from sqlmodel import select

from app.models import DailyMetric, Exercise, ExerciseMuscle, NutritionDay, Workout, WorkoutSet

SUN = date(2026, 12, 13)
MON = date(2026, 12, 7)


def _workout(s, day, ex_name, sets, source="liftosaur"):
    ex = s.exec(select(Exercise).where(Exercise.name == ex_name)).first()
    if not ex:
        ex = Exercise(name=ex_name)
        s.add(ex)
        s.flush()
        s.add(ExerciseMuscle(exercise_id=ex.id, muscle="pecs", factor=1.0))
    w = Workout(date=day, source=source, dedup_key=f"t:{day}:{ex_name}:{len(sets)}:{sets[0]}", label="Haut A · Poussée")
    s.add(w)
    s.flush()
    for i, (kg, reps) in enumerate(sets):
        s.add(WorkoutSet(workout_id=w.id, exercise_id=ex.id, set_index=i, weight_kg=kg, reps=reps))
    s.commit()


# ---------- 1. sources health ----------

def test_sources_never_connected(session):
    from app.services.achievements import sources_status

    st = {x["id"]: x["state"] for x in sources_status(session, SUN)}
    assert st == {"garmin": "never", "liftosaur": "never", "yazio": "never", "backup": "never"}


def test_sources_ok_and_late(session):
    from app.services.achievements import sources_status

    session.add(DailyMetric(date=SUN - timedelta(days=1), steps=5000))
    session.add(NutritionDay(date=SUN - timedelta(days=4), kcal=2500, source="yazio_shortcut"))
    session.commit()
    _workout(session, SUN - timedelta(days=2), "Pull Up", [(None, 8)])
    st = {x["id"]: x for x in sources_status(session, SUN)}
    assert st["garmin"]["state"] == "ok"
    assert st["liftosaur"]["state"] == "ok"
    assert st["yazio"]["state"] == "late" and st["yazio"]["hint"]


def test_liftosaur_late_after_eight_days(session):
    from app.services.achievements import sources_status

    _workout(session, SUN - timedelta(days=8), "Pull Up", [(None, 8)])
    st = {x["id"]: x["state"] for x in sources_status(session, SUN)}
    assert st["liftosaur"] == "late"


# ---------- 2. export ----------

def test_export_zip_contains_csvs(client):
    client.post("/api/nutrition/manual", json={"date": "2026-12-05", "kcal": 2700, "protein_g": 130})
    client.post("/api/compensation", json={"preset_id": "express", "date": "2026-12-05"})
    r = client.get("/api/export")
    assert r.status_code == 200 and r.headers["content-type"] == "application/zip"
    assert "attachment" in r.headers["content-disposition"]
    z = zipfile.ZipFile(io.BytesIO(r.content))
    assert {"seances.csv", "nutrition.csv", "garmin.csv", "LISEZMOI.txt"} <= set(z.namelist())
    rows = list(csv.DictReader(io.StringIO(z.read("nutrition.csv").decode("utf-8-sig")), delimiter=";"))
    assert rows[0]["date"] == "2026-12-05" and rows[0]["kcal"] == "2700"
    sets = list(csv.DictReader(io.StringIO(z.read("seances.csv").decode("utf-8-sig")), delimiter=";"))
    assert sets and sets[0]["source"] == "compensation"


# ---------- 6. personal records ----------

def test_records_detects_new_best(session):
    from app.services.achievements import records
    from app.services.progression import key_lift_history

    _workout(session, MON - timedelta(days=7), "Incline Bench Press, Dumbbell", [(20, 8)])
    _workout(session, MON - timedelta(days=3), "Incline Bench Press, Dumbbell", [(20, 7)])
    _workout(session, MON, "Incline Bench Press, Dumbbell", [(22, 8)])
    recs = records(key_lift_history(session, ["Incline Bench Press, Dumbbell"]))
    assert len(recs) == 1  # the first session is a baseline, not a record
    assert recs[0]["date"] == MON.isoformat() and recs[0]["text"] == "22 kg × 8"


def test_dashboard_flags_a_fresh_record(client, monkeypatch):
    monkeypatch.setenv("ROADTOFEB27_TODAY", "2026-12-08")
    from sqlmodel import Session

    from app.db import get_engine

    with Session(get_engine()) as s:
        _workout(s, date(2026, 11, 30), "Incline Bench Press, Dumbbell", [(20, 8)])
        _workout(s, MON, "Incline Bench Press, Dumbbell", [(20, 10)])
    d = client.get("/api/dashboard").json()
    assert d["new_record"]["label"] == "Développé incliné haltères"
    assert d["new_record"]["text"] == "20 kg × 10"


# ---------- 7. Sunday review ----------

def test_review_only_on_sunday_and_monday(session):
    from app.services.achievements import weekly_review

    assert weekly_review(session, date(2026, 12, 10), {}) is None
    assert weekly_review(session, SUN, {}) is not None


def test_review_sums_the_week(session):
    from app.services.achievements import weekly_review

    _workout(session, MON, "Pull Up", [(None, 8)])
    _workout(session, MON + timedelta(days=4), "Pull Up", [(None, 9)])
    for i in range(7):
        session.add(NutritionDay(date=MON + timedelta(days=i), kcal=2700))
    session.commit()
    trend = {MON - timedelta(days=1): 63.0, SUN: 63.3}
    r = weekly_review(session, SUN, trend)
    assert r["start"] == MON.isoformat() and r["sessions"] == 2 and r["held"] is True
    assert r["avg_kcal"] == 2700 and r["weight_change"] == 0.3
    assert r["highlight"] and r["next_goal"]


def test_review_on_monday_covers_last_week(session):
    from app.services.achievements import weekly_review

    assert weekly_review(session, MON + timedelta(days=7), {})["start"] == MON.isoformat()


def test_review_is_kind_on_an_empty_week(session):
    from app.services.achievements import weekly_review

    r = weekly_review(session, SUN, {})
    assert r["sessions"] == 0 and r["held"] is False
    assert r["highlight"] and "raté" not in r["highlight"]


# ---------- 8. milestones ----------

def test_milestones_progress(session):
    from app.services.achievements import milestones

    for i in range(10):
        _workout(session, MON - timedelta(days=i), "Pull Up", [(None, 8 + i)])
    ms = {m["id"]: m for m in milestones(session, MON, MON - timedelta(days=30), {"held_count": 4,
                                                                                 "active_days_total": 10},
                                         start_kg=63.0, now_kg=64.1, record_count=1)}
    assert ms["sessions-10"]["done"] and not ms["sessions-25"]["done"]
    assert ms["sessions-25"]["progress"] == 0.4
    assert ms["kg-1"]["done"] and not ms["kg-2"]["done"]
    assert ms["weeks-4"]["done"]
    assert ms["record-1"]["done"]


def test_dashboard_has_v3_blocks(client):
    d = client.get("/api/dashboard").json()
    assert {"sources", "milestones", "new_record", "weekly_review"} <= set(d)
    assert len(d["milestones"]) >= 10


def test_bodyweight_record_needs_more_reps_not_more_bodyweight():
    from app.services.achievements import records

    lift = {"exercise": "Pull Up", "label": "Tractions", "sessions": [
        {"date": "2026-12-01", "e1rm": 87.5, "best_set": {"weight_kg": None, "reps": 11}},
        {"date": "2026-12-04", "e1rm": 87.9, "best_set": {"weight_kg": None, "reps": 11}},
        {"date": "2026-12-08", "e1rm": 90.0, "best_set": {"weight_kg": None, "reps": 12}},
    ]}
    assert [r["date"] for r in records([lift])] == ["2026-12-08"]
