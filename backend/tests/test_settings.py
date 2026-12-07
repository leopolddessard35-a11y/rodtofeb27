from sqlmodel import select


def test_fresh_settings_not_onboarded(client):
    r = client.get("/api/settings")
    assert r.status_code == 200
    body = r.json()
    assert body["onboarded"] is False
    assert body["lower_body_rest"] is True
    assert len(body["key_lifts"]) == 4


def test_put_settings_onboards_and_records_target(client, data_dir):
    r = client.put("/api/settings", json={"kcal_target": 2800, "protein_target_g": 120})
    assert r.status_code == 200
    assert r.json()["onboarded"] is True
    assert r.json()["kcal_target"] == 2800

    from sqlmodel import Session

    from app.db import get_engine
    from app.models import CalorieTarget

    with Session(get_engine()) as s:
        rows = s.exec(select(CalorieTarget)).all()
    assert len(rows) == 1 and rows[0].kcal == 2800


def test_put_same_target_twice_no_duplicate_row(client):
    client.put("/api/settings", json={"kcal_target": 2800})
    client.put("/api/settings", json={"kcal_target": 2800, "protein_target_g": 130})
    from sqlmodel import Session

    from app.db import get_engine
    from app.models import CalorieTarget

    with Session(get_engine()) as s:
        assert len(s.exec(select(CalorieTarget)).all()) == 1
