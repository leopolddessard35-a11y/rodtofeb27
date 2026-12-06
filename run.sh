#!/usr/bin/env bash
# RoadToFeb27 — lanceur. Usage :
#   ./run.sh install         installation complète sur le Mac (à faire une fois)
#   ./run.sh                 démarre l'app (installe ce qu'il faut au premier lancement)
#   ./run.sh garmin-login    première connexion Garmin (2FA, une seule fois)
#   ./run.sh garmin-sync     synchronise Garmin maintenant
#   ./run.sh autostart       lance l'app automatiquement à l'ouverture de session (macOS)
#   ./run.sh autostart-off   désactive le lancement automatique
#   ./run.sh demo            ouvre une version DÉMO avec 6 semaines de données fictives
#   ./run.sh build           recompile l'interface (nécessite Node ≥ 20)
#   ./run.sh test            lance les tests
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
VENV="$ROOT/.venv"
PORT="${PORT:-8000}"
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
  exec "$VENV/bin/uvicorn" app.main:app --host 0.0.0.0 --port "$PORT" --log-level warning
}

ensure_inbox() {
  if [ -d "$ICLOUD" ]; then
    mkdir -p "$ICLOUD/RoadToFeb27"
    echo "📂 Dossier iCloud Drive « RoadToFeb27 » prêt : les exports Liftosaur déposés là s'importent seuls."
  else
    echo "ℹ️  iCloud Drive non activé : l'import auto surveillera seulement Téléchargements."
  fi
}

install_all() {
  echo "=== Installation de RoadToFeb27 ==="
  ensure_venv
  ensure_frontend
  ensure_inbox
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
  build) (cd "$ROOT/frontend" && npm install --silent && npm run build) ;;
  test) ensure_venv; cd "$ROOT/backend" && "$VENV/bin/pytest" -q ;;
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
  *) sed -n '2,10p' "$0"; exit 1 ;;
esac
