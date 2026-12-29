#!/usr/bin/env bash
# One-command setup for a new Ubuntu VPS:   sudo bash deploy.sh yourdomain.com
set -euo pipefail
cd "$(dirname "$0")"
domain="${1:-}"
[[ "$domain" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || { echo "Usage: sudo bash deploy.sh yourdomain.com"; exit 1; }
[[ $EUID -eq 0 ]] || { echo "Please run with sudo."; exit 1; }
apt-get update
apt-get install -y docker.io docker-compose-v2
echo "DOMAIN=$domain" > .env
docker compose up -d --build
# Rebuild weekly so the download engine and security fixes stay current.
echo "0 4 * * 1 root cd '$PWD' && docker compose build --no-cache --pull && docker compose up -d && docker image prune -f" > /etc/cron.d/rx-update
echo "Done. Open https://$domain (its DNS A record must point to this server)."
