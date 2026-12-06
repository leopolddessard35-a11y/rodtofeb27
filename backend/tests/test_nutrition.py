from datetime import date

from sqlmodel import select

from app.models import NutritionDay
from app.services.yazio_import import ingest_nutrition


def test_ingest_upserts(session):
    ingest_nutrition(session, [{"date": "2026-12-05", "kcal": 2500, "protein_g": 120}], "yazio_shortcut")
    ingest_nutrition(session, [{"date": "2026-12-05", "kcal": 2700, "protein_g": 130}], "yazio_shortcut")
    rows = session.exec(select(NutritionDay)).all()
    assert len(rows) == 1 and rows[0].kcal == 2700


def test_zero_kcal_skipped(session):
    n = ingest_nutrition(session, [{"date": "2026-12-05", "kcal": 0}, {"date": "2026-12-06", "kcal": None}], "manual")
    assert n == 0
    assert session.exec(select(NutritionDay)).all() == []


def test_api_ingest_accepts_shortcut_payload(client):
    payload = {"days": [{"date": "2026-12-05", "kcal": "2850", "protein_g": 150.4, "carbs_g": 340, "fat_g": 90}]}
    r = client.post("/api/nutrition/ingest", json=payload)
    assert r.status_code == 200 and r.json()["saved"] == 1
    assert client.get("/api/nutrition?days=28").json()["days"][0]["kcal"] == 2850


def test_api_manual_week_average(client):
    r = client.post("/api/nutrition/manual", json={"date": "2026-12-05", "kcal": 2600, "protein_g": 140})
    assert r.status_code == 200


def test_health_lines_partial_updates_merge(client):
    r = client.post("/api/nutrition/health", json={"kcal": "2026-12-04;2 850,5\n2026-12-05;2700 kcal\n2026-12-06;0"})
    assert r.status_code == 200 and r.json()["saved"] == 2
    client.post("/api/nutrition/health", json={"protein_g": "2026-12-04;131,2\n2026-12-05;140"})
    days = {d["date"]: d for d in client.get("/api/nutrition?days=400").json()["days"]}
    assert days["2026-12-04"]["kcal"] == 2850 and days["2026-12-04"]["protein_g"] == 131.2
    assert days["2026-12-05"]["kcal"] == 2700 and days["2026-12-05"]["protein_g"] == 140


def test_health_lines_garbage_ignored(client):
    r = client.post("/api/nutrition/health", json={"kcal": "hello\n;;\n2026-13-40;2000"})
    assert r.status_code == 200 and r.json()["saved"] == 0
