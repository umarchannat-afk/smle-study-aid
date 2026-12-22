# Med Nexus (SMLE Study Aid): agent instructions

Read this first. For history, see PROJECT_HANDOFF.md → RELEASE_READINESS.md → DEPLOYMENT.md. Do not redo audits.

## Architecture
- Next.js 15 App Router + React 19 + Tailwind v4 + zod. One Node process, **one instance only**.
- DB: one JSON file `<SMLE_DATA_DIR>/db.json` (`src/lib/db/store.ts`). `mutate()` is synchronous, so read-check-write inside one `mutate` is atomic. Jobs: `jobs.json`. Lectures: folders under `user-lectures/`. Bundled demo lectures: `content/lectures/`.
- Auth: HMAC session cookie (`src/lib/auth/token.ts`; payload `{uid, exp, v}`, where `v` = `user.sessionVersion`). Entitlements are always re-read from the DB (`auth/session.ts`). The app is free for everyone; uploads and generation are for the owner and admins (`canUpload`). API routes are guarded by `gate()` in `src/lib/api.ts`. The owner is `OWNER_EMAIL` (`auth/owner.ts`); production also needs `OWNER_GRANT=true`, and a confirmed email when an email provider is set.
- Email: `src/lib/email.ts` (resend | smtp | log/memory/file for dev and tests). Tokens: `src/lib/auth/email-tokens.ts` (SHA-256 stored, single-use).
- Generation: `src/lib/ai/jobs.ts` (queue, budgets, resume, `waiting` jobs that continue by themselves after a quota reset), `pipeline.ts` (sections, checkpoints, validation, item banks), `provider.ts` (router, pricing, `MockProvider`).
- Free models: `src/lib/ai/registry.ts` holds one row per model with its `role` (fast | quality | backup) and free limits; `ladder()` in `provider.ts` walks them, and `quota.ts` remembers use and cooldowns per model. Add a model there only after checking that it is free on the provider's own pricing page. Never rotate several accounts or projects of one provider: that breaks their terms.
- Missing learning games are built from the finished guide without AI: `src/lib/content/guide-games.ts`.
- Spending: `src/lib/spend.ts` (`aiSpendBlock`: `AI_PAUSED` and the monthly budget). Rate limits: `src/lib/ratelimit.ts`.
- Arabic Patient Room: `src/lib/patient-room/` (cases + word-based note check, no AI), page `/patient-room`. Public 3-minute tour: `/judge`.
- Guide files (`.mednexus`): `src/lib/content/share.ts` packs and checks them, routes `api/lectures/[id]/share` and `api/lectures/open-guide`. A guide from a file is untrusted input: everything goes through the zod schemas there.
- Open edition (no server, each student's own key): `public-edition/`, read its README.md first. It runs the code of `src/` in the browser, so shared code must not need more of Node than `public-edition/src/shims` and `storage.ts` offer; `npm run typecheck` and `npm run build:public` show it when it does.
- Admin: `src/app/api/admin/config/route.ts` (GET data, POST actions), UI in `src/components/admin/*`.
- i18n: `useLocale().t(english)` with the `AR` dictionary in `src/lib/i18n.ts`.

## Commands
```bash
npm run dev                 # port 3100, data in .data/ (the owner's REAL data, do not touch)
npm run typecheck
npm run test:unit           # node:test, AI mocked, temp data dirs
npm run validate:content    # bundled lectures (known gaps: heme clinical, malabsorption MCQs)
NODE_ENV=production npx next build
sh scripts/smoke-prod.sh    # after the build; needs local port binding
npm run build:public        # the open edition, into public-edition/site (add "-- --serve" to try it)
npx playwright install chromium && npm run test:e2e   # browser suite, temp data, fake AI, file email outbox
```
- Unit tests: set `SMLE_DATA_DIR` to a `mkdtemp` folder **before** importing app modules (dynamic import in `before()`; top-level await is not supported). Route modules that import `@/lib/api` pull in `next/navigation` and cannot be imported in node tests. Use `@/lib/http` for JSON helpers in public routes.

## Hard rules
- **Never modify real user data**: `.data/`, any `db.json`, `user-lectures/`, or backups. Tests and QA use temporary `SMLE_DATA_DIR` folders only. Never run `reset-demo` against real data.
- **Never commit** `.env*` (except `.env.example`), `.data/`, databases, backups, `_tmp/`, `.next*`, private lectures or credentials.
- **Nothing private in the open edition.** The bundled course lectures, `public/lecture-assets`, keys and user data must never be in `public-edition/site`; `build.mjs` stops if they are.
- **No live AI in tests.** Use `MockProvider`/fake providers. Override `.env.local` keys with empty values in any server you start for QA.
- **No real emails in tests**: `EMAIL_PROVIDER=memory` (unit) or `file` (e2e). `log`, `memory` and `file` are disabled in production.
- Never enable `ALLOW_MOCK_BILLING` or `DEMO_MODE` in production. Never add a route that sets `owner` or the admin role, or that returns `passwordHash`, `sessionVersion` or tokens.

## AI spending safeguards (all server-side)
- Every AI entry point goes through `getProvider(purpose)`, which returns null when `aiSpendBlock()` fires: `AI_PAUSED=true` or the monthly budget (`AI_MONTHLY_BUDGET_USD`).
- Generation additionally runs the job `guard` before **every** model call: per-job cap `AI_JOB_BUDGET_USD` and the monthly cap.
- The owner bypasses plan allowances, **never** budgets.
- Costs are **estimates** (tokens × `PRICING` in provider.ts; unknown models at the $5/$25 default). Keep analytics labels honest: measured vs reported vs estimated.
- A new AI feature must call `getProvider`, record a `UsageEvent`, and respect `aiSpendBlock` between batches.

## Limits to remember
- Single instance. Rate limits are in memory (budgets are persistent). No horizontal scaling without moving off JSON storage.
- Email verification requires `EMAIL_PROVIDER` plus `NEXT_PUBLIC_SITE_URL` in production; without them no verification or reset email is sent, and the "Forgot your password?" link is hidden.
- Automated tests check structure and safety, **not clinical accuracy**.
