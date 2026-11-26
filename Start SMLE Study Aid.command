#!/bin/bash
# Umar Channa's SMLE Study Aid — one-click launcher (double-click in Finder).
# Starts free local AI (Ollama), checks models, starts the app on port 3100 and opens your browser.
cd "$(dirname "$0")" || exit 1
PORT=3100
URL="http://localhost:$PORT"
say() { printf '\n\033[1;36m[SMLE]\033[0m %s\n' "$*"; }
fail() { printf '\n\033[1;31m[SMLE] ERROR:\033[0m %s\n' "$*"; osascript -e "display alert \"SMLE Study Aid could not start\" message \"$1\"" >/dev/null 2>&1; read -r -p "Press Enter to close…"; exit 1; }
envval() { grep -E "^$1=" .env.local 2>/dev/null | tail -1 | cut -d= -f2- | sed 's/[[:space:]]*#.*//'; }

say "SMLE Study Aid — starting from: $(pwd)"
[ -f .env.local ] || fail "Missing .env.local in $(pwd). Copy .env.example to .env.local first."
command -v node >/dev/null 2>&1 || fail "Node.js is not installed. Install Node.js 20 or newer from https://nodejs.org and try again."
command -v npm >/dev/null 2>&1 || fail "npm is not available. Reinstall Node.js from https://nodejs.org."

# 1. Avoid duplicate servers
if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  if curl -s --max-time 5 "$URL/api/auth/me" | grep -q '"user"'; then
    say "The app is already running — opening it."; open "$URL"; exit 0
  fi
  fail "Port $PORT is used by another program. Close it (or run: lsof -nP -iTCP:$PORT -sTCP:LISTEN) and try again."
fi

# 2. Free local AI: Ollama
PROVIDER=$(envval AI_PROVIDER)
if [ "$PROVIDER" = "ollama" ]; then
  if ! curl -s --max-time 2 http://127.0.0.1:11434/api/version >/dev/null; then
    say "Starting Ollama (free local AI)…"
    open -a Ollama >/dev/null 2>&1 || (nohup ollama serve >/dev/null 2>&1 &)
    for _ in $(seq 1 40); do curl -s --max-time 1 http://127.0.0.1:11434/api/version >/dev/null && break; sleep 1; done
  fi
  curl -s --max-time 2 http://127.0.0.1:11434/api/version >/dev/null || fail "Ollama is not running. Install it from https://ollama.com, open the Ollama app once, then try again."
  for M in "$(envval OLLAMA_MODEL)" "$(envval OLLAMA_VISION_MODEL)"; do
    [ -z "$M" ] && continue
    if ! curl -s http://127.0.0.1:11434/api/tags | grep -q "\"name\":\"$M\""; then
      say "Downloading local model $M (one time, several GB)…"
      ollama pull "$M" || fail "Could not download model $M. Check your internet connection and try again."
    fi
  done
  say "Local AI ready: $(envval OLLAMA_MODEL) (text), $(envval OLLAMA_VISION_MODEL) (images)."
fi

# 3. Dependencies
[ -d node_modules ] || { say "Installing app dependencies (first run)…"; npm install || fail "npm install failed. See the messages above."; }

# 4. Start the app and open the browser when it is ready
mkdir -p .data
say "Starting the app on $URL — keep this window open while you study. Unfinished lecture generation resumes automatically."
( for _ in $(seq 1 120); do curl -s --max-time 2 "$URL" >/dev/null && { open "$URL"; exit 0; }; sleep 1; done ) &
exec npm run dev
