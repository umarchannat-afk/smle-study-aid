#!/usr/bin/env bash
# Compare local and remote accounts/files after the initial data migration.
set -euo pipefail
: "${HOST:?Set HOST}"
SSH_USER="${SSH_USER:-ubuntu}"
SSH_KEY="${SSH_KEY:-$(cd "$(dirname "$0")/../.." && pwd)/.data/deploy/oracle_ed25519}"
SSH=(ssh -i "$SSH_KEY" -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new "$SSH_USER@$HOST")
read -r LU LS LE LP < <(node -e "const d=require('./.data/db.json');console.log(d.users.length,d.subscriptions.length,(d.usage||[]).length,Object.keys(d.progress||{}).length)")
LF=$(find .data/user-lectures -type f 2>/dev/null | wc -l | tr -d ' ')
LB=$(find .data/user-lectures -type f -exec cat {} + 2>/dev/null | wc -c | tr -d ' ')
read -r RU RS RE RP < <("${SSH[@]}" 'sudo -u smle node -e "const d=require(\"/var/lib/smle/data/db.json\");console.log(d.users.length,d.subscriptions.length,(d.usage||[]).length,Object.keys(d.progress||{}).length)"')
RF=$("${SSH[@]}" 'find /var/lib/smle/data/user-lectures -type f 2>/dev/null | wc -l' | tr -d ' ')
RB=$("${SSH[@]}" 'find /var/lib/smle/data/user-lectures -type f -exec cat {} + 2>/dev/null | wc -c' | tr -d ' ')
printf 'users      local=%s remote=%s\n' "$LU" "$RU"
printf 'subs       local=%s remote=%s\n' "$LS" "$RS"
printf 'usage      local=%s remote=%s\n' "$LE" "$RE"
printf 'progress   local=%s remote=%s\n' "$LP" "$RP"
printf 'files      local=%s remote=%s\n' "$LF" "$RF"
printf 'file bytes local=%s remote=%s\n' "$LB" "$RB"
[ "$LU" = "$RU" ] && [ "$LS" = "$RS" ] && [ "$LE" = "$RE" ] && [ "$LP" = "$RP" ] && [ "$LF" = "$RF" ] && [ "$LB" = "$RB" ] || { echo MISMATCH; exit 1; }
echo DATA_OK
