import errno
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
    assert (first["files"], first["workouts_added"]) == (1, 3)
    again = scan_folders(session, [inbox])
    assert (again["files"], again["workouts_added"]) == (0, 0)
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
    res = scan_folders(session, [tmp_path])
    assert (res["files"], res["workouts_added"], res["seen"]) == (0, 0, 0)
    assert res["unreadable"] == 1  # macOS refuse l'accès : à dire, pas à taire


def _counting(monkeypatch):
    from app.services import auto_import

    calls = []
    real = auto_import.import_liftosaur_any

    def spy(session, content, name):
        calls.append(name)
        return real(session, content, name)

    monkeypatch.setattr(auto_import, "import_liftosaur_any", spy)
    return calls


def test_unchanged_files_are_not_read_again(session, tmp_path, monkeypatch):
    calls = _counting(monkeypatch)
    (tmp_path / "a.csv").write_bytes(FIX.read_bytes())
    scan_folders(session, [tmp_path], dedicated=[tmp_path])
    scan_folders(session, [tmp_path], dedicated=[tmp_path])
    scan_folders(session, [tmp_path], dedicated=[tmp_path])
    assert calls == ["a.csv"]


def test_a_changed_file_is_read_again(session, tmp_path, monkeypatch):
    calls = _counting(monkeypatch)
    f = tmp_path / "a.csv"
    f.write_bytes(FIX.read_bytes())
    scan_folders(session, [tmp_path], dedicated=[tmp_path])
    f.write_bytes(FIX.read_bytes() + b"\n")  # a fuller export replaces the file: new size
    scan_folders(session, [tmp_path], dedicated=[tmp_path])
    assert calls == ["a.csv", "a.csv"]


def test_forced_scan_rereads_everything(session, tmp_path, monkeypatch):
    calls = _counting(monkeypatch)
    (tmp_path / "a.csv").write_bytes(FIX.read_bytes())
    scan_folders(session, [tmp_path], dedicated=[tmp_path])
    scan_folders(session, [tmp_path], dedicated=[tmp_path], force=True)
    assert calls == ["a.csv", "a.csv"]


def test_an_unreadable_file_is_not_retried_every_five_minutes(session, tmp_path, monkeypatch):
    calls = _counting(monkeypatch)
    (tmp_path / "budget.csv").write_text("a,b\n1,2\n")
    scan_folders(session, [tmp_path], dedicated=[tmp_path])
    scan_folders(session, [tmp_path], dedicated=[tmp_path])
    assert calls == ["budget.csv"]


def test_manual_scan_button_forces_a_reread(client, tmp_path, monkeypatch):
    inbox = tmp_path / "icloud"
    inbox.mkdir()
    monkeypatch.setenv("ROADTOFEB27_INBOX_DIR", str(inbox))
    monkeypatch.setenv("ROADTOFEB27_DOWNLOADS_DIR", str(tmp_path / "dl"))
    calls = _counting(monkeypatch)
    (inbox / "x.csv").write_bytes(FIX.read_bytes())
    client.post("/api/import/scan")
    client.post("/api/import/scan")
    assert calls == ["x.csv", "x.csv"]


def test_upload_has_the_same_size_cap_as_the_scan(client):
    from app.services.auto_import import MAX_BYTES

    big = client.post("/api/import/liftosaur", files={"file": ("big.csv", b"x" * (MAX_BYTES + 1))})
    assert big.status_code == 413


def test_scan_reports_known_files_and_the_latest_session(session, tmp_path):
    (tmp_path / "liftosaur_a.csv").write_bytes(FIX.read_bytes())
    scan_folders(session, [tmp_path], dedicated=[tmp_path])
    res = scan_folders(session, [tmp_path], dedicated=[tmp_path], force=True)
    assert (res["files"], res["seen"], res["known"]) == (0, 1, 1)
    assert res["latest_workout"] is not None


def test_scan_notices_files_icloud_has_not_downloaded_yet(session, tmp_path):
    (tmp_path / ".liftosaur-2026-12-07.json.icloud").write_bytes(b"")
    res = scan_folders(session, [tmp_path], dedicated=[tmp_path])
    assert res["waiting_icloud"] == 1 and res["seen"] == 0


def test_scan_endpoint_says_whether_the_folder_exists(client, tmp_path, monkeypatch):
    monkeypatch.setenv("ROADTOFEB27_INBOX_DIR", str(tmp_path / "absent"))
    monkeypatch.setenv("ROADTOFEB27_DOWNLOADS_DIR", str(tmp_path / "dl"))
    assert client.post("/api/import/scan").json()["inbox_ready"] is False


def test_real_liftosaur_json_backup_is_imported(session):
    """Vrai export JSON de Liftosaur (séance du 7 déc., 2 exercices terminés, 3 non commencés)."""
    raw = (Path(__file__).parent / "fixtures" / "liftosaur_real_2026-12-07.json").read_bytes()
    from app.services.liftosaur_json import import_liftosaur_any

    res = import_liftosaur_any(session, raw, "liftosaur-2026-12-07.json")
    assert (res.workouts_added, res.sets_added) == (1, 8)
    assert import_liftosaur_any(session, raw, "liftosaur-2026-12-07.json").already_imported


def test_diagnose_reports_what_the_server_sees(client, tmp_path, monkeypatch):
    inbox = tmp_path / "icloud"
    inbox.mkdir()
    (inbox / "liftosaur-2026-12-07.json").write_text("{}")
    (inbox / ".autre.json.icloud").write_text("")
    monkeypatch.setenv("ROADTOFEB27_INBOX_DIR", str(inbox))
    monkeypatch.setenv("ROADTOFEB27_DOWNLOADS_DIR", str(tmp_path / "dl"))
    d = client.get("/api/import/diagnose").json()
    assert d["python"] and d["folders"][0]["path"] == str(inbox)
    assert d["folders"][0]["exists"] is True and d["folders"][0]["error"] is None
    assert "liftosaur-2026-12-07.json" in d["folders"][0]["files"]
    assert d["folders"][1]["exists"] is False


def test_scan_reports_files_it_cannot_read_or_recognise(session, tmp_path, monkeypatch):
    (tmp_path / "liftosaur-a.json").write_text("pas du json")
    res = scan_folders(session, [tmp_path], dedicated=[tmp_path], force=True)
    assert res["files"] == 0 and any("liftosaur-a.json" in p for p in res["problems"])

    (tmp_path / "liftosaur-a.json").write_bytes((Path(__file__).parent / "fixtures" / "liftosaur_real_2026-12-07.json").read_bytes())
    real_read = Path.read_bytes

    def boom(self):
        if self.name == "liftosaur-a.json":
            raise OSError(60, "Operation timed out")
        return real_read(self)

    monkeypatch.setattr(Path, "read_bytes", boom)
    res = scan_folders(session, [tmp_path], dedicated=[tmp_path], force=True)
    assert any("Operation timed out" in p for p in res["problems"])


def test_icloud_deadlock_triggers_a_download_and_a_clear_message(session, tmp_path, monkeypatch):
    from app.services import auto_import

    (tmp_path / "liftosaur-a.json").write_bytes((Path(__file__).parent / "fixtures" / "liftosaur_real_2026-12-07.json").read_bytes())
    asked = []
    monkeypatch.setattr(auto_import, "_ask_icloud_to_download", lambda p: asked.append(p.name))
    real_read = Path.read_bytes

    def deadlock(self):
        if self.name == "liftosaur-a.json" and not asked:
            raise OSError(errno.EDEADLK, "Resource deadlock avoided")
        return real_read(self)

    monkeypatch.setattr(Path, "read_bytes", deadlock)
    res = scan_folders(session, [tmp_path], dedicated=[tmp_path], force=True)
    assert asked == ["liftosaur-a.json"]
    assert res["workouts_added"] == 0 and res["waiting_icloud"] == 1 and res["problems"] == []
    assert scan_folders(session, [tmp_path], dedicated=[tmp_path], force=True)["workouts_added"] == 1
