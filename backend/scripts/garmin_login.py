"""Première connexion Garmin (une seule fois) : e-mail, mot de passe, code 2FA.

Les jetons sont enregistrés dans data/garmin_tokens/ ; le mot de passe n'est jamais stocké.
Usage :  ./run.sh garmin-login   (ou: python backend/scripts/garmin_login.py)
"""
import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import get_settings  # noqa: E402


def main() -> None:
    from garminconnect import Garmin

    tokens = get_settings().garmin_tokens_dir
    tokens.mkdir(parents=True, exist_ok=True)
    print("Connexion à Garmin Connect (une seule fois).")
    email = input("E-mail Garmin : ").strip()
    password = getpass.getpass("Mot de passe : ")
    api = Garmin(email, password, prompt_mfa=lambda: input("Code 2FA reçu : ").strip())
    api.login(tokenstore=str(tokens))
    print(f"✅ Connecté. Jetons enregistrés dans {tokens}")
    print("   Tu n'auras plus à refaire cette étape, sauf si Garmin te déconnecte.")


if __name__ == "__main__":
    main()
