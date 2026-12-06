"""Self-update from GitHub: fast-forward only, never touches local edits. Fails silently."""
import logging
import os
import subprocess
from pathlib import Path

log = logging.getLogger(__name__)


def _git(root: Path, *args: str, timeout: int = 60) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["git", "-C", str(root), *args], capture_output=True, text=True, timeout=timeout,
        env={
            **os.environ,
            "GIT_TERMINAL_PROMPT": "0",
            "PATH": f"/opt/homebrew/bin:/usr/local/bin:{os.environ.get('PATH', '/usr/bin:/bin')}",
        },
    )


def pull_updates(root: Path) -> bool:
    """Return True if a newer version was pulled."""
    try:
        if _git(root, "rev-parse", "--is-inside-work-tree").returncode != 0:
            return False
        if _git(root, "status", "--porcelain", "--untracked-files=no").stdout.strip():
            log.info("Mise à jour ignorée : modifications locales présentes.")
            return False
        before = _git(root, "rev-parse", "HEAD").stdout.strip()
        if _git(root, "pull", "--ff-only", "--quiet").returncode != 0:
            return False
        return _git(root, "rev-parse", "HEAD").stdout.strip() != before
    except (OSError, subprocess.TimeoutExpired) as e:
        log.info("Mise à jour impossible : %s", e)
        return False
