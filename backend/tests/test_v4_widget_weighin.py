"""Weigh-in reminder and the home-screen widget feed."""
from datetime import date, timedelta

from app.models import DailyMetric

DAY = date(2026, 12, 9)


def test_weighin_due_when_no_weight_for_three_days(session):
    from app.services.reminders import weighin_reminder

    session.add(DailyMetric(date=DAY - timedelta(days=3), weight_kg=64.0))
    session.add(DailyMetric(date=DAY - timedelta(days=1), steps=6000))  # Garmin data without a weight
    session.commit()
    r = weighin_reminder(session, DAY)
    assert r["due"] is True and r["days_since"] == 3 and "pesée" in r["message"].lower()


def test_weighin_not_due_after_a_recent_weight(session):
    from app.services.reminders import weighin_reminder

    session.add(DailyMetric(date=DAY - timedelta(days=2), weight_kg=64.0))
    session.commit()
    r = weighin_reminder(session, DAY)
    assert r["due"] is False and r["message"] == ""


def test_weighin_due_when_never_weighed(session):
    from app.services.reminders import weighin_reminder

    r = weighin_reminder(session, DAY)
    assert r["due"] is True and r["days_since"] is None


def test_weighin_endpoint(client):
    r = client.get("/api/reminders/weighin")
    assert r.status_code == 200 and set(r.json()) == {"due", "days_since", "message"}


def test_widget_feed_is_small_and_complete(client, monkeypatch):
    monkeypatch.setenv("ROADTOFEB27_TODAY", "2026-12-09")
    client.put("/api/settings", json={"kcal_target": 2800})
    client.post("/api/nutrition/manual", json={"date": "2026-12-09", "kcal": 2000})
    w = client.get("/api/widget").json()
    assert w["days_left"] == (date(2027, 2, 1) - DAY).days
    assert w["plan"]["kind"] == "renfo" and w["plan"]["short"]
    assert w["week"] == {"sessions": 0, "goal": 2}
    assert w["kcal"] == {"today": 2000, "target": 2800, "gap": 800}
    assert w["updated"].startswith("2026-12-09")


def test_widget_script_comes_with_the_mac_address(client):
    r = client.get("/api/widget/script", headers={"host": "mon-mac.local:8000"})
    assert r.status_code == 200
    assert 'http://mon-mac.local:8000' in r.text and "MON-MAC" not in r.text
    assert "Script.setWidget" in r.text
