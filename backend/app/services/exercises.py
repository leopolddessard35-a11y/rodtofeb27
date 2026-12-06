"""Exercise rows shared by importers and compensation logging."""
from sqlmodel import Session, select

from ..models import Exercise, ExerciseMuscle
from .muscles import overrides


def get_or_create_exercise(
    session: Session, name: str, muscles: dict[str, float], lower_body: bool = False
) -> Exercise:
    ex = session.exec(select(Exercise).where(Exercise.name == name)).first()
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
    return n.removesuffix(", dumbbell")
