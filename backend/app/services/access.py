"""Access code for the app: one code per device, the Mac itself exempt.

Stored in data/access.json (mode 600): the salted hash of the code, a secret that signs the session
cookies (changing the code replaces it, which signs every other device out) and a separate key that the
widget and the Shortcuts carry in their address. Nothing here ever leaves the Mac.
"""
import hashlib
import hmac
import json
import os
import re
import secrets
import time

from ..config import get_settings

COOKIE = "rtf27_session"
SESSION_SECONDS = 365 * 24 * 3600
CODE_RE = re.compile(r"^\d{4,8}$")
LOGIN_TRIES = 5
LOCK_FIRST = 60  # seconds, doubled at each further wrong code
LOCK_MAX = 3600
SERVER_MIN_DIGITS = 6
LOOPBACK = {"127.0.0.1", "::1"}
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
# The only endpoints the automation key opens: the feeds read by the widget and the Shortcuts.
KEY_ROUTES = {
    ("GET", "/api/widget"),
    ("GET", "/api/reminders/weighin"),
    ("GET", "/api/nutrition/refuel"),
}
PUBLIC = {"/api/health", "/api/auth/status", "/api/auth/login"}


def _path():
    return get_settings().data_dir / "access.json"


def _load() -> dict:
    try:
        return json.loads(_path().read_text())
    except (OSError, ValueError):
        return {}


def _save(data: dict) -> None:
    p = _path()
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(data))
    os.chmod(tmp, 0o600)
    tmp.replace(p)


def _hash(code: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", code.encode(), bytes.fromhex(salt), 200_000).hex()


def is_server() -> bool:
    return get_settings().server


def has_code() -> bool:
    return bool(_load().get("hash"))


def is_protected() -> bool:
    """A server is always protected: without a code it stays closed until one is set on the machine."""
    return has_code() or is_server()


def min_digits() -> int:
    return SERVER_MIN_DIGITS if is_server() else 4


def code_ok(code: str) -> bool:
    return bool(CODE_RE.match(code)) and len(code) >= min_digits()


def locked_for() -> float:
    """Seconds before the next login attempt is accepted (wrong codes lock longer and longer)."""
    return max(0.0, _load().get("locked_until", 0) - time.time())


def record_failure() -> None:
    d = _load()
    n = d.get("fails", 0) + 1
    d["fails"] = n
    if n >= LOGIN_TRIES:
        d["locked_until"] = time.time() + min(LOCK_MAX, LOCK_FIRST * 2 ** min(n - LOGIN_TRIES, 12))
    _save(d)


def clear_failures() -> None:
    d = _load()
    if d.pop("fails", None) is not None or d.pop("locked_until", None) is not None:
        _save(d)


def check_code(code: str) -> bool:
    d = _load()
    return bool(d.get("hash")) and hmac.compare_digest(_hash(code, d["salt"]), d["hash"])


def set_code(code: str) -> None:
    d = _load()
    salt = secrets.token_hex(16)
    d.update(salt=salt, hash=_hash(code, salt), session_secret=secrets.token_hex(32))
    d.setdefault("key", secrets.token_urlsafe(24))
    _save(d)


def remove_code() -> None:
    d = _load()
    for k in ("hash", "salt"):
        d.pop(k, None)
    d["session_secret"] = secrets.token_hex(32)
    _save(d)


def cli_set_code(code: str) -> bool:
    """Set the code from the machine itself (`run.sh set-code`): the only way to open a new server."""
    if not code_ok(code):
        return False
    set_code(code)
    clear_failures()
    return True


def reset() -> None:
    """Forgotten code: run on the Mac (`run.sh access-reset`)."""
    remove_code()


def _sign(expiry: str, secret: str) -> str:
    return hmac.new(bytes.fromhex(secret), expiry.encode(), hashlib.sha256).hexdigest()


def new_session() -> str:
    d = _load()
    expiry = str(int(time.time()) + SESSION_SECONDS)
    return f"{expiry}.{_sign(expiry, d['session_secret'])}"


def valid_session(token: str | None) -> bool:
    d = _load()
    if not token or "." not in token or not d.get("session_secret"):
        return False
    expiry, sig = token.split(".", 1)
    return expiry.isdigit() and int(expiry) > time.time() and hmac.compare_digest(sig, _sign(expiry, d["session_secret"]))


def automation_key() -> str:
    d = _load()
    if not d.get("key"):
        d["key"] = secrets.token_urlsafe(24)
        _save(d)
    return d["key"]


def rotate_key() -> str:
    d = _load()
    d["key"] = secrets.token_urlsafe(24)
    _save(d)
    return d["key"]


def valid_key(candidate: str | None) -> bool:
    return bool(candidate) and hmac.compare_digest(candidate, automation_key())


def is_local(request) -> bool:
    """Opened on the Mac itself. `tailscale serve` relays from 127.0.0.1 too, but with the tailnet's
    host name and forwarding headers, which is how those requests are told apart."""
    if is_server():
        return False
    host = (request.headers.get("host") or "").rsplit(":", 1)[0].strip("[]")
    return (
        bool(request.client) and request.client.host in LOOPBACK
        and host in LOCAL_HOSTS
        and not any(h in request.headers for h in ("x-forwarded-for", "forwarded", "tailscale-user-login"))
    )


def is_https(request) -> bool:
    if is_server():  # listens on 127.0.0.1 only: every request comes through Tailscale's https
        return True
    return request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"


def allowed(request) -> bool:
    path = request.url.path
    if not path.startswith("/api") or path in PUBLIC or not is_protected() or is_local(request):
        return True
    if valid_session(request.cookies.get(COOKIE)):
        return True
    key = request.query_params.get("key") or request.headers.get("x-access-key")
    return (request.method, path) in KEY_ROUTES and valid_key(key)
