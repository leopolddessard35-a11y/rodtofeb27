"""SQLModel tables — see spec §7."""
import datetime as dt

from pydantic import NaiveDatetime
from sqlalchemy import UniqueConstraint
from sqlmodel import Field, SQLModel

MUSCLES = ("pecs", "dos", "epaules", "bras", "abdos")


def now() -> dt.datetime:
    return dt.datetime.now().astimezone().replace(microsecond=0)


class DailyMetric(SQLModel, table=True):
    __tablename__ = "daily_metrics"
    date: dt.date = Field(primary_key=True)
    weight_kg: float | None = None
    steps: int | None = None
    active_kcal: int | None = None
    sleep_seconds: int | None = None
    sleep_score: int | None = None
    body_battery_high: int | None = None
    body_battery_low: int | None = None
    synced_at: dt.datetime = Field(default_factory=now)


class WeighIn(SQLModel, table=True):
    """One weigh-in with its local wall-clock time (manual entry). The day's weight is the first one."""
    __tablename__ = "weighins"
    id: int | None = Field(default=None, primary_key=True)
    at: NaiveDatetime = Field(index=True)  # local wall clock, as shown to the user
    weight_kg: float
    source: str = "manual"


class NutritionDay(SQLModel, table=True):
    __tablename__ = "nutrition_days"
    date: dt.date = Field(primary_key=True)
    kcal: int | None = None
    protein_g: float | None = None
    carbs_g: float | None = None
    fat_g: float | None = None
    source: str = "manual"  # capture | manual (anciennes lignes : yazio_shortcut)
    imported_at: dt.datetime = Field(default_factory=now)


class Exercise(SQLModel, table=True):
    __tablename__ = "exercises"
    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(unique=True, index=True)
    is_lower_body: bool = False


class ExerciseMuscle(SQLModel, table=True):
    __tablename__ = "exercise_muscles"
    exercise_id: int = Field(foreign_key="exercises.id", primary_key=True)
    muscle: str = Field(primary_key=True)
    factor: float


class Workout(SQLModel, table=True):
    __tablename__ = "workouts"
    id: int | None = Field(default=None, primary_key=True)
    date: dt.date = Field(index=True)
    started_at: dt.datetime | None = None
    source: str  # liftosaur | compensation | manual
    dedup_key: str = Field(unique=True)
    label: str | None = None
    notes: str | None = None


class WorkoutSet(SQLModel, table=True):
    __tablename__ = "sets"
    __table_args__ = (UniqueConstraint("workout_id", "exercise_id", "set_index"),)
    id: int | None = Field(default=None, primary_key=True)
    workout_id: int = Field(foreign_key="workouts.id", index=True, ondelete="CASCADE")
    exercise_id: int = Field(foreign_key="exercises.id")
    set_index: int
    weight_kg: float | None = None
    reps: int | None = None
    rpe: float | None = None
    duration_s: int | None = None
    is_warmup: bool = False
    effort: str | None = None  # hard | easy (compensation)


class CalorieTarget(SQLModel, table=True):
    __tablename__ = "calorie_targets"
    id: int | None = Field(default=None, primary_key=True)
    effective_from: dt.date
    kcal: int
    protein_g: int | None = None
    reason: str | None = None


class Recommendation(SQLModel, table=True):
    __tablename__ = "recommendations"
    id: int | None = Field(default=None, primary_key=True)
    created_on: dt.date
    kind: str
    delta_kcal: int = 0
    trend_kg_per_week: float | None = None
    message: str = ""
    status: str = "pending"  # pending | applied | dismissed
    decided_on: dt.date | None = None


class ImportLog(SQLModel, table=True):
    __tablename__ = "import_log"
    id: int | None = Field(default=None, primary_key=True)
    source: str
    filename: str | None = None
    file_hash: str = Field(unique=True)
    rows_added: int = 0
    rows_skipped: int = 0
    imported_at: dt.datetime = Field(default_factory=now)


class Setting(SQLModel, table=True):
    __tablename__ = "settings"
    key: str = Field(primary_key=True)
    value: str
