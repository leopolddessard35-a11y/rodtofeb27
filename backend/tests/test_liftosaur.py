from pathlib import Path

from sqlmodel import select

from app.models import Exercise, ExerciseMuscle, Workout, WorkoutSet
from app.services.liftosaur_import import import_liftosaur_csv

FIX = Path(__file__).parent / "fixtures" / "liftosaur_example.csv"
HEADER = (
    "Workout DateTime,Program,Day Name,Exercise,Is Warmup Set?,Required Reps,Completed Reps,"
    "Is AMRAP?,Required RPE,Completed RPE,Log RPE?,Required Weight Value,Required Weight Unit,"
    "Completed Weight Value,Completed Weight Unit,Ask Weight?,Completed Reps Time,Target Muscles,"
    "Synergist Muscles,Notes\n"
)


def row(dt, ex="Lateral Raise", warm=0, reps="12", w="10", unit="kg", rpe="", tgt="Deltoid Lateral", syn=""):
    return f'{dt},P,D,{ex},{warm},12,{reps},0,,{rpe},0,{w},{unit},{w},{unit},0,{dt},"{tgt}","{syn}",\n'


def test_official_example_imports(session):
    res = import_liftosaur_csv(session, FIX.read_bytes(), "liftosaur_example.csv")
    assert res.workouts_added == 3
    assert res.sets_added > 0
    assert "Squat" in res.lower_body_exercises and "Deadlift" in res.lower_body_exercises
    bench = session.exec(select(Exercise).where(Exercise.name == "Bench Press")).one()
    muscles = {m.muscle: m.factor for m in session.exec(select(ExerciseMuscle).where(ExerciseMuscle.exercise_id == bench.id))}
    assert muscles["pecs"] == 1.0


def test_reimport_is_idempotent(session):
    data = FIX.read_bytes()
    import_liftosaur_csv(session, data, "a.csv")
    res = import_liftosaur_csv(session, data, "a.csv")
    assert res.already_imported is True and res.workouts_added == 0
    # a larger export containing the same workouts plus one new
    bigger = data.rstrip(b"\n") + b"\n" + row("2025-06-01T08:00:00.000Z").encode()
    res = import_liftosaur_csv(session, bigger, "b.csv")
    assert res.workouts_added == 1 and res.workouts_skipped == 3
    assert len(session.exec(select(Workout)).all()) == 4


def test_utc_late_night_maps_to_local_date(session):
    import_liftosaur_csv(session, (HEADER + row("2026-12-05T23:30:00.000Z")).encode(), "x.csv")
    w = session.exec(select(Workout)).one()
    assert str(w.date) == "2026-12-06"


def test_lb_converted_to_kg(session):
    import_liftosaur_csv(session, (HEADER + row("2026-12-01T10:00:00.000Z", w="100", unit="lb")).encode(), "x.csv")
    s = session.exec(select(WorkoutSet)).one()
    assert abs(s.weight_kg - 45.36) < 0.01


def test_skipped_sets_ignored(session):
    csv = HEADER + row("2026-12-01T10:00:00.000Z") + row("2026-12-01T10:00:00.000Z", reps="")
    res = import_liftosaur_csv(session, csv.encode(), "x.csv")
    assert res.sets_added == 1


def test_lower_body_flagged(session):
    res = import_liftosaur_csv(session, FIX.read_bytes(), "x.csv")
    sq = session.exec(select(Exercise).where(Exercise.name == "Squat")).one()
    assert sq.is_lower_body is True and "Squat" in res.lower_body_exercises


def test_garbage_file_rejected(session):
    import pytest

    with pytest.raises(ValueError):
        import_liftosaur_csv(session, b"hello,world\n1,2\n", "x.csv")


def test_upload_endpoint(client):
    r = client.post("/api/import/liftosaur", files={"file": ("e.csv", FIX.read_bytes(), "text/csv")})
    assert r.status_code == 200 and r.json()["workouts_added"] == 3
    r = client.post("/api/import/liftosaur", files={"file": ("e.csv", b"nope", "text/csv")})
    assert r.status_code == 400
