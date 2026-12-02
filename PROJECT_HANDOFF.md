# Project Handoff: SMLE Study Aid / Med Nexus (v2 folder)

Read `PRODUCTION_AUDIT.md` first; it holds all findings, evidence and fix history. Don't redo the analysis.

## Run and verify
- Dev: `npm run dev` (port 3100). Data lives in `.data/`, or in `SMLE_DATA_DIR` if set.
- Checks: `npm run typecheck`, `npm run test:unit` (69 tests, AI mocked, no credits used).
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

## Next (P1, in order)
1. Per-user token-bucket rate limit for the tutor, translation, explain and generate endpoints, plus a global daily request cap. Add a bot check to sign-up.
2. Production owner role: `OWNER_EMAIL` plus a verified email (`src/lib/auth/session.ts:isOwnerUser`).
3. Railway setup:
   - start with `next start -p ${PORT:-3100}`;
   - attach a Volume and set `SMLE_DATA_DIR`;
   - run one replica;
   - set `AI_FALLBACK` so Ollama is skipped;
   - guard the `say` TTS behind a platform check.
4. Arabic: map `rapid-revision` in `TRANSLATION_SECTIONS` and add a coverage test against the generator's `SECTIONS`.
5. Later (P2): SQLite or Postgres instead of the JSON database.

## Rules from the owner
- Never commit `.env*` (except `.env.example`), `.data/`, `backups/`, or lecture files.
- Never activate paid AI or billing.
- No live AI calls in tests.
- Make the smallest change that works; no redesigns.
