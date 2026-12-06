"""SQLModel tables — see spec §7."""
import datetime as dt
from typing import Optional

from sqlalchemy import UniqueConstraint
from sqlmodel import Field, SQLModel

MUSCLES = ("pecs", "dos", "epaules", "bras", "abdos")


def now() -> dt.datetime:
    return dt.datetime.now().astimezone().replace(microsecond=0)


class DailyMetric(SQLModel, table=True):
    __tablename__ = "daily_metrics"
    date: dt.date = Field(primary_key=True)
    weight_kg: Optional[float] = None
    steps: Optional[int] = None
    active_kcal: Optional[int] = None
    sleep_seconds: Optional[int] = None
    sleep_score: Optional[int] = None
    body_battery_high: Optional[int] = None
    body_battery_low: Optional[int] = None
    synced_at: dt.datetime = Field(default_factory=now)


class NutritionDay(SQLModel, table=True):
    __tablename__ = "nutrition_days"
    date: dt.date = Field(primary_key=True)
    kcal: Optional[int] = None
    protein_g: Optional[float] = None
    carbs_g: Optional[float] = None
    fat_g: Optional[float] = None
    source: str = "manual"  # yazio_shortcut | manual
    imported_at: dt.datetime = Field(default_factory=now)


class Exercise(SQLModel, table=True):
    __tablename__ = "exercises"
    id: Optional[int] = Field(default=None, primary_key=True)
    name: str = Field(unique=True, index=True)
    is_lower_body: bool = False


class ExerciseMuscle(SQLModel, table=True):
    __tablename__ = "exercise_muscles"
    exercise_id: int = Field(foreign_key="exercises.id", primary_key=True)
    muscle: str = Field(primary_key=True)
    factor: float


class Workout(SQLModel, table=True):
    __tablename__ = "workouts"
    id: Optional[int] = Field(default=None, primary_key=True)
    date: dt.date = Field(index=True)
    started_at: Optional[dt.datetime] = None
    source: str  # liftosaur | compensation | manual
    dedup_key: str = Field(unique=True)
    label: Optional[str] = None
    notes: Optional[str] = None


class WorkoutSet(SQLModel, table=True):
    __tablename__ = "sets"
    __table_args__ = (UniqueConstraint("workout_id", "exercise_id", "set_index"),)
    id: Optional[int] = Field(default=None, primary_key=True)
    workout_id: int = Field(foreign_key="workouts.id", index=True, ondelete="CASCADE")
    exercise_id: int = Field(foreign_key="exercises.id")
    set_index: int
    weight_kg: Optional[float] = None
    reps: Optional[int] = None
    rpe: Optional[float] = None
    duration_s: Optional[int] = None
    is_warmup: bool = False
    effort: Optional[str] = None  # hard | easy (compensation)


class CalorieTarget(SQLModel, table=True):
    __tablename__ = "calorie_targets"
    id: Optional[int] = Field(default=None, primary_key=True)
    effective_from: dt.date
    kcal: int
    protein_g: Optional[int] = None
    reason: Optional[str] = None


class Recommendation(SQLModel, table=True):
    __tablename__ = "recommendations"
    id: Optional[int] = Field(default=None, primary_key=True)
    created_on: dt.date
    kind: str
    delta_kcal: int = 0
    trend_kg_per_week: Optional[float] = None
    message: str = ""
    status: str = "pending"  # pending | applied | dismissed
    decided_on: Optional[dt.date] = None


class ImportLog(SQLModel, table=True):
    __tablename__ = "import_log"
    id: Optional[int] = Field(default=None, primary_key=True)
    source: str
    filename: Optional[str] = None
    file_hash: str = Field(unique=True)
    rows_added: int = 0
    rows_skipped: int = 0
    imported_at: dt.datetime = Field(default_factory=now)


class Setting(SQLModel, table=True):
    __tablename__ = "settings"
    key: str = Field(primary_key=True)
    value: str
