"""Manual weigh-ins, kept with their time; the day's weight is its first weigh-in."""
from datetime import date

from app.models import DailyMetric


def test_manual_weighin_keeps_time_and_sets_the_day(client):
    r = client.post("/api/weighins", json={"weight_kg": 62.65, "at": "2026-12-07T18:33:00"})
    assert r.status_code == 200
    rows = client.get("/api/weighins").json()
    assert rows[0]["weight_kg"] == 62.65 and rows[0]["at"] == "2026-12-07T18:33:00" and rows[0]["source"] == "manual"
    assert rows[0]["counts"] is True


def test_first_weighin_of_the_day_is_the_day_weight(client, session):
    client.post("/api/weighins", json={"weight_kg": 62.65, "at": "2026-12-07T18:33:00"})
    client.post("/api/weighins", json={"weight_kg": 61.9, "at": "2026-12-07T07:10:00"})
    session.expire_all()
    assert session.get(DailyMetric, date(2026, 12, 7)).weight_kg == 61.9
    rows = client.get("/api/weighins").json()
    assert [(r["weight_kg"], r["counts"]) for r in rows] == [(62.65, False), (61.9, True)]


def test_deleting_a_weighin_recomputes_the_day(client, session):
    a = client.post("/api/weighins", json={"weight_kg": 61.9, "at": "2026-12-07T07:10:00"}).json()
    client.post("/api/weighins", json={"weight_kg": 62.65, "at": "2026-12-07T18:33:00"})
    assert client.delete(f"/api/weighins/{a['id']}").status_code == 200
    session.expire_all()
    assert session.get(DailyMetric, date(2026, 12, 7)).weight_kg == 62.65


def test_manual_weighin_wins_over_garmin(client, session):
    from app.services.garmin_sync import DailyData, sync_garmin

    class Fake:
        def fetch(self, start, end):
            return [DailyData(day=date(2026, 12, 7), weight_kg=64.0, steps=1000)]

    client.post("/api/weighins", json={"weight_kg": 62.65, "at": "2026-12-07T18:33:00"})
    sync_garmin(session, Fake(), end=date(2026, 12, 7), days=1)
    row = session.get(DailyMetric, date(2026, 12, 7))
    assert row.weight_kg == 62.65 and row.steps == 1000


def test_absurd_values_are_refused(client):
    assert client.post("/api/weighins", json={"weight_kg": 6.2}).status_code == 422


def test_same_weighin_twice_is_kept_once(client):
    for _ in range(2):
        client.post("/api/weighins", json={"weight_kg": 62.65, "at": "2026-12-07T18:33:00"})
    assert len(client.get("/api/weighins").json()) == 1
