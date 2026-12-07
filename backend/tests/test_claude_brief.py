"""The message pasted into the dedicated Claude project after a session."""
from datetime import date

from app.services.claude_brief import session_brief
from app.services.liftosaur_text import import_liftosaur_text

A1 = """2026-11-30 17:00:00 +01:00 / dayName: "Haut A · Poussée" / exercises: {
  Incline Bench Press, Dumbbell / 3x8 14kg, 1x7 14kg / warmup: 1x6 6kg
}"""
A2 = """2026-12-07 17:16:12 +01:00 / dayName: "Haut A · Poussée" / exercises: {
  Incline Bench Press, Dumbbell / 1x9 14kg, 1x8 14kg, 2x9 14kg / warmup: 1x6 6kg
  Shoulder Press / 1x8 12kg, 2x8 14kg
  Pull Up / 3x6, 1x5 @9
}"""


def _latest(session):
    from sqlmodel import select

    from app.models import Workout

    return session.exec(select(Workout).order_by(Workout.date.desc())).first()


def test_brief_lists_the_sets_the_previous_time_and_the_next_target(session):
    import_liftosaur_text(session, A1)
    import_liftosaur_text(session, A2)
    w = _latest(session)
    text = session_brief(session, w.id)
    assert text.startswith("# Séance du lundi 7 décembre 2026 · Haut A · Poussée")
    assert "Développé incliné haltères" in text
    assert "à 14 kg : 9, 8, 9, 9 reps" in text
    assert "échauffement : 6 kg × 6" in text
    assert "Dernier Haut A · Poussée (30 nov.) : à 14 kg : 8, 8, 8, 7 reps" in text
    assert "Prochaine cible : 4 × 9 à 14 kg" in text
    assert "12 kg × 8, 14 kg × 8, 14 kg × 8" in text  # mixed loads stay set by set
    assert "6, 6, 6, 5 (RPE 9) reps au poids du corps" in text
    assert "## Contexte" in text and "## Fatigue" in text


def test_brief_endpoint(client):
    from sqlmodel import Session

    from app.db import get_engine

    with Session(get_engine()) as s:
        import_liftosaur_text(s, A2)
        wid = _latest(s).id
    r = client.get(f"/api/workouts/{wid}/claude")
    assert r.status_code == 200 and "# Séance du" in r.json()["text"]
    assert client.get("/api/workouts/9999/claude").status_code == 404
    assert date  # keep import used


def test_project_instructions_are_served(client):
    t = client.get("/api/claude/instructions").json()["text"]
    assert "Double progression" in t and "ischio" in t
