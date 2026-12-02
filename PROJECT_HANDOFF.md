# Project Handoff: SMLE Study Aid / Med Nexus (v2 folder)

Read `PRODUCTION_AUDIT.md` first; it holds all findings, evidence and fix history. Don't redo the analysis.

## Run and verify
- Dev: `npm run dev` (port 3100). Data lives in `.data/`, or in `SMLE_DATA_DIR` if set.
- Checks: `npm run typecheck`, `npm run test:unit` (88 tests, AI mocked, no credits used).
- Build without disturbing a running dev server: `NODE_ENV=production NEXT_DIST_DIR=.next-verify npx next build`.
- Backup: `scripts/backup-data.sh`. Automatic DB snapshots go to `.data/backups/`.

## Architecture in brief
- Next.js 15 in a single Node process.
- Database: one JSON file (`src/lib/db/store.ts`). Lectures are folders on disk (`src/lib/content/store.ts`).
- Generation:
  - `src/lib/ai/jobs.ts` holds the queue, budgets and resume logic;
  - `src/lib/ai/pipeline.ts` holds the sections, the `stage()` checkpoints and the `shortfalls` reporting;
  - `src/lib/ai/provider.ts` holds the free-provider router, retries and Ollama fallback.
- Auth: `src/lib/auth/*`. Entitlements are always re-read from the database. Routes are guarded by `gate()` in `src/lib/api.ts`.
- Billing:
  - only a mock provider exists;
  - `mockBillingAllowed()` blocks it in production unless `ALLOW_MOCK_BILLING=true`;
  - Stripe and Moyasar are stubs that stay disabled.

## Done (2026-12-02)
- **P0 fixes:**
  - mock billing (checkout and plan change);
  - demo and admin seeding limited to development;
  - an unreadable database is never replaced.
- **Honest status:** short sections are reported as failed, not done.
- **Retry:** redoes only invalid slide results.
- **Tests:** both failing tests fixed by fixing real bugs (target counts, cooldown re-hitting a model).
- **Backups:** hourly database snapshots and a full-data backup script.
- **Slide view (UI):** one slide at a time, all points listed together.

## Railway beta (done, see DEPLOYMENT.md)
- Rate limits, Turnstile, owner command, secret checks, upload validation, health check, shutdown, logs, volume backups.
- Smoke test: `sh scripts/smoke-prod.sh` after the `.next-verify` build.
- Tests: `tests/unit/beta-security.test.ts`, `tests/unit/p0-billing.test.ts`.

## Marketing site (done, see MARKETING_HANDOFF.md)
- Public landing pages at `/` (English) and `/ar` (Arabic, RTL), with offline interactive demos built on real components and synthetic data.
- SEO: OG image, robots, sitemap, canonical and hreflang. App routes are noindex.
- Set `NEXT_PUBLIC_SITE_URL` before a production build.

## Student beta (done 2026-12-02, see RELEASE_READINESS.md)
- Free trial: `src/lib/beta.ts` (config, eligibility, atomic claim, `trialGuard`), `src/lib/generation-access.ts` (start/retry checks), wired into `api/generate`, `api/lectures`, `ai/jobs.ts`, `auth/entitlements.ts`. Off by default.
- Admin tabs "Beta & trial" and "Feedback" (`src/components/admin/BetaPanel.tsx`; actions in `api/admin/config`).
- Feedback: `api/feedback` + floating button `src/components/shell/FeedbackButton.tsx`.
- Arabic demos on `/ar` fully localized (`LocaleOverride`, `CASE_AR`, `KEYWORDS_AR`).
- Medical-quality filters: `mcqConsistencyProblem`, `sanitizeDiagram` in `src/lib/schema/lecture.ts`.
- Tests: `tests/unit/free-trial.test.ts`, `tests/unit/medical-quality.test.ts`.

## Next
1. Device QA: Arabic RTL and read-aloud on iPad/phone; play every game type once on a real lecture.
2. Complete demo lectures flagged by `npm run validate:content`: heme synthesis has 18 MCQs and no clinical cases; malabsorption has 20 flashcards and no MCQs; some page refs point to hidden title slides.
3. Persist the in-flight translation de-dup across processes if more than one instance is ever used.
4. Test the WhatsApp/OG preview once a public URL exists.
5. Later (P2): rate limits backed by the database; SQLite or Postgres.
