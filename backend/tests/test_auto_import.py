from pathlib import Path

from sqlmodel import select

from app.models import Workout
from app.services.auto_import import scan_folders

FIX = Path(__file__).parent / "fixtures" / "liftosaur_example.csv"


def test_imports_liftosaur_files_once(session, tmp_path):
    inbox = tmp_path / "inbox"
    inbox.mkdir()
    (inbox / "liftosaur_20261206.csv").write_bytes(FIX.read_bytes())
    (inbox / "budget.csv").write_text("a,b\n1,2\n")
    (inbox / "notes.txt").write_text("hello")
    first = scan_folders(session, [inbox, tmp_path / "missing"])
    assert first == {"files": 1, "workouts_added": 3}
    assert scan_folders(session, [inbox]) == {"files": 0, "workouts_added": 0}
    assert len(session.exec(select(Workout)).all()) == 3


def test_any_csv_in_dedicated_folder_is_tried(session, tmp_path):
    (tmp_path / "export (1).csv").write_bytes(FIX.read_bytes())
    assert scan_folders(session, [tmp_path], dedicated=[tmp_path])["workouts_added"] == 3


def test_ignores_non_liftosaur_csv_in_downloads(session, tmp_path):
    (tmp_path / "export (1).csv").write_bytes(FIX.read_bytes())
    assert scan_folders(session, [tmp_path], dedicated=[])["files"] == 0


def test_scan_endpoint_uses_configured_inbox(client, tmp_path, monkeypatch):
    inbox = tmp_path / "icloud"
    inbox.mkdir()
    monkeypatch.setenv("ROADTOFEB27_INBOX_DIR", str(inbox))
    monkeypatch.setenv("ROADTOFEB27_DOWNLOADS_DIR", str(tmp_path / "dl"))
    assert client.get("/api/import/status").json()["inbox_ready"] is True
    (inbox / "x.csv").write_bytes(FIX.read_bytes())
    assert client.post("/api/import/scan").json()["workouts_added"] == 3
    assert client.get("/api/import/status").json()["last_auto_import"]["workouts_added"] == 3


def test_unreadable_folder_does_not_crash(session, tmp_path, monkeypatch):
    from app.services import auto_import

    def boom(self):
        raise PermissionError("macOS privacy")

    monkeypatch.setattr(auto_import.Path, "iterdir", boom)
    assert scan_folders(session, [tmp_path]) == {"files": 0, "workouts_added": 0}
