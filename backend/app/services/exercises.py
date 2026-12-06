"""Exercise rows shared by importers and compensation logging."""
from sqlmodel import Session, select

from ..models import Exercise, ExerciseMuscle
from .muscles import overrides

# Liftosaur omits an exercise's default equipment in CSV names ("Lateral Raise") but the JSON backup
# only has id + equipment ("Lateral Raise, Dumbbell"). Treat these suffixes as the same exercise.
NEUTRAL_SUFFIXES = (", Dumbbell", ", Bodyweight")


def _variants(name: str) -> list[str]:
    base = name
    for suf in NEUTRAL_SUFFIXES:
        if name.endswith(suf):
            base = name[: -len(suf)]
    return [name, base] + [base + suf for suf in NEUTRAL_SUFFIXES if base + suf != name]


def find_exercise(session: Session, name: str) -> Exercise | None:
    for candidate in _variants(name.strip()):
        ex = session.exec(select(Exercise).where(Exercise.name == candidate)).first()
        if ex:
            return ex
    return None


def get_or_create_exercise(
    session: Session, name: str, muscles: dict[str, float], lower_body: bool = False
) -> Exercise:
    ex = find_exercise(session, name)
    if ex:
        return ex
    ex = Exercise(name=name, is_lower_body=lower_body)
    session.add(ex)
    session.flush()
    for muscle, factor in (overrides().get(name) or muscles).items():
        session.add(ExerciseMuscle(exercise_id=ex.id, muscle=muscle, factor=factor))
    return ex


def normalize_lift_name(name: str) -> str:
    n = name.strip().lower()
    for suf in NEUTRAL_SUFFIXES:
        n = n.removesuffix(suf.lower())
    return n
