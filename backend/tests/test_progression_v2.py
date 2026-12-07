"""Progression v2: per session type, weakest-set target, steadier stall, real dumbbell loads."""
from datetime import date, timedelta

from sqlmodel import select

from app.models import Exercise, ExerciseMuscle, Workout, WorkoutSet
from app.services.progression import key_lift_history, next_target, stall_alert

BENCH = "Incline Bench Press, Dumbbell"
D0 = date(2026, 11, 2)


def _w(s, i, sets, label, name=BENCH):
    ex = s.exec(select(Exercise).where(Exercise.name == name)).first()
    if not ex:
        ex = Exercise(name=name)
        s.add(ex)
        s.flush()
        s.add(ExerciseMuscle(exercise_id=ex.id, muscle="pecs", factor=1.0))
    w = Workout(date=D0 + timedelta(days=i), source="liftosaur", dedup_key=f"v2:{i}:{name}", label=label)
    s.add(w)
    s.flush()
    for k, (kg, reps) in enumerate(sets):
        s.add(WorkoutSet(workout_id=w.id, exercise_id=ex.id, set_index=k, weight_kg=kg, reps=reps))
    s.commit()


def test_target_uses_the_weakest_set():
    assert next_target([(20, 6), (20, 6), (20, 5), (20, 5)], BENCH)["text"] == "4 × 6 à 20 kg"


def test_bodyweight_target_uses_the_weakest_set():
    assert next_target([(None, 7), (None, 6)], "Pull Up")["text"] == "2 × 7 reps"


def test_weight_jump_goes_to_the_next_existing_dumbbell():
    nxt = next_target([(20, 10), (20, 10)], BENCH)
    assert nxt["weight_kg"] == 22.5 and nxt["kind"] == "weight" and nxt["reps"] == 6


def test_custom_dumbbells_are_respected():
    nxt = next_target([(20, 10), (20, 10)], BENCH, dumbbells=[10, 20, 24, 32])
    assert nxt["weight_kg"] == 24


def test_no_heavier_dumbbell_keeps_adding_reps():
    nxt = next_target([(24, 10), (24, 10)], BENCH, dumbbells=[10, 20, 24])
    assert nxt["weight_kg"] == 24 and nxt["kind"] == "reps" and "tempo" in nxt["text"]


def test_lateral_raise_never_proposes_a_missing_9_kg():
    nxt = next_target([(8, 15), (8, 15)], "Lateral Raise")
    assert nxt["weight_kg"] == 10


def test_next_follows_the_session_type_that_comes_next(session):
    _w(session, 0, [(20, 8), (20, 8)], "Haut A")   # A first
    _w(session, 3, [(18, 6), (18, 6)], "Haut C")   # then C: next up is A
    lift = key_lift_history(session, [BENCH])[0]
    assert lift["next"]["text"] == "2 × 9 à 20 kg"
    assert lift["next_by_type"] == {"Haut A": "2 × 9 à 20 kg", "Haut C": "2 × 7 à 18 kg"}


def test_alternating_types_are_not_a_stall(session):
    # A is progressing (22, 24, 26 e1RM-wise), C is lighter: mixed series dips, but nothing stalls.
    for i, (kg, label) in enumerate([(24, "Haut A"), (18, "Haut C"), (25, "Haut A"),
                                     (19, "Haut C"), (26, "Haut A"), (20, "Haut C")]):
        _w(session, i * 3, [(kg, 8)], label)
    assert key_lift_history(session, [BENCH])[0]["stalled"] is False


def test_same_type_flat_for_three_sessions_is_stable(session):
    for i, label in enumerate(["Haut A", "Haut C"] * 4):
        _w(session, i * 3, [(20, 8)] if label == "Haut A" else [(18, 8)], label)
    lift = key_lift_history(session, [BENCH])[0]
    assert lift["stalled"] is True
    assert stall_alert([lift])["message"].startswith("Stable sur")
    assert "Plateau" not in stall_alert([lift])["message"]


def test_three_flat_sessions_after_a_best_is_a_stall_but_progress_is_not(session):
    for i, kg in enumerate([22, 22, 22, 22]):
        _w(session, i * 3, [(kg, 8)], "Haut A")
    assert key_lift_history(session, [BENCH])[0]["stalled"] is True
    for i, kg in enumerate([20, 20, 22, 22]):
        _w(session, 100 + i * 3, [(kg, 8)], "Haut B", name="Pull Up")
    assert key_lift_history(session, ["Pull Up"])[0]["stalled"] is False


def test_dumbbells_setting_roundtrip(client):
    assert client.get("/api/settings").json()["dumbbells"][:3] == [2, 4, 6]
    r = client.put("/api/settings", json={"dumbbells": [24, 10, 10, 20, 0]})
    assert r.json()["dumbbells"] == [10, 20, 24]
