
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


def test_api_manual_week_average(client):
    r = client.post("/api/nutrition/manual", json={"date": "2026-12-05", "kcal": 2600, "protein_g": 140})
    assert r.status_code == 200


def test_the_shortcut_endpoints_are_gone(client):
    assert client.post("/api/nutrition/health", json={"kcal": "2026-12-05;2700"}).status_code == 405
    assert client.post("/api/nutrition/ingest", json={"days": []}).status_code == 405
