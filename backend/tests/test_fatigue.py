"""Muscle fatigue: effective sets decay with a muscle-specific half-life; readiness day by day."""
from datetime import datetime, timedelta

from sqlmodel import select

from app.config import get_settings
from app.models import Exercise, ExerciseMuscle, Workout, WorkoutSet
from app.services.fatigue import fatigue_overview, level

NOW = datetime(2026, 12, 13, 18, 0)


def _session(s, when: datetime, sets, muscles, name="Incline Bench Press, Dumbbell", rpe=None, warmup=False, effort=None):
    ex = s.exec(select(Exercise).where(Exercise.name == name)).first()
    if not ex:
        ex = Exercise(name=name)
        s.add(ex)
        s.flush()
        for m, f in muscles.items():
            s.add(ExerciseMuscle(exercise_id=ex.id, muscle=m, factor=f))
    w = Workout(date=when.date(), started_at=when.replace(tzinfo=get_settings().zone), source="liftosaur",
                dedup_key=f"f:{when.isoformat()}:{name}")
    s.add(w)
    s.flush()
    for i in range(sets):
        s.add(WorkoutSet(workout_id=w.id, exercise_id=ex.id, set_index=i, weight_kg=20, reps=8, rpe=rpe,
                         is_warmup=warmup, effort=effort))
    s.commit()


def _by(o):
    return {m["muscle"]: m for m in o["muscles"]}


def test_nothing_trained_everyone_is_ready(session):
    o = fatigue_overview(session, NOW)
    assert all(m["status"] == "ready" and m["fatigue"] == 0 and m["ready_in_h"] is None for m in o["muscles"])
    assert [m["muscle"] for m in o["muscles"]] == ["pecs", "dos", "epaules", "bras", "abdos"]


def test_a_fresh_session_tires_the_trained_muscles_only(session):
    _session(session, NOW - timedelta(hours=1), 8, {"pecs": 1.0, "bras": 0.5})
    m = _by(fatigue_overview(session, NOW))
    assert m["pecs"]["status"] == "tired" and m["pecs"]["fatigue"] > 60
    assert m["bras"]["fatigue"] < m["pecs"]["fatigue"]
    assert m["dos"]["status"] == "ready" and m["dos"]["fatigue"] == 0
    assert m["pecs"]["ready_in_h"] > 24


def test_fatigue_fades_with_time_and_ready_in_hours_shrinks(session):
    _session(session, NOW - timedelta(hours=2), 8, {"pecs": 1.0})
    now_fat = _by(fatigue_overview(session, NOW))["pecs"]
    later = _by(fatigue_overview(session, NOW + timedelta(hours=24)))["pecs"]
    assert later["fatigue"] < now_fat["fatigue"]
    assert later["ready_in_h"] < now_fat["ready_in_h"]
    assert _by(fatigue_overview(session, NOW + timedelta(days=6)))["pecs"]["status"] == "ready"


def test_warmups_and_light_sets_count_less(session):
    _session(session, NOW - timedelta(hours=1), 8, {"pecs": 1.0}, warmup=True)
    assert _by(fatigue_overview(session, NOW))["pecs"]["fatigue"] == 0
    _session(session, NOW - timedelta(hours=1), 8, {"dos": 1.0}, name="Row", effort="easy")
    easy = _by(fatigue_overview(session, NOW))["dos"]["fatigue"]
    _session(session, NOW - timedelta(hours=1), 8, {"epaules": 1.0}, name="Press")
    assert easy < _by(fatigue_overview(session, NOW))["epaules"]["fatigue"]


def test_hard_sets_tire_more_than_easy_rpe(session):
    _session(session, NOW - timedelta(hours=1), 6, {"pecs": 1.0}, rpe=7)
    easy = _by(fatigue_overview(session, NOW))["pecs"]["fatigue"]
    _session(session, NOW - timedelta(hours=1), 6, {"dos": 1.0}, name="Row", rpe=10)
    assert _by(fatigue_overview(session, NOW))["dos"]["fatigue"] > easy


def test_daily_grid_past_today_and_forecast(session):
    _session(session, NOW - timedelta(days=2, hours=-1), 8, {"pecs": 1.0})  # Friday evening
    days = _by(fatigue_overview(session, NOW))["pecs"]["days"]
    assert len(days) == 9
    assert [d["forecast"] for d in days] == [False] * 7 + [True] * 2
    assert days[6]["date"] == NOW.date().isoformat()
    by_date = {d["date"]: d["fatigue"] for d in days}
    d0 = NOW.date()
    # untouched before the session, tired just after, then decaying
    assert by_date[(d0 - timedelta(days=3)).isoformat()] == 0
    assert by_date[(d0 - timedelta(days=1)).isoformat()] > by_date[d0.isoformat()] > by_date[(d0 + timedelta(days=2)).isoformat()]


def test_levels():
    assert level(0) == "ready" and level(24) == "ready"
    assert level(25) == "recovering" and level(54) == "recovering"
    assert level(55) == "tired" and level(100) == "tired"


def test_dashboard_carries_the_fatigue(client):
    r = client.get("/api/dashboard").json()
    assert [m["muscle"] for m in r["fatigue"]["muscles"]] == ["pecs", "dos", "epaules", "bras", "abdos"]
