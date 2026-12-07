"""Read a day's totals from the text an OCR found on a Yazio « Résumé » screenshot.

The iPhone Shortcut does the OCR (Apple's own text recognition) and posts the raw text; this module
makes sense of it. The text order is not guaranteed, so nothing here depends on it: figures are matched
to their labels, then the calories are cross-checked against the macros.
"""
import re

_SPACES = re.compile(r"(?<=\d)[    ](?=\d{3}(?!\d))")  # « 2 548 » -> « 2548 »
_NUM = r"(\d+(?:[.,]\d+)?)"
_EATEN = re.compile(r"\b(?:mang[ée]es?|consomm[ée]es?)\b", re.IGNORECASE)
_PAIR = re.compile(_NUM + r"\s*/\s*\d+(?:[.,]\d+)?\s*g\b", re.IGNORECASE)
_MACROS = (  # in the order Yazio shows them
    ("carbs_g", re.compile(r"\bglucides?\b", re.IGNORECASE)),
    ("protein_g", re.compile(r"\bprot[ée]ines?\b", re.IGNORECASE)),
    ("fat_g", re.compile(r"\blipides?\b", re.IGNORECASE)),
)
KCAL_PER_G = {"protein_g": 4, "carbs_g": 4, "fat_g": 9}


def _f(raw: str) -> float:
    return float(raw.replace(",", "."))


def _macros(text: str) -> dict[str, float]:
    """Figures eaten per macro: labels and « 75 / 387 g » pairs are matched in reading order."""
    labels = sorted((m.start(), key) for key, rx in _MACROS for m in [rx.search(text)] if m)
    pairs = [_f(m.group(1)) for m in _PAIR.finditer(text)]
    if not labels or len(labels) != len(pairs):
        return {}
    return {key: value for (_, key), value in zip(labels, pairs)}


def _kcal(text: str, macros: dict[str, float]) -> float | None:
    m = _EATEN.search(text)
    if not m:
        return None
    before = re.search(_NUM + r"\s*$", text[: m.start()])
    after = re.match(r"\s*" + _NUM + r"(?!\s*/)", text[m.end():])
    candidates = [_f(c.group(1)) for c in (before, after) if c]
    if len(macros) == 3:
        expected = sum(macros[k] * KCAL_PER_G[k] for k in macros)
        for value in candidates:  # the macros give the calories to within a few percent
            if expected and abs(value - expected) <= 0.3 * expected:
                return value
        if expected:
            return None
    return candidates[0] if candidates else None


def parse_yazio_text(text: str) -> dict | None:
    """{kcal, protein_g, carbs_g, fat_g} eaten that day, or None when this is not a Yazio summary."""
    text = _SPACES.sub("", text or "")
    macros = _macros(text)
    kcal = _kcal(text, macros)
    if not kcal or kcal <= 0:
        return None
    return {"kcal": round(kcal), **{k: macros.get(k) for k in ("protein_g", "carbs_g", "fat_g")}}
