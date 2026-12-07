"""Chaque séance du programme Liftosaur doit tenir en moins d'une heure, échauffement compris."""
import re
from pathlib import Path

PROGRAM = Path(__file__).resolve().parents[2] / "liftosaur" / "programme-roadtofeb27.txt"
SET_SECONDS = 40  # temps sous tension + installation d'une série
TRANSITION_SECONDS = 90  # changement d'exercice / de charge
WARMUP_MINUTES = 6


def _days() -> dict[str, list[str]]:
    days: dict[str, list[str]] = {}
    current = None
    for line in PROGRAM.read_text().splitlines():
        if line.startswith("## "):
            current = line[3:].strip()
            days[current] = []
        elif current and line.strip() and not line.startswith("//"):
            days[current].append(line)
    return days


def _estimate_minutes(lines: list[str], warmup: bool = True) -> float:
    total = WARMUP_MINUTES * 60 if warmup else 0
    for line in lines:
        parts = [p.strip() for p in line.split("/")]
        sets = int(re.match(r"(\d+)x", parts[1]).group(1))
        hold = re.search(r"x1 (\d+)s\|(\d+)s", parts[1])  # gainage : "3x1 45s|60s"
        if hold:
            work, rest = int(hold.group(1)), int(hold.group(2))
        else:
            work = SET_SECONDS
            rest = next((int(p[:-1]) for p in parts[2:] if re.fullmatch(r"\d+s", p)), 90)
        total += sets * work + (sets - 1) * rest + TRANSITION_SECONDS
    return total / 60


def test_every_day_fits_in_an_hour_with_margin():
    days = _days()
    assert len(days) == 4
    for name, lines in days.items():
        light = "PDC" in name
        minutes = _estimate_minutes(lines, warmup=not light)
        limit = 25 if light else 50
        assert minutes <= limit, f"{name}: ~{minutes:.0f} min (max {limit})"
