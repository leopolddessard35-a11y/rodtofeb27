"""Garmin first connection from the app: credentials → (2FA code) → tokens saved in data/garmin_tokens.

The password is used once and never stored. While a 2FA code is awaited, Garmin's pending session
lives in memory only (10 minutes), never on disk.
"""
import logging
import time
from typing import Any

from garminconnect import (
    Garmin,
    GarminConnectAuthenticationError,
    GarminConnectConnectionError,
    GarminConnectTooManyRequestsError,
)

from ..config import get_settings

log = logging.getLogger(__name__)
PENDING_SECONDS = 600
_pending: dict[str, Any] = {}


class LoginError(Exception):
    """Message is shown to the user as is."""


def _after_login() -> None:
    """First sync right away so the tiles fill in (best effort)."""
    from sqlmodel import Session

    from ..db import get_engine
    from .garmin_sync import run_sync

    try:
        with Session(get_engine()) as s:
            run_sync(s, days=30)
    except Exception as e:  # the login itself succeeded; a sync hiccup is retried hourly
        log.warning("Première synchro Garmin : %s", e)


def _explain(e: Exception) -> LoginError:
    if isinstance(e, GarminConnectTooManyRequestsError):
        return LoginError("Garmin limite les essais. Réessaie dans 15 minutes.")
    if isinstance(e, GarminConnectAuthenticationError):
        return LoginError("Garmin a refusé l'e-mail ou le mot de passe. Vérifie-les sur connect.garmin.com.")
    if isinstance(e, GarminConnectConnectionError):
        return LoginError("Garmin ne répond pas. Vérifie la connexion internet du Mac.")
    return LoginError(f"Connexion impossible : {e}")


def _tokens_dir() -> str:
    p = get_settings().garmin_tokens_dir
    p.mkdir(parents=True, exist_ok=True)
    return str(p)


def start_login(email: str, password: str) -> dict:
    _pending.clear()
    api = Garmin(email.strip(), password, return_on_mfa=True)
    try:
        status, state = api.login(tokenstore=_tokens_dir())
    except Exception as e:
        raise _explain(e) from e
    if status == "needs_mfa":
        _pending.update(state=state, at=time.monotonic())
        return {"state": "needs_mfa"}
    api.client.dump(_tokens_dir())
    _after_login()
    return {"state": "ok"}


def finish_login(code: str) -> dict:
    if not _pending or time.monotonic() - _pending["at"] > PENDING_SECONDS:
        _pending.clear()
        raise LoginError("Recommence la connexion : le code a expiré ou n'a pas été demandé.")
    api = Garmin(return_on_mfa=True)
    try:
        api.resume_login(_pending["state"], "".join(ch for ch in code if ch.isdigit()))
    except Exception as e:
        if isinstance(e, GarminConnectAuthenticationError):
            raise LoginError("Code refusé. Vérifie le dernier code reçu et réessaie.") from e
        raise _explain(e) from e
    _pending.clear()
    api.client.dump(_tokens_dir())
    _after_login()
    return {"state": "ok"}
