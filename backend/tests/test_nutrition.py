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
