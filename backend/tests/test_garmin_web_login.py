"""Garmin first connection from the app (no Terminal): credentials, then the 2FA code if asked."""
import pytest


class FakeClient:
    def __init__(self):
        self.dumped = None

    def dump(self, path):
        from pathlib import Path

        Path(path).mkdir(parents=True, exist_ok=True)
        (Path(path) / "garmin_tokens.json").write_text("{}")
        self.dumped = path


class FakeGarmin:
    mfa = False
    bad = False

    def __init__(self, email=None, password=None, return_on_mfa=False, **_):
        self.email, self.password, self.client = email, password, FakeClient()

    def login(self, tokenstore=None):
        if FakeGarmin.bad:
            from garminconnect import GarminConnectAuthenticationError

            raise GarminConnectAuthenticationError("401")
        if FakeGarmin.mfa:
            return "needs_mfa", {"cookies": "x"}
        self.client.dump(tokenstore)
        return None, None

    def resume_login(self, state, code):
        assert state == {"cookies": "x"}
        if code != "123456":
            from garminconnect import GarminConnectAuthenticationError

            raise GarminConnectAuthenticationError("bad code")
        return None, None


@pytest.fixture
def fake(monkeypatch):
    from app.services import garmin_login

    FakeGarmin.mfa = FakeGarmin.bad = False
    monkeypatch.setattr(garmin_login, "Garmin", FakeGarmin)
    monkeypatch.setattr(garmin_login, "_after_login", lambda: None)
    return FakeGarmin


def test_login_without_mfa_saves_tokens(client, fake, data_dir):
    r = client.post("/api/garmin/login", json={"email": "a@b.c", "password": "pw"}).json()
    assert r["state"] == "ok"
    assert (data_dir / "garmin_tokens" / "garmin_tokens.json").exists()


def test_login_with_mfa_then_code(client, fake, data_dir):
    fake.mfa = True
    assert client.post("/api/garmin/login", json={"email": "a@b.c", "password": "pw"}).json()["state"] == "needs_mfa"
    bad = client.post("/api/garmin/mfa", json={"code": "000000"})
    assert bad.status_code == 400
    ok = client.post("/api/garmin/mfa", json={"code": "123 456"}).json()
    assert ok["state"] == "ok" and (data_dir / "garmin_tokens" / "garmin_tokens.json").exists()


def test_bad_password_is_explained(client, fake):
    fake.bad = True
    r = client.post("/api/garmin/login", json={"email": "a@b.c", "password": "nope"})
    assert r.status_code == 400 and "mot de passe" in r.json()["detail"]


def test_mfa_without_pending_login(client, fake):
    assert client.post("/api/garmin/mfa", json={"code": "123456"}).status_code == 400
