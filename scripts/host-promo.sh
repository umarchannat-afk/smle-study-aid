#!/usr/bin/env bash
# Share the study aid with colleagues through a free, temporary Cloudflare tunnel.
# The Mac must stay awake while the link is live. Run: bash scripts/host-promo.sh
# Stop: bash scripts/host-promo.sh --stop
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${PORT:-3100}"
BIN="$PWD/.data/bin/cloudflared"
mkdir -p .data

if [[ "${1:-}" == "--stop" ]]; then
  pkill -f "cloudflared tunnel --url http://127.0.0.1:$PORT" 2>/dev/null || true
  pkill -f "next start -p $PORT" 2>/dev/null || true
  [[ -f .data/caffeinate.pid ]] && kill "$(cat .data/caffeinate.pid)" 2>/dev/null || true
  rm -f .data/caffeinate.pid
  echo "Stopped the public link and the app."
  exit 0
fi

if [[ ! -x "$BIN" ]]; then
  echo "cloudflared is missing. Download it first: https://github.com/cloudflare/cloudflared/releases"
  exit 1
fi

# keep the Mac from idle-sleeping while colleagues are studying (lid close still sleeps it)
if [[ ! -f .data/caffeinate.pid ]] || ! kill -0 "$(cat .data/caffeinate.pid)" 2>/dev/null; then
  nohup caffeinate -i >/dev/null 2>&1 & echo $! > .data/caffeinate.pid
fi

if ! curl -fsS -m 2 "http://127.0.0.1:$PORT/login" >/dev/null 2>&1; then
  echo "Starting the production app on port $PORT..."
  nohup npm start >> .data/host.log 2>&1 &
  for _ in $(seq 1 60); do
    curl -fsS -m 2 "http://127.0.0.1:$PORT/login" >/dev/null 2>&1 && break
    sleep 1
  done
fi

if ! pgrep -f "cloudflared tunnel --url http://127.0.0.1:$PORT" >/dev/null; then
  echo "Opening the public link..."
  BEFORE=$(grep -c 'trycloudflare.com' .data/tunnel.log 2>/dev/null || true)
  nohup "$BIN" tunnel --url "http://127.0.0.1:$PORT" --no-autoupdate >> .data/tunnel.log 2>&1 &
  for _ in $(seq 1 40); do
    NOW=$(grep -c 'trycloudflare.com' .data/tunnel.log 2>/dev/null || true)
    [ "${NOW:-0}" -gt "${BEFORE:-0}" ] && break
    sleep 1
  done
fi

URL="$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' .data/tunnel.log | tail -1 || true)"
if [[ -z "$URL" ]]; then
  echo "The tunnel did not start. See .data/tunnel.log"
  exit 1
fi
echo ""
echo "Live for colleagues: $URL"
echo "Promotion: every new account gets full Advanced access until PROMO_UNTIL (.env.production.local)."
echo "Keep this Mac awake and online. Stop with: bash scripts/host-promo.sh --stop"
