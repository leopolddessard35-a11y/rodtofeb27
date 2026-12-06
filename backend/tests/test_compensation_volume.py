from datetime import date

import pytest

from app.services.compensation import list_presets, log_compensation
from app.services.volume import volume_history, weekly_volume

MON = date(2026, 12, 7)


def test_presets_available():
    ids = [p["id"] for p in list_presets()]
    assert ids == ["express", "complete", "elastique", "renfo20"]


def test_express_volume(session):
    log_compensation(session, "express", date(2026, 12, 9))
    v = weekly_volume(session, MON)
    assert v == {"pecs": 3.0, "epaules": 1.5, "bras": 1.5, "abdos": 2.0, "dos": 0.0}


def test_easy_halves(session):
    log_compensation(session, "express", date(2026, 12, 9), effort="easy")
    assert weekly_volume(session, MON)["pecs"] == 1.5


def test_adjustments_change_set_count(session):
    log_compensation(session, "express", date(2026, 12, 9), adjustments={"Pompes": 5})
    assert weekly_volume(session, MON)["pecs"] == 5.0


def test_backdated_lands_in_right_week(session):
    log_compensation(session, "express", date(2026, 12, 6))  # Sunday of previous week
    assert weekly_volume(session, MON)["pecs"] == 0.0
    assert weekly_volume(session, date(2026, 11, 30))["pecs"] == 3.0


def test_unknown_preset(session):
    with pytest.raises(KeyError):
        log_compensation(session, "nope", MON)


def test_warmup_and_low_rpe_excluded(session):
    from app.services.liftosaur_import import import_liftosaur_csv

    h = ("Workout DateTime,Exercise,Is Warmup Set?,Completed Reps,Completed RPE,Completed Weight Value,"
         "Completed Weight Unit,Target Muscles,Synergist Muscles\n")
    rows = [
        '2026-12-08T10:00:00Z,Bench Press,1,10,,20,kg,"Pectoralis Major Sternal Head",""',
        '2026-12-08T10:00:00Z,Bench Press,0,8,5,30,kg,"Pectoralis Major Sternal Head",""',
        '2026-12-08T10:00:00Z,Bench Press,0,8,8,30,kg,"Pectoralis Major Sternal Head",""',
        '2026-12-08T10:00:00Z,Bench Press,0,8,,30,kg,"Pectoralis Major Sternal Head",""',
    ]
    import_liftosaur_csv(session, (h + "\n".join(rows)).encode(), "x.csv")
    assert weekly_volume(session, MON)["pecs"] == 2.0


def test_history_has_8_weeks(session):
    log_compensation(session, "express", date(2026, 12, 9))
    hist = volume_history(session, date(2026, 12, 9), weeks=8)
    assert len(hist) == 8 and hist[-1]["week_start"] == "2026-12-07" and hist[-1]["pecs"] == 3.0


def test_api_log_and_delete(client):
    r = client.post("/api/compensation", json={"preset_id": "express", "date": "2026-12-09"})
    assert r.status_code == 200
    wid = r.json()["id"]
    assert len(client.get("/api/workouts").json()) == 1
    assert client.delete(f"/api/workouts/{wid}").status_code == 200
    assert client.get("/api/workouts").json() == []
    assert client.post("/api/compensation", json={"preset_id": "zzz"}).status_code == 404
