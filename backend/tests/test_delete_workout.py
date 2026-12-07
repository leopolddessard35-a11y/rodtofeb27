from pathlib import Path

from sqlmodel import select

from app.models import Workout
from app.services.liftosaur_json import import_liftosaur_any

REAL = (Path(__file__).parent / "fixtures" / "liftosaur_real_2026-12-07.json").read_bytes()


def _workouts(session):
    return session.exec(select(Workout)).all()


def test_a_deleted_session_does_not_come_back_with_the_next_export(client, session):
    import_liftosaur_any(session, REAL, "liftosaur-2026-12-07.json")
    (w,) = _workouts(session)
    assert client.delete(f"/api/workouts/{w.id}").status_code == 200
    assert _workouts(session) == []
    # a later full export: different bytes, same session inside
    again = import_liftosaur_any(session, REAL + b"\n", "liftosaur-2026-12-08.json")
    assert again.workouts_added == 0 and again.workouts_skipped == 1
    assert _workouts(session) == []


def test_deleting_an_express_session_leaves_no_tombstone_behind(client, session):
    client.post("/api/compensation", json={"preset_id": "express", "date": "2026-12-05"})
    (w,) = _workouts(session)
    client.delete(f"/api/workouts/{w.id}")
    client.post("/api/compensation", json={"preset_id": "express", "date": "2026-12-05"})
    assert len(_workouts(session)) == 1
