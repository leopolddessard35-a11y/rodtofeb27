"""Access code endpoints. The guard itself is the middleware in main.py."""
import time

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

from ..services import access

router = APIRouter(prefix="/api/auth", tags=["auth"])
CODE = Field(pattern=r"^\d{4,8}$", description="4 à 8 chiffres")


class CodeIn(BaseModel):
    code: str = CODE


class ChangeIn(BaseModel):
    code: str = CODE
    current: str | None = None


class CurrentIn(BaseModel):
    current: str | None = None


def _sign_in(request: Request, response: Response) -> None:
    response.set_cookie(
        access.COOKIE, access.new_session(), max_age=access.SESSION_SECONDS,
        httponly=True, samesite="lax", secure=access.is_https(request),
    )


def _require_current(request: Request, current: str | None) -> None:
    """Changing or removing the code asks for the old one, except on the Mac itself (forgotten code)."""
    if access.is_protected() and not access.is_local(request) and not (current and access.check_code(current)):
        raise HTTPException(403, "Le code actuel n'est pas correct.")


@router.get("/status")
def status(request: Request) -> dict:
    protected = access.is_protected()
    local = access.is_local(request)
    return {
        "protected": protected,
        "local": local,
        "authenticated": not protected or local or access.valid_session(request.cookies.get(access.COOKIE)),
    }


@router.post("/login")
def login(body: CodeIn, request: Request, response: Response) -> dict:
    fails: list[float] = request.app.state.__dict__.setdefault("auth_fails", [])
    fails[:] = [t for t in fails if time.time() - t < access.LOGIN_WINDOW]
    if len(fails) >= access.LOGIN_TRIES:
        raise HTTPException(429, "Trop d'essais. Réessaie dans une minute.")
    if not access.check_code(body.code):
        fails.append(time.time())
        raise HTTPException(401, "Ce n'est pas le bon code.")
    fails.clear()
    _sign_in(request, response)
    return {"ok": True}


@router.post("/logout")
def logout(response: Response) -> dict:
    response.delete_cookie(access.COOKIE)
    return {"ok": True}


@router.post("/code")
def set_code(body: ChangeIn, request: Request, response: Response) -> dict:
    _require_current(request, body.current)
    access.set_code(body.code)  # a new session secret: every other device is signed out
    _sign_in(request, response)
    return {"protected": True}


@router.delete("/code")
def remove_code(body: CurrentIn, request: Request) -> dict:
    _require_current(request, body.current)
    access.remove_code()
    return {"protected": False}


@router.get("/key")
def get_key() -> dict:
    return {"key": access.automation_key()}


@router.post("/key/rotate")
def rotate_key() -> dict:
    return {"key": access.rotate_key()}
