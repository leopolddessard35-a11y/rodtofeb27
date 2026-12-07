"""The Liftosaur program follows the real sessions: each line carries the next target of its day."""
from datetime import date

from sqlmodel import select

from app.models import Exercise, Workout, WorkoutSet
from app.services.program import BASE_PROGRAM, personalized_program, program_status

A = "Haut A · Poussée"


def _w(s, day, label, lifts):
    w = Workout(date=day, source="liftosaur", dedup_key=f"t:{day}:{label}", label=label)
    s.add(w)
    s.flush()
    for name, sets in lifts.items():
        ex = s.exec(select(Exercise).where(Exercise.name == name)).first()
        if not ex:
            ex = Exercise(name=name)
            s.add(ex)
            s.flush()
        for k, (kg, reps) in enumerate(sets):
            s.add(WorkoutSet(workout_id=w.id, exercise_id=ex.id, set_index=k, weight_kg=kg, reps=reps))
    s.commit()


def _line(text, day, name):
    cur = None
    for line in text.splitlines():
        if line.startswith("## "):
            cur = line[3:].strip()
        elif cur == day and line.startswith(name + " /"):
            return line
    return None


def test_without_sessions_the_program_is_the_base(session):
    assert personalized_program(session) == BASE_PROGRAM
    assert program_status(session)["pending"] is False


def test_targets_follow_the_last_session_of_the_same_day(session):
    _w(session, date(2026, 12, 7), A, {
        "Incline Bench Press, Dumbbell": [(14, 9), (14, 8), (14, 9), (14, 9)],
        "Shoulder Press": [(12, 8), (14, 8), (14, 8)],
        "Lateral Raise": [(10, 15), (10, 15), (10, 15)],
    })
    text = personalized_program(session)
    assert _line(text, A, "Incline Bench Press, Dumbbell") == \
        "Incline Bench Press, Dumbbell / 4x9 / 14kg / 120s / progress: dp(2kg, 6, 10)"
    assert _line(text, A, "Shoulder Press").startswith("Shoulder Press / 3x9 / 14kg /")
    # top of its own range (10-15): next dumbbell you own, back to the bottom of the range
    assert _line(text, A, "Lateral Raise").startswith("Lateral Raise / 3x10 / 12.5kg /")
    # Haut C was never done: its incline line is untouched
    assert _line(text, "Haut C · Volume", "Incline Bench Press, Dumbbell").startswith(
        "Incline Bench Press, Dumbbell / 3x8 / 18kg /")


def test_pending_until_copied(client):
    from sqlmodel import Session

    from app.db import get_engine

    with Session(get_engine()) as s:
        _w(s, date(2026, 12, 7), A, {"Incline Bench Press, Dumbbell": [(14, 9), (14, 8)]})
    r = client.get("/api/program").json()
    assert r["update"]["pending"] is True
    ch = r["update"]["changes"][0]
    assert ch == {"day": A, "label": "Développé incliné haltères", "before": "4 × 6 · 20 kg", "after": "4 × 9 · 14 kg"}
    assert client.get("/api/dashboard").json()["program_update"] == {"pending": True, "count": 1}
    assert client.post("/api/program/copied", json={"text": r["text"]}).status_code == 200
    assert client.get("/api/program").json()["update"] == {"pending": False, "changes": []}
