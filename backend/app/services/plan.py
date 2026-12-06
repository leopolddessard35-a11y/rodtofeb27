"""What today asks for: the next program day, or the light evening (Wed/Thu by default)."""
from datetime import date

from sqlmodel import Session, select

from ..db import kv_get
from ..models import Workout
from .volume import week_start

# Days of liftosaur/programme-roadtofeb27.txt, in rotation order.
PROGRAM_CYCLE = ["Haut A · Poussée", "Haut B · Tirage", "Haut C · Volume"]
DEFAULT_REST_EVENINGS = [2, 3]  # Monday = 0: mercredi et jeudi soir
DAYS_FR = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]


def next_program_day(session: Session) -> str:
    labels = session.exec(
        select(Workout.label).where(Workout.source == "liftosaur", Workout.label.in_(PROGRAM_CYCLE))
        .order_by(Workout.date.desc(), Workout.id.desc())
    ).first()
    if not labels:
        return PROGRAM_CYCLE[0]
    return PROGRAM_CYCLE[(PROGRAM_CYCLE.index(labels) + 1) % len(PROGRAM_CYCLE)]


def today_plan(session: Session, day: date) -> dict:
    rest = kv_get(session, "rest_evenings", DEFAULT_REST_EVENINGS)
    done_today = session.exec(select(Workout).where(Workout.date == day)).first() is not None
    week_sessions = len(session.exec(select(Workout.id).where(Workout.date >= week_start(day),
                                                              Workout.date <= day)).all())
    nxt = next_program_day(session)
    if done_today:
        return {"kind": "done", "title": "Séance faite ✓", "text": "Récupère bien, mange bien.",
                "next_day": nxt, "preset_id": None}
    if day.weekday() in rest:
        return {"kind": "renfo", "title": f"Soirée légère ({DAYS_FR[day.weekday()]})",
                "text": "Pas de grosse séance ce soir. 20 min de renfo au poids du corps si l'envie est là.",
                "next_day": nxt, "preset_id": "renfo20"}
    return {"kind": "seance", "title": f"Prochaine séance : {nxt}",
            "text": "Semaine déjà tenue : celle-ci est du bonus." if week_sessions >= 2
            else "Dans Liftosaur, lance la séance du jour.",
            "next_day": nxt, "preset_id": None}
