"""Access code: one code per device, the Mac itself exempt, the widget and Shortcuts on a limited key."""
import pytest
from fastapi.testclient import TestClient

from app.main import create_app


def make(**kw):
    return TestClient(create_app(), **kw)


@pytest.fixture
def phone(data_dir):
    with make() as c:  # a device on the Wi-Fi: not the Mac
        yield c


def protect(c, code="482913"):
    r = c.post("/api/auth/code", json={"code": code})
    assert r.status_code == 200, r.text
    return code


def test_nothing_changes_until_a_code_is_set(phone):
    assert phone.get("/api/dashboard").status_code == 200
    assert phone.get("/api/auth/status").json() == {"protected": False, "authenticated": True, "local": False, "server": False}


def test_after_setting_a_code_other_devices_are_asked_for_it(data_dir):
    with make() as mine, make() as other:
        protect(mine)
        assert mine.get("/api/dashboard").status_code == 200  # the device that set it is signed in
        assert other.get("/api/dashboard").status_code == 401
        assert other.get("/api/export").status_code == 401
        assert other.delete("/api/workouts/1").status_code == 401
        assert other.get("/api/health").status_code == 200
        assert other.get("/api/auth/status").json()["protected"] is True


def test_login_with_the_right_code_signs_the_device_in(data_dir):
    with make() as mine, make() as other:
        protect(mine, "1234")
        assert other.post("/api/auth/login", json={"code": "9999"}).status_code == 401
        ok = other.post("/api/auth/login", json={"code": "1234"})
        assert ok.status_code == 200 and "httponly" in ok.headers["set-cookie"].lower()
        assert other.get("/api/dashboard").status_code == 200
        other.post("/api/auth/logout")
        assert other.get("/api/dashboard").status_code == 401


def test_wrong_code_message_is_kind(data_dir):
    with make() as mine, make() as other:
        protect(mine)
        detail = other.post("/api/auth/login", json={"code": "000000"}).json()["detail"]
        assert detail == "Ce n'est pas le bon code."


def test_code_must_be_4_to_8_digits(phone):
    for bad in ["123", "abcd", "123456789", "12 34", ""]:
        assert phone.post("/api/auth/code", json={"code": bad}).status_code == 422


def test_guessing_is_slowed_down(data_dir):
    with make() as mine, make() as other:
        protect(mine)
        codes = [other.post("/api/auth/login", json={"code": f"00000{i}"}).status_code for i in range(7)]
        assert codes[:5] == [401] * 5 and 429 in codes[5:]
        assert other.post("/api/auth/login", json={"code": "482913"}).status_code == 429  # even the right one waits


def test_changing_the_code_needs_the_current_one_and_signs_other_devices_out(data_dir):
    with make() as mine, make() as other:
        protect(mine, "1111")
        other.post("/api/auth/login", json={"code": "1111"})
        assert mine.post("/api/auth/code", json={"code": "2222"}).status_code == 403
        assert mine.post("/api/auth/code", json={"code": "2222", "current": "0000"}).status_code == 403
        assert mine.post("/api/auth/code", json={"code": "2222", "current": "1111"}).status_code == 200
        assert mine.get("/api/dashboard").status_code == 200
        assert other.get("/api/dashboard").status_code == 401  # old session no longer valid


def test_removing_the_code_reopens_the_app(data_dir):
    with make() as mine, make() as other:
        protect(mine, "1111")
        assert mine.request("DELETE", "/api/auth/code", json={"current": "5555"}).status_code == 403
        assert mine.request("DELETE", "/api/auth/code", json={"current": "1111"}).status_code == 200
        assert other.get("/api/dashboard").status_code == 200


def test_the_mac_itself_never_needs_the_code(data_dir):
    with make() as mine:
        protect(mine)
    mac = TestClient(create_app(), base_url="http://localhost:8000", client=("127.0.0.1", 50000))
    assert mac.get("/api/dashboard").status_code == 200
    assert mac.get("/api/auth/status").json()["local"] is True


def test_tailscale_relayed_requests_are_not_the_mac(data_dir):
    """`tailscale serve` forwards from 127.0.0.1: the forwarding headers and the Host name give it away."""
    with make() as mine:
        protect(mine)
    relayed = TestClient(create_app(), base_url="https://mac.tail1234.ts.net", client=("127.0.0.1", 50000))
    assert relayed.get("/api/dashboard").status_code == 401
    forwarded = TestClient(create_app(), base_url="http://localhost:8000", client=("127.0.0.1", 50000),
                           headers={"X-Forwarded-For": "100.64.0.7"})
    assert forwarded.get("/api/dashboard").status_code == 401


def test_automation_key_opens_only_the_feeds(data_dir):
    with make() as mine, make() as other:
        protect(mine)
        key = mine.get("/api/auth/key").json()["key"]
        assert len(key) >= 24
        assert other.get("/api/auth/key").status_code == 401
        assert other.get(f"/api/widget?key={key}").status_code == 200
        assert other.get("/api/widget?key=nope").status_code == 401
        assert other.get(f"/api/reminders/weighin?key={key}").status_code == 200
        assert other.get("/api/nutrition/refuel", headers={"X-Access-Key": key}).status_code == 200
        assert other.post(f"/api/nutrition/manual?key={key}", json={"date": "2026-12-05", "kcal": 2500}).status_code == 401
        for forbidden in ("/api/export", "/api/dashboard", "/api/settings", "/api/auth/key"):
            assert other.get(f"{forbidden}?key={key}").status_code == 401, forbidden
        assert other.delete(f"/api/workouts/1?key={key}").status_code == 401


def test_rotating_the_key_cuts_the_old_one(data_dir):
    with make() as mine, make() as other:
        protect(mine)
        old = mine.get("/api/auth/key").json()["key"]
        new = mine.post("/api/auth/key/rotate").json()["key"]
        assert new != old
        assert other.get(f"/api/widget?key={old}").status_code == 401
        assert other.get(f"/api/widget?key={new}").status_code == 200


def test_widget_script_carries_the_key(data_dir):
    with make() as mine:
        protect(mine)
        key = mine.get("/api/auth/key").json()["key"]
        assert key in mine.get("/api/widget/script").text


def test_garmin_password_is_refused_over_plain_http_from_another_device(data_dir, monkeypatch):
    monkeypatch.setattr("app.routers.garmin.start_login", lambda e, p: {"status": "ok"})
    body = {"email": "a@b.c", "password": "x"}
    with make() as phone_http:
        refused = phone_http.post("/api/garmin/login", json=body)
        assert refused.status_code == 403 and "https" in refused.json()["detail"]
    with make(base_url="https://mac.tail1234.ts.net") as phone_https:
        assert phone_https.post("/api/garmin/login", json=body).status_code == 200
    mac = TestClient(create_app(), base_url="http://localhost:8000", client=("127.0.0.1", 50000))
    assert mac.post("/api/garmin/login", json=body).status_code == 200
