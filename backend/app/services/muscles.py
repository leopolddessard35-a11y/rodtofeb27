"""Liftosaur muscle names → the app's 5 groups."""
from functools import lru_cache
from pathlib import Path

import yaml

GROUP_OF = {
    "Pectoralis Major Clavicular Head": "pecs",
    "Pectoralis Major Sternal Head": "pecs",
    "Serratus Anterior": "pecs",
    "Latissimus Dorsi": "dos",
    "Trapezius Upper Fibers": "dos",
    "Trapezius Middle Fibers": "dos",
    "Trapezius Lower Fibers": "dos",
    "Teres Major": "dos",
    "Teres Minor": "dos",
    "Infraspinatus": "dos",
    "Levator Scapulae": "dos",
    "Deltoid Anterior": "epaules",
    "Deltoid Lateral": "epaules",
    "Deltoid Posterior": "epaules",
    "Biceps Brachii": "bras",
    "Triceps Brachii": "bras",
    "Brachialis": "bras",
    "Brachioradialis": "bras",
    "Wrist Extensors": "bras",
    "Wrist Flexors": "bras",
    "Rectus Abdominis": "abdos",
    "Obliques": "abdos",
}
LOWER_BODY = {
    "Adductor Brevis", "Adductor Longus", "Adductor Magnus", "Gastrocnemius",
    "Gluteus Maximus", "Gluteus Medius", "Hamstrings", "Iliopsoas", "Pectineous",
    "Quadriceps", "Sartorius", "Soleus", "Tensor Fasciae Latae", "Tibialis Anterior",
}
TARGET, SYNERGIST = 1.0, 0.5


def map_muscles(target: list[str], synergist: list[str]) -> dict[str, float]:
    out: dict[str, float] = {}
    for names, factor in ((target, TARGET), (synergist, SYNERGIST)):
        for name in names:
            group = GROUP_OF.get(name.strip())
            if group:
                out[group] = max(out.get(group, 0.0), factor)
    return out


def is_lower_body(target: list[str]) -> bool:
    return any(n.strip() in LOWER_BODY for n in target)


@lru_cache
def overrides() -> dict[str, dict[str, float]]:
    path = Path(__file__).resolve().parents[1] / "data" / "exercise_overrides.yaml"
    return yaml.safe_load(path.read_text()) or {}


# --- Name-based guess, for the JSON backup which carries no muscle data. ---
# Ordered: the first matching rule wins. Our own keyword rules (not Liftosaur's tables).
_RULES: list[tuple[tuple[str, ...], dict[str, float]]] = [
    (("crunch", "plank", "sit up", "knee raise", "leg raise", "ab wheel", "v up", "twist", "side bend",
      "hollow", "dead bug", "pallof"), {"abdos": 1.0}),
    (("reverse fly", "face pull", "rear delt"), {"epaules": 1.0, "dos": 0.5}),
    (("lateral raise", "front raise", "upright row"), {"epaules": 1.0}),
    (("shoulder press", "overhead press", "arnold", "pike push", "handstand", "military", "push press"),
     {"epaules": 1.0, "bras": 0.5}),
    (("pull up", "chin up", "pulldown", "pull down", "muscle up"), {"dos": 1.0, "bras": 0.5}),
    (("row", "pullover", "shrug"), {"dos": 1.0, "epaules": 0.5, "bras": 0.5}),
    (("curl",), {"bras": 1.0}),
    (("triceps", "tricep", "skullcrusher", "kickback", "pushdown", "diamond"), {"bras": 1.0, "pecs": 0.5}),
    (("bench", "push up", "dip", "chest", "fly", "crossover", "pec deck"),
     {"pecs": 1.0, "epaules": 0.5, "bras": 0.5}),
]
_LEGS = ("squat", "lunge", "deadlift", "leg press", "leg curl", "leg extension", "calf", "glute", "hip ",
         "hip thrust", "step up", "nordic", "good morning", "split squat", "abductor", "adductor", "clam")


def guess_muscles(name: str) -> tuple[dict[str, float], bool]:
    """(muscles, is_lower_body) from an exercise name."""
    n = name.lower()
    abs_words, abs_muscles = _RULES[0]
    if any(w in n for w in abs_words):  # "Hanging Leg Raise" is abs, not legs
        return dict(abs_muscles), False
    if any(w in n for w in _LEGS):  # "Leg Curl" is legs, not arms
        return {}, True
    for words, muscles in _RULES[1:]:
        if any(w in n for w in words):
            return dict(muscles), False
    return {}, False
