"""Garmin Connect → daily_metrics. Tokens live in data/garmin_tokens (2FA once)."""
import logging
from dataclasses import dataclass, fields
from datetime import date, timedelta
from typing import Any, Protocol

from sqlmodel import Session

from ..config import get_settings, today
from ..db import kv_get, kv_set
from ..models import DailyMetric, now
from .weighins import has_manual

log = logging.getLogger(__name__)


@dataclass
class DailyData:
    day: date
    weight_kg: float | None = None
    steps: int | None = None
    active_kcal: int | None = None
    sleep_seconds: int | None = None
    sleep_score: int | None = None
    body_battery_high: int | None = None
    body_battery_low: int | None = None


class GarminClientProtocol(Protocol):
    def fetch(self, start: date, end: date) -> list[DailyData]: ...


def _dig(d: Any, *keys: str) -> Any:
    for k in keys:
        if not isinstance(d, dict):
            return None
        d = d.get(k)
    return d


class GarminConnectClient:
    """Adapter over the `garminconnect` library. Each metric is fetched defensively."""

    def __init__(self, tokens_dir: str):
        from garminconnect import Garmin

        self.api = Garmin()
        self.api.login(tokenstore=tokens_dir)

    def _safe(self, fn, *args) -> Any:
        try:
            return fn(*args)
        except Exception as e:  # one failing metric must not drop the others
            log.warning("Garmin %s failed: %s", getattr(fn, "__name__", fn), e)
            return None

    def fetch(self, start: date, end: date) -> list[DailyData]:
        weights: dict[str, float] = {}
        comp = self._safe(self.api.get_body_composition, start.isoformat(), end.isoformat()) or {}
        for w in comp.get("dateWeightList") or []:
            if w.get("calendarDate") and w.get("weight"):
                weights[w["calendarDate"]] = round(w["weight"] / 1000, 2)  # grams → kg
        out, d = [], start
        while d <= end:
            iso = d.isoformat()
            summary = self._safe(self.api.get_user_summary, iso) or {}
            sleep = self._safe(self.api.get_sleep_data, iso) or {}
            out.append(DailyData(
                day=d,
                weight_kg=weights.get(iso),
                steps=summary.get("totalSteps"),
                active_kcal=summary.get("activeKilocalories"),
                sleep_seconds=_dig(sleep, "dailySleepDTO", "sleepTimeSeconds"),
                sleep_score=_dig(sleep, "dailySleepDTO", "sleepScores", "overall", "value"),
                body_battery_high=summary.get("bodyBatteryHighestValue"),
                body_battery_low=summary.get("bodyBatteryLowestValue"),
            ))
            d += timedelta(days=1)
        return out


def tokens_present() -> bool:
    p = get_settings().garmin_tokens_dir
    return p.exists() and any(p.iterdir())


def sync_garmin(session: Session, client: GarminClientProtocol, end: date | None = None, days: int = 14) -> int:
    end = end or today()
    rows = client.fetch(end - timedelta(days=days - 1), end)
    for data in rows:
        row = session.get(DailyMetric, data.day) or DailyMetric(date=data.day)
        manual = has_manual(session, data.day)  # a weigh-in typed in the app wins over Garmin's
        for f in fields(DailyData):
            if f.name == "weight_kg" and manual:
                continue
            if f.name != "day" and (v := getattr(data, f.name)) is not None:
                setattr(row, f.name, v)  # never erase a known value with a gap
        row.synced_at = now()
        session.add(row)
    session.commit()
    return len(rows)


def run_sync(session: Session, days: int = 14) -> dict:
    """Full sync with the real client; records outcome for the status endpoint."""
    if not tokens_present():
        return garmin_status(session)
    try:
        n = sync_garmin(session, GarminConnectClient(str(get_settings().garmin_tokens_dir)), days=days)
        kv_set(session, "garmin_last_sync", now().isoformat())
        kv_set(session, "garmin_last_error", None)
        session.commit()
        log.info("Garmin: %s jours synchronisés", n)
    except Exception as e:
        log.warning("Garmin sync failed: %s", e)
        kv_set(session, "garmin_last_error", type(e).__name__)
        session.commit()
    return garmin_status(session)


def garmin_status(session: Session) -> dict:
    last_sync = kv_get(session, "garmin_last_sync")
    error = kv_get(session, "garmin_last_error")
    if not tokens_present():
        state = "needs_login"
    elif error and "Authentication" in error:
        state = "needs_login"
    elif error:
        state = "error"
    else:
        state = "ok"
    return {"state": state, "last_sync": last_sync, "error": error}
