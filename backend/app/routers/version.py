"""Numéro de version incrémental (fichier VERSION à la racine), lu au démarrage du serveur."""
from fastapi import APIRouter

from ..config import REPO_ROOT

router = APIRouter(prefix="/api", tags=["version"])


def _read() -> int:
    try:
        return int((REPO_ROOT / "VERSION").read_text().strip())
    except (OSError, ValueError):
        return 0


SERVER_VERSION = _read()  # figé au lancement : montre le code réellement en cours d'exécution


@router.get("/version")
def version() -> dict:
    return {"version": SERVER_VERSION}
