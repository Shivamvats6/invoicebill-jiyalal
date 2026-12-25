#!/usr/bin/env bash
# First-time server setup (Ubuntu/Debian with Nginx). Safe to run again.
# It adds its own user, service and Nginx site; other sites are not changed.
#   sudo bash /var/www/invoicebill-jiyalal/deploy/setup.sh
set -euo pipefail
APP=$(cd "$(dirname "$0")/.." && pwd)   # the folder this repository was cloned into
DATA=/var/lib/billcraft
DOMAIN=${DOMAIN:-accounts.jiyalalsuraksha.com}
PORT=${PORT:-4310}
NODE_VERSION=v22.22.0

[ "$(id -u)" = 0 ] || { echo "Run with sudo"; exit 1; }
[ -f "$APP/package.json" ] || { echo "Clone the repository into $APP first"; exit 1; }
command -v nginx >/dev/null || { echo "Nginx not found. Install it first (apt install nginx)."; exit 1; }
for tool in curl git xz runuser; do command -v $tool >/dev/null || { echo "Please install: $tool"; exit 1; }; done

# Private copy of Node, so other apps on this server keep their version.
if [ ! -x /opt/billcraft-node/bin/node ]; then
  case "$(uname -m)" in x86_64) ARCH=x64 ;; aarch64) ARCH=arm64 ;; *) echo "Unsupported CPU"; exit 1 ;; esac
  FILE="node-$NODE_VERSION-linux-$ARCH.tar.xz"
  TMP=$(mktemp -d)
  curl -fsSL -o "$TMP/$FILE" "https://nodejs.org/dist/$NODE_VERSION/$FILE"
  curl -fsSL -o "$TMP/SHASUMS256.txt" "https://nodejs.org/dist/$NODE_VERSION/SHASUMS256.txt"
  (cd "$TMP" && grep " $FILE\$" SHASUMS256.txt | sha256sum -c -)
  mkdir -p /opt/billcraft-node && tar -xJf "$TMP/$FILE" -C /opt/billcraft-node --strip-components=1
  rm -rf "$TMP"
fi

id billcraft >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin billcraft
mkdir -p "$DATA/backups"

if [ ! -f "$APP/.env" ]; then
  read -rp "Admin email: " EMAIL
  read -rsp "Admin password (8+ characters): " PASS; echo
  [ ${#PASS} -ge 8 ] || { echo "Password too short"; exit 1; }
  case "$PASS" in *\'*) echo "Do not use a single quote in the password"; exit 1 ;; esac
  cat > "$APP/.env" <<ENV
PORT=$PORT
HOST=127.0.0.1
DATA_DIR=$DATA
BACKUP_DIR=$DATA/backups
ADMIN_EMAIL=$EMAIL
ADMIN_PASSWORD='$PASS'
APP_URL=https://$DOMAIN
SMTP_HOST=
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
ENV
fi
chown root:billcraft "$APP/.env" && chmod 640 "$APP/.env"
PORT=$(grep -m1 '^PORT=' "$APP/.env" | cut -d= -f2)

if ss -ltn | grep -q ":$PORT " && ! systemctl is-active --quiet billcraft; then
  echo "Port $PORT is already in use. Change PORT in $APP/.env and run again."; exit 1
fi

export PATH=/opt/billcraft-node/bin:$PATH
(cd "$APP" && npm ci && npm run build)
chown -R billcraft:billcraft "$DATA"

cat > /etc/systemd/system/billcraft.service <<UNIT
[Unit]
Description=BillCraft invoicing portal
After=network.target

[Service]
User=billcraft
WorkingDirectory=$APP
ExecStart=/opt/billcraft-node/bin/node --env-file=$APP/.env server/index.js
Restart=always
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=$DATA
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable billcraft
systemctl restart billcraft

echo "0 2 * * * billcraft cd $APP && /opt/billcraft-node/bin/node --env-file=$APP/.env scripts/backup.js" > /etc/cron.d/billcraft-backup

# Written only once, so certbot's HTTPS changes survive later runs.
SITE=/etc/nginx/sites-available/billcraft
[ -d /etc/nginx/sites-available ] || SITE=/etc/nginx/conf.d/billcraft.conf
if [ ! -f "$SITE" ]; then
  sed -e "s/__DOMAIN__/$DOMAIN/" -e "s/__PORT__/$PORT/" "$APP/deploy/nginx.conf" > "$SITE"
  [ -d /etc/nginx/sites-enabled ] && ln -sf "$SITE" /etc/nginx/sites-enabled/billcraft
  if ! nginx -t; then rm -f "$SITE" /etc/nginx/sites-enabled/billcraft; echo "Nginx config failed; removed it again."; exit 1; fi
  systemctl reload nginx
fi

sleep 2
curl -fsS "http://127.0.0.1:$PORT/api/captcha" >/dev/null && echo "App is running on port $PORT."
echo "Now enable HTTPS:  certbot --nginx -d $DOMAIN --redirect"
