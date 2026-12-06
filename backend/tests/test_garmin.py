from datetime import date, timedelta

from sqlmodel import select

from app.models import DailyMetric
from app.services.garmin_sync import DailyData, garmin_status, sync_garmin


class FakeClient:
    def __init__(self):
        self.calls = []

    def fetch(self, start, end):
        self.calls.append((start, end))
        d, out = start, []
        while d <= end:
            out.append(DailyData(day=d, weight_kg=64.0, steps=8000, active_kcal=400,
                                 sleep_seconds=27000, sleep_score=80, body_battery_high=90, body_battery_low=20))
            d += timedelta(days=1)
        return out


def test_sync_upserts_14_days(session):
    n = sync_garmin(session, FakeClient(), end=date(2026, 12, 6), days=14)
    assert n == 14
    assert len(session.exec(select(DailyMetric)).all()) == 14
    sync_garmin(session, FakeClient(), end=date(2026, 12, 6), days=14)
    assert len(session.exec(select(DailyMetric)).all()) == 14


def test_sync_does_not_erase_existing_weight(session):
    class NoWeight(FakeClient):
        def fetch(self, start, end):
            out = super().fetch(start, end)
            for d in out:
                d.weight_kg = None
            return out

    sync_garmin(session, FakeClient(), end=date(2026, 12, 6), days=1)
    sync_garmin(session, NoWeight(), end=date(2026, 12, 6), days=1)
    assert session.get(DailyMetric, date(2026, 12, 6)).weight_kg == 64.0


def test_status_without_tokens(session, client):
    assert garmin_status(session)["state"] == "needs_login"
    assert client.get("/api/garmin/status").json()["state"] == "needs_login"
    r = client.post("/api/garmin/sync")
    assert r.status_code == 200 and r.json()["state"] == "needs_login"
