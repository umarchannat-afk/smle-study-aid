#!/usr/bin/env bash
# SMLE Study Aid - Oracle Cloud Always Free VM bootstrap.
# Run as root on a fresh Ubuntu 24.04 ARM instance:
#   PUBLIC_HOST=smle-xxxx.duckdns.org ACME_EMAIL=you@example.com bash bootstrap.sh
# Idempotent: safe to re-run. Installs Node 22, Caddy, Ollama, the app service,
# firewall rules, swap, backups, health checks and DuckDNS updates.
set -euo pipefail

: "${PUBLIC_HOST:?Set PUBLIC_HOST to the DuckDNS name or <dashed-ip>.sslip.io}"
: "${ACME_EMAIL:?Set ACME_EMAIL to the owner email}"
INSTALL_OLLAMA="${INSTALL_OLLAMA:-1}"
DUCKDNS_DOMAIN="${DUCKDNS_DOMAIN:-}"
DUCKDNS_TOKEN="${DUCKDNS_TOKEN:-}"
APP_DIR=/opt/smle/app
DATA_DIR=/var/lib/smle/data
BACKUP_DIR=/var/backups/smle

export DEBIAN_FRONTEND=noninteractive
timedatectl set-timezone UTC

echo '== packages =='
apt-get update
echo 'iptables-persistent iptables-persistent/autosave_v4 boolean true' | debconf-set-selections
echo 'iptables-persistent iptables-persistent/autosave_v6 boolean true' | debconf-set-selections
apt-get install -y curl ca-certificates gnupg git rsync build-essential jq unzip zstd \
  iptables-persistent netfilter-persistent unattended-upgrades

echo '== Node.js 22 =='
install -d -m 0755 /etc/apt/keyrings
curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg
echo 'deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main' > /etc/apt/sources.list.d/nodesource.list
apt-get update
apt-get install -y nodejs
node --version

echo '== Caddy =='
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
apt-get update
apt-get install -y caddy

echo '== service user and directories =='
getent group smle >/dev/null || groupadd --system smle
id -u smle >/dev/null 2>&1 || useradd --system --gid smle --create-home --home-dir /var/lib/smle --shell /usr/sbin/nologin smle
mkdir -p "$APP_DIR" "$DATA_DIR" "$BACKUP_DIR" /etc/smle
chown -R smle:smle /opt/smle /var/lib/smle
chown root:smle /etc/smle
chmod 750 /etc/smle
chmod 700 "$BACKUP_DIR"

echo '== service units and maintenance scripts =='
cat >/etc/systemd/system/smle.service <<'UNIT'
[Unit]
Description=SMLE Study Aid (Next.js)
Wants=network-online.target
After=network-online.target ollama.service

[Service]
Type=simple
User=smle
Group=smle
WorkingDirectory=/opt/smle/app
EnvironmentFile=/etc/smle/smle.env
Environment=HOME=/var/lib/smle
Environment=NEXT_TELEMETRY_DISABLED=1
ExecStart=/usr/bin/npm start
Restart=always
RestartSec=5
TimeoutStopSec=30
KillMode=mixed
NoNewPrivileges=true
PrivateTmp=true
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
UNIT

cat >/usr/local/bin/smle-healthcheck.sh <<'SCRIPT'
#!/usr/bin/env bash
set -u
if ! systemctl is-active --quiet smle || ! curl -fsS --max-time 12 http://127.0.0.1:3100/login >/dev/null; then
  logger -t smle-health 'app unhealthy; restarting'
  systemctl restart smle
fi
if ! systemctl is-active --quiet caddy; then
  logger -t smle-health 'caddy inactive; restarting'
  systemctl restart caddy
fi
SCRIPT
chmod 755 /usr/local/bin/smle-healthcheck.sh
cat >/etc/systemd/system/smle-health.service <<'UNIT'
[Unit]
Description=SMLE health check
After=smle.service
[Service]
Type=oneshot
ExecStart=/usr/local/bin/smle-healthcheck.sh
UNIT
cat >/etc/systemd/system/smle-health.timer <<'UNIT'
[Unit]
Description=Check SMLE every two minutes
[Timer]
OnBootSec=3min
OnUnitActiveSec=2min
Persistent=true
[Install]
WantedBy=timers.target
UNIT

cat >/usr/local/bin/smle-backup.sh <<'SCRIPT'
#!/usr/bin/env bash
set -euo pipefail
umask 077
DEST=/var/backups/smle
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
mkdir -p "$DEST"
exec 9>"$DEST/.lock"
flock -n 9 || exit 0
tar -czf "$DEST/smle-$STAMP.tar.gz" \
  --exclude='opt/smle/app/node_modules' \
  --exclude='opt/smle/app/.next' \
  --exclude='var/lib/smle/data/bin' \
  --exclude='var/lib/smle/data/worker.lock' \
  --exclude='var/lib/smle/data/*.log' \
  -C / opt/smle/app var/lib/smle/data etc/smle
tar -tzf "$DEST/smle-$STAMP.tar.gz" >/dev/null
find "$DEST" -type f -name 'smle-*.tar.gz' -mtime +21 -delete
logger -t smle-backup "backup $STAMP $(du -h "$DEST/smle-$STAMP.tar.gz" | cut -f1)"
SCRIPT
chmod 755 /usr/local/bin/smle-backup.sh
cat >/etc/systemd/system/smle-backup.service <<'UNIT'
[Unit]
Description=Back up SMLE app and data
[Service]
Type=oneshot
ExecStart=/usr/local/bin/smle-backup.sh
UNIT
cat >/etc/systemd/system/smle-backup.timer <<'UNIT'
[Unit]
Description=Daily SMLE backup at 03:30 UTC
[Timer]
OnCalendar=*-*-* 03:30:00 UTC
RandomizedDelaySec=300
Persistent=true
[Install]
WantedBy=timers.target
UNIT

cat >/usr/local/bin/smle-duckdns.sh <<'SCRIPT'
#!/usr/bin/env bash
set -euo pipefail
DOMAIN_FILE=/etc/smle/duckdns.domain
TOKEN_FILE=/etc/smle/duckdns.token
[ -s "$DOMAIN_FILE" ] && [ -s "$TOKEN_FILE" ] || exit 0
DOMAIN=$(tr -d '[:space:]' < "$DOMAIN_FILE")
TOKEN=$(tr -d '[:space:]' < "$TOKEN_FILE")
SUB=${DOMAIN%.duckdns.org}
RES=$(curl -fsS --max-time 20 "https://www.duckdns.org/update?domains=${SUB}&token=${TOKEN}&ip=")
if [ "$RES" = 'OK' ]; then
  logger -t smle-duckdns "updated $DOMAIN"
else
  logger -t smle-duckdns "update failed for $DOMAIN"
  exit 1
fi
SCRIPT
chmod 755 /usr/local/bin/smle-duckdns.sh
cat >/etc/systemd/system/smle-duckdns.service <<'UNIT'
[Unit]
Description=Update DuckDNS record
[Service]
Type=oneshot
ExecStart=/usr/local/bin/smle-duckdns.sh
UNIT
cat >/etc/systemd/system/smle-duckdns.timer <<'UNIT'
[Unit]
Description=Keep DuckDNS record current
[Timer]
OnBootSec=30s
OnUnitActiveSec=5min
Persistent=true
[Install]
WantedBy=timers.target
UNIT

echo '== 4 GB swap =='
if [ ! -f /swapfile ]; then
  fallocate -l 4G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
echo 'vm.swappiness=10' > /etc/sysctl.d/99-smle.conf
echo 'kernel.panic=10' >> /etc/sysctl.d/99-smle.conf
sysctl --system >/dev/null

echo '== firewall (OCI security list must also allow 80/443) =='
iptables -C INPUT -p tcp --dport 80 -j ACCEPT 2>/dev/null || iptables -I INPUT 1 -p tcp --dport 80 -j ACCEPT
iptables -C INPUT -p tcp --dport 443 -j ACCEPT 2>/dev/null || iptables -I INPUT 1 -p tcp --dport 443 -j ACCEPT
netfilter-persistent save >/dev/null

echo '== Caddy configuration =='
cat >/etc/caddy/Caddyfile <<EOF
{
    email $ACME_EMAIL
}

$PUBLIC_HOST {
    encode zstd gzip
    request_body {
        max_size 210MB
    }
    reverse_proxy 127.0.0.1:3100 {
        flush_interval -1
    }
}
EOF
caddy validate --config /etc/caddy/Caddyfile
systemctl enable caddy >/dev/null

if [ -n "$DUCKDNS_DOMAIN" ] && [ -n "$DUCKDNS_TOKEN" ]; then
  printf '%s\n' "$DUCKDNS_DOMAIN" > /etc/smle/duckdns.domain
  printf '%s\n' "$DUCKDNS_TOKEN" > /etc/smle/duckdns.token
  chmod 600 /etc/smle/duckdns.token /etc/smle/duckdns.domain
  /usr/local/bin/smle-duckdns.sh || true
fi

echo '== Ollama fallback (free, local to the VM) =='
if [ "$INSTALL_OLLAMA" = '1' ]; then
  if ! command -v ollama >/dev/null 2>&1; then
    curl -fsSL https://ollama.com/install.sh | sh
  fi
  systemctl enable --now ollama
  for _ in $(seq 1 30); do
    curl -fsS http://127.0.0.1:11434/api/tags >/dev/null 2>&1 && break
    sleep 2
  done
  sudo -u ollama ollama pull qwen2.5:3b || echo 'WARN: qwen2.5:3b pull failed; Gemini remains primary'
  sudo -u ollama ollama pull qwen2.5vl:3b || echo 'WARN: qwen2.5vl:3b pull failed; Gemini vision remains primary'
else
  echo 'Ollama installation skipped by INSTALL_OLLAMA=0'
fi

echo '== app service =='
systemctl daemon-reload
systemctl enable smle >/dev/null
systemctl enable smle-health.timer smle-backup.timer smle-duckdns.timer >/dev/null 2>&1 || true

echo '== automatic security updates =='
systemctl enable --now unattended-upgrades >/dev/null 2>&1 || true

echo '== bootstrap complete =='
echo "PUBLIC_URL=https://$PUBLIC_HOST"
echo 'Next: run deploy.sh from the Mac to copy the app and data.'