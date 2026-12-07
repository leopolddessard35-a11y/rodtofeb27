"""The app draws its own line icons; no pictograph from the phone's emoji font may reach the screen."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
# Pictographs, dingbats, misc symbols and the emoji variation selector. Arrows, ✓ ✕ × · › … are plain text and stay.
EMOJI = re.compile("[\U0001F000-\U0001FAFF☀-⛿✀-➿⭐⌀-⏿️]")
TEXT_OK = set("✓✕")


def _hits(paths):
    out = []
    for p in paths:
        for n, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
            bad = [c for c in EMOJI.findall(line) if c not in TEXT_OK]
            if bad:
                out.append(f"{p.relative_to(ROOT)}:{n}: {''.join(bad)}")
    return out


def test_no_emoji_in_the_interface():
    files = [p for p in (ROOT / "frontend" / "src").rglob("*") if p.suffix in (".ts", ".tsx", ".css") and "__tests__" not in p.parts]
    assert _hits(files) == []


def test_no_emoji_sent_by_the_server():
    files = [p for p in (ROOT / "backend" / "app").rglob("*") if p.suffix in (".py", ".yaml", ".yml", ".json")]
    assert _hits(files) == []


def test_no_emoji_in_the_widget_and_program():
    files = [*(ROOT / "widgets").glob("*.js"), *(ROOT / "liftosaur").glob("*.txt")]
    assert _hits(files) == []


def test_milestones_and_presets_name_an_icon_not_an_emoji(client):
    d = client.get("/api/dashboard").json()
    assert all(re.fullmatch(r"[a-z]+", m["icon"]) for m in d["milestones"])
    presets = client.get("/api/compensation/presets").json()
    assert presets and all(re.fullmatch(r"[a-z]+", p["icon"]) for p in presets)
