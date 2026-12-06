from datetime import date, datetime, timezone

from app.models import Exercise, ExerciseMuscle, Workout, WorkoutSet
from app.services.compensation import log_compensation
from app.services.consistency import weeks_summary
from app.services.progression import epley, key_lift_history


def _session(s, day, ex_name, weight, reps, bw=False):
    from sqlmodel import select

    ex = s.exec(select(Exercise).where(Exercise.name == ex_name)).first()
    if not ex:
        ex = Exercise(name=ex_name)
        s.add(ex)
        s.flush()
        s.add(ExerciseMuscle(exercise_id=ex.id, muscle="epaules", factor=1.0))
    w = Workout(date=day, source="liftosaur", dedup_key=f"t:{day}:{ex_name}")
    s.add(w)
    s.flush()
    s.add(WorkoutSet(workout_id=w.id, exercise_id=ex.id, set_index=0, weight_kg=weight, reps=reps))
    s.commit()


def test_epley():
    assert round(epley(20, 10), 2) == 26.67


def test_two_non_improving_sessions_stall(session):
    _session(session, date(2026, 11, 2), "Lateral Raise", 10, 12)
    _session(session, date(2026, 11, 5), "Lateral Raise", 10, 12)
    _session(session, date(2026, 11, 9), "Lateral Raise", 10, 11)
    lift = key_lift_history(session, ["Lateral Raise"])[0]
    assert lift["stalled"] is True and len(lift["sessions"]) == 3


def test_improving_not_stalled(session):
    _session(session, date(2026, 11, 2), "Lateral Raise, Dumbbell", 10, 12)
    _session(session, date(2026, 11, 5), "Lateral Raise, Dumbbell", 10, 12)
    _session(session, date(2026, 11, 9), "Lateral Raise, Dumbbell", 10, 14)
    lift = key_lift_history(session, ["Lateral Raise"])[0]  # name match ignores ", Dumbbell"
    assert lift["stalled"] is False


def test_pullups_add_bodyweight(session):
    from app.models import DailyMetric

    session.add(DailyMetric(date=date(2026, 11, 1), weight_kg=64.0))
    _session(session, date(2026, 11, 2), "Pull Up", None, 8)
    s = key_lift_history(session, ["Pull Up"])[0]["sessions"][0]
    assert round(s["e1rm"], 1) == round(epley(64.0, 8), 1)


def test_week_held_with_two_sessions(session):
    log_compensation(session, "express", date(2026, 12, 8))
    log_compensation(session, "express", date(2026, 12, 10))
    log_compensation(session, "express", date(2026, 12, 15))
    out = weeks_summary(session, date(2026, 12, 7), date(2026, 12, 16))
    assert [w["held"] for w in out["weeks"]] == [True, False]
    assert out["weeks"][1]["current"] is True
    assert out["held_count"] == 1 and out["total"] == 1  # unfinished current week not counted against


def test_dashboard_days_left_and_works_without_garmin(client, monkeypatch):
    monkeypatch.setenv("ROADTOFEB27_TODAY", "2026-12-06")
    r = client.get("/api/dashboard")
    assert r.status_code == 200
    body = r.json()
    assert body["days_left"] == 57
    assert body["garmin"]["state"] == "needs_login"
    assert body["recommendation"]["kind"] == "insufficient_data"
    assert set(body["volume_week"]) == {"pecs", "dos", "epaules", "bras", "abdos"}
