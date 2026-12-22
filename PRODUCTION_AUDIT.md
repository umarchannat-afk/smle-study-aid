# Production Readiness Audit — SMLE Study Aid / Med Nexus (v2 folder)

Date: 2026-12-02 · Scope: the local full app in this folder. The separate guest build on Cloudflare (Med-Nexus-Public-Release) was not part of this audit.
Method: read the config, storage, auth, API routes, job and pipeline code, and billing. No live AI calls were made and no secret values were printed.

## 1. Stack and data architecture
- **App:** Next.js 15.5 (App Router, Node runtime, `next start -p 3100`), React 19, Zod and Tailwind 4. One Node process serves both the UI and the API.
- **Database:** a single JSON file, `.data/db.json` (`src/lib/db/store.ts`). It holds users, subscriptions, usage, reports and progress.
  - It is cached in memory and written atomically (write a temp file, then rename).
  - There is no locking across processes, and no migrations.
- **Files:** everything else is on the local disk under `DATA_DIR` (`src/lib/paths.ts`, which defaults to `./.data` and can be overridden with `SMLE_DATA_DIR`):
  - lectures: `.data/user-lectures/<userId>/<id>`;
  - jobs: `.data/jobs.json`;
  - translations, TTS, the tutor cache and AI quota state;
  - a `worker.lock` file.
  - The current size is about 34 MB.
- **AI:** a multi-provider router (`src/lib/ai/provider.ts`, `config.ts`).
  - Gemini is configured, with `AI_REQUIRE_FREE=true`.
  - Fallbacks include Groq, OpenRouter, explabs and Ollama (local, `127.0.0.1:11434`).

## 2. Do accounts, lectures and progress survive restarts and redeploys?
- **Restart, same machine:** yes. Everything is on disk under `.data`.
- **Redeploy to a container host:** no, unless `DATA_DIR` is on a persistent volume. A fresh container starts empty.
  - On an empty database, `readDB()` silently **seeds the demo users** instead of failing (`store.ts:161-169`).
- **More than one replica:** this is unsafe. Each process keeps its own cached copy of the database, and the last write wins. Data will be lost.

## 3. Do generation jobs survive interruption?
Mostly yes.
- Jobs are kept in `.data/jobs.json`. `src/instrumentation.ts` calls `resumeInterrupted()` when the server starts.
- Each stage saves a checkpoint (`stage()` writes a JSON file per sub-step, `pipeline.ts:336-345`), so a resumed job reuses the finished work.
- These all depend on the same persistent disk, and on running only one instance (`worker.lock`).

## 4. Why can incomplete sections be marked completed?
Evidence:
- **(a) Job status:** `src/lib/ai/jobs.ts:261` marks `quick`, `express` and `custom` jobs as `"done"` even when `report.complete` is false. Only `complete` mode checks the coverage report.
- **(b) Errors are swallowed:** top-up and repair steps catch errors and return empty lists, so the section still counts as successful:
  - keywords top-up, `pipeline.ts:578`;
  - MCQ top-up, `pipeline.ts:666`;
  - games repair, `pipeline.ts:743`.
- **(c) Recall check relaxed (made worse earlier in this session):** the slides `accept` callback now keeps a slide on the last retry round even if its recall coverage is incomplete. Together with the looser `recallCoverageProblem` in `src/lib/schema/lecture.ts`, partial slides are now saved as valid.
- **(d) Stale checkpoints:** a checkpoint written with partial output is returned as a cache hit on later runs (`pipeline.ts:338-341`). It is never re-checked against the current minimums.

**Fix:**
- Compute each section's status from validated item counts against its targets: `done`, `partial` or `failed`.
- Make job status the worst of its wanted sections.
- Record swallowed top-up failures as `partial`.
- Store the item count with each checkpoint, and re-validate it when it is read.

## 5. Does Arabic translation cover all the educational content?
Not fully.
- `TRANSLATION_SECTIONS` (`src/lib/translate/engine.ts:194`) lists 11 ids, and these do not line up with the generator's `SECTIONS` (`pipeline.ts:281`).
  - There is no id for `rapid-revision`. Check whether `final` includes it.
  - `diagrams`, `detailed-summaries` and `activities` map to `atlas`, `summaries` and `games` by name only. This mapping was not verified.
- Not covered by section translation. This was not verified at runtime, so check each:
  - on-demand AI output (Explain in depth, Simplified explanation, tutor answers);
  - Number Summary and Weaknesses;
  - reference-image captions;
  - diagram labels inside the SVGs.

**Fix:** add a coverage test that compares `SECTIONS` with `TRANSLATION_SECTIONS`, and render each tab in Arabic to find English that slips through.

## 6. Security
| Pri | Finding | Evidence | Fix |
|---|---|---|---|
| **P0** | **Anyone can give themselves a paid plan for free.** Billing defaults to the mock provider, which activates any plan immediately. | `src/lib/billing/index.ts:58-63` (`BILLING_PROVIDER ?? "mock"`), `:42-46`; `src/app/api/billing/checkout/route.ts:13` | In production, refuse the mock provider unless it is explicitly allowed (`NODE_ENV==="production"` → 503). Default the plan for new sign-ups to `none` (already the case). |
| **P0** | **Demo accounts are created in production on first start.** `u-admin` gets `role: "admin"`. Demo login is dev-only (`api.ts:18`), so this cannot be used today, but any future change to the demo flag would open an admin account. | `src/lib/db/store.ts:125-150`, `:166` | Seed only when `NODE_ENV==="development"`, and fail loudly in production if `db.json` is missing. |
| P1 | **No owner or admin in production.** `isOwnerUser` returns false outside development, and the only admin is the demo account. The admin and owner routes are unreachable in production. | `src/lib/auth/session.ts:16-21` | Add a server-only owner role with `OWNER_EMAIL`, checked in production, plus a verified-email requirement. |
| P1 | **Sign-up has no rate limit or bot check.** The login limiter is in memory per process and resets on restart. | `src/app/api/auth/signup/route.ts`; `login/route.ts:12` | Persist attempt counters in the database or KV; add Turnstile to sign-up. |
| P1 | **TTS shells out to macOS `/usr/bin/say`.** This breaks on Linux hosts. | `src/app/api/tts/route.ts:25,62` | Hide it behind a platform check and rely on browser voices in the cloud. |
| OK | **Lectures cannot be read across users.** `lectureDir` checks the id against a regex (`ID`) and resolves it only inside the viewer's own `userDir`. Every route uses `gate()` or `getViewer()`. Admin routes use `gate(…, {admin:true})`. | `src/lib/content/store.ts:49-60`; `src/lib/api.ts:10` | — |
| OK | **Sessions** are HMAC-signed with an httpOnly cookie, and production fails if `SESSION_SECRET` is missing. Entitlements are re-read from the database. | `src/lib/auth/token.ts:13-16` | Rotate `SESSION_SECRET` before launch. |
| OK | **Billing webhook** checks an HMAC signature with a timing-safe compare and rejects the placeholder secret. | `src/app/api/billing/webhook/route.ts` | — |

## 7. Are API keys or secrets exposed?
- `.env.local` and `.data/` are gitignored. Only `.env.example` is tracked.
- Client code reads only `NEXT_PUBLIC_GOOGLE_IMAGE_ENGINE_ID`, which is public by design. No key reaches the browser.
- **P1:** `backups/` contains `env.local.before-gemini-184148`, a copy of the env file with live keys, and two `.data` tarballs holding user data. `backups/` is **not** in `.gitignore`.
  - **Fix:** add `backups/` to `.gitignore`, move the folder out of the repo, and rotate any key it contains if it was ever committed or shared.

## 8. Cost safeguards and rate limits (server-side)
- **Enforced on the server:**
  - per-job and monthly USD caps: `jobs.ts:235-255`, `AI_JOB_BUDGET_USD` and `AI_MONTHLY_BUDGET_USD`, defaulting to $5 and $25;
  - paid providers need `confirmPaid` (`generate/route.ts:45`);
  - `AI_REQUIRE_FREE` and the free-model registry;
  - daily tutor allowance per plan (`tutor/route.ts:110-113`);
  - monthly generation allowance per plan;
  - learned provider quotas (`quota.ts`).
- **Gaps:**
  - **P0, through finding 6.1:** the plan allowances mean nothing while the mock billing gives Advanced to anyone.
  - **P1:** no per-user or per-IP request rate on the tutor, translation or "explain" endpoints, only daily counts.
  - **P1:** the monthly budget counts only usage recorded at a price above $0. With free models costing $0, the only real limit is the provider's free quota, so one abusive account can exhaust it for everyone.
  - **Fix:** a token-bucket limit per user per endpoint, plus a global daily request cap.

## 9. Can it run without your Mac and Ollama?
Partly.
- Generation works with Gemini alone (`AI_PROVIDER=gemini`).
- **Mac or Ollama dependencies:**
  - `/usr/bin/say` TTS;
  - `OLLAMA_*` defaults pointing at `127.0.0.1` (the fallback just fails if it is unreachable);
  - `next.config.ts` adds LAN and Bonjour dev origins (harmless in production);
  - `Start SMLE Study Aid.command`.
- **P1:** in production, set `AI_FALLBACK` so that Ollama is skipped. Two unit tests already fail around the Ollama fallback.

## 10. Can it deploy to Railway with persistent storage?
Yes, with these conditions:
1. Attach a **Railway Volume** and set `SMLE_DATA_DIR=/data`, or whatever the volume is mounted at.
2. Run **exactly one replica**: the JSON database and `worker.lock` are single-writer.
3. Change the start command to `next start -p ${PORT:-3100}`, because Railway injects `PORT`.
4. Set these variables:
   - `NODE_ENV=production`;
   - a fresh `SESSION_SECRET`;
   - `AI_PROVIDER=gemini` with its key;
   - `AI_REQUIRE_FREE=true`;
   - the budget caps;
   - `BILLING_PROVIDER`, but only after finding 6.1 is fixed.
5. Upload the existing `.data` to the volume once, if you want current accounts and lectures there.
   - This needs your explicit authorisation, because it moves private data.
6. Later (P2): move from the JSON file to SQLite on the volume, or Postgres. This is needed for concurrency and backups.

## Priority summary
- **P0:**
  - 6.1, mock billing gives free plans;
  - 6.2, demo and admin seeding in production;
  - 4, false "completed" status.
- **P1:**
  - 2, persistent volume and single replica;
  - 5, gaps in Arabic coverage;
  - 6.3, no production owner;
  - 6.4, sign-up and rate limits;
  - 7, `backups/` not gitignored;
  - 8, per-user rate limits;
  - 9, `say` and Ollama dependencies;
  - 10, `PORT`.
- **P2:**
  - replace the JSON database;
  - add automated backups of `DATA_DIR`;
  - add a translation coverage test.

Lightweight check run: `tsc --noEmit` passes. Unit tests had two failures before this audit, both unrelated to it: item-count scaling, and the Ollama fallback.

## P0 fixes applied (2026-12-02)
- **6.1 Mock billing:** `src/lib/billing/index.ts` `provider()`. In production the mock provider is disabled and checkout returns 503, unless `ALLOW_MOCK_BILLING=true`.
- **6.2 Demo seeding:** `src/lib/db/store.ts`.
  - The seed creates demo users, their subscriptions and the demo discount only when `NODE_ENV=development`.
  - An unreadable `db.json` now raises an error instead of being silently replaced by a fresh database, which would have erased every account.
- **4 False "done":** `src/lib/ai/pipeline.ts` adds a `shortfalls` map, and `run()` reports a section with a shortfall as failed with its reason, so the job ends as `incomplete`. Recorded shortfalls:
  - a failed keyword top-up;
  - slides saved with incomplete recall, with the slide numbers listed.
  - MCQ and game top-ups were already followed by hard minimum checks.
  - Still open: a range-level slide checkpoint is reused when Retry is used, so incomplete-recall slides need "Regenerate" rather than Retry.

## Second pass (2026-12-02): fixes and verified results
**Results:** `tsc --noEmit` passes; unit tests **69/69 pass** (all AI calls mocked); `next build` with `NODE_ENV=production` **passes**. The build ran in a separate folder via `NEXT_DIST_DIR=.next-verify`, which was then deleted.

**Fixes:**
1. **Retry reused invalid results.**
   - `stage()` in `pipeline.ts` now takes an optional `valid` check. A slide range whose cached result has incomplete recall is redone.
   - Inside the redo, slides whose saved explanations pass the recall check are reused, so only the incomplete ones go back to the AI.
   - Other sections were already handled: failed sections write no checkpoint, so Retry reruns them.
2. **Test "item counts…" was a real mismatch.** The generator's `targetsFor` did not apply the validator's study-slide filter. It now counts study slides the same way as `targetCounts`, and the pipeline passes it the raw `ex.pages`.
3. **Test "Ollama fallback" was a real bug.** The daily-quota cooldown re-called the same Gemini model that had just been rate-limited, wasting two extra requests. `provider.ts` now skips models the chain has already tried.
4. **CONFIRMED P0: free upgrades through `/api/billing/change`.** Demo upgrades and downgrades still worked in production. This route is now blocked unless `mockBillingAllowed()` (`src/lib/billing/index.ts`), the same rule checkout uses. Covered by test `tests/unit/p0-billing.test.ts`.
5. **Backups.**
   - `writeDB` takes an hourly rotating snapshot to `DATA_DIR/backups/db-YYYYMMDDHH.json` and keeps 48.
   - `scripts/backup-data.sh` archives the whole `DATA_DIR` to `~/SMLE-backups`, outside the repo, and keeps 14.
   - An unreadable `db.json` stops the server with a message naming the backup folder.

**Verified, no change needed:**
- **Isolation:** `lectureDir` and the `gate()` checks; covered by the test "account isolation".
- **Sessions:** HMAC-signed, httpOnly cookie.
- **Admin routes:** require `gate(…,{admin:true})`.
- **Spending:**
  - per-job and monthly USD caps;
  - `AI_REQUIRE_FREE`;
  - the zero-cost guard (tested);
  - daily tutor and monthly generation allowances.
- **Job resume:**
  - `jobs.json` plus `resumeInterrupted()`;
  - per-slide and per-stage checkpoints;
  - identical requests already in progress share one call;
  - `worker.lock` allows one worker.
  - Tests "interrupted jobs re-queue" and "cached stage is reused" pass.
  - At most the one AI call that was in progress at the moment of interruption is repeated.

**Remaining blockers (not fixed, P1):**
- No per-user or per-IP request rate limit on the tutor, translation or explain endpoints; sign-up has no bot check.
- No owner or admin role in production (`isOwnerUser` works only in development).
- Single-instance JSON database: on Railway it needs one replica and a Volume, with `SMLE_DATA_DIR` pointing at it.
- The start script hard-codes `-p 3100`; Railway needs `PORT`.
- `/usr/bin/say` TTS and the Ollama fallback only work on the Mac.
- Gaps in Arabic coverage (section 5).

## Third pass (2026-12-02): Railway beta readiness, now RESOLVED
- **Deployment:**
  - `npm start` listens on `0.0.0.0:$PORT`;
  - `railway.json` sets the build, start and health check, with 1 replica;
  - `/api/health` checks the volume and the database;
  - every piece of state is under `SMLE_DATA_DIR`;
  - graceful SIGTERM shutdown releases the worker lock;
  - jobs resume on start.
- **Rate limits** (`src/lib/ratelimit.ts`): signup, login, upload, generate, translation and tutor, per user and per IP, adjustable through env.
- **Turnstile** (`src/lib/turnstile.ts`): sign-up check, active when `TURNSTILE_SECRET` is set.
- **Owner:**
  - `scripts/init-owner.mjs` needs shell access, enforces one owner and a 12-character minimum password, and backs up the database first;
  - the `user.owner` flag gives permanent Advanced;
  - the global budget caps still apply;
  - `readDB` reloads the database when it changes outside the server process.
- **Session secret:** production requires at least 32 characters and no placeholder.
- **Mock billing:** production needs the exact phrase, not `true`.
- **Upload checks:** size (`content-length` and body), source file type, and image data URLs (PNG, JPEG or WebP; numeric keys).
- **Logs:** structured, with secrets redacted (`src/lib/log.ts`); `onRequestError` records path, method and error type only.
- **Backups:** `scripts/backup-data.sh` writes to the volume (`<data>/../smle-backups`). Restore is tested on temporary data.

**Verified:**
- `tsc` passes.
- Unit tests: **75/75**, including 7 new security and billing tests.
- `next build` passes.
- `scripts/smoke-prod.sh`: **15/15 PASS** on production mode with temporary storage. It checks:
  - health and a fresh empty database;
  - demo admin refused, role escalation ignored;
  - mock checkout and plan change refused (503);
  - invalid upload rejected (400), anonymous lecture access refused (401);
  - login rate limit (429);
  - no stack traces, no secrets in logs, start and shutdown logs written.

**Remaining:**
- Rate limits live in memory, so they reset on restart.
- One instance only.
- There is no external backup schedule unless Railway volume backups are turned on.
- The Arabic and read-aloud reliability pass is next (see PROJECT_HANDOFF.md).

## Fourth pass (2026-12-02): student-facing reliability
**Arabic:**
- **Coverage:** the translation sections cover every generated section. Rapid revision is stored in `summaries`; diagrams and loops in `atlas`; activities in `games`. Animation and diagram labels are translated.
- **Caching:** the translation memory is keyed by a hash of the English text, so a translation is kept until the content changes.
- **Resume:** skips strings already translated.
- **Fixes:**
  - a job left "running" by a restart now shows as **paused** (resumable);
  - a job with failed strings ends as **incomplete**, not done;
  - strings already being translated by another request are skipped, so there are no duplicate AI calls.
- **UI:** completion is shown only when coverage is 100% (this was already the case).

**Read-aloud:**
- Production uses browser speech only; the Mac `say` route is turned off unless `TTS_SYSTEM_VOICES=true`.
- Unsupported browsers get a clear message instead of a crash.
- The Arabic-voice help text no longer suggests Mac voices when none exist.

**Study content:**
- The Concepts, Atlas, Games, Keywords and Final revision tabs no longer render blank when their section is empty. They show whether the section is still generating, failed (with the reason) or was not generated, and point to Resume / retry. Successful sections are kept.

**Cost:**
- Already in place: generation stage checkpoints, request de-duplication in the provider, translation-memory reuse, and per-lecture usage records (tokens and USD from provider usage metadata) in `db.usage` and on each job.

**Verified:**
- tsc passes.
- Unit tests **78/78**, including `tests/unit/reliability.test.ts`.
- `next build` passes.
- Smoke test **15/15**.

**Not verified (needs a person or a device):**
- RTL layout and actual voice playback, pause and resume on an iPad or phone.
- Whether each game and animation is interactive on every lecture: renderers exist for all 25 game types, but they were not exercised one by one.
- `npm run validate:content` reports gaps in the demo lectures:
  - missing MCQs or flashcards in 2 demo lectures;
  - "invalid page references" pointing at title and closing slides, which the slide filter now hides. This is stale generated data, not a runtime error. Regenerating those lectures clears it.
