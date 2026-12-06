"""What keeps the motivation up without guilt: source health, records, Sunday review, milestones."""
from datetime import date, timedelta
from statistics import mean

from sqlmodel import Session, func, select

from ..models import DailyMetric, NutritionDay, Workout
from .backup import last_backup
from .volume import week_start

# ---------- sources health ----------

# (id, label, days before "late", hint when late)
SOURCES = [
    ("garmin", "Garmin", 2, "Rien reçu depuis {n} jours. Réglages › Garmin pour reconnecter."),
    ("liftosaur", "Liftosaur", 8, "Pas de séance importée depuis {n} jours. Un export oublié ?"),
    ("yazio", "Yazio", 3, "Pas de calories reçues depuis {n} jours. Le raccourci du soir a-t-il tourné ?"),
    ("backup", "Sauvegarde", 3, "Dernière copie il y a {n} jours. Le Mac est-il resté éteint ?"),
]


def _last_dates(session: Session) -> dict[str, date | None]:
    backup = last_backup()
    return {
        "garmin": session.exec(select(func.max(DailyMetric.date))).one(),
        "liftosaur": session.exec(select(func.max(Workout.date)).where(Workout.source == "liftosaur")).one(),
        "yazio": session.exec(
            select(func.max(NutritionDay.date)).where(NutritionDay.source == "yazio_shortcut")).one(),
        "backup": date.fromisoformat(backup) if backup else None,
    }


def sources_status(session: Session, t: date) -> list[dict]:
    last = _last_dates(session)
    out = []
    for sid, label, late_after, hint in SOURCES:
        d = last[sid]
        n = (t - d).days if d else None
        state = "never" if d is None else "late" if n >= late_after else "ok"
        out.append({"id": sid, "label": label, "state": state, "last": d.isoformat() if d else None,
                    "days": n, "hint": hint.format(n=n) if state == "late" else ""})
    return out


# ---------- personal records ----------

def _set_text(best: dict) -> str:
    kg = best.get("weight_kg")
    return f"{kg:g} kg × {best['reps']}".replace(".", ",") if kg else f"{best['reps']} reps"


def _score(s: dict) -> float:
    # Bodyweight sets: more reps is the record, not a heavier body on the scale.
    return s["e1rm"] if s["best_set"].get("weight_kg") else float(s["best_set"]["reps"])


def records(lifts: list[dict]) -> list[dict]:
    """Every session that beat all earlier ones (estimated 1RM, or reps at bodyweight). The first is a baseline."""
    out = []
    for lift in lifts:
        best = None
        for s in lift["sessions"]:
            score = _score(s)
            if best is not None and score > best:
                out.append({"exercise": lift["exercise"], "label": lift["label"], "date": s["date"],
                            "text": _set_text(s["best_set"]), "e1rm": s["e1rm"]})
            best = score if best is None else max(best, score)
    return sorted(out, key=lambda r: r["date"], reverse=True)


def fresh_record(recs: list[dict], t: date, days: int = 4) -> dict | None:
    return next((r for r in recs if (t - date.fromisoformat(r["date"])).days < days), None)


# ---------- Sunday review ----------

def _trend_at(trend: dict[date, float], d: date) -> float | None:
    past = [k for k in trend if k <= d]
    return trend[max(past)] if past else None


def weekly_review(session: Session, t: date, trend: dict[date, float], lifts: list[dict] | None = None,
                  kcal_target: int | None = None) -> dict | None:
    """Shown on Sunday (the week ending) and Monday (the week just ended)."""
    if t.weekday() not in (6, 0):
        return None
    start = week_start(t) if t.weekday() == 6 else week_start(t) - timedelta(days=7)
    end = start + timedelta(days=6)
    rows = session.exec(select(Workout.source, Workout.date).where(Workout.date >= start, Workout.date <= end)).all()
    rescues = sum(1 for src, _ in rows if src == "rescue")
    sessions = len(rows) - rescues + min(1, rescues)
    held = sessions >= 2
    food = [n.kcal for n in session.exec(
        select(NutritionDay).where(NutritionDay.date >= start, NutritionDay.date <= end)).all() if n.kcal]
    avg_kcal = round(mean(food)) if food else None
    a, b = _trend_at(trend, start - timedelta(days=1)), _trend_at(trend, end)
    change = round(b - a, 2) if a is not None and b is not None else None
    week_recs = [r for r in records(lifts or []) if start.isoformat() <= r["date"] <= end.isoformat()]

    if week_recs:
        highlight = f"Record sur {week_recs[0]['label']} : {week_recs[0]['text']} 🏆"
    elif held:
        highlight = "Semaine tenue ✓ Chaque semaine tenue est une brique de plus."
    elif change is not None and change > 0:
        highlight = f"Le poids monte (+{change:g} kg) : la nutrition fait son travail.".replace(".", ",", 1)
    elif sessions:
        highlight = f"{sessions} séance cette semaine : le fil continue."
    else:
        highlight = "Semaine de pause. Le corps récupère, et l'acquis reste."

    if not held:
        next_goal = "Semaine prochaine : 2 séances, même 2 express de 10 min."
    elif avg_kcal and kcal_target and avg_kcal < kcal_target - 150:
        next_goal = f"Semaine prochaine : viser {kcal_target} kcal en moyenne, avec un en-cas de plus le soir."
    else:
        next_goal = "Semaine prochaine : même rythme, et +1 rep sur un exercice clé."
    return {"start": start.isoformat(), "end": end.isoformat(), "sessions": sessions, "held": held,
            "avg_kcal": avg_kcal, "kcal_target": kcal_target, "logged_days": len(food),
            "weight_change": change, "records": week_recs, "highlight": highlight, "next_goal": next_goal}


# ---------- milestones ----------

def _ms(mid: str, emoji: str, label: str, value: float, goal: float) -> dict:
    p = max(0.0, min(1.0, value / goal)) if goal else 0.0
    return {"id": mid, "emoji": emoji, "label": label, "done": value >= goal, "progress": round(p, 2)}


def milestones(session: Session, t: date, start: date, weeks: dict, start_kg: float | None,
               now_kg: float | None, record_count: int) -> list[dict]:
    n_sessions = len(session.exec(
        select(Workout.id).where(Workout.date >= start, Workout.date <= t, Workout.source != "rescue")).all())
    gain = (now_kg - start_kg) if start_kg is not None and now_kg is not None else 0.0
    out = [_ms(f"kg-{k}", "⚖️", f"+{k} kg gagné", round(gain, 2), k) for k in (1, 2, 3)]
    out += [_ms(f"sessions-{k}", "💪", f"{k} séances", n_sessions, k) for k in (10, 25, 50, 75)]
    out += [_ms(f"weeks-{k}", "📅", f"{k} semaines tenues", weeks.get("held_count", 0), k) for k in (4, 8, 12)]
    out += [_ms(f"days-{k}", "🔥", f"{k} jours actifs", weeks.get("active_days_total", 0), k) for k in (30, 60, 100)]
    out += [_ms(f"record-{k}", "🏆", "Premier record" if k == 1 else f"{k} records", record_count, k) for k in (1, 10)]
    return out
