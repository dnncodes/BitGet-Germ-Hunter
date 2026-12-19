#!/usr/bin/env bash
# One-time bootstrap for a fresh Ubuntu/Debian server (run as root, after SSH key login works).
# Installs Docker, opens only SSH/HTTP/HTTPS in the firewall, and creates the app directory.
set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "Run as root." >&2
  exit 1
fi

apt-get update -y
apt-get install -y ca-certificates curl git ufw

if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

mkdir -p /opt/germ-hunter/backups
chmod 700 /opt/germ-hunter

echo "Bootstrap complete. Next: clone the repo into /opt/germ-hunter/app and place .env.production there."
