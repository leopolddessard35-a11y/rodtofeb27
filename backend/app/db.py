"""Engine, session and key/value settings helpers."""
import json
from typing import Any, Iterator

from sqlalchemy import event
from sqlalchemy.engine import Engine
from sqlmodel import Session, SQLModel, create_engine

from . import models  # noqa: F401  (registers tables)
from .config import get_settings

_engine: Engine | None = None


def get_engine() -> Engine:
    global _engine
    if _engine is None:
        cfg = get_settings()
        cfg.data_dir.mkdir(parents=True, exist_ok=True)
        _engine = create_engine(
            f"sqlite:///{cfg.db_path}", connect_args={"check_same_thread": False}
        )

        @event.listens_for(_engine, "connect")
        def _fk_on(dbapi_conn, _):  # noqa: ANN001
            dbapi_conn.execute("PRAGMA foreign_keys=ON")

    return _engine


def reset_engine() -> None:
    global _engine
    if _engine is not None:
        _engine.dispose()
    _engine = None


def init_db() -> None:
    SQLModel.metadata.create_all(get_engine())


def get_session() -> Iterator[Session]:
    with Session(get_engine()) as s:
        yield s


def kv_get(session: Session, key: str, default: Any = None) -> Any:
    row = session.get(models.Setting, key)
    return json.loads(row.value) if row else default


def kv_set(session: Session, key: str, value: Any) -> None:
    row = session.get(models.Setting, key)
    if row:
        row.value = json.dumps(value)
    else:
        session.add(models.Setting(key=key, value=json.dumps(value)))
