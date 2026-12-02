# Deploying Med Nexus to Railway (private beta, single instance)

Nothing in this repo deploys automatically and nothing paid is enabled. These are the manual steps.

## 1. Service settings
| Setting | Value |
|---|---|
| Source | This GitHub repo/branch. Railway uses `railway.json`. |
| Build command | `npm run build` (Railpack runs `npm ci` first) |
| Start command | `npm start`, i.e. `next start -H 0.0.0.0 -p ${PORT:-3100}` |
| Health check | `/api/health`, timeout 120 s. Returns 503 if the volume or database is unusable. |
| Replicas | **1**. The JSON database and the worker lock are single-writer. |
| Restart policy | ON_FAILURE, 5 retries |
| Node | 20.9 or later (`engines` in package.json) |

## 2. Persistent volume
- Add a Volume to the service, mounted at **`/data`**.
- Set **`SMLE_DATA_DIR=/data/smle`**. This folder holds:
  - accounts (`db.json`) and hourly snapshots (`backups/`);
  - uploaded lectures, including slide images (`user-lectures/`);
  - generated content, checkpoints and job progress (`jobs.json`);
  - translations, TTS and tutor caches.
- Full backups go to `/data/smle-backups`, on the same volume and outside the data dir.
- Railway attaches a volume to one deployment at a time, so each redeploy has a short gap of downtime.
- When the server starts, interrupted generation jobs are re-queued and resume from their checkpoints.

## 3. Environment variables
**Required:**
- `NODE_ENV=production` (Railway sets it).
- `SESSION_SECRET`: generate with `openssl rand -hex 32`. Production refuses to start requests with anything under 32 characters or a placeholder.
- `SMLE_DATA_DIR=/data/smle`.
- `AI_PROVIDER=gemini` and `AI_API_KEY` (free Gemini key).
- `AI_REQUIRE_FREE=true`: refuses any model not verified as free.
- `AI_FALLBACK=none`: there is no Ollama in the cloud.

**Spending safeguards** (enforced on the server, persistent):
- `AI_MONTHLY_BUDGET_USD`, default 25;
- `AI_JOB_BUDGET_USD`, default 5;
- plan allowances (tutor messages per day, generations per month).
- The owner bypasses plan allowances but **not** these budget caps.

**Recommended:**
- `TURNSTILE_SECRET` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY`: the free Cloudflare Turnstile check on sign-up. Without them, sign-up is protected by rate limits only, and a warning is logged.

**Optional:**
- `RATE_LIMIT_<NAME>="requests/seconds"`, where NAME is SIGNUP, LOGIN, UPLOAD, GENERATE, TRANSLATE or TUTOR. Defaults: 5/3600, 10/600, 20/3600, 12/3600, 30/3600, 40/600.
- `NEXT_PUBLIC_GOOGLE_IMAGE_ENGINE_ID`.

**Never set on a public server:**
- `ALLOW_MOCK_BILLING`. Demo billing grants paid plans for free; it needs the exact phrase in `.env.example`.
- `DEMO_MODE`. It only works in development anyway.
- `OWNER_EMAIL` does nothing in production. Use the owner command in section 5.

## 4. Custom domain
1. In Railway, open Service → Settings → Networking → **Custom Domain** and enter e.g. `beta.yourdomain.com`.
2. At your DNS provider, add the **CNAME** record Railway shows, pointing to `xxxx.up.railway.app`. Add the TXT verification record if Railway asks for one.
3. Wait for Railway to issue the TLS certificate.
4. If Turnstile is on, add the domain to the Turnstile widget's allowed hostnames.

## 5. Owner account (one time)
Production starts with **no accounts**: no demo users and no default passwords. Your existing local data is **not** migrated unless you upload it yourself.

1. Deploy, then open `/api/health` to confirm `ok:true`.
2. From a terminal with the Railway CLI linked to the service:
   ```bash
   railway ssh
   ```
   Then, inside that shell:
   ```bash
   printf '%s' 'YOUR-LONG-PASSWORD' | node scripts/init-owner.mjs you@example.com
   ```
   - The password must be at least 12 characters.
   - If you already signed up through the website, omit the `printf … |` part to promote that account.
   - The running server picks up the change immediately. The command saves a `db.before-owner-*.json` copy first.
3. Only one owner is allowed. Use `--replace` to move ownership. No HTTP route can set the owner flag or the admin role.

## 6. Backups and recovery
**Automatic:**
- `db.json` is snapshotted hourly to `/data/smle/backups/db-YYYYMMDDHH.json`, keeping 48.

**Full backup** of all data, including lectures:
```bash
railway ssh
```
Then, inside that shell:
```bash
SMLE_DATA_DIR=/data/smle npm run backup
```
- This writes `/data/smle-backups/data-*.tar.gz` and keeps 14.

**Off-site copies:**
- Download an archive regularly. For example, inside `railway ssh`, run `base64 /data/smle-backups/<file>` and save the output.
- Or use Railway's volume backups, which are free if your plan includes them: Service → Volume → **Backups** → schedule daily or weekly.

**Restore the accounts database from a snapshot:**
```bash
cp /data/smle/backups/db-<time>.json /data/smle/db.json
```
- Then restart the service.

**Restore everything from an archive:**
1. Stop the service, or put it in maintenance.
2. Run:
   ```bash
   tar -xzf /data/smle-backups/data-<time>.tar.gz -C /data
   ```
3. Restart the service.

**If the database is corrupt:** the server refuses to replace it and the health check fails. Restore it as above.

**Tested:** `tests/unit/beta-security.test.ts` restores both a snapshot and a full archive into temporary storage.

## 7. Rollback
- **Code:** Railway → Deployments → pick the previous successful deployment → **Redeploy**.
  - The data on the volume is not touched.
  - The data format is backward compatible: no migrations exist.
- **Data:** restore from a snapshot or archive, as in section 6.

## 8. Verify before inviting users
Locally:
```bash
npm run typecheck
```
```bash
npm run test:unit
```
```bash
NODE_ENV=production NEXT_DIST_DIR=.next-verify npx next build && sh scripts/smoke-prod.sh
```
The smoke test uses temporary storage. On the live site:
- `/api/health` returns `ok:true`;
- signing up works;
- generation completes with Gemini.

## Limitations (beta)
- **Single instance only.** No horizontal scaling.
- **Rate limits are in memory** and reset on restart. The budget caps are persistent.
- **Read-aloud** uses browser voices in the cloud; the Mac `say` voices are only available locally.
- **No real payments.** Paid plans can't be bought; only the owner has Advanced.
