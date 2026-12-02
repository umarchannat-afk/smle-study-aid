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

- `BETA_BUDGET_MAX_USD`, default 100: the hard ceiling for the free-trial beta budget. The admin can set any budget up to this value, never above it.

**Recommended:**
- `TURNSTILE_SECRET` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY`: the free Cloudflare Turnstile check on sign-up (section 4a). Without them, sign-up is protected by rate limits only, a warning is logged, and in production **no free trial can be claimed** (trial users must have passed the human check, unless you grant them access by hand).
- `NEXT_PUBLIC_SITE_URL=https://beta.yourdomain.com`: used for canonical links and social previews.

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

## 4a. Cloudflare Turnstile (free)
1. Cloudflare dashboard → **Turnstile** → Add widget. Mode: Managed. Hostnames: your custom domain (and the `*.up.railway.app` host if you test there).
2. Copy the **Site key** into `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and the **Secret key** into `TURNSTILE_SECRET`.
3. Redeploy: the site key is read at build time, so a restart is not enough.
4. Check: the sign-up page shows the widget, and the logs no longer print `turnstile.disabled`.

## 4b. Account email (verification and password reset)
Without an email provider, production sends no email: nobody can verify, reset a password or claim the free trial. You can still mark a student verified by hand in admin → Users.
- **Resend** (free tier at the time of writing; check before relying on it):
  1. Create an account, add and verify your sending domain (DNS records Resend shows).
  2. Create an API key with "Sending access" only.
  3. Set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY=…`, `EMAIL_FROM="Med Nexus <no-reply@yourdomain.com>"`.
- **SMTP** (any mailbox provider): `EMAIL_PROVIDER=smtp`, `SMTP_HOST`, `SMTP_PORT` (465 implicit TLS or 587 STARTTLS; plain port 25 is not supported), `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`.
- **`NEXT_PUBLIC_SITE_URL` is required**: links in emails are built only from it, never from the request's Host header.
- Check: sign up with your own address, open the link (it goes to `/verify-email?status=ok`), then try "Forgot your password?" on the sign-in page. Logs show `email.failed` (never the message body) if delivery fails.
- Behaviour: verification links last 24 hours, reset links 1 hour; both are single-use and stored only as SHA-256 hashes. A reset signs the user out on every device. "Forgot password" answers the same for unknown addresses. Limits: 5 emails per hour per IP, per address and per user.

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

## 5a. AI provider
- Gemini (default): create a key in Google AI Studio, then set `AI_PROVIDER=gemini`, `AI_API_KEY=…`, `AI_REQUIRE_FREE=true`, `AI_FALLBACK=none`.
- Optional tuning: `AI_MODEL_FAST`, `AI_MODEL_QUALITY`, `AI_MAX_RPM` (stay under the provider's free-tier rate), `AI_CONCURRENCY`, `AI_CALL_TIMEOUT_MS`.
- Other providers (`groq`, `openrouter`, `xai`, `openai`; see `src/lib/ai/config.ts`) use the same `AI_PROVIDER` / `AI_API_KEY` variables, plus `AI_BASE_URL` for `openai`. Check pricing first: `AI_REQUIRE_FREE=true` refuses models not verified as free.
- With no key, the site still runs: uploads are refused, and the tutor answers offline from the lecture text.
- Check: admin → **AI usage & cost** shows the provider as configured. Generate one short lecture as the owner and compare the cost shown in admin → Beta & trial with the provider's own usage page.

## 5b. Spending limits (all server-side, all persistent)
| Limit | Where | Default |
|---|---|---|
| Monthly AI budget, all users | `AI_MONTHLY_BUDGET_USD` | 25 |
| Per-job budget | `AI_JOB_BUDGET_USD` | 5 |
| Beta (free-trial) budget, all trials | Admin → Beta & trial, capped by `BETA_BUDGET_MAX_USD` | 10 (ceiling 100) |
| Per-trial spend / tokens / pages | Admin → Beta & trial | $1 / 1.5M tokens / 60 pages |
| Pages per lecture, any user | Admin → Beta & trial | 200 |
| Plan allowances | Plans in admin | per plan |

The owner bypasses plan allowances but never the budgets. Costs are estimates from the model price table in `src/lib/ai/registry.ts`; compare them with the provider's billing page during the first week.

## 5c. Turning on the free trial
The trial is **off** after every fresh deploy until you turn it on.
1. Make sure Turnstile (4a) and the AI provider (5a) work, and you have run one owner generation.
2. Admin → **Beta & trial**. Set: maximum participants, beta budget, trial page limit, per-trial spend cap, tutor messages per day. Tick **Invitation only** if you want to approve each student (then use **Grant** per user).
3. Click **Enable trial**. The marketing page and sign-up page now say the trial is open.
4. Watch the stats on that tab: trials claimed/completed, failed jobs, rate-limit errors, spend and remaining budget.
- When the budget or participant cap is reached, new claims stop automatically; students keep the lectures they generated.
- **Revoke** removes one student's trial generation and tutor access; their existing content stays readable.

## 5d. Emergency shutdown
Fastest first:
1. Admin → Beta & trial → **Emergency pause**. Stops all AI generation (owner included) and all trial claims immediately; running jobs stop before their next model call. Unpause in the same place.
2. Set `AI_MONTHLY_BUDGET_USD=0` in Railway variables (restarts the service): every AI call is refused.
3. Remove `AI_API_KEY` (restart): no provider is reachable at all.
4. Revoke the key in Google AI Studio: stops spending even if the server is compromised.
5. Railway → service → **Remove deployment / scale to 0**: takes the whole site offline. The volume and data are kept.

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
Browser suite (temporary data, fake AI, no emails sent; first run downloads Chromium):
```bash
npx playwright install chromium && npm run test:e2e
```
The smoke test uses temporary storage, starts its own server and needs to bind a local port (in a sandboxed agent, allow local binding first). On the live site:
- `/api/health` returns `ok:true`;
- signing up works;
- generation completes with Gemini.

## Limitations (beta)
- **Single instance only.** No horizontal scaling.
- **Rate limits are in memory** and reset on restart. The budget caps are persistent.
- **Read-aloud** uses browser voices in the cloud; the Mac `say` voices are only available locally.
- **No real payments.** Paid plans can't be bought; only the owner has Advanced, plus anyone the owner grants a plan to in admin.
- **No email verification** (no email service). Trial abuse is limited by Turnstile, one claim per canonical email (Gmail dots and +tags removed), at most 2 claims per IP, the participant cap and the beta budget.
