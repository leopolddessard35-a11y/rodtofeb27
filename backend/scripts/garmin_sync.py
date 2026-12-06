"""Synchronise les 14 derniers jours Garmin (ou N : garmin_sync.py 30)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlmodel import Session  # noqa: E402

from app.db import get_engine, init_db  # noqa: E402
from app.services.garmin_sync import run_sync  # noqa: E402

if __name__ == "__main__":
    init_db()
    days = int(sys.argv[1]) if len(sys.argv) > 1 else 14
    with Session(get_engine()) as s:
        print(run_sync(s, days=days))
