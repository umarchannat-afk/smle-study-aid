#!/usr/bin/env bash
# Deploy/update SMLE on the Oracle VM from the Mac.
#   HOST=<public-ip> PUBLIC_HOST=<duckdns-host> ./deploy.sh
# Optional: SSH_USER=ubuntu SSH_KEY=.data/deploy/oracle_ed25519 FORCE_DATA=1
set -euo pipefail

: "${HOST:?Set HOST to the VM public IPv4 address}"
: "${PUBLIC_HOST:?Set PUBLIC_HOST to the public HTTPS hostname}"
SSH_USER="${SSH_USER:-ubuntu}"
SSH_KEY="${SSH_KEY:-$(cd "$(dirname "$0")/../.." && pwd)/.data/deploy/oracle_ed25519}"
ACME_EMAIL="${ACME_EMAIL:-umarchannat@gmail.com}"
PROJECT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
SSH=(ssh -i "$SSH_KEY" -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 -o ServerAliveInterval=30 "$SSH_USER@$HOST")
RSYNC=(rsync -az --info=progress2 -e "ssh -i $SSH_KEY -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new")
REMOTE="$SSH_USER@$HOST"

echo "== checking $REMOTE =="
"${SSH[@]}" 'id -u smle >/dev/null && sudo -n true && echo VM_READY'

echo '== stopping app (brief maintenance window) =='
"${SSH[@]}" 'sudo systemctl stop smle-health.timer 2>/dev/null || true; sudo systemctl stop smle 2>/dev/null || true'

echo '== uploading source =='
"${RSYNC[@]}" --delete \
  --exclude node_modules --exclude .next --exclude .git --exclude backups \
  --exclude .data --exclude .env.local --exclude .env.production.local \
  --exclude '*.log' --exclude .DS_Store \
  "$PROJECT_DIR/" "$REMOTE:/tmp/smle-src/"
"${SSH[@]}" 'sudo rsync -a --delete /tmp/smle-src/ /opt/smle/app/ && sudo chown -R smle:smle /opt/smle/app'

if "${SSH[@]}" 'test -f /var/lib/smle/data/db.json' && [ "${FORCE_DATA:-0}" != '1' ]; then
  echo '== VM already has data; leaving it untouched (FORCE_DATA=1 to overwrite) =='
else
  echo '== uploading data (initial migration) =='
  "${RSYNC[@]}" --exclude bin --exclude deploy --exclude '*.log' --exclude '*.pid' --exclude worker.lock --exclude tts --exclude .DS_Store \
    "$PROJECT_DIR/.data/" "$REMOTE:/tmp/smle-data/"
  "${SSH[@]}" 'sudo mkdir -p /var/lib/smle/data && sudo rsync -a /tmp/smle-data/ /var/lib/smle/data/ && sudo chown -R smle:smle /var/lib/smle/data'
  LOCAL_DB=$(shasum -a 256 "$PROJECT_DIR/.data/db.json" | awk '{print $1}')
  REMOTE_DB=$("${SSH[@]}" 'sudo sha256sum /var/lib/smle/data/db.json' | awk '{print $1}')
  [ "$LOCAL_DB" = "$REMOTE_DB" ] || { echo 'ERROR: database checksum differs after migration'; exit 1; }
  LOCAL_FILES=$(find "$PROJECT_DIR/.data/user-lectures" -type f | wc -l | tr -d ' ')
  REMOTE_FILES=$("${SSH[@]}" 'sudo find /var/lib/smle/data/user-lectures -type f | wc -l' | tr -d ' ')
  [ "$LOCAL_FILES" = "$REMOTE_FILES" ] || { echo "ERROR: upload file count differs ($LOCAL_FILES vs $REMOTE_FILES)"; exit 1; }
  echo "DATA_OK db=$REMOTE_DB files=$REMOTE_FILES"
fi

echo '== uploading pre-migration backup =='
BACKUP_DIR="$PROJECT_DIR/../SMLE-ORACLE-BACKUP-2026-12-03"
if [ -f "$BACKUP_DIR/smle-full-pre-oracle-safe.tar.gz" ]; then
  BACKUP="$BACKUP_DIR/smle-full-pre-oracle-safe.tar.gz"
elif [ -f "$BACKUP_DIR/smle-full-pre-oracle.tar.gz" ]; then
  BACKUP="$BACKUP_DIR/smle-full-pre-oracle.tar.gz"
else
  BACKUP=''
fi
if [ -n "$BACKUP" ]; then
  "${RSYNC[@]}" "$BACKUP" "$REMOTE:/tmp/smle-pre-oracle.tar.gz"
  "${SSH[@]}" 'sudo mkdir -p /var/backups/smle && sudo install -m 600 /tmp/smle-pre-oracle.tar.gz /var/backups/smle/pre-oracle.tar.gz'
fi

echo '== writing production environment =='
TMP_ENV="$(mktemp)"
trap 'rm -f "$TMP_ENV"' EXIT
chmod 600 "$TMP_ENV"
{
  grep -hE '^[A-Z0-9_]+=' "$PROJECT_DIR/.env.local" "$PROJECT_DIR/.env.production.local" \
    | grep -vE '^(NODE_ENV|SMLE_DATA_DIR|HOSTNAME|PORT|DEMO_MODE|OWNER_GRANT|AI_FALLBACK|OLLAMA_MODEL|OLLAMA_VISION_MODEL|OLLAMA_NUM_CTX|NEXT_TELEMETRY_DISABLED|EXPLABS_)=' || true
  cat <<EOF
NODE_ENV=production
SMLE_DATA_DIR=/var/lib/smle/data
HOSTNAME=127.0.0.1
PORT=3100
DEMO_MODE=false
OWNER_GRANT=true
AI_FALLBACK=ollama
OLLAMA_MODEL=qwen2.5:3b
OLLAMA_VISION_MODEL=qwen2.5vl:3b
OLLAMA_NUM_CTX=8192
AI_REQUIRE_FREE=true
NEXT_TELEMETRY_DISABLED=1
EOF
} > "$TMP_ENV"

"${SSH[@]}" 'sudo install -m 640 -o root -g smle /dev/stdin /etc/smle/smle.env' < "$TMP_ENV"
"${SSH[@]}" 'sudo mkdir -p /var/lib/smle/.npm && sudo chown -R smle:smle /var/lib/smle/.npm'

echo '== installing dependencies and building on the VM =='
"${SSH[@]}" 'sudo -u smle env HOME=/var/lib/smle npm_config_cache=/var/lib/smle/.npm bash -c "set -a; . /etc/smle/smle.env; set +a; cd /opt/smle/app && npm ci --no-audit --no-fund && NODE_OPTIONS=--max-old-space-size=4096 NEXT_TELEMETRY_DISABLED=1 npm run build"'

echo '== starting services =='
"${SSH[@]}" 'sudo systemctl daemon-reload && sudo systemctl restart smle smle-health.timer smle-backup.timer smle-duckdns.timer caddy && sleep 3 && systemctl is-active smle caddy'

echo '== local health =='
"${SSH[@]}" 'curl -fsS --max-time 10 -H "Host: '"$PUBLIC_HOST"'" http://127.0.0.1:3100/login >/dev/null && echo APP_OK'

echo '== public HTTPS (certificate may take up to 90s) =='
for i in $(seq 1 30); do
  if curl -fsS --max-time 10 "https://$PUBLIC_HOST/login" >/dev/null 2>&1; then
    echo "LIVE https://$PUBLIC_HOST"
    exit 0
  fi
  sleep 3
done
echo "WARN: https://$PUBLIC_HOST did not answer yet; check: ${SSH[*]} 'sudo journalctl -u caddy -n 80'"
exit 1