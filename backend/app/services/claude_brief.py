"""A ready-to-paste message for the user's dedicated Claude project: one session plus its context.

Only facts from the app (sets, previous same-day session, next target, weight, food, fatigue,
recovery, pending program changes). The analysis rules live in the project's instructions.
"""
from datetime import date, timedelta

from sqlmodel import Session, select

from ..config import now_local, today
from ..models import DailyMetric, Exercise, NutritionDay, Workout, WorkoutSet
from .calorie_engine import slope_kg_per_week, trend_series
from .exercises import normalize_lift_name
from .fatigue import fatigue_overview
from .program import line_range, personalized_program, program_status
from .progression import display_name, next_target
from .recommendation_service import load_series
from .user_settings import read_settings
from .volume import set_weight, weekly_volume

DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]
MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre",
          "novembre", "décembre"]
SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]
MUSCLES = {"pecs": "Pecs", "dos": "Dos", "epaules": "Épaules", "bras": "Bras", "abdos": "Abdos"}
STATUS = {"ready": "prêt", "recovering": "récupère", "tired": "sollicité"}


def _kg(v: float) -> str:
    return f"{v:g}".replace(".", ",") + " kg"


def _n(v: float, digits: int = 1) -> str:
    return f"{v:.{digits}f}".replace(".", ",")


def _sets_text(sets: list[WorkoutSet]) -> str:
    def reps(s: WorkoutSet) -> str:
        r = f"{s.duration_s} s" if s.duration_s and not s.reps else str(s.reps)
        return r + (f" (RPE {s.rpe:g})" if s.rpe else "")

    rpes = {s.rpe for s in sets}
    tail = ""
    if len(rpes) == 1 and None not in rpes and len(sets) > 1:  # same RPE everywhere: said once
        tail = f", RPE {sets[0].rpe:g}"
        sets = [s.model_copy(update={"rpe": None}) for s in sets]
    loads = {s.weight_kg for s in sets}
    if loads == {None}:
        return ", ".join(reps(s) for s in sets) + " reps au poids du corps" + tail
    if len(loads) == 1:
        return f"à {_kg(sets[0].weight_kg)} : " + ", ".join(reps(s) for s in sets) + " reps" + tail
    return ", ".join(f"{_kg(s.weight_kg) if s.weight_kg else 'PDC'} × {reps(s)}" for s in sets) + tail


def _by_exercise(session: Session, workout_id: int) -> list[tuple[Exercise, list[WorkoutSet]]]:
    rows = session.exec(
        select(WorkoutSet, Exercise).join(Exercise, Exercise.id == WorkoutSet.exercise_id)
        .where(WorkoutSet.workout_id == workout_id).order_by(WorkoutSet.id)
    ).all()
    out: dict[int, tuple[Exercise, list[WorkoutSet]]] = {}
    for s, ex in rows:
        out.setdefault(ex.id, (ex, []))[1].append(s)
    return list(out.values())


def _previous(session: Session, w: Workout, ex: Exercise) -> tuple[Workout, list[WorkoutSet]] | None:
    key = normalize_lift_name(ex.name)
    older = session.exec(
        select(Workout).where(Workout.label == w.label, Workout.id != w.id, Workout.date <= w.date)
        .order_by(Workout.date.desc(), Workout.id.desc())
    ).all()
    for o in older:
        if o.date == w.date and o.id > w.id:
            continue
        for e, sets in _by_exercise(session, o.id):
            work = [s for s in sets if set_weight(s)]
            if normalize_lift_name(e.name) == key and work:
                return o, work
    return None


def session_brief(session: Session, workout_id: int) -> str | None:
    w = session.get(Workout, workout_id)
    if w is None:
        return None
    settings = read_settings(session)
    d = w.date
    title = f"# Séance du {DAYS[d.weekday()]} {d.day} {MONTHS[d.month - 1]} {d.year}"
    out = [title + (f" · {w.label}" if w.label else "")]
    if w.started_at:
        out.append(f"Début : {w.started_at.astimezone(now_local().tzinfo).strftime('%H:%M')}")
    out += ["", "## Ce que j'ai fait"]
    for ex, sets in _by_exercise(session, w.id):
        warm = [s for s in sets if s.is_warmup and (s.reps or s.duration_s)]
        work = [s for s in sets if set_weight(s)]
        if not work:
            continue
        out.append(f"- **{display_name(ex.name)}** ({ex.name}) : {_sets_text(work)}")
        if warm:
            out.append("  - échauffement : " + ", ".join(
                f"{_kg(s.weight_kg) if s.weight_kg else 'PDC'} × {s.reps}" for s in warm))
        prev = _previous(session, w, ex)
        if prev and w.label:
            o, psets = prev
            out.append(f"  - Dernier {w.label} ({o.date.day} {SHORT[o.date.month - 1]}) : {_sets_text(psets)}")
        rng = line_range(w.label, ex.name)
        t = next_target([(s.weight_kg, s.reps) for s in work if s.reps], ex.name, settings["dumbbells"], rng)
        if t:
            lo_hi = f" (fourchette {rng[0]}–{rng[1]})" if rng else ""
            out.append(f"  - Prochaine cible : {t['text']}{lo_hi}")
    out += ["", "## Contexte"] + _context(session, settings)
    out += ["", "## Fatigue (estimée par l'app)"] + _fatigue(session)
    changes = program_status(session, personalized_program(session, settings["dumbbells"]))["changes"]
    if changes:
        out += ["", "## Programme Liftosaur : nouvelles cibles pas encore recopiées"]
        out += [f"- {c['day']} · {c['label']} : {c['before']} → {c['after']}" for c in changes]
    out += ["", "Analyse cette séance selon les consignes du projet."]
    return "\n".join(out) + "\n"


def _context(session: Session, settings: dict) -> list[str]:
    t = today()
    lines = []
    weights, _kcal, _steps = load_series(session, 40)
    trend = trend_series(weights)
    if trend:
        last = max(trend)
        slope = slope_kg_per_week(trend, t)
        lines.append(f"- Poids (tendance 7 j) : {_n(trend[last])} kg"
                     + (f", {'+' if slope >= 0 else ''}{_n(slope, 2)} kg/semaine sur 3 semaines" if slope is not None else ""))
    food = session.exec(select(NutritionDay).where(NutritionDay.date > t - timedelta(days=7))).all()
    kcal = [f.kcal for f in food if f.kcal]
    prot = [f.protein_g for f in food if f.protein_g]
    target = settings.get("kcal_target")
    if kcal or target:
        part = f"- Calories : cible {target} kcal" if target else "- Calories"
        if kcal:
            part += f", moyenne 7 j {round(sum(kcal) / len(kcal))} kcal ({len(kcal)} jours saisis)"
        if prot:
            part += f", protéines {round(sum(prot) / len(prot))} g/j"
            if settings.get("protein_target_g"):
                part += f" (cible {settings['protein_target_g']} g)"
        lines.append(part)
    week = t - timedelta(days=t.weekday())
    n = len({x.date for x in session.exec(
        select(Workout).where(Workout.date >= week, Workout.date <= t, Workout.source != "rescue")).all()})
    vol = weekly_volume(session, t)
    lines.append(f"- Cette semaine : {n} séance{'s' if n > 1 else ''} ; séries par muscle : "
                 + ", ".join(f"{MUSCLES[k]} {_n(v, 1).removesuffix(',0')}" for k, v in vol.items() if k in MUSCLES))
    m = session.exec(select(DailyMetric).where(DailyMetric.date <= t).order_by(DailyMetric.date.desc())).first()
    if m and (m.sleep_seconds or m.body_battery_high):
        rec = []
        if m.sleep_seconds:
            rec.append(f"sommeil {m.sleep_seconds // 3600} h {m.sleep_seconds % 3600 // 60:02d}"
                       + (f" (score {m.sleep_score})" if m.sleep_score else ""))
        if m.body_battery_high:
            rec.append(f"Body Battery max {m.body_battery_high}")
        lines.append(f"- Récupération ({_short(m.date)}) : " + ", ".join(rec))
    return lines


def _short(d: date) -> str:
    return f"{d.day} {SHORT[d.month - 1]}"


def _fatigue(session: Session) -> list[str]:
    f = fatigue_overview(session, now_local().replace(tzinfo=None))
    return [f"- {m['label']} : {m['fatigue']} % ({STATUS.get(m['status'], m['status'])})" for m in f["muscles"]]
