import subprocess
from pathlib import Path

from app.services.updater import pull_updates


def git(cwd, *args):
    subprocess.run(["git", "-C", str(cwd), *args], check=True, capture_output=True,
                   env={"GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@t", "GIT_COMMITTER_NAME": "t",
                        "GIT_COMMITTER_EMAIL": "t@t", "PATH": "/usr/bin:/bin"})


def make(tmp_path: Path):
    origin = tmp_path / "origin.git"
    subprocess.run(["git", "init", "-q", "--bare", "-b", "main", str(origin)], check=True)
    dev = tmp_path / "dev"
    subprocess.run(["git", "clone", "-q", str(origin), str(dev)], check=True, capture_output=True)
    (dev / "a.txt").write_text("1")
    git(dev, "add", "."); git(dev, "commit", "-qm", "1"); git(dev, "push", "-q", "origin", "HEAD:main")
    mac = tmp_path / "mac"
    subprocess.run(["git", "clone", "-q", str(origin), str(mac)], check=True, capture_output=True)
    return dev, mac


def test_no_update(tmp_path):
    _, mac = make(tmp_path)
    assert pull_updates(mac) is False


def test_pulls_new_version(tmp_path):
    dev, mac = make(tmp_path)
    (dev / "a.txt").write_text("2")
    git(dev, "commit", "-qam", "2"); git(dev, "push", "-q", "origin", "HEAD:main")
    assert pull_updates(mac) is True
    assert (mac / "a.txt").read_text() == "2"


def test_local_changes_never_overwritten(tmp_path):
    dev, mac = make(tmp_path)
    (dev / "a.txt").write_text("2")
    git(dev, "commit", "-qam", "2"); git(dev, "push", "-q", "origin", "HEAD:main")
    (mac / "a.txt").write_text("mine")
    assert pull_updates(mac) is False
    assert (mac / "a.txt").read_text() == "mine"


def test_not_a_repo(tmp_path):
    assert pull_updates(tmp_path) is False


def test_git_keeps_user_environment(monkeypatch, tmp_path):
    from app.services import updater

    seen = {}

    def fake_run(cmd, **kw):
        seen.update(kw["env"])
        raise OSError("stop")

    monkeypatch.setenv("HOME", "/Users/leo")
    monkeypatch.setattr(updater.subprocess, "run", fake_run)
    assert pull_updates(tmp_path) is False
    assert seen["HOME"] == "/Users/leo" and seen["GIT_TERMINAL_PROMPT"] == "0"
