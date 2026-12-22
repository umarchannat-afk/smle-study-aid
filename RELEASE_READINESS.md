# Release readiness: Med Nexus student beta (updated 2026-12-03)

## Update 2026-12-03: SaaS operations pass
**Implemented**
1. **Email verification and password reset.**
   - Providers: Resend or SMTP, no new dependencies.
   - Tokens are 32-byte random values, stored only as SHA-256 hashes. They are single-use; verification lasts 24 h and reset 1 h. Issuing a new token voids the old one.
   - Every link uses `NEXT_PUBLIC_SITE_URL`, never the request Host header.
   - "Forgot password" gives the same answer and timing whether or not the account exists.
   - Limit: 5 emails per hour per IP, per address and per user.
   - A reset signs the user out on every device (`sessionVersion`).
   - **A live free trial now requires a verified email.**
   - In the UI: a dashboard banner with resend (English and Arabic), `/forgot-password`, `/reset-password` and `/verify-email`.
2. **AI cost analytics** (Admin → AI usage & cost):
   - Per generation: provider and model, tokens in and out, and whether tokens were reported or estimated.
   - Estimated USD and its cost basis, measured duration, sections ok and failed, and retries.
   - Daily (30 days) and monthly (6 months) estimated spend.
   - Remaining global and beta budget, and the average cost per completed pack.
   - Older jobs show "unknown" instead of invented numbers.
   - **Fixed a gap:** the AI tutor and translation previously honoured only the emergency pause. All AI entry points now share `aiSpendBlock()`: pause, monthly budget, beta budget and per-trial cap. Translation re-checks before every batch.
3. **Owner business management** (Admin → Students):
   - Beta invitations (canonical-email match; existing accounts are granted at once) and search with filters.
   - Per-student generation allowance (monthly on a plan, or total trial packs).
   - Mark an email verified, grant, revoke or reset beta access.
   - Plan expiry warnings (7 days or less), and the last 10 generations per student.
   - CSV export (summary, daily, generations, students): pseudonymous, with no emails, names, IPs, feedback text or lecture data, and formula-injection safe.
   - All of these actions are owner-only on the server.
4. **Playwright suite** (`playwright.config.ts`, `tests/e2e/*.spec.ts`), 9 tests covering:
   - registration and verification, and password reset;
   - trial gating, generation, retry without a new allowance, and student isolation;
   - all 15 study sections, flashcards and MCQs, and Arabic RTL;
   - feedback, owner controls versus a student, and spending safeguards.
   - It uses `E2E_FAKE_AI=1` (zero-cost fake model, refused in production), `EMAIL_PROVIDER=file` and a temporary data folder.
5. **CLAUDE.md**: a concise guide for coding agents.

**Actual results (2026-12-03)**
- Typecheck: clean.
- Unit tests: **100/100 pass**. New: `email-auth` (6), `ai-analytics` (3), `owner-business` (3).
- Production build (`NODE_ENV=production NEXT_DIST_DIR=.next-verify npx next build`): **pass**.
- **Playwright: NOT RUN.** The sandbox has no browser binaries and blocks local port binding. The suite typechecks and `npx playwright test --list` lists all 9 tests. Install the browser and run it as documented in CLAUDE.md before relying on it.
- Browser QA (in-app browser, desktop emulation, temporary data, no live AI, no real email):
  - **Email:** sign-up sends the email (dev log and file outbox). A superseded link is rejected, a fresh link verifies once, and the Arabic banner renders RTL.
  - **Password reset:** the forgot form gives a neutral message, the reset form works, a reused link gets 400, and the new password logs in.
  - **Owner tools:** invite (an existing user is granted), per-student allowance, mark verified, the generation-history table, and 4 CSV exports (200, no "@").
  - **Student access:** every new owner action and export returns 403.
  - **Fake-AI generation on an e2e-configured server:** an unverified student gets 403. After verification, the job ends "incomplete" at $0. Retry is free (the claim still lists one lecture) and a second lecture gets 403. Analytics show 11 failed sections, 2 retries, "estimated" tokens and "free tier ($0)".
- **Defects found and fixed during QA:**
  - analytics recorded only one pseudo-section instead of each section's result;
  - the call count was reset on each retry while cost was cumulative;
  - the mock provider was labelled "unknown".

**Not tested in this pass**
- Real Resend or SMTP delivery. The SMTP client is written but has never been exercised against a server.
- Real AI generation, physical devices, and the Playwright suite itself.

**New risks**
- Production with no `EMAIL_PROVIDER` means no verification and no resets, so no trial claims unless you mark students verified by hand.
- Sign-up still answers 409 for an existing email (a small enumeration signal). It is rate-limited and protected by Turnstile.
- SMTP supports only ports 465 (TLS) and 587 (STARTTLS), with AUTH PLAIN only.

**Launch checklist additions**
- Before step 8 of the checklist below: configure email (DEPLOYMENT.md §4b), set `NEXT_PUBLIC_SITE_URL`, then sign up with your own address and confirm that verification and a password reset both work.
- Run `npx playwright install chromium && npm run test:e2e` once on your Mac.

---


Status: **ready for a small invited beta**, once the launch checklist below is complete. The free trial is off by default. Nothing has been deployed or paid for.

## What was implemented in this pass
1. **Free lecture trial**: one complete Advanced study pack per eligible student, with no payment details. Code: `src/lib/beta.ts`, `src/lib/generation-access.ts`.
   - Off by default. The owner turns it on in Admin → Beta & trial.
   - Eligibility is decided on the server. Each of these blocks a claim:
     - demo accounts;
     - revoked users;
     - emergency pause;
     - the beta budget is used up;
     - invitation-only mode without a grant;
     - the human check has not been passed (production or Turnstile);
     - the participant cap is reached;
     - the canonical email was already used (Gmail dots and +tags removed);
     - more than 2 claims from one IP.
   - The claim is atomic, and only one active trial job is allowed per user.
   - Retries and resumes of the bound lecture never use another allowance. If AI is not configured, no claim is consumed.
   - Limits: pages per trial lecture, tokens per trial, spend per trial, the beta budget (capped by `BETA_BUDGET_MAX_USD`), and tutor messages per day.
   - `trialGuard` runs before every model call, alongside the existing per-job and monthly caps, which still apply.
   - Generated content stays readable after the trial ends.
   - Basic, Advanced and owner privileges are unchanged. Mock billing is untouched and still blocked.
   - The marketing page (`data-trial`), the sign-up page and the dashboard banner show whether the trial is open.
2. **Beta dashboard** (Admin → Beta & trial):
   - Stats: students, participants, claimed and completed trials, successful and failed jobs, average cost per lecture, spend, remaining budget, provider failures and rate-limit errors.
   - Owner controls: toggles, emergency pause, invitation-only, limits, and grant/revoke/reset per user.
   - Tables: participants, recent generations, recent errors.
   - Owner-only on the server: students get 403. Data reset is development-only.
3. **Feedback**: a floating button on every app page.
   - Six categories: incorrect explanations, broken animations or games, incorrect MCQ answers, missing content, translation problems, general suggestions.
   - `api/feedback`: signed-in users only, 20 per hour, at most 5000 kept.
   - Admin → Feedback lets you filter, resolve and reopen.
4. **Arabic marketing** on `/ar`: all eight demos show Arabic labels and RTL.
   - Clinical case and Keyword match use static Arabic content.
   - The RTL connector lines in Keyword match were fixed.
   - Coaching hints and the "X of Y" labels are translated.
   - No live AI translation.
5. **Medical-quality filters**:
   - Generated MCQs are rejected when options are duplicates, the explanation is missing, any wrong option lacks a meaningful and distinct reason, or the hint gives away the answer.
   - Diagram edges that point to missing nodes are removed.
   - The existing grounding rules remain: page references are validated and unsupported content is flagged. Content is labelled AI-assisted.
   - These are structural checks only. **They do not establish clinical accuracy.**
6. **Demo content**: the heme-synthesis MCQ file and the malabsorption flashcard file were filled with original synthetic items.
7. **Docs**: DEPLOYMENT.md now covers Turnstile, the AI provider, spending limits, trial activation and emergency shutdown.

## Actual test results (2026-12-02)
| Check | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npm run test:unit` | **88/88 pass** (AI mocked; includes free-trial and medical-quality tests) |
| Production build (`.next-verify`) | pass |
| Production smoke checks | **19/19 pass**, run from the browser against `next start` in production mode with temporary data and no AI. `scripts/smoke-prod.sh` itself could not run in the agent sandbox, which forbids local port binding. Run it yourself before launch. |
| `npm run validate:content` | still fails on known demo-lecture gaps (see risks) |

Browser QA covered the following. All runs were **browser emulation on a Mac** with temporary data and AI disabled or mocked:
- **Trial and abuse controls:**
  - the trial is closed by default and a free upload gets 403;
  - enabling the trial updates the marketing page and sign-up;
  - the page limit returns 413;
  - no claim is consumed when AI is off;
  - the budget ceiling ($500 refused over a $100 ceiling) holds;
  - revoke and pause work.
- **Accounts and access:**
  - account isolation: another user gets 404;
  - students cannot reach admin;
  - an owner-granted plan works.
- **Study pack:**
  - all 15 lecture tabs render;
  - all 25 activity types start without console errors;
  - MCQ hints, "why not" and correct-answer explanations show;
  - flashcards work;
  - the offline tutor cites pages.
- **Persistence:** progress survives logout and a server restart.
- **Feedback:** works through the dialog and the API.
- **Arabic:** RTL, with read-aloud buttons present.
- **Layout:** no horizontal overflow at 375 px or 768 px.

## Not tested
- Real AI generation end to end, including an interrupted and resumed job in the browser. Covered only by unit tests with a fake provider.
- Physical phones and iPads (RTL, touch games, read-aloud voices, Arabic voices).
- Full playthrough of every game to completion.
- Live Turnstile verification. WhatsApp/OG link preview.
- Railway itself: volume, domain, TLS, `railway ssh` owner command.
- Clinical accuracy of any generated or bundled content.

## Remaining risks
- **Single instance, JSON database.** Do not scale beyond one replica. Rate limits reset on restart (budgets do not).
- **No email verification.** Trial abuse is limited by Turnstile, email canonicalization, the IP limit, the participant cap, invitation-only mode and the beta budget. Someone with many emails, IPs and solved challenges could still claim several trials, but always within the beta budget.
- **Token and spend caps are checked before each model call**, so one call can overshoot a trial's cap by at most that call's cost.
- **Cost figures are estimates** from the price table. Compare them with the provider's billing during week 1.
- **Demo lectures are incomplete**: heme has no clinical cases, malabsorption has no MCQs, and some page refs point to hidden slides. No medical content was invented to fill them.
- **Tutor offline fallback** shows the provider's error text in its label (cosmetic).
- **No Playwright suite**: QA was manual browser automation. `smoke-prod.sh` plus unit tests are the regression net.
- **Arabic demo terminology** was written without clinician review.

## Launch checklist
1. `npm run typecheck && npm run test:unit` both pass.
2. `NODE_ENV=production NEXT_DIST_DIR=.next-verify npx next build && sh scripts/smoke-prod.sh` passes (run it outside the sandbox).
3. Railway: one replica, volume at `/data`, and the env vars from DEPLOYMENT.md §3:
   - `SESSION_SECRET` is 32 or more random characters;
   - `AI_REQUIRE_FREE=true` and `AI_FALLBACK=none`;
   - budgets are set;
   - **`ALLOW_MOCK_BILLING` and `DEMO_MODE` are not set**.
4. Custom domain and TLS (§4), Turnstile keys, then a redeploy (§4a).
5. `/api/health` returns `ok:true`. Create the owner with `railway ssh` (§5).
6. As the owner, generate one short lecture. Compare the cost in admin with the provider's usage page.
7. Run a full backup (§6) and download one archive.
8. Admin → Beta & trial: set participants (start at 10–20), beta budget, page and spend limits, and optionally invitation-only. **Enable trial.**
9. Sign up as a test student in a private window. Claim the trial, generate, send feedback. Check the stats.
10. Invite students. Check Feedback and Beta stats daily. Know where **Emergency pause** is (§5d).

## For Codex: maintaining this project
- Read, in order: `PROJECT_HANDOFF.md` (map), `PRODUCTION_AUDIT.md` (history), this file, `DEPLOYMENT.md`. Don't redo audits.
- **Never:**
  - commit `.env*` (except `.env.example`), `.data/`, `db.json`, backups, `_tmp/` or user lectures;
  - make live AI calls in tests (use the fake provider pattern in `tests/unit`);
  - enable mock billing;
  - add an HTTP route that sets `owner` or the admin role;
  - modify the owner's real `.data`.
- Every change to generation access goes through `generationCheck` (start/retry) and `trialGuard`/the job guard (per call). Keep owner bypasses limited to plan allowances, never budgets.
- After changes, run `npm run typecheck`, `npm run test:unit`, the `.next-verify` build and `scripts/smoke-prod.sh`. Add a unit test for each new access rule.
- Next work, by value:
  1. device QA;
  2. complete the demo lectures with reviewed content;
  3. email verification when a free email service is chosen;
  4. persistent rate limits / SQLite before any second instance;
  5. a Playwright suite for the student journey.
