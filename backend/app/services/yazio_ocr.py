"""Read a day's totals from a Yazio « Résumé » screenshot.

The text recognition (Tesseract, on the Mac) returns the numbers on one line and their labels on
another, sometimes shuffled, and often reads « 387 g » as « 3879 ». So nothing here relies on the
order of the text: the macros are matched to their labels in reading order, then the calories are the
figure on the screen that agrees with those macros (4 kcal/g protein and carbs, 9 kcal/g fat).
"""
import os
import re
import shutil
import subprocess
import tempfile

_SPACES = re.compile(r"(?<=\d)[    ](?=\d{3}(?!\d))")  # « 2 548 » -> « 2548 »
_NUM = r"(\d+(?:[.,]\d+)?)"
_EATEN = re.compile(r"\b(?:mang[ée]es?|consomm[ée]es?)\b", re.IGNORECASE)
# « 75 / 387 g », also read « 75/3879 »; the « 562 / 933 kcal » meal lines are not macros.
_PAIR = re.compile(_NUM + r"\s*/\s*\d+(?:[.,]\d+)?(?!\d)(?!\s*kcal)", re.IGNORECASE)
_STANDALONE = re.compile(r"(?<![\d/:.,])\d{2,5}(?![\d/:]|[.,]\d)")
_MACROS = (
    ("carbs_g", re.compile(r"\bglucides?\b", re.IGNORECASE)),
    ("protein_g", re.compile(r"\bprot[ée]ines?\b", re.IGNORECASE)),
    ("fat_g", re.compile(r"\blipides?\b", re.IGNORECASE)),
)
KCAL_PER_G = {"protein_g": 4, "carbs_g": 4, "fat_g": 9}
TOLERANCE = 0.25


def _f(raw: str) -> float:
    return float(raw.replace(",", "."))


def _macros(text: str) -> dict[str, float]:
    labels = sorted((m.start(), key) for key, rx in _MACROS for m in [rx.search(text)] if m)
    pairs = [_f(m.group(1)) for m in _PAIR.finditer(text)]
    if not labels or len(labels) != len(pairs):
        return {}
    return {key: value for (_, key), value in zip(labels, pairs, strict=True)}


def _kcal(text: str, macros: dict[str, float]) -> float | None:
    if len(macros) == 3:
        expected = sum(macros[k] * KCAL_PER_G[k] for k in macros)
        figures = [float(m.group()) for m in _STANDALONE.finditer(text)]
        best = min(figures, key=lambda v: abs(v - expected), default=None)
        if expected and best is not None and abs(best - expected) <= TOLERANCE * expected:
            return best
        return None
    m = _EATEN.search(text)  # no macros to check against: trust the label
    if not m:
        return None
    before = re.search(_NUM + r"\s*$", text[: m.start()])
    after = re.match(r"\s*" + _NUM + r"(?!\s*/)", text[m.end():])
    return next((_f(c.group(1)) for c in (before, after) if c), None)


def parse_yazio_text(text: str) -> dict | None:
    """{kcal, protein_g, carbs_g, fat_g} eaten that day, or None when this is not a Yazio summary."""
    text = _SPACES.sub("", text or "")
    macros = _macros(text)
    kcal = _kcal(text, macros)
    if not kcal or kcal <= 0:
        return None
    return {"kcal": round(kcal), **{k: macros.get(k) for k in ("protein_g", "carbs_g", "fat_g")}}


class OcrUnavailable(RuntimeError):
    """Tesseract is not installed on this machine."""


def _tesseract() -> str:
    path = f"/opt/homebrew/bin:/usr/local/bin:{os.environ.get('PATH', '/usr/bin:/bin')}"
    found = shutil.which("tesseract", path=path)
    if not found:
        raise OcrUnavailable("tesseract")
    return found


def read_image(data: bytes) -> dict | None:
    """OCR an image held in memory (never written anywhere but a temp file, deleted at once)."""
    exe = _tesseract()
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, "capture.png")
        with open(path, "wb") as f:
            f.write(data)
        for psm in ("11", "6", "4"):  # the layouts read differently; take the first that makes sense
            try:
                out = subprocess.run([exe, path, "-", "--psm", psm], capture_output=True, text=True, timeout=45)
            except subprocess.TimeoutExpired:
                continue
            found = parse_yazio_text(out.stdout)
            if found and found["protein_g"] is not None:
                return found
    return None
