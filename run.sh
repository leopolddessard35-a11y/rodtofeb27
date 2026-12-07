#!/usr/bin/env bash
# RoadToFeb27 — lanceur. Usage :
#   ./run.sh install         installation complète sur le Mac (à faire une fois)
#   ./run.sh                 démarre l'app (installe ce qu'il faut au premier lancement)
#   ./run.sh garmin-login    première connexion Garmin (2FA, une seule fois)
#   ./run.sh garmin-sync     synchronise Garmin maintenant
#   ./run.sh autostart       lance l'app automatiquement à l'ouverture de session (macOS)
#   ./run.sh autostart-off   désactive le lancement automatique
#   ./run.sh demo            ouvre une version DÉMO avec 6 semaines de données fictives
#   ./run.sh https           adresse https:// sécurisée via Tailscale (voir docs/TAILSCALE.md)
#   ./run.sh https-off       désactive l'adresse https
#   ./run.sh access-reset    retire le code d'accès (code oublié)
#   ./run.sh disk-access     autorise l'app à lire iCloud Drive (si « Dernier import auto : jamais »)
#   ./run.sh build           recompile l'interface (nécessite Node ≥ 20)
#   ./run.sh test            lance les tests
#   ./run.sh cloud-push HOTE  (Mac) copie tes données vers le serveur Oracle (voir docs/CLOUD.md)
#   ./run.sh set-code        (serveur) choisit le code d'accès, 6 chiffres ou plus
#   ./run.sh funnel          (serveur) ouvre l'adresse publique https://….ts.net
#   ./run.sh status          (serveur) état du service et dernières lignes du journal
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
VENV="$ROOT/.venv"
PORT="${PORT:-8000}"
HOST="${HOST:-0.0.0.0}"
if [ -f "$ROOT/.server" ]; then
  # Cloud server (created by deploy/server-setup.sh): only Tailscale's https reaches the app.
  export ROADTOFEB27_SERVER=1 ROADTOFEB27_AUTO_UPDATE=1
  HOST=127.0.0.1
fi
LABEL="com.roadtofeb27.app"
ICLOUD="$HOME/Library/Mobile Documents/com~apple~CloudDocs"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"

find_python() {
  for p in python3.13 python3.12 python3.11 python3; do
    if command -v "$p" >/dev/null 2>&1 && "$p" -c 'import sys; sys.exit(sys.version_info < (3, 11))'; then
      echo "$p"; return 0
    fi
  done
  echo "❌ Python 3.11 ou plus récent est nécessaire. Sur Mac : brew install python@3.12" >&2
  exit 1
}

ensure_venv() {
  if [ ! -x "$VENV/bin/python" ]; then
    echo "→ Première installation (une minute)…"
    "$(find_python)" -m venv "$VENV"
    "$VENV/bin/pip" install --quiet --upgrade pip
  fi
  if [ ! -f "$VENV/.installed" ] || [ "$ROOT/backend/requirements.txt" -nt "$VENV/.installed" ]; then
    "$VENV/bin/pip" install --quiet -r "$ROOT/backend/requirements.txt"
    touch "$VENV/.installed"
  fi
}

ensure_frontend() {
  if [ ! -f "$ROOT/frontend/dist/index.html" ]; then
    echo "→ Compilation de l'interface…"
    (cd "$ROOT/frontend" && npm install --silent && npm run build)
  fi
}

lan_url() {
  local host ip
  if [ -f "$ROOT/.server" ]; then
    echo "   Adresse : celle affichée par ./run.sh funnel (https://….ts.net)"; return 0
  fi
  host="$(scutil --get LocalHostName 2>/dev/null || hostname -s)"
  ip="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
  echo "   Sur ce Mac   : http://localhost:$PORT"
  echo "   Sur l'iPhone : http://$host.local:$PORT${ip:+   (ou http://$ip:$PORT)}"
}

serve() {
  ensure_venv
  ensure_frontend
  echo "✅ RoadToFeb27 démarre."
  lan_url
  cd "$ROOT/backend"
  exec "$VENV/bin/uvicorn" app.main:app --host "$HOST" --port "$PORT" --log-level warning
}

tailscale_cli() {
  for t in tailscale /Applications/Tailscale.app/Contents/MacOS/Tailscale; do
    if command -v "$t" >/dev/null 2>&1 || [ -x "$t" ]; then echo "$t"; return 0; fi
  done
  return 1
}

https_on() {
  local ts name
  ts="$(tailscale_cli)" || { echo "❌ Tailscale n'est pas installé sur ce Mac. Suis docs/TAILSCALE.md (étape 1)."; exit 1; }
  if ! "$ts" status >/dev/null 2>&1; then
    echo "❌ Tailscale n'est pas connecté. Ouvre l'app Tailscale (icône dans la barre des menus) et connecte-toi."; exit 1
  fi
  if ! "$ts" serve --bg "$PORT"; then
    echo "❌ Tailscale a refusé. Active d'abord « HTTPS Certificates » dans la console Tailscale (docs/TAILSCALE.md, étape 2)."; exit 1
  fi
  ensure_venv
  name="$("$ts" status --json | "$VENV/bin/python" -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))')"
  echo "✅ Adresse sécurisée : https://$name"
  echo "   Ouvre-la dans Safari sur l'iPhone (Tailscale doit être activé dessus), puis « Sur l'écran d'accueil »."
}

https_off() {
  local ts
  ts="$(tailscale_cli)" || { echo "Tailscale n'est pas installé : rien à désactiver."; exit 0; }
  "$ts" serve reset && echo "Adresse https désactivée (l'adresse http://….local reste valable)."
}

ensure_inbox() {
  if [ -d "$ICLOUD" ]; then
    mkdir -p "$ICLOUD/RoadToFeb27"
    echo "📂 Dossier iCloud Drive « RoadToFeb27 » prêt : les exports Liftosaur déposés là s'importent seuls."
  else
    echo "ℹ️  iCloud Drive non activé : l'import auto surveillera seulement Téléchargements."
  fi
}

set_code() {
  ensure_venv
  local code again
  read -r -s -p "Code d'accès (6 à 8 chiffres) : " code; echo
  read -r -s -p "Encore une fois : " again; echo
  [ "$code" = "$again" ] || { echo "❌ Les deux codes sont différents."; exit 1; }
  if (cd "$ROOT/backend" && "$VENV/bin/python" -c "import sys; from app.services.access import cli_set_code; sys.exit(0 if cli_set_code(sys.argv[1]) else 1)" "$code"); then
    echo "✅ Code enregistré. Tous les appareils devront le saisir une fois."
  else
    echo "❌ Il faut 6 à 8 chiffres."; exit 1
  fi
}

funnel_on() {
  local name
  if ! sudo tailscale funnel --bg "$PORT"; then
    echo "❌ Tailscale refuse : active HTTPS et Funnel dans la console (docs/CLOUD.md, étape 5), puis relance."; exit 1
  fi
  ensure_venv
  name="$(tailscale status --json | "$VENV/bin/python" -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))')"
  echo "✅ Adresse publique : https://$name"
}

cloud_push() {
  local host="${1:-}" tmp
  [ -n "$host" ] || { echo "Usage : ./run.sh cloud-push ubuntu@roadtofeb27   (le nom du serveur dans Tailscale)"; exit 1; }
  [ -f "$ROOT/data/roadtofeb27.sqlite" ] || { echo "❌ Pas de données sur ce Mac ($ROOT/data)."; exit 1; }
  ensure_venv
  tmp="$(mktemp -d)"
  echo "→ Copie cohérente de la base…"
  "$VENV/bin/python" -c "import sqlite3,sys; s=sqlite3.connect(sys.argv[1]); o=sqlite3.connect(sys.argv[2]); s.backup(o); o.close(); s.close()" \
    "$ROOT/data/roadtofeb27.sqlite" "$tmp/roadtofeb27.sqlite"
  [ -d "$ROOT/data/garmin_tokens" ] && cp -R "$ROOT/data/garmin_tokens" "$tmp/"
  echo "→ Arrêt de l'app sur le serveur, envoi, redémarrage…"
  ssh "$host" 'sudo systemctl stop roadtofeb27 && rm -f ~/RoadToFeb27/data/roadtofeb27.sqlite-wal ~/RoadToFeb27/data/roadtofeb27.sqlite-shm && mkdir -p ~/RoadToFeb27/data'
  rsync -a "$tmp/" "$host:RoadToFeb27/data/"
  ssh "$host" 'chmod -R go-rwx ~/RoadToFeb27/data && sudo systemctl start roadtofeb27'
  rm -rf "$tmp"
  echo "✅ Tes données sont sur le serveur (le code d'accès du serveur reste celui choisi là-bas)."
  read -r -p "Arrêter l'app sur ce Mac pour ne garder qu'une seule copie vivante ? (o/n) " answer || answer=n
  case "$answer" in o|O|y|Y|oui) "$0" autostart-off ;; *) echo "ℹ️  Le Mac continue de tourner : n'y saisis plus rien, ses données ne remontent pas au serveur." ;; esac
}

install_all() {
  echo "=== Installation de RoadToFeb27 ==="
  ensure_venv
  ensure_frontend
  ensure_inbox
  if command -v brew >/dev/null 2>&1 && ! brew list tesseract >/dev/null 2>&1; then
    echo "→ Outil de lecture des captures Yazio (tesseract)…"
    brew install tesseract || echo "ℹ️  tesseract non installé : l'import de capture sera indisponible (brew install tesseract)."
  fi
  "$0" autostart
  if [ ! -d "$ROOT/data/garmin_tokens" ] || [ -z "$(ls -A "$ROOT/data/garmin_tokens" 2>/dev/null)" ]; then
    echo
    read -r -p "Connecter Garmin maintenant ? (o/n) " answer || answer=n
    case "$answer" in o|O|y|Y|oui) "$VENV/bin/python" "$ROOT/backend/scripts/garmin_login.py" || true ;; esac
  fi
  echo
  echo "🎉 C'est prêt. L'app tourne et redémarrera seule avec le Mac."
  echo "   Elle se met aussi à jour toute seule depuis GitHub."
  lan_url
  command -v open >/dev/null && open "http://localhost:$PORT" || true
}

case "${1:-serve}" in
  install) install_all ;;
  serve) serve ;;
  garmin-login) ensure_venv; "$VENV/bin/python" "$ROOT/backend/scripts/garmin_login.py" ;;
  garmin-sync) ensure_venv; "$VENV/bin/python" "$ROOT/backend/scripts/garmin_sync.py" "${2:-14}" ;;
  demo)
    ensure_venv; ensure_frontend
    export ROADTOFEB27_DATA_DIR="$ROOT/demo-data" ROADTOFEB27_DISABLE_BACKGROUND=1
    [ -f "$ROADTOFEB27_DATA_DIR/roadtofeb27.sqlite" ] || "$VENV/bin/python" "$ROOT/backend/scripts/seed_demo.py"
    PORT="${PORT:-8001}"; echo "🧪 Mode DÉMO (données fictives, séparées des tiennes)."; lan_url
    cd "$ROOT/backend"; exec "$VENV/bin/uvicorn" app.main:app --host 0.0.0.0 --port "$PORT" --log-level warning ;;
  https) https_on ;;
  https-off) https_off ;;
  access-reset) ensure_venv; (cd "$ROOT/backend" && "$VENV/bin/python" -c "from app.services.access import reset; reset()") && echo "Code d'accès retiré : l'app est de nouveau ouverte. Redéfinis un code dans Réglages › Code d'accès." ;;
  disk-access)
    ensure_venv
    PY="$("$VENV/bin/python" -c 'import os, sys; print(os.path.realpath(sys.executable))')"
    echo "Pour que l'app lise iCloud Drive quand elle tourne toute seule :"
    echo "  1. Réglages Système › Confidentialité et sécurité › Accès complet au disque › bouton +"
    APP="$(cd "$(dirname "$PY")/../Resources/Python.app" 2>/dev/null && pwd || true)"
    # Avec Python de Homebrew, macOS regarde le binaire caché dans Python.app, pas le script python3.x
    [ -n "$APP" ] && PY="$APP"
    echo "  2. Appuie sur ⌘⇧G et colle ce chemin, puis Ouvrir :  $PY"
    echo "  3. Active l'interrupteur, puis : ./run.sh autostart-off && ./run.sh autostart"
    command -v pbcopy >/dev/null && printf %s "$PY" | pbcopy && echo "(chemin copié dans le presse-papiers)"
    command -v open >/dev/null && open "x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles" || true ;;
  build) (cd "$ROOT/frontend" && npm install --silent && npm run build) ;;
  test) ensure_venv; cd "$ROOT/backend" && "$VENV/bin/pytest" -q ;;
  set-code) set_code ;;
  funnel) funnel_on ;;
  cloud-push) cloud_push "${2:-}" ;;
  status) systemctl --no-pager status roadtofeb27 | head -5; journalctl -u roadtofeb27 --no-pager -n 20 ;;
  autostart)
    if ! command -v launchctl >/dev/null; then echo "Lancement automatique : disponible sur macOS uniquement."; exit 0; fi
    ensure_venv; ensure_frontend
    mkdir -p "$HOME/Library/LaunchAgents" "$ROOT/data"
    sed -e "s#__ROOT__#$ROOT#g" "$ROOT/macos/$LABEL.plist" > "$PLIST"
    launchctl unload "$PLIST" 2>/dev/null || true
    launchctl load -w "$PLIST"
    echo "✅ L'app se lancera toute seule à chaque ouverture de session (elle tourne déjà)."
    lan_url ;;
  autostart-off)
    launchctl unload -w "$PLIST" 2>/dev/null || true; rm -f "$PLIST"
    echo "Lancement automatique désactivé." ;;
  *) sed -n '2,17p' "$0"; exit 1 ;;
esac
