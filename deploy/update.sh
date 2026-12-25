#!/usr/bin/env bash
# Pull the latest code, rebuild and restart:  sudo bash /opt/billcraft/deploy/update.sh
set -euo pipefail
cd /opt/billcraft
export PATH=/opt/billcraft-node/bin:$PATH
runuser -u billcraft -- node --env-file=.env scripts/backup.js
git pull --ff-only
npm ci
npm run build
systemctl restart billcraft
sleep 2
systemctl is-active billcraft
