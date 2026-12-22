#!/bin/bash
# Med Nexus: double-click to start the demo. Close this window to stop it.
cd "$(dirname "$0")" || exit 1
PORT=3120
stop() { printf '\n%s\n' "$1"; read -r -p "Press Enter to close."; exit 1; }
command -v npm >/dev/null 2>&1 || stop "Node.js is not installed. Get version 22 or newer from https://nodejs.org, then try again."
if curl -s --max-time 2 "http://localhost:$PORT" >/dev/null; then
  stop "Something is already running on port $PORT. If the demo is open in another window, use that one."
fi
if [ ! -f .demo-ready ]; then
  echo "First start: downloading the parts it needs. This needs internet and can take a few minutes."
  npm install || stop "The download failed. Check your internet connection and try again."
  touch .demo-ready
fi
HOST=localhost
# The demo needs no login, no AI key and no .env.local file.
URL="http://$HOST:$PORT/judge"
echo "Opening $URL"
echo "Keep this window open while you use the demo."
( for _ in $(seq 1 120); do curl -s --max-time 5 "http://localhost:$PORT" >/dev/null && { open "$URL"; exit 0; }; sleep 1; done ) &
./node_modules/.bin/next dev -p $PORT
