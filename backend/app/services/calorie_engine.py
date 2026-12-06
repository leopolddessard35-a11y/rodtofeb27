"""Weight trend, paliers and the gentle calorie recommendation (spec §8.4–8.5). Pure functions."""
import math
from dataclasses import asdict, dataclass, field
from datetime import date, timedelta
from statistics import mean

TREND_WINDOW = 7
SLOPE_DAYS = 14
STALL_DAYS = 10
STALL_MAX = 0.1          # kg/week
FAST_MAX = 0.4           # kg/week
COOLDOWN_DAYS = 10
MIN_WEIGHINS = 5         # in the last 10 days
MIN_LOGGED_KCAL = 4      # in the last 7 days
PALIER_STEP = 0.5
PALIER_DAYS = 14
PALIER_SLACK = 0.5
STEP = 150
CONSOLIDATE_STEP = 100
STEPS_SPIKE = 3000

TIPS = [
    "Un verre de lait entier ou un smoothie banane-beurre de cacahuète : +300 kcal sans effort.",
    "Une poignée d'oléagineux en collation : +200 kcal.",
    "Un filet d'huile d'olive sur tes plats : +120 kcal par cuillère.",
]


@dataclass
class Palier:
    level_kg: float
    since: date
    days_held: int


@dataclass
class Recommendation:
    kind: str
    delta_kcal: int = 0
    trend_kg_per_week: float | None = None
    message: str = ""
    notes: list[str] = field(default_factory=list)
    tips: list[str] = field(default_factory=list)

    def as_dict(self) -> dict:
        return asdict(self)


def fr(n: float, fmt: str = "+.2f") -> str:
    """French decimal formatting for user-facing messages."""
    return format(n, fmt).replace(".", ",").replace("-", "−")


def trend_series(weights: dict[date, float]) -> dict[date, float]:
    """Trailing 7-day mean of the available weigh-ins, for every day that has one in its window."""
    if not weights:
        return {}
    out: dict[date, float] = {}
    d, last = min(weights), max(weights)
    while d <= last:
        window = [w for i in range(TREND_WINDOW) if (w := weights.get(d - timedelta(days=i))) is not None]
        if window:
            out[d] = round(mean(window), 2)
        d += timedelta(days=1)
    return out


def slope_kg_per_week(trend: dict[date, float], end: date, days: int = SLOPE_DAYS) -> float | None:
    pts = [(-(end - d).days, v) for d, v in trend.items() if 0 <= (end - d).days < days]
    if len(pts) < 5:
        return None
    mx, my = mean(p[0] for p in pts), mean(p[1] for p in pts)
    den = sum((x - mx) ** 2 for x, _ in pts)
    if den == 0:
        return None
    return round(sum((x - mx) * (y - my) for x, y in pts) / den * 7, 3)


def current_palier(trend: dict[date, float], today: date) -> Palier | None:
    """Highest 0.5-kg level the trend stayed at or above for 14 consecutive days."""
    best: Palier | None = None
    for end in sorted(trend):
        if end > today:
            break
        window = [trend.get(end - timedelta(days=i)) for i in range(PALIER_DAYS)]
        if any(v is None for v in window):
            continue
        level = math.floor(min(window) / PALIER_STEP) * PALIER_STEP
        if best is None or level > best.level_kg:
            since = end - timedelta(days=PALIER_DAYS - 1)
            best = Palier(level_kg=level, since=since, days_held=0)
    if best:
        best.days_held = (today - best.since).days + 1
    return best


def _latest(trend: dict[date, float], today: date) -> float | None:
    keys = [d for d in trend if d <= today]
    return trend[max(keys)] if keys else None


def evaluate(
    today: date,
    weights: dict[date, float],
    kcal_by_day: dict[date, float],
    steps_by_day: dict[date, int],
    target_kcal: int | None,
    last_applied_on: date | None,
) -> Recommendation:
    trend = trend_series(weights)
    slope = slope_kg_per_week(trend, today)
    notes: list[str] = []

    recent_weighins = sum(1 for d in weights if 0 <= (today - d).days < STALL_DAYS)
    if recent_weighins < MIN_WEIGHINS or slope is None:
        return Recommendation(
            "insufficient_data", 0, slope,
            "Pas assez de pesées récentes pour juger la tendance. Une pesée le matin, "
            "quand tu y penses, suffit — on ajuste dès qu'on y voit clair.",
        )

    logged = [k for d, k in kcal_by_day.items() if k and 0 <= (today - d).days < 7]
    avg_kcal = mean(logged) if len(logged) >= MIN_LOGGED_KCAL else None
    if avg_kcal is None:
        notes.append("Moins de 4 jours loggés dans Yazio cette semaine : décision basée sur le poids seul.")

    s7 = [v for d, v in steps_by_day.items() if v and 0 <= (today - d).days < 7]
    s28 = [v for d, v in steps_by_day.items() if v and 0 <= (today - d).days < 28]
    if s7 and s28 and mean(s7) > mean(s28) + STEPS_SPIKE:
        notes.append(
            f"Tu marches plus que d'habitude (~{round(mean(s7)):,} pas/jour) : "
            "ça brûle des calories et peut expliquer un poids qui stagne.".replace(",", " ")
        )

    if last_applied_on and (today - last_applied_on).days < COOLDOWN_DAYS:
        left = COOLDOWN_DAYS - (today - last_applied_on).days
        return Recommendation(
            "hold", 0, slope,
            f"Dernier ajustement il y a {(today - last_applied_on).days} jours : on lui laisse "
            f"le temps d'agir (encore {left} j). Rien à changer.", notes,
        )

    if slope > FAST_MAX:
        return Recommendation(
            "decrease", -STEP, slope,
            f"Ça monte un peu vite ({fr(slope)} kg/sem). On lisse avec −{STEP} kcal pour que "
            "ce soit surtout du muscle.", notes,
        )

    palier = current_palier(trend, today)
    latest = _latest(trend, today)
    if palier and latest is not None and latest < palier.level_kg - PALIER_SLACK:
        return Recommendation(
            "consolidate", CONSOLIDATE_STEP, slope,
            f"Petit retour sous ton palier de {fr(palier.level_kg, '.1f')} kg — c'est normal après une "
            f"période moins cadrée. +{CONSOLIDATE_STEP} kcal quelques jours pour y revenir.",
            notes, TIPS[:2],
        )

    stall = slope_kg_per_week(trend, today, STALL_DAYS)
    if stall is not None and stall < STALL_MAX:
        if target_kcal and avg_kcal is not None and avg_kcal < target_kcal - 100:
            return Recommendation(
                "hold", 0, slope,
                f"Le poids est stable, mais tu es en moyenne à {round(avg_kcal)} kcal pour un "
                f"objectif de {target_kcal}. L'objectif actuel suffit — voici 3 façons faciles de l'atteindre.",
                notes, TIPS,
            )
        return Recommendation(
            "increase", STEP, slope,
            f"Poids stable depuis 10 jours alors que tu manges ce qu'il faut : ton corps s'est "
            f"adapté. On monte doucement de +{STEP} kcal dans Yazio.", notes, TIPS[:1],
        )

    return Recommendation(
        "hold", 0, slope,
        f"Tu es dans la bonne zone ({fr(slope)} kg/sem). Continue comme ça, rien à changer.", notes,
    )
