#!/bin/sh
# Full backup of accounts, lectures, jobs and checkpoints (SMLE_DATA_DIR).
# Default destination: a "smle-backups" folder NEXT TO the data dir (same persistent volume on Railway,
# e.g. /data/smle -> /data/smle-backups). Never the container's temporary home directory.
# Copy archives off the server regularly (see DEPLOYMENT.md). Restore: stop the server, then
#   tar -xzf <archive> -C "$(dirname "$SMLE_DATA_DIR")"
set -e
DATA="${SMLE_DATA_DIR:-$(cd "$(dirname "$0")/.." && pwd)/.data}"
OUT="${SMLE_BACKUP_DIR:-$(dirname "$DATA")/smle-backups}"
KEEP="${SMLE_BACKUP_KEEP:-14}"
[ -d "$DATA" ] || { echo "No data directory at $DATA" >&2; exit 1; }
mkdir -p "$OUT"
FILE="$OUT/data-$(date +%Y%m%d-%H%M%S).tar.gz"
tar -czf "$FILE" -C "$(dirname "$DATA")" "$(basename "$DATA")"
ls -1t "$OUT"/data-*.tar.gz | tail -n +$((KEEP + 1)) | while read -r old; do rm -f -- "$old"; done
echo "Backup written: $FILE"
