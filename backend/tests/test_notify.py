"""Notifications by Gmail (app password) or ntfy: new session (with the Claude message), program update."""
import json

import pytest

from app.services import notify
from app.services.liftosaur_text import import_liftosaur_text

SESSION = """2026-12-07 17:16:12 +01:00 / dayName: "Haut A · Poussée" / exercises: {
  Incline Bench Press, Dumbbell / 1x9 14kg, 1x8 14kg, 2x9 14kg / warmup: 1x6 6kg
}"""


class FakeSMTP:
    sent: list = []
    login_args = None

    def __init__(self, host, port, timeout=None):
        assert (host, port) == ("smtp.gmail.com", 465)

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def login(self, user, password):
        FakeSMTP.login_args = (user, password)

    def send_message(self, msg):
        FakeSMTP.sent.append(msg)


@pytest.fixture
def smtp(monkeypatch):
    FakeSMTP.sent = []
    monkeypatch.setattr(notify.smtplib, "SMTP_SSL", FakeSMTP)
    return FakeSMTP


@pytest.fixture
def ntfy(monkeypatch):
    posts = []
    monkeypatch.setattr(notify, "_post_json", lambda url, data: posts.append((url, data)))
    return posts


def _gmail(session):
    notify.save_config(session, {"channel": "gmail", "gmail_user": "moi@gmail.com", "gmail_password": "abcd efgh ijkl mnop"})


def test_first_run_does_not_flood_with_old_sessions(session, smtp):
    import_liftosaur_text(session, SESSION)
    _gmail(session)
    notify.run_notifications(session)
    assert [m for m in smtp.sent if "Séance" in m["Subject"]] == []


def test_new_session_sends_a_mail_with_the_claude_message(session, smtp):
    _gmail(session)
    notify.run_notifications(session)  # baseline
    import_liftosaur_text(session, SESSION)
    notify.run_notifications(session)
    mails = [m for m in smtp.sent if "Séance" in m["Subject"]]
    assert len(mails) == 1
    m = mails[0]
    assert m["To"] == "moi@gmail.com" and "Haut A · Poussée" in m["Subject"]
    assert "# Séance du lundi 7 décembre 2026" in m.get_content()
    assert smtp.login_args == ("moi@gmail.com", "abcdefghijklmnop")
    notify.run_notifications(session)  # nothing new
    assert len([m for m in smtp.sent if "Séance" in m["Subject"]]) == 1


def test_program_update_is_notified_once(session, smtp):
    _gmail(session)
    notify.run_notifications(session)
    import_liftosaur_text(session, SESSION)
    notify.run_notifications(session)
    notify.run_notifications(session)
    assert len([m for m in smtp.sent if "Programme" in m["Subject"]]) == 1


def test_ntfy_gets_a_short_message(session, ntfy):
    notify.save_config(session, {"channel": "ntfy"})
    notify.run_notifications(session)
    import_liftosaur_text(session, SESSION)
    notify.run_notifications(session)
    url, data = ntfy[0]
    assert url == "https://ntfy.sh/" and data["topic"].startswith("rtf27-")
    assert "Haut A" in data["title"] and len(data["message"]) < 1000


def test_password_is_never_returned(client, smtp):
    client.put("/api/notify", json={"channel": "gmail", "gmail_user": "moi@gmail.com", "gmail_password": "x y"})
    cfg = client.get("/api/notify").json()
    assert cfg["has_password"] is True and "gmail_password" not in cfg
    assert "x y" not in json.dumps(cfg)


def test_test_message_and_clear_error(client, monkeypatch):
    class Refused(FakeSMTP):
        def login(self, user, password):
            raise notify.smtplib.SMTPAuthenticationError(535, b"bad")

    monkeypatch.setattr(notify.smtplib, "SMTP_SSL", Refused)
    client.put("/api/notify", json={"channel": "gmail", "gmail_user": "moi@gmail.com", "gmail_password": "bad"})
    r = client.post("/api/notify/test")
    assert r.status_code == 400 and "mot de passe d'application" in r.json()["detail"]


def _backups(smtp):
    return [m for m in smtp.sent if "Sauvegarde" in m["Subject"]]


def test_server_mails_a_weekly_backup_of_the_database(session, smtp, monkeypatch):
    import gzip
    from datetime import date

    monkeypatch.setenv("ROADTOFEB27_SERVER", "1")
    _gmail(session)
    notify.run_notifications(session)
    [mail] = _backups(smtp)
    [att] = list(mail.iter_attachments())
    assert att.get_filename().startswith("roadtofeb27-") and att.get_filename().endswith(".sqlite.gz")
    assert gzip.decompress(att.get_content())[:15] == b"SQLite format 3"
    notify.run_notifications(session)
    assert len(_backups(smtp)) == 1  # not again the same week
    monkeypatch.setattr(notify, "today", lambda: date(2099, 1, 8))
    notify.run_notifications(session)
    assert len(_backups(smtp)) == 2


def test_no_backup_mail_on_the_mac_by_default(session, smtp):
    _gmail(session)
    notify.run_notifications(session)
    assert _backups(smtp) == []
    assert notify.get_config(session)["events"]["backup"] is False
