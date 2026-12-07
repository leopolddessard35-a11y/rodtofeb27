from app.config import REPO_ROOT


def test_version_file_is_a_positive_integer():
    assert int((REPO_ROOT / "VERSION").read_text().strip()) >= 41


def test_api_version_matches_the_file(client):
    r = client.get("/api/version")
    assert r.status_code == 200
    assert r.json() == {"version": int((REPO_ROOT / "VERSION").read_text().strip())}
