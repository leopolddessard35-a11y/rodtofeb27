import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def data_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("ROADTOFEB27_DATA_DIR", str(tmp_path))
    monkeypatch.setenv("ROADTOFEB27_DISABLE_BACKGROUND", "1")
    from app import db

    db.reset_engine()
    db.init_db()
    yield tmp_path
    db.reset_engine()


@pytest.fixture
def session(data_dir):
    from sqlmodel import Session

    from app.db import get_engine

    with Session(get_engine()) as s:
        yield s


@pytest.fixture
def client(data_dir):
    from app.main import create_app

    # https, as the app is opened through Tailscale: the Garmin password is only accepted over a private channel
    with TestClient(create_app(), base_url="https://testserver") as c:
        yield c
