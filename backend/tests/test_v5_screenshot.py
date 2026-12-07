"""Plan B: the day's totals read from a Yazio screenshot (iOS OCR text posted by a Shortcut)."""
from datetime import date

import pytest

from app.services.yazio_ocr import parse_yazio_text

# What the Yazio « Résumé » card can look like once read by an OCR, in three plausible orders.
BLOCKS = "562\nMangées\n2 548\nRestantes\n10\nBrûlées\nGlucides\nProtéines\nLipides\n75 / 387 g\n22 / 129 g\n17 / 107 g"
LINEAR = "Résumé\n562 Mangées 2548 Restantes 10 Brûlées\nGlucides 75 / 387 g\nProtéines 22 / 129 g\nLipides 17 / 107 g"
LABEL_FIRST = "Mangées\n562\nBrûlées\n10\nRestantes\n2 548\nGlucides\n75 / 387 g\nProtéines\n22 / 129 g\nLipides\n17 / 107 g"


@pytest.mark.parametrize("text", [BLOCKS, LINEAR, LABEL_FIRST])
def test_reads_totals_in_any_ocr_order(text):
    r = parse_yazio_text(text)
    assert (r["kcal"], r["protein_g"], r["carbs_g"], r["fat_g"]) == (562, 22, 75, 17)


def test_thin_spaces_and_decimal_commas():
    r = parse_yazio_text("2 310 Mangées\nGlucides 270,5 / 387 g\nProtéines 140 / 129 g\nLipides 80 / 107 g")
    assert r["kcal"] == 2310 and r["carbs_g"] == 270.5 and r["protein_g"] == 140


def test_unreadable_text_gives_nothing():
    assert parse_yazio_text("Bonjour\nrien à voir") is None
    assert parse_yazio_text("") is None


def test_eaten_number_is_cross_checked_with_macros():
    # The OCR glued the labels to the wrong numbers: fall back to the figure that matches the macros.
    r = parse_yazio_text("2548 Mangées\n562 Restantes\nGlucides 75 / 387 g\nProtéines 22 / 129 g\nLipides 17 / 107 g")
    assert r["kcal"] == 562


def test_endpoint_saves_today_and_reports_back(client, session):
    from app.models import NutritionDay

    res = client.post("/api/nutrition/screenshot", json={"text": BLOCKS, "date": "2026-12-10"})
    assert res.status_code == 200
    body = res.json()
    assert body["saved"] == 1 and body["kcal"] == 562 and "562" in body["message"]
    row = session.get(NutritionDay, date(2026, 12, 10))
    assert row.kcal == 562 and row.protein_g == 22 and row.source == "capture"


def test_endpoint_refuses_unreadable_capture_politely(client):
    res = client.post("/api/nutrition/screenshot", json={"text": "rien"})
    assert res.status_code == 422 and "Yazio" in res.json()["detail"]
