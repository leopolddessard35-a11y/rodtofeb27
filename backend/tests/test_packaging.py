"""Guards against files that exist locally but would be missing from a fresh clone."""
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def tracked() -> set[str]:
    out = subprocess.run(["git", "-C", str(ROOT), "ls-files"], capture_output=True, text=True, check=True)
    return set(out.stdout.split())


def test_app_data_files_are_tracked():
    files = tracked()
    for f in (ROOT / "backend/app/data").iterdir():
        assert f"backend/app/data/{f.name}" in files, f"{f.name} n'est pas suivi par git"


def test_built_frontend_is_tracked():
    assert "frontend/dist/index.html" in tracked()
