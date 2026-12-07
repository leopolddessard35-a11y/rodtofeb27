"""Notifications to the phone, by Gmail (app password) or ntfy (free push app).

Events: a new session (the mail carries the ready-to-paste Claude message), new targets to copy into
Liftosaur, and an optional morning weigh-in reminder. Checked every few minutes; old sessions are never
sent in bulk (the first run only records where we are). Secrets stay in the local database.
"""
import gzip
import hashlib
import json
import secrets
import smtplib
import sqlite3
import tempfile
import urllib.request
from datetime import date
from email.message import EmailMessage
from pathlib import Path

from sqlmodel import Session, func, select

from ..config import get_settings, now_local, today
from ..db import kv_get, kv_set
from ..models import Workout
from .claude_brief import session_brief
from .program import personalized_program, program_status
from .reminders import weighin_reminder

CONFIG_KEY = "notify"
PASSWORD_KEY = "notify_gmail_password"
LAST_WORKOUT_KEY = "notify_last_workout_id"
PROGRAM_SIG_KEY = "notify_program_sig"
WEIGHIN_DAY_KEY = "notify_weighin_day"
ERROR_KEY = "notify_last_error"
SENT_KEY = "notify_last_sent"
BACKUP_KEY = "notify_backup_day"
BACKUP_EVERY_DAYS = 7
WEIGHIN_HOURS = range(7, 11)
NTFY_URL = "https://ntfy.sh/"
SESSION_SOURCES = ("liftosaur",)


def default_events() -> dict:
    # The weekly backup mail matters on the server (no iCloud copy there); the Mac has its own backups.
    return {"session": True, "program": True, "weighin": False, "backup": get_settings().server}


class NotifyError(Exception):
    """Plain French reason, shown in the settings."""


def get_config(session: Session) -> dict:
    cfg = kv_get(session, CONFIG_KEY) or {}
    if not cfg.get("ntfy_topic"):
        cfg["ntfy_topic"] = "rtf27-" + secrets.token_hex(6)
        kv_set(session, CONFIG_KEY, cfg)
        session.commit()
    return {
        "channel": cfg.get("channel", "none"),
        "gmail_user": cfg.get("gmail_user") or "",
        "gmail_to": cfg.get("gmail_to") or "",
        "ntfy_topic": cfg["ntfy_topic"],
        "events": default_events() | (cfg.get("events") or {}),
        "has_password": bool(kv_get(session, PASSWORD_KEY)),
        "last_error": kv_get(session, ERROR_KEY),
        "last_sent": kv_get(session, SENT_KEY),
    }


def save_config(session: Session, data: dict) -> dict:
    cfg = kv_get(session, CONFIG_KEY) or {}
    for k in ("channel", "gmail_user", "gmail_to", "ntfy_topic"):
        if data.get(k) is not None:
            cfg[k] = str(data[k]).strip()
    if data.get("events") is not None:
        cfg["events"] = default_events() | (cfg.get("events") or {}) | data["events"]
    kv_set(session, CONFIG_KEY, cfg)
    if data.get("gmail_password"):
        kv_set(session, PASSWORD_KEY, data["gmail_password"])
    kv_set(session, ERROR_KEY, None)
    session.commit()
    return get_config(session)


def _post_json(url: str, data: dict) -> None:
    req = urllib.request.Request(url, data=json.dumps(data).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:  # noqa: S310 (fixed https host)
        r.read()


def _send_gmail(session: Session, cfg: dict, title: str, body: str, attachment: Path | None = None) -> None:
    password = (kv_get(session, PASSWORD_KEY) or "").replace(" ", "")
    if not cfg["gmail_user"] or not password:
        raise NotifyError("Renseigne ton adresse Gmail et un mot de passe d'application.")
    msg = EmailMessage()
    msg["Subject"] = f"RoadToFeb27 · {title}"
    msg["From"] = cfg["gmail_user"]
    msg["To"] = cfg["gmail_to"] or cfg["gmail_user"]
    msg.set_content(body)
    if attachment:
        msg.add_attachment(attachment.read_bytes(), maintype="application", subtype="gzip", filename=attachment.name)
    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=20) as smtp:
            smtp.login(cfg["gmail_user"], password)
            smtp.send_message(msg)
    except smtplib.SMTPAuthenticationError as e:
        raise NotifyError("Gmail refuse la connexion : vérifie l'adresse et le mot de passe d'application "
                          "(pas ton mot de passe habituel).") from e
    except (OSError, smtplib.SMTPException) as e:
        raise NotifyError(f"Envoi Gmail impossible ({type(e).__name__}). L'app est-elle connectée à Internet ?") from e


def _send_ntfy(cfg: dict, title: str, body: str) -> None:
    try:
        _post_json(NTFY_URL, {"topic": cfg["ntfy_topic"], "title": title, "message": body[:900], "tags": ["muscle"]})
    except OSError as e:
        raise NotifyError(f"Envoi ntfy impossible ({type(e).__name__}). L'app est-elle connectée à Internet ?") from e


def send(session: Session, title: str, short: str, long: str | None = None) -> bool:
    """False when notifications are off. Raises NotifyError on failure."""
    cfg = get_config(session)
    if cfg["channel"] == "gmail":
        _send_gmail(session, cfg, title, long or short)
    elif cfg["channel"] == "ntfy":
        _send_ntfy(cfg, title, short)
    else:
        return False
    kv_set(session, SENT_KEY, now_local().isoformat(timespec="minutes"))
    kv_set(session, ERROR_KEY, None)
    session.commit()
    return True


def _session_message(session: Session, w: Workout) -> tuple[str, str, str]:
    brief = session_brief(session, w.id) or ""
    n_ex = sum(1 for line in brief.splitlines() if line.startswith("- **"))
    title = f"Séance importée · {w.label or w.date.isoformat()}"
    short = f"{n_ex} exercice{'s' if n_ex > 1 else ''} enregistré{'s' if n_ex > 1 else ''}. " \
            "Pour l'analyse : Entraînement › Dernières séances › Claude."
    long = ("Ta séance est enregistrée. Pour l'analyse, copie tout le texte sous la ligne "
            "et colle-le dans une nouvelle conversation de ton projet Claude « RoadToFeb27 ».\n\n"
            + "-" * 40 + "\n\n" + brief)
    return title, short, long


def run_notifications(session: Session) -> None:
    cfg = get_config(session)
    on = cfg["channel"] != "none"
    ev = cfg["events"]
    try:
        _sessions(session, on and ev["session"])
        _program(session, on and ev["program"])
        _weighin(session, on and ev["weighin"])
        _backup(session, cfg["channel"] == "gmail" and ev["backup"])
    except NotifyError as e:
        kv_set(session, ERROR_KEY, str(e))
        session.commit()


def _sessions(session: Session, active: bool) -> None:
    last = kv_get(session, LAST_WORKOUT_KEY)
    newest = session.exec(select(func.max(Workout.id))).one() or 0
    if last is None or not active:
        kv_set(session, LAST_WORKOUT_KEY, newest)
        session.commit()
        return
    new = session.exec(select(Workout).where(Workout.id > last).order_by(Workout.id)).all()
    for w in new:
        if w.source in SESSION_SOURCES:
            send(session, *_session_message(session, w))
        kv_set(session, LAST_WORKOUT_KEY, w.id)  # only after a successful send: a failure retries
        session.commit()


def _program(session: Session, active: bool) -> None:
    st = program_status(session, personalized_program(session))
    if not st["pending"]:
        kv_set(session, PROGRAM_SIG_KEY, None)
        session.commit()
        return
    sig = hashlib.sha1(json.dumps(st["changes"], sort_keys=True).encode()).hexdigest()
    if sig == kv_get(session, PROGRAM_SIG_KEY):
        return
    if active:
        lines = [f"- {c['day']} · {c['label']} : {c['before']} → {c['after']}" for c in st["changes"]]
        n = len(lines)
        send(session, "Programme Liftosaur à mettre à jour",
             f"{n} nouvelle{'s' if n > 1 else ''} cible{'s' if n > 1 else ''}. "
             "Dans l'app : Entraînement › Programme › Copier, puis colle-le dans Liftosaur.",
             "Nouvelles cibles d'après tes dernières séances :\n\n" + "\n".join(lines)
             + "\n\nDans l'app : Entraînement › Programme › Copier le programme, puis dans Liftosaur, "
               "remplace le texte du programme (mode texte).")
    kv_set(session, PROGRAM_SIG_KEY, sig)
    session.commit()


def _weighin(session: Session, active: bool) -> None:
    now = now_local()
    t = today()
    if not active or now.hour not in WEIGHIN_HOURS or kv_get(session, WEIGHIN_DAY_KEY) == t.isoformat():
        return
    r = weighin_reminder(session, t)
    if r["due"]:
        send(session, "Pesée du matin", r["message"])
    kv_set(session, WEIGHIN_DAY_KEY, t.isoformat())
    session.commit()


def _snapshot(dest: Path, day: date) -> Path:
    raw = dest / "snapshot.sqlite"
    src, out = sqlite3.connect(get_settings().db_path), sqlite3.connect(raw)
    try:
        src.backup(out)
    finally:
        out.close()
        src.close()
    gz = dest / f"roadtofeb27-{day.isoformat()}.sqlite.gz"
    gz.write_bytes(gzip.compress(raw.read_bytes()))
    return gz


def _backup(session: Session, active: bool) -> None:
    """Weekly copy of the whole database by Gmail: the server's off-site backup."""
    t = today()
    last = kv_get(session, BACKUP_KEY)
    if not active or (last and (t - date.fromisoformat(last)).days < BACKUP_EVERY_DAYS):
        return
    cfg = get_config(session)
    with tempfile.TemporaryDirectory() as tmp:
        gz = _snapshot(Path(tmp), t)
        size = gz.stat().st_size / 1e6
        _send_gmail(session, cfg, "Sauvegarde de la semaine",
                    f"Copie complète de tes données ({size:.1f} Mo), en pièce jointe.\n\n"
                    "Garde ce mail : pour restaurer, voir docs/CLOUD.md › Restaurer une sauvegarde.", gz)
    kv_set(session, BACKUP_KEY, t.isoformat())
    session.commit()


def send_test(session: Session) -> None:
    cfg = get_config(session)
    if cfg["channel"] == "none":
        raise NotifyError("Choisis d'abord Gmail ou ntfy.")
    send(session, "Test", "Les notifications RoadToFeb27 arrivent bien ici.",
         "Les notifications RoadToFeb27 arrivent bien ici.\n\nTu recevras un mail à chaque séance importée "
         "(avec le message prêt pour Claude) et quand le programme Liftosaur a de nouvelles cibles.")
