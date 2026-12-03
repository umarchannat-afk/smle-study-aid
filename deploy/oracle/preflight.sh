#!/usr/bin/env bash
# Run after bootstrap, before deploy. Checks the VM is the expected Always Free host.
set -euo pipefail
: "${HOST:?Set HOST to the reserved public IPv4}"
: "${PUBLIC_HOST:?Set PUBLIC_HOST to the DuckDNS hostname}"
SSH_USER="${SSH_USER:-ubuntu}"
SSH_KEY="${SSH_KEY:-$(cd "$(dirname "$0")/../.." && pwd)/.data/deploy/oracle_ed25519}"
SSH=(ssh -i "$SSH_KEY" -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 "$SSH_USER@$HOST")

echo '== SSH and sudo =='
"${SSH[@]}" 'id; sudo -n true; echo SUDO_OK'
echo '== architecture and capacity =='
"${SSH[@]}" 'uname -m; nproc; free -h; df -h /; swapon --show'
echo '== installed services =='
"${SSH[@]}" 'node --version; caddy version; systemctl is-enabled smle caddy smle-health.timer smle-backup.timer smle-duckdns.timer 2>&1'
echo '== firewall =='
"${SSH[@]}" 'sudo iptables -S INPUT | grep -E "dport (80|443)" || true'
echo '== hostname resolution =='
RESOLVED=$(python3 -c "import socket; print(socket.gethostbyname('$PUBLIC_HOST'))")
echo "$PUBLIC_HOST -> $RESOLVED"
[ "$RESOLVED" = "$HOST" ] || { echo "ERROR: $PUBLIC_HOST does not resolve to $HOST"; exit 1; }
echo '== public ports =='
curl -sS -o /dev/null -w 'http  %{http_code}\n' --max-time 10 "http://$PUBLIC_HOST/" || true
curl -sS -o /dev/null -w 'https %{http_code}\n' --max-time 20 "https://$PUBLIC_HOST/" || true
echo '== app on localhost (may be down before first deploy) =='
"${SSH[@]}" 'curl -fsS --max-time 5 http://127.0.0.1:3100/login >/dev/null && echo APP_OK || echo APP_NOT_DEPLOYED'
echo '== port 3100 must not be publicly reachable =='
if curl -fsS --max-time 5 "http://$HOST:3100/login" >/dev/null 2>&1; then
  echo 'ERROR: 3100 is publicly reachable; fix the OCI security list'; exit 1
else
  echo '3100 blocked externally (expected)'
fi

