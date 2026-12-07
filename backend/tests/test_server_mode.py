"""Server mode (ROADTOFEB27_SERVER=1): the app runs on a cloud machine reachable from the Internet.

Nobody is exempt from the code, the first code is set on the server itself, codes are 6 digits at
least, and guessing locks the login for longer and longer, even across restarts.
"""
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.services import access


@pytest.fixture
def server(data_dir, monkeypatch):
    monkeypatch.setenv("ROADTOFEB27_SERVER", "1")
    return data_dir


def make(**kw):
    return TestClient(create_app(), base_url="https://rtf.tail1234.ts.net", **kw)


def test_without_a_code_the_server_stays_closed(server):
    with make() as c:
        assert c.get("/api/dashboard").status_code == 401
        assert c.get("/api/health").status_code == 200
        st = c.get("/api/auth/status").json()
        assert st["protected"] is True and st["authenticated"] is False and st["server"] is True
        # nobody can claim the open server by choosing the first code from the web
        assert c.post("/api/auth/code", json={"code": "48291377"}).status_code in (401, 403)
        r = c.post("/api/auth/login", json={"code": "123456"})
        assert r.status_code == 401 and "serveur" in r.json()["detail"]


def test_localhost_is_not_exempt_on_a_server(server):
    access.set_code("482913")
    loop = TestClient(create_app(), base_url="http://localhost:8000", client=("127.0.0.1", 50000))
    assert loop.get("/api/dashboard").status_code == 401
    assert loop.get("/api/auth/status").json()["local"] is False


def test_code_signs_in_and_short_codes_are_refused(server):
    access.set_code("482913")
    with make() as c:
        assert c.post("/api/auth/login", json={"code": "482913"}).status_code == 200
        assert c.get("/api/dashboard").status_code == 200
        r = c.post("/api/auth/code", json={"code": "4829", "current": "482913"})
        assert r.status_code == 422 and "6" in r.json()["detail"]
        assert c.post("/api/auth/code", json={"code": "48291377", "current": "482913"}).status_code == 200
        r = c.request("DELETE", "/api/auth/code", json={"current": "48291377"})
        assert r.status_code == 403  # a server always keeps a code


def test_guessing_locks_longer_each_time_and_survives_a_restart(server, monkeypatch):
    access.set_code("482913")
    clock = [1_000_000.0]
    monkeypatch.setattr(access.time, "time", lambda: clock[0])
    with make() as c:
        codes = [c.post("/api/auth/login", json={"code": "000000"}).status_code for _ in range(5)]
        assert codes == [401] * 5
        assert c.post("/api/auth/login", json={"code": "482913"}).status_code == 429
    with make() as c:  # restarted: still locked
        assert c.post("/api/auth/login", json={"code": "482913"}).status_code == 429
        clock[0] += 61
        assert c.post("/api/auth/login", json={"code": "000000"}).status_code == 401
        assert c.post("/api/auth/login", json={"code": "482913"}).status_code == 429  # now 2 minutes
        clock[0] += 121
        assert c.post("/api/auth/login", json={"code": "482913"}).status_code == 200
        clock[0] += 1
        assert c.post("/api/auth/login", json={"code": "000000"}).status_code == 401  # the count starts over


def test_lockout_is_capped_at_an_hour(server, monkeypatch):
    access.set_code("482913")
    clock = [1_000_000.0]
    monkeypatch.setattr(access.time, "time", lambda: clock[0])
    for _ in range(30):
        access.record_failure()
    assert access.locked_for() <= 3600


def test_api_docs_are_hidden_on_a_server(server):
    with make() as c:
        assert "swagger" not in c.get("/docs").text.lower()
        assert '"openapi"' not in c.get("/openapi.json").text


def test_on_the_mac_the_docs_and_the_local_exemption_stay(data_dir):
    access.set_code("482913")
    mac = TestClient(create_app(), base_url="http://localhost:8000", client=("127.0.0.1", 50000))
    assert mac.get("/api/dashboard").status_code == 200
    assert mac.get("/openapi.json").status_code == 200


def test_set_code_from_the_command_line(server, capsys):
    from app.services.access import cli_set_code

    assert cli_set_code("1234") is False
    assert cli_set_code("48291377") is True
    assert access.check_code("48291377")


def test_import_status_says_folders_are_not_watched_on_a_server(server):
    access.set_code("482913")
    with make() as c:
        c.post("/api/auth/login", json={"code": "482913"})
        st = c.get("/api/import/status").json()
        assert st["server"] is True and st["inbox_ready"] is False


def test_on_the_server_everything_arrives_through_the_https_funnel(server):
    """The server only listens on 127.0.0.1, behind Tailscale's https: cookies are always marked secure."""
    access.set_code("482913")
    plain = TestClient(create_app(), base_url="http://127.0.0.1:8000")
    r = plain.post("/api/auth/login", json={"code": "482913"})
    assert r.status_code == 200 and "secure" in r.headers["set-cookie"].lower()
