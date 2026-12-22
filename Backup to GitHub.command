#!/bin/bash
# 1) Old version (with any unsaved work) -> GitHub branch backup/old-version-2026-12-21, built in a separate
#    temporary folder so the running app is not touched.
# 2) Latest version (this folder, as it is now) -> GitHub branch latest-2026-12-21.
# 3) Only after both pushes succeed: deletes the old-version copy kept in backups/.
set -e
cd "$HOME/Desktop/SMLE-Study-Aid-Final v2"
OLD="$PWD/backups/old-version-2026-12-21"
W="/tmp/mn-old-version"
[ -d "$OLD/src" ] || { echo "Old version folder not found, stopping."; exit 1; }
BASE=$(git rev-parse HEAD)

echo "=== 1/3 Old version -> branch backup/old-version-2026-12-21"
rm -rf "$W"; git worktree prune
git worktree add -q -b backup/old-version-2026-12-21 "$W" "$BASE"
rm -rf "$W/src" "$W/scripts" "$W/tests" && cp -R "$OLD/src" "$OLD/scripts" "$OLD/tests" "$W/"
cp "$OLD/next.config.ts" "$OLD/postcss.config.mjs" "$OLD/playwright.config.ts" "$OLD/package.json" "$OLD/tsconfig.json" "$W/"
(cd "$W" && git add -A && (git commit -q -m "Backup: old version before the update to the latest app, 2026-12-21" || echo "(no extra changes)") && git push -u origin backup/old-version-2026-12-21)
git worktree remove --force "$W"

echo "=== 2/3 Latest version -> branch latest-2026-12-21"
git checkout -q -b latest-2026-12-21
git add -A && git commit -q -m "Latest Med Nexus app (ER simulator, page buttons, hints, MCQ and flashcard fixes), 2026-12-21" || echo "(nothing new to commit)"
git push -u origin latest-2026-12-21

echo "=== 3/3 Removing the old-version copy (now safe on GitHub)"
rm -rf "$OLD" backups/before-merge-2026-12-21.tgz
echo
echo "Done. Both versions are on GitHub: https://github.com/umarchannat-afk/smle-study-aid/branches"
