#!/bin/bash
# Med Nexus SMLE Aid — one-click launcher (double-click in Finder).
# Starts free local AI (Ollama), checks models, starts the app on port 3100 and opens your browser.
cd "$(dirname "$0")" || exit 1
PORT=3100
URL="http://localhost:$PORT"
say() { printf '\n\033[1;36m[SMLE]\033[0m %s\n' "$*"; }
fail() { printf '\n\033[1;31m[SMLE] ERROR:\033[0m %s\n' "$*"; osascript -e "display alert \"Med Nexus SMLE Aid could not start\" message \"$1\"" >/dev/null 2>&1; read -r -p "Press Enter to close…"; exit 1; }
envval() { grep -E "^$1=" .env.local 2>/dev/null | tail -1 | cut -d= -f2- | sed 's/[[:space:]]*#.*//'; }

say "Med Nexus SMLE Aid — starting from: $(pwd)"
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

# 2. Free local AI: Ollama (main provider, or automatic fallback for the cloud providers)
PROVIDER=$(envval AI_PROVIDER)
if command -v ollama >/dev/null 2>&1 || [ -d /Applications/Ollama.app ]; then
  if ! curl -s --max-time 2 http://127.0.0.1:11434/api/version >/dev/null; then
    say "Starting Ollama (free local AI)…"
    open -a Ollama >/dev/null 2>&1 || (nohup ollama serve >/dev/null 2>&1 &)
    for _ in $(seq 1 40); do curl -s --max-time 1 http://127.0.0.1:11434/api/version >/dev/null && break; sleep 1; done
  fi
fi
if curl -s --max-time 2 http://127.0.0.1:11434/api/version >/dev/null; then
  OLLAMA_STATUS="running (local, not reachable from other devices)"
  if [ "$PROVIDER" = "ollama" ]; then
    for M in "$(envval OLLAMA_MODEL)" "$(envval OLLAMA_VISION_MODEL)"; do
      [ -z "$M" ] && continue
      if ! curl -s http://127.0.0.1:11434/api/tags | grep -q "\"name\":\"$M\""; then
        say "Downloading local model $M (one time, several GB)…"
        ollama pull "$M" || fail "Could not download model $M. Check your internet connection and try again."
      fi
    done
  fi
else
  [ "$PROVIDER" = "ollama" ] && fail "Ollama is not running. Install it from https://ollama.com, open the Ollama app once, then try again."
  OLLAMA_STATUS="not running (cloud providers still work; no local fallback)"
fi
PROVIDERS="$PROVIDER"
for K in GROQ_API_KEY OPENROUTER_API_KEY; do [ -n "$(envval $K)" ] && PROVIDERS="$PROVIDERS, $(echo $K | cut -d_ -f1 | tr A-Z a-z)"; done
VOICES=$(say -v '?' 2>/dev/null | grep -c " ar_")

# 3. Dependencies (first run, and after an update: package-lock.json is then newer than what is installed)
if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  say "Installing app dependencies (about a minute, only this time)…"
  if npm install --no-audit --no-fund; then touch node_modules/.package-lock.json
  elif [ -d node_modules/next ]; then say "No internet? Starting with the parts that are already installed; the update is tried again next time."
  else fail "npm install failed. See the messages above."; fi
fi

# 4. Start the app and show how to open it on the iPad
mkdir -p .data
IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null)
HOSTN=$(scutil --get LocalHostName 2>/dev/null)
say "Mac:   $URL"
if [ -n "$IP" ]; then
  say "iPad:  http://$IP:$PORT   (same Wi-Fi; also try http://$HOSTN.local:$PORT)"
  node -e "require('qrcode').toString('http://$IP:$PORT',{type:'terminal',small:true}).then(s=>console.log(s))" 2>/dev/null
  echo "        Scan with the iPad Camera, then Safari → Share → Add to Home Screen."
else
  say "iPad:  this Mac is not on Wi-Fi right now — connect it, then open $URL/connect for the address."
fi
say "AI providers: ${PROVIDERS:-none} · Ollama: $OLLAMA_STATUS · Mac voices: $([ "$VOICES" -gt 0 ] && echo "Arabic available" || echo "no Arabic voice") + English"
say "Keep this window open while you study (closing it stops the app). Unfinished lecture generation resumes automatically."
( for _ in $(seq 1 120); do curl -s --max-time 2 "$URL" >/dev/null && { open "$URL"; exit 0; }; sleep 1; done ) &
exec npm run dev
