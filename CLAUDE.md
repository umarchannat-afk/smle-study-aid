# Med Nexus (SMLE Study Aid): agent instructions

Read this first. For history, see PROJECT_HANDOFF.md → RELEASE_READINESS.md → DEPLOYMENT.md. Do not redo audits.

## Architecture
- Next.js 15 App Router + React 19 + Tailwind v4 + zod. One Node process, **one instance only**.
- DB: one JSON file `<SMLE_DATA_DIR>/db.json` (`src/lib/db/store.ts`). `mutate()` is synchronous, so read-check-write inside one `mutate` is atomic. Jobs: `jobs.json`. Lectures: folders under `user-lectures/`. Bundled demo lectures: `content/lectures/`.
- Auth: HMAC session cookie (`src/lib/auth/token.ts`; payload `{uid, exp, v}`, where `v` = `user.sessionVersion`). Entitlements are always re-read from the DB (`auth/entitlements.ts`). API routes are guarded by `gate()` in `src/lib/api.ts`. The owner is `user.owner` (set only by `scripts/init-owner.mjs`), or `OWNER_EMAIL` in development.
- Email: `src/lib/email.ts` (resend | smtp | log/memory/file for dev and tests). Tokens: `src/lib/auth/email-tokens.ts` (SHA-256 stored, single-use).
- Generation: `src/lib/ai/jobs.ts` (queue, budgets, resume), `pipeline.ts` (sections, checkpoints, validation), `provider.ts` (router, pricing, `MockProvider`), `analytics.ts`.
- Trial and beta: `src/lib/beta.ts` (config, `trialInfo`, `claimTrial`, `trialGuard`, `aiSpendBlock`), `src/lib/generation-access.ts` (single start/retry decision).
- Admin: `src/app/api/admin/config/route.ts` (GET data, POST actions; `OWNER_ONLY` set), `api/admin/export` (CSV), UI in `src/components/admin/*`.
- i18n: `useLocale().t(english)` with the `AR` dictionary in `src/lib/i18n.ts`.

## Commands
```bash
npm run dev                 # port 3100, data in .data/ (the owner's REAL data, do not touch)
npm run typecheck
npm run test:unit           # node:test, AI mocked, temp data dirs
npm run validate:content    # bundled lectures (known gaps: heme clinical, malabsorption MCQs)
NODE_ENV=production NEXT_DIST_DIR=.next-verify npx next build
sh scripts/smoke-prod.sh    # after the build; needs local port binding
npx playwright install chromium && npm run test:e2e   # browser suite, temp data, fake AI, file email outbox
```
- Unit tests: set `SMLE_DATA_DIR` to a `mkdtemp` folder **before** importing app modules (dynamic import in `before()`; top-level await is not supported). Route modules that import `@/lib/api` pull in `next/navigation` and cannot be imported in node tests. Use `@/lib/http` for JSON helpers in public routes.

## Hard rules
- **Never modify real user data**: `.data/`, any `db.json`, `user-lectures/`, or backups. Tests and QA use temporary `SMLE_DATA_DIR` folders only. Never run `reset-demo` against real data.
- **Never commit** `.env*` (except `.env.example`), `.data/`, databases, backups, `_tmp/`, `.next*`, private lectures or credentials.
- **No live AI in tests.** Use `MockProvider`/fake providers, or `E2E_FAKE_AI=1` (refused in production). Override `.env.local` keys with empty values in any server you start for QA.
- **No real emails in tests**: `EMAIL_PROVIDER=memory` (unit) or `file` (e2e). `log`, `memory` and `file` are disabled in production.
- Never enable `ALLOW_MOCK_BILLING` or `DEMO_MODE` in production. Never add a route that sets `owner` or the admin role, or that returns `passwordHash`, `sessionVersion` or tokens.
- New owner-only admin actions go into `OWNER_ONLY`. Exports must stay pseudonymous (`src/lib/admin/export.ts`).

## AI spending safeguards (all server-side)
- Every AI entry point goes through `getProvider(purpose, { userId })`, which returns null when `aiSpendBlock()` fires: emergency pause, monthly budget (`AI_MONTHLY_BUDGET_USD`), beta budget, or per-trial spend cap.
- Generation additionally runs the job `guard` before **every** model call: per-job cap `AI_JOB_BUDGET_USD`, monthly cap, and `trialGuard` (tokens and spend).
- The owner bypasses plan allowances, **never** budgets. The beta budget can't exceed `BETA_BUDGET_MAX_USD`.
- Costs are **estimates** (tokens × `PRICING` in provider.ts; unknown models at the $5/$25 default). Keep analytics labels honest: measured vs reported vs estimated.
- A new AI feature must call `getProvider` with `userId`, record a `UsageEvent` (`costBasis`, `tokensReported`), and respect `aiSpendBlock` between batches.

## Limits to remember
- Single instance. Rate limits are in memory (budgets are persistent). No horizontal scaling without moving off JSON storage.
- Email verification requires `EMAIL_PROVIDER` plus `NEXT_PUBLIC_SITE_URL` in production; without them, trials can't be claimed.
- Automated tests check structure and safety, **not clinical accuracy**.
