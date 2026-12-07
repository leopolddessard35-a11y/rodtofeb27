"""Audit lot 1: dashboard query count, records over full history, schema upgrades, SQLite concurrency."""
import sqlite3
from datetime import date, timedelta

from sqlalchemy import event, text
from sqlmodel import Session, select

from app.models import DailyMetric, Exercise, ExerciseMuscle, Workout, WorkoutSet

START = date(2026, 1, 5)


def _many_workouts(s, n=60):
    ex = Exercise(name="Pull Up")
    s.add(ex)
    s.flush()
    s.add(ExerciseMuscle(exercise_id=ex.id, muscle="dos", factor=1.0))
    for i in range(n):
        d = START + timedelta(days=3 * i)
        s.add(DailyMetric(date=d, weight_kg=63 + i * 0.01))
        w = Workout(date=d, source="liftosaur", dedup_key=f"m{i}", label="Haut B · Tirage")
        s.add(w)
        s.flush()
        for k in range(4):
            s.add(WorkoutSet(workout_id=w.id, exercise_id=ex.id, set_index=k, reps=8 + (i % 3)))
    s.commit()


def test_key_lift_history_query_count_does_not_grow_with_history(session):
    from app.db import get_engine
    from app.services.progression import key_lift_history

    _many_workouts(session, 60)
    n = [0]

    def count(*_a):
        n[0] += 1

    event.listen(get_engine(), "before_cursor_execute", count)
    try:
        key_lift_history(session, ["Pull Up", "Lateral Raise"])
    finally:
        event.remove(get_engine(), "before_cursor_execute", count)
    assert n[0] <= 10, f"{n[0]} queries"


def _lift(session, sets_by_day):
    ex = Exercise(name="Incline Bench Press, Dumbbell")
    session.add(ex)
    session.flush()
    session.add(ExerciseMuscle(exercise_id=ex.id, muscle="pecs", factor=1.0))
    for i, (kg, reps) in enumerate(sets_by_day):
        w = Workout(date=START + timedelta(days=7 * i), source="liftosaur", dedup_key=f"r{i}")
        session.add(w)
        session.flush()
        session.add(WorkoutSet(workout_id=w.id, exercise_id=ex.id, set_index=0, weight_kg=kg, reps=reps))
    session.commit()


def test_records_use_the_whole_history_not_the_chart_window(session):
    from app.services.achievements import records
    from app.services.progression import key_lift_history

    # A strong start, a long dip (15 sessions), then back to a level still below the start.
    _lift(session, [(26, 10)] + [(20, 8)] * 15 + [(24, 10)])
    lifts = key_lift_history(session, ["Incline Bench Press, Dumbbell"])
    assert len(lifts[0]["sessions"]) == 12  # chart window unchanged
    assert records(lifts) == []


def test_records_still_found_across_the_whole_history(session):
    from app.services.achievements import records
    from app.services.progression import key_lift_history

    _lift(session, [(20, 8)] * 15 + [(22, 10)])
    recs = records(key_lift_history(session, ["Incline Bench Press, Dumbbell"]))
    assert [r["text"] for r in recs] == ["22 kg × 10"]


# ---------- schema upgrades ----------

def test_init_db_adds_columns_missing_from_an_old_database(tmp_path, monkeypatch):
    monkeypatch.setenv("ROADTOFEB27_DATA_DIR", str(tmp_path))
    from app import db

    db.reset_engine()
    old = sqlite3.connect(tmp_path / "roadtofeb27.sqlite")
    old.execute("CREATE TABLE nutrition_days (date DATE PRIMARY KEY, kcal INTEGER, source VARCHAR NOT NULL)")
    old.execute("INSERT INTO nutrition_days VALUES ('2026-12-01', 2700, 'manual')")
    old.commit()
    old.close()

    db.init_db()
    from app.models import NutritionDay

    with Session(db.get_engine()) as s:
        row = s.exec(select(NutritionDay)).one()
        assert row.kcal == 2700 and row.fat_g is None
        row.fat_g = 80
        s.add(row)
        s.commit()
    db.reset_engine()


def test_init_db_is_idempotent_and_records_schema_version(data_dir):
    from app import db

    db.init_db()
    db.init_db()
    with db.get_engine().connect() as c:
        assert c.execute(text("PRAGMA user_version")).scalar() == db.SCHEMA_VERSION


# ---------- concurrency ----------

def test_sqlite_uses_wal_and_waits_when_busy(data_dir):
    from app.db import get_engine

    with get_engine().connect() as c:
        assert c.execute(text("PRAGMA journal_mode")).scalar() == "wal"
        assert c.execute(text("PRAGMA busy_timeout")).scalar() >= 5000


def test_front_is_compressed_and_cached(tmp_path, monkeypatch):
    """The phone must not re-download ~700 KB of script on every launch."""
    from fastapi.testclient import TestClient

    from app import main

    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<html>" + "x" * 2000 + "</html>")
    (dist / "assets" / "index-abc.js").write_text("a" * 5000)
    monkeypatch.setattr(main, "DIST", dist)
    c = TestClient(main.create_app())
    js = c.get("/assets/index-abc.js", headers={"Accept-Encoding": "gzip"})
    assert js.headers["content-encoding"] == "gzip"
    assert "immutable" in js.headers["cache-control"]
    page = c.get("/", headers={"Accept-Encoding": "gzip"})
    assert page.headers["cache-control"] == "no-cache"
