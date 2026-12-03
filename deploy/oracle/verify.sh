#!/usr/bin/env bash
# Verify production after deploy: HTTPS, cert, iPad layout, restart, no Mac dependency.
set -euo pipefail
: "${HOST:?Set HOST to the reserved public IPv4}"
: "${PUBLIC_HOST:?Set PUBLIC_HOST to the DuckDNS hostname}"
SSH_USER="${SSH_USER:-ubuntu}"
SSH_KEY="${SSH_KEY:-$(cd "$(dirname "$0")/../.." && pwd)/.data/deploy/oracle_ed25519}"
PROJECT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
SSH=(ssh -i "$SSH_KEY" -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 "$SSH_USER@$HOST")
URL="https://$PUBLIC_HOST"

echo '== DNS =='
python3 -c "import socket; print('$PUBLIC_HOST ->', socket.gethostbyname('$PUBLIC_HOST'))"
echo '== certificate =='
echo | openssl s_client -servername "$PUBLIC_HOST" -connect "$PUBLIC_HOST:443" 2>/dev/null | openssl x509 -noout -subject -issuer -dates
echo '== login page =='
curl -fsS --max-time 20 "$URL/login" | grep -qi '<!doctype html' && echo LOGIN_HTML_OK
echo '== no localhost/Mac dependency in served HTML =='
if curl -fsS "$URL/login" | grep -Eqi 'localhost|127\.0\.0\.1|trycloudflare|\.local'; then
  echo 'WARNING: served HTML contains a local/tunnel reference'; exit 1
fi
echo '== systemd =='
"${SSH[@]}" 'systemctl is-active smle caddy; systemctl list-timers --no-pager smle-health.timer smle-backup.timer smle-duckdns.timer | head -8'
echo '== app auto-restart =='
"${SSH[@]}" 'sudo systemctl kill -s SIGKILL smle; for i in $(seq 1 20); do systemctl is-active --quiet smle && break; sleep 1; done; systemctl is-active smle'
curl -fsS --max-time 30 "$URL/login" >/dev/null && echo RESTART_OK
echo '== external app process must not bind public 3100 =='
if curl -fsS --max-time 5 "http://$HOST:3100/login" >/dev/null 2>&1; then
  echo 'ERROR: 3100 publicly reachable'; exit 1
else
  echo '3100 blocked externally (expected)'
fi
echo '== iPad WebKit suite against production =='
cd "$PROJECT_DIR"
PLAYWRIGHT_BASE_URL="$URL" npx playwright test tests/e2e/ipad.spec.ts --project=ipad-webkit
echo '== done =='

