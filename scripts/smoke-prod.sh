#!/bin/sh
# Production-mode smoke test on TEMPORARY storage (never the real .data). Needs a prior build:
#   NODE_ENV=production NEXT_DIST_DIR=.next-verify npx next build
# Usage: sh scripts/smoke-prod.sh [distDir]   -> prints PASS/FAIL lines and exits non-zero on failure.
cd "$(dirname "$0")/.." || exit 1
DIST="${1:-.next-verify}"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/smle-smoke.XXXXXX")"
PORT=3217
export NODE_ENV=production NEXT_DIST_DIR="$DIST" SMLE_DATA_DIR="$TMP/smle" PORT
export SESSION_SECRET="$(openssl rand -hex 32)"
unset ALLOW_MOCK_BILLING DEMO_MODE AI_API_KEY GEMINI_API_KEY OLLAMA_BASE_URL
# .env.local is loaded by `next start`; empty values override it so no AI provider is reachable during the smoke test
export AI_API_KEY= GEMINI_API_KEY= EXPLABS_API_KEY= AI_PROVIDER= AI_FALLBACK=none OLLAMA_BASE_URL=http://127.0.0.1:9 TURNSTILE_SECRET=
npx next start -H 127.0.0.1 -p "$PORT" > "$TMP/server.log" 2>&1 &
PID=$!
fail=0
ok() { echo "PASS $1"; }
bad() { echo "FAIL $1"; fail=1; }
for i in $(seq 1 60); do curl -fs "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && break; sleep 1; done
B="http://127.0.0.1:$PORT"
curl -fs "$B/api/health" | grep -q '"ok":true' && ok "health check" || bad "health check"
[ -f "$TMP/smle/db.json" ] && ok "database created on the data dir" || bad "database on data dir"
grep -q '"users": \[\]' "$TMP/smle/db.json" && ok "fresh database has no accounts" || bad "fresh database has no accounts"
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$B/api/auth/login" -H 'content-type: application/json' -d '{"demo":"admin"}')
[ "$code" = "403" ] && ok "demo admin login refused ($code)" || bad "demo admin login ($code)"
J="$TMP/jar"
code=$(curl -s -c "$J" -o /dev/null -w '%{http_code}' -X POST "$B/api/auth/signup" -H 'content-type: application/json' -d '{"name":"Smoke","email":"smoke@test.local","password":"smoke-pass-12345","acceptTerms":true,"role":"admin"}')
[ "$code" = "200" ] && ok "signup ($code)" || bad "signup ($code)"
curl -s -b "$J" "$B/api/auth/me" | grep -q '"role":"student"' && ok "self-assigned role ignored" || bad "role escalation"
code=$(curl -s -b "$J" -o /dev/null -w '%{http_code}' -X POST "$B/api/billing/checkout" -H 'content-type: application/json' -d '{"plan":"advanced"}')
[ "$code" = "503" ] && ok "mock checkout blocked ($code)" || bad "mock checkout ($code)"
code=$(curl -s -b "$J" -o /dev/null -w '%{http_code}' -X POST "$B/api/billing/change" -H 'content-type: application/json' -d '{"action":"upgrade","plan":"advanced"}')
[ "$code" = "503" ] && ok "mock plan change blocked ($code)" || bad "mock plan change ($code)"
code=$(curl -s -b "$J" -o /dev/null -w '%{http_code}' -X POST "$B/api/lectures" -H 'content-type: application/json' -d '{"title":"x"}')
[ "$code" = "400" ] && ok "invalid upload rejected ($code)" || bad "invalid upload ($code)"
code=$(curl -s -o /dev/null -w '%{http_code}' "$B/api/lectures/u-someone-abc123/source")
[ "$code" = "401" ] && ok "anonymous lecture access refused ($code)" || bad "anonymous lecture access ($code)"
# free trial + beta controls (trial is OFF by default; nothing here can reach an AI provider)
curl -s -b "$J" "$B/api/generate" | grep -q '"trial":null' && ok "free trial disabled by default" || bad "free trial default"
EX='{"title":"Smoke lecture","extraction":{"lectureId":"x","sourceFile":"s.pdf","fileHash":"h","pageCount":2,"extractor":"smoke","pages":[{"n":1,"text":"Bilirubin","emphasis":[],"imageCount":0,"needsReview":false},{"n":2,"text":"Albumin","emphasis":[],"imageCount":0,"needsReview":false}]}}'
code=$(curl -s -b "$J" -o /dev/null -w '%{http_code}' -X POST "$B/api/lectures" -H 'content-type: application/json' -d "$EX")
[ "$code" = "403" ] && ok "free user cannot upload/generate without trial ($code)" || bad "free user upload ($code)"
curl -s "$B/" | grep -q 'data-trial="closed"' && ok "marketing shows trial closed" || bad "marketing trial state"
code=$(curl -s -b "$J" -o /dev/null -w '%{http_code}' -X POST "$B/api/feedback" -H 'content-type: application/json' -d '{"category":"suggestion","message":"smoke feedback"}')
[ "$code" = "200" ] && ok "feedback saved ($code)" || bad "feedback ($code)"
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$B/api/feedback" -H 'content-type: application/json' -d '{"category":"suggestion","message":"anon"}')
[ "$code" = "401" ] && ok "anonymous feedback refused ($code)" || bad "anonymous feedback ($code)"
code=$(curl -s -b "$J" -o /dev/null -w '%{http_code}' -X POST "$B/api/admin/config" -H 'content-type: application/json' -d '{"type":"beta-config","patch":{"trialEnabled":true}}')
[ "$code" = "403" ] && ok "student cannot enable trial ($code)" || bad "student trial toggle ($code)"
code=$(curl -s -b "$J" -o /dev/null -w '%{http_code}' -X POST "$B/api/admin/config" -H 'content-type: application/json' -d '{"type":"reset-demo"}')
[ "$code" = "403" ] && ok "data reset refused ($code)" || bad "data reset ($code)"
last=0; for i in $(seq 1 12); do last=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$B/api/auth/login" -H 'content-type: application/json' -d '{"email":"n@x.io","password":"wrong"}'); done
[ "$last" = "429" ] && ok "login rate limit ($last)" || bad "login rate limit ($last)"
curl -s "$B/api/does-not-exist-xyz" | grep -qi "at .*\.js" && bad "stack trace exposed" || ok "no stack trace in error response"
grep -q '"event":"server.start"' "$TMP/server.log" && ok "structured start log" || bad "structured start log"
kill -TERM "$PID"; sleep 3
grep -q '"event":"server.shutdown"' "$TMP/server.log" && ok "graceful shutdown log" || bad "graceful shutdown"
grep -qiE "AIza|gsk_|$SESSION_SECRET" "$TMP/server.log" && bad "secret in logs" || ok "no secrets in logs"
[ -n "$KEEP_SMOKE_LOG" ] && cp "$TMP/server.log" "$KEEP_SMOKE_LOG"; rm -rf -- "$TMP"
exit $fail
