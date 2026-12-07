"""Engine, session and key/value settings helpers."""
import json
import logging
from collections.abc import Iterator
from typing import Any

from sqlalchemy import event
from sqlalchemy.engine import Engine
from sqlmodel import Session, SQLModel, create_engine

from . import models  # noqa: F401  (registers tables)
from .config import get_settings

log = logging.getLogger("roadtofeb27")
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
        def _pragmas(dbapi_conn, _):  # noqa: ANN001
            dbapi_conn.execute("PRAGMA foreign_keys=ON")
            # WAL: readers never block the writer (background sync vs. a tap in the app).
            dbapi_conn.execute("PRAGMA journal_mode=WAL")
            dbapi_conn.execute(f"PRAGMA busy_timeout={BUSY_TIMEOUT_MS}")

    return _engine


def reset_engine() -> None:
    global _engine
    if _engine is not None:
        _engine.dispose()
    _engine = None


BUSY_TIMEOUT_MS = 5000

# Versioned upgrades for changes that adding a column cannot express (renames, data fixes…).
# Append only: MIGRATIONS[i] brings a database from version i to i + 1.
MIGRATIONS: list = []
SCHEMA_VERSION = len(MIGRATIONS)


def _add_missing_columns(conn) -> None:
    """The app updates itself: new nullable / defaulted model fields are added to existing tables."""
    for table in SQLModel.metadata.sorted_tables:
        have = {row[1] for row in conn.exec_driver_sql(f'PRAGMA table_info("{table.name}")')}
        if not have:
            continue
        for col in table.columns:
            if col.name in have:
                continue
            ddl = f'ALTER TABLE "{table.name}" ADD COLUMN "{col.name}" {col.type.compile(conn.dialect)}'
            default = col.default.arg if col.default is not None and not callable(col.default.arg) else None
            if default is not None:
                literal = repr(default) if isinstance(default, str) else int(default) if isinstance(default, bool) else default
                ddl += f" DEFAULT {literal}"
            elif not col.nullable and col.default is None:
                log.warning("Colonne %s.%s non ajoutée (obligatoire, sans valeur par défaut)", table.name, col.name)
                continue
            conn.exec_driver_sql(ddl)
            log.warning("Base mise à niveau : colonne %s.%s ajoutée", table.name, col.name)


def init_db() -> None:
    engine = get_engine()
    SQLModel.metadata.create_all(engine)
    with engine.begin() as conn:
        _add_missing_columns(conn)
        version = conn.exec_driver_sql("PRAGMA user_version").scalar() or 0
        for i in range(version, SCHEMA_VERSION):
            MIGRATIONS[i](conn)
            log.warning("Base mise à niveau : version %s", i + 1)
        if version != SCHEMA_VERSION:
            conn.exec_driver_sql(f"PRAGMA user_version={SCHEMA_VERSION}")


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
