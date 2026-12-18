#!/bin/zsh
# One-time Cloudflare setup for the live guest trial (free tier only). Never prints secrets.
set -e
cd "$(dirname "$0")/.."
if grep -q REPLACE_WITH_D1_ID wrangler.toml; then
  OUT=$(npx wrangler d1 create mednexus-guest 2>&1) || { echo "$OUT"; exit 1; }
  ID=$(echo "$OUT" | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1)
  sed -i '' "s/REPLACE_WITH_D1_ID/$ID/" wrangler.toml && echo "D1 database created: $ID"
fi
npx wrangler d1 execute mednexus-guest --remote --yes --file schema.sql
openssl rand -hex 32 | npx wrangler pages secret put SESSION_SECRET --project-name mednexus
grep -E '^AI_API_KEY=' ../SMLE-Study-Aid-Final/.env.local | cut -d= -f2- | tr -d '\n' | npx wrangler pages secret put GEMINI_API_KEY --project-name mednexus
npx wrangler pages project list
echo "SETUP-DONE"
