"""Weight trend, paliers and the gentle calorie recommendation (spec §8.4–8.5). Pure functions."""
import math
from dataclasses import asdict, dataclass, field
from datetime import date, timedelta
from statistics import mean

TREND_WINDOW = 7
SLOPE_DAYS = 14
STALL_DAYS = 21          # judge on three weeks, not ten days
STALL_MAX = 0.1          # kg/week
FAST_MAX = 0.4           # kg/week
STALL_UPPER = 0.2        # kg/week: slope + its uncertainty must stay under this to call it stable
MAX_SLOPE_SE = 0.2       # kg/week: noisier than this = not enough hindsight
COOLDOWN_DAYS = 21
MIN_WEIGHINS = 10        # in the last 21 days
MAX_TARGET_KCAL = 3500   # never propose to go above this
TDEE_DAYS = 21
TDEE_MIN_LOGGED = 15     # >= 70 % of the days logged
KCAL_PER_KG = 7700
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
    tdee_kcal: int | None = None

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


def raw_slope(weights: dict[date, float], end: date, days: int = STALL_DAYS) -> tuple[float, float] | None:
    """Least-squares slope of the raw weigh-ins over the last `days` days, with its standard error (kg/week)."""
    pts = [(-(end - d).days, w) for d, w in weights.items() if 0 <= (end - d).days < days]
    n = len(pts)
    if n < 5:
        return None
    mx, my = mean(p[0] for p in pts), mean(p[1] for p in pts)
    sxx = sum((x - mx) ** 2 for x, _ in pts)
    if sxx == 0:
        return None
    b = sum((x - mx) * (y - my) for x, y in pts) / sxx
    resid = sum((y - (my + b * (x - mx))) ** 2 for x, y in pts)
    se = math.sqrt(resid / (n - 2) / sxx) if n > 2 else 0.0
    return b * 7, se * 7


def estimate_tdee(kcal_by_day: dict[date, float], slope_week: float, today: date) -> int | None:
    """Maintenance need = what you ate minus what the weight change stored. Only with good logging."""
    logged = [k for d, k in kcal_by_day.items() if k and 0 <= (today - d).days < TDEE_DAYS]
    if len(logged) < TDEE_MIN_LOGGED:
        return None
    return round(mean(logged) - slope_week / 7 * KCAL_PER_KG)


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
    fit = raw_slope(weights, today)
    if recent_weighins < MIN_WEIGHINS or slope is None or fit is None:
        return Recommendation(
            "insufficient_data", 0, slope,
            "Pas assez de pesées pour juger.",
        )

    logged = [k for d, k in kcal_by_day.items() if k and 0 <= (today - d).days < 7]
    avg_kcal = mean(logged) if len(logged) >= MIN_LOGGED_KCAL else None
    if avg_kcal is None:
        notes.append("Peu de jours loggés dans Yazio : basé sur le poids.")

    tdee = estimate_tdee(kcal_by_day, fit[0], today)
    if tdee is not None:
        notes.append(f"Besoin estimé d'après tes repas et ton poids : environ {tdee} kcal par jour.")

    s7 = [v for d, v in steps_by_day.items() if v and 0 <= (today - d).days < 7]
    s28 = [v for d, v in steps_by_day.items() if v and 0 <= (today - d).days < 28]
    if s7 and s28 and mean(s7) > mean(s28) + STEPS_SPIKE:
        notes.append(
            "Plus de pas que d'habitude : ça peut freiner la prise."
        )

    if last_applied_on and (today - last_applied_on).days < COOLDOWN_DAYS:
        left = COOLDOWN_DAYS - (today - last_applied_on).days
        return Recommendation(
            "hold", 0, slope,
            f"Ajustement récent : on le laisse agir encore {left} j.", notes,
        )

    if slope > FAST_MAX:
        return Recommendation(
            "decrease", -STEP, slope,
            f"Ça monte vite ({fr(slope)} kg/sem). On lisse.", notes,
        )

    palier = current_palier(trend, today)
    latest = _latest(trend, today)
    if palier and latest is not None and latest < palier.level_kg - PALIER_SLACK:
        return Recommendation(
            "consolidate", CONSOLIDATE_STEP, slope,
            f"Léger recul sous ton palier de {fr(palier.level_kg, '.1f')} kg. Normal, on y revient.",
            notes, TIPS[:2],
        )

    stall, se = fit
    if se > MAX_SLOPE_SE:
        return Recommendation(
            "hold", 0, slope,
            "Pas assez de recul : tes pesées varient trop pour juger. On regarde un peu plus tard.",
            notes, tdee_kcal=tdee,
        )
    if stall < STALL_MAX and stall + se < STALL_UPPER:
        if target_kcal and avg_kcal is not None and avg_kcal < target_kcal - 100:
            return Recommendation(
                "hold", 0, slope,
                f"Ton objectif de {target_kcal} kcal suffit : vise-le avant d'augmenter.",
                notes, TIPS, tdee,
            )
        if target_kcal and target_kcal + STEP > MAX_TARGET_KCAL:
            return Recommendation(
                "hold", 0, slope,
                f"Ton objectif de {target_kcal} kcal est déjà élevé : on ne monte pas plus, "
                "regarde plutôt le sommeil et la régularité des repas.",
                notes, tips=TIPS[:2], tdee_kcal=tdee,
            )
        return Recommendation(
            "increase", STEP, slope,
            "Poids stable depuis 3 semaines : on monte doucement.", notes, TIPS[:1], tdee,
        )

    return Recommendation(
        "hold", 0, slope,
        "Bonne zone. Rien à changer.", notes, tdee_kcal=tdee,
    )
