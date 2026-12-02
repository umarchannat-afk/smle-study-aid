#!/bin/sh
# Full backup of accounts, lectures, jobs and checkpoints (DATA_DIR) to a folder OUTSIDE the repo.
# Restore: stop the server, then: tar -xzf <archive> -C "$(dirname "$DATA")"
set -e
DATA="${SMLE_DATA_DIR:-$(cd "$(dirname "$0")/.." && pwd)/.data}"
OUT="${SMLE_BACKUP_DIR:-$HOME/SMLE-backups}"
KEEP="${SMLE_BACKUP_KEEP:-14}"
mkdir -p "$OUT"
FILE="$OUT/data-$(date +%Y%m%d-%H%M%S).tar.gz"
tar -czf "$FILE" -C "$(dirname "$DATA")" "$(basename "$DATA")"
ls -1t "$OUT"/data-*.tar.gz | tail -n +$((KEEP + 1)) | xargs rm -f 2>/dev/null || true
echo "Backup written: $FILE"
