#!/bin/bash
# Makes guide_en.pdf and guide_ar.pdf from a private copy of the app on port 3201 (the live site on 3100 is untouched).
APP="$HOME/Downloads/M2_D&D_LECTURES-2026-27/SMLE-Study-Aid-Final v2 copy"
G="/tmp/mn-guide"
pkill -f "playwright install" 2>/dev/null; pkill -f "next dev -p 3201" 2>/dev/null
rm -rf "$G" && mkdir -p "$G"
cd "$APP" && rsync -a --exclude node_modules --exclude .next --exclude backups --exclude test-results ./ "$G/"
ln -s "$APP/node_modules" "$G/node_modules"
cd "$G"
npx next dev -p 3201 > /tmp/mn-guide-dev.log 2>&1 &
DEV=$!
echo "Starting a private copy of the app on port 3201..."
for i in $(seq 1 120); do curl -fs -m 2 http://localhost:3201/login >/dev/null 2>&1 && break; sleep 1; done
MN_URL=http://localhost:3201 MN_OUT="$HOME/Downloads/MedNexus-guides" node scripts/generate_guides.mjs
kill $DEV 2>/dev/null
open "$HOME/Downloads/MedNexus-guides"
echo "Done. Guides are in Downloads/MedNexus-guides. You can close this window."
