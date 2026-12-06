import sqlite3
from datetime import date, timedelta

from app.models import NutritionDay
from app.services.backup import backup_db


def test_data_survives_restart(data_dir):
    from sqlmodel import Session

    from app import db

    with Session(db.get_engine()) as s:
        s.add(NutritionDay(date=date(2026, 12, 5), kcal=2800))
        s.commit()
    db.reset_engine()  # simulate an app/Mac restart
    with Session(db.get_engine()) as s:
        assert s.get(NutritionDay, date(2026, 12, 5)).kcal == 2800


def test_daily_backup_is_a_readable_copy_and_pruned(data_dir, tmp_path):
    from sqlmodel import Session

    from app import db

    with Session(db.get_engine()) as s:
        s.add(NutritionDay(date=date(2026, 12, 5), kcal=2800))
        s.commit()
    dest = tmp_path / "Sauvegardes"
    dest.mkdir()
    for i in range(20):
        (dest / f"roadtofeb27-{date(2026, 11, 1) + timedelta(days=i)}.sqlite").write_bytes(b"old")
    path = backup_db(dest, date(2026, 12, 6), keep=14)
    assert path.name == "roadtofeb27-2026-12-06.sqlite"
    rows = sqlite3.connect(path).execute("select kcal from nutrition_days").fetchall()
    assert rows == [(2800,)]
    assert len(list(dest.glob("roadtofeb27-*.sqlite"))) == 14
    assert backup_db(dest, date(2026, 12, 6), keep=14) is None  # once per day
