"""Plan B: the day's totals read from a Yazio screenshot."""
import json
from datetime import date
from pathlib import Path

import pytest

from app.services import yazio_ocr
from app.services.yazio_ocr import parse_yazio_text

REAL = json.loads((Path(__file__).parent / "fixtures" / "yazio_ocr_real.json").read_text())
EXPECTED = (562, 22, 75, 17)

BLOCKS = "562\nMangées\n2 548\nRestantes\n10\nBrûlées\nGlucides\nProtéines\nLipides\n75 / 387 g\n22 / 129 g\n17 / 107 g"
LINEAR = "Résumé\n562 Mangées 2548 Restantes 10 Brûlées\nGlucides 75 / 387 g\nProtéines 22 / 129 g\nLipides 17 / 107 g"


@pytest.mark.parametrize("text", [*REAL.values(), BLOCKS, LINEAR], ids=[*REAL, "blocks", "linear"])
def test_reads_totals_whatever_the_ocr_order_or_misreads(text):
    r = parse_yazio_text(text)
    assert (r["kcal"], r["protein_g"], r["carbs_g"], r["fat_g"]) == EXPECTED


def test_thin_spaces_and_decimal_commas():
    r = parse_yazio_text("2 310 Mangées\nGlucides 270,5 / 387 g\nProtéines 140 / 129 g\nLipides 80 / 107 g")
    assert r["kcal"] == 2310 and r["carbs_g"] == 270.5 and r["protein_g"] == 140


def test_unreadable_text_gives_nothing():
    assert parse_yazio_text("Bonjour\nrien à voir") is None
    assert parse_yazio_text("") is None


def test_calories_that_disagree_with_the_macros_are_refused():
    assert parse_yazio_text("9999 Mangées\nGlucides 75 / 387 g\nProtéines 22 / 129 g\nLipides 17 / 107 g") is None


def _post(client, day="2026-12-10"):
    return client.post("/api/nutrition/screenshot", files={"image": ("c.png", b"png")}, data={"date": day})


def test_endpoint_saves_the_day_and_reports_back(client, session, monkeypatch):
    from app.models import NutritionDay

    monkeypatch.setattr("app.routers.nutrition.read_image", lambda data: parse_yazio_text(BLOCKS))
    res = _post(client)
    assert res.status_code == 200 and "562 kcal" in res.json()["message"]
    row = session.get(NutritionDay, date(2026, 12, 10))
    assert (row.kcal, row.protein_g, row.carbs_g, row.fat_g, row.source) == (562, 22, 75, 17, "capture")


def test_endpoint_refuses_unreadable_capture_politely(client, monkeypatch):
    monkeypatch.setattr("app.routers.nutrition.read_image", lambda data: None)
    res = _post(client)
    assert res.status_code == 422 and "Journal" in res.json()["detail"]


def test_endpoint_explains_how_to_install_the_reader(client, monkeypatch):
    def missing(data):
        raise yazio_ocr.OcrUnavailable("tesseract")

    monkeypatch.setattr("app.routers.nutrition.read_image", missing)
    res = _post(client)
    assert res.status_code == 503 and "brew install tesseract" in res.json()["detail"]


def test_real_ocr_reads_a_rendered_summary():
    """End to end with the real Tesseract, when it is installed."""
    pytest.importorskip("PIL")
    try:
        yazio_ocr._tesseract()
    except yazio_ocr.OcrUnavailable:
        pytest.skip("tesseract absent")
    import io

    from PIL import Image, ImageDraw, ImageFont

    img = Image.new("RGB", (1000, 500), "white")
    d = ImageDraw.Draw(img)
    font = ImageFont.load_default(size=44)
    for xy, t in [((60, 60), "562"), ((60, 120), "Mangées"), ((60, 200), "Glucides   75 / 387 g"),
                  ((60, 270), "Protéines   22 / 129 g"), ((60, 340), "Lipides   17 / 107 g")]:
        d.text(xy, t, fill="black", font=font)
    buf = io.BytesIO()
    img.save(buf, "PNG")
    r = yazio_ocr.read_image(buf.getvalue())
    assert r and (r["kcal"], r["protein_g"], r["carbs_g"], r["fat_g"]) == EXPECTED
