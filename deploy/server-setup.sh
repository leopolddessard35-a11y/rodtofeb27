#!/usr/bin/env bash
# RoadToFeb27 — installation sur un serveur Ubuntu 24.04 (Oracle Cloud Always Free). Voir docs/CLOUD.md.
# À lancer sur le serveur, connecté en SSH, avec l'utilisateur « ubuntu » :
#   curl -fsSL https://raw.githubusercontent.com/leopolddessard35-a11y/rodtofeb27/main/deploy/server-setup.sh | bash
# Relançable sans risque : chaque étape vérifie ce qui est déjà fait.
set -euo pipefail
REPO="https://github.com/leopolddessard35-a11y/rodtofeb27.git"
ROOT="$HOME/RoadToFeb27"
SERVICE=/etc/systemd/system/roadtofeb27.service

say() { printf '\n=== %s ===\n' "$1"; }

say "1/6 Paquets système"
sudo apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq git python3 python3-venv curl rsync sqlite3 \
  tesseract-ocr tesseract-ocr-fra >/dev/null
python3 -c 'import sys; sys.exit(sys.version_info < (3, 11))' \
  || { echo "❌ Python 3.11+ requis : crée le serveur avec l'image Ubuntu 24.04."; exit 1; }

say "2/6 Mémoire d'appoint (swap)"
if [ "$(awk '/MemTotal/ {print $2}' /proc/meminfo)" -lt 2000000 ] && ! swapon --show | grep -q /swapfile; then
  sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap -q /swapfile && sudo swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
  echo "Swap de 2 Go ajouté (petite machine)."
else
  echo "Rien à faire."
fi

say "3/6 Code de l'app"
if [ -d "$ROOT/.git" ]; then git -C "$ROOT" pull --ff-only -q; else git clone -q "$REPO" "$ROOT"; fi
touch "$ROOT/.server"
mkdir -p "$ROOT/data" && chmod 700 "$ROOT/data"
sudo timedatectl set-timezone Europe/Paris || true

say "4/6 Service (redémarre seul, se met à jour seul)"
sudo tee "$SERVICE" >/dev/null <<EOF
[Unit]
Description=RoadToFeb27
After=network-online.target
Wants=network-online.target

[Service]
User=$USER
WorkingDirectory=$ROOT
ExecStart=$ROOT/run.sh serve
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable -q roadtofeb27
sudo systemctl restart roadtofeb27
for _ in $(seq 1 60); do curl -fsS http://127.0.0.1:8000/api/health >/dev/null 2>&1 && break; sleep 2; done
curl -fsS http://127.0.0.1:8000/api/health >/dev/null && echo "✅ L'app tourne." \
  || { echo "❌ L'app ne répond pas : ~/RoadToFeb27/run.sh status"; exit 1; }

say "5/6 Code d'accès"
if (cd "$ROOT/backend" && "$ROOT/.venv/bin/python" -c "import sys; from app.services.access import has_code; sys.exit(0 if has_code() else 1)"); then
  echo "Déjà défini (pour le changer : ~/RoadToFeb27/run.sh set-code)."
else
  "$ROOT/run.sh" set-code </dev/tty
fi

say "6/6 Tailscale"
command -v tailscale >/dev/null || curl -fsSL https://tailscale.com/install.sh | sh
if ! tailscale status >/dev/null 2>&1; then
  echo "Ouvre le lien qui va s'afficher, connecte-toi avec le MÊME compte Tailscale que ton iPhone."
  sudo tailscale up --ssh --hostname roadtofeb27
fi
"$ROOT/run.sh" funnel || true

cat <<'EOF'

🎉 Terminé. Prochaines étapes (docs/CLOUD.md) :
  - sur le Mac : ~/RoadToFeb27/run.sh cloud-push ubuntu@roadtofeb27   (copie tes données)
  - sur l'iPhone : ouvre l'adresse https://roadtofeb27.….ts.net, saisis le code, « Sur l'écran d'accueil »
EOF
