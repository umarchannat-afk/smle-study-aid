# PROGRESS — Umar Channa's SMLE Study Aid

_Last updated: 2026-11-27 — multi-provider zero-cost engine, knowledge base, modes, medical checks_

## Codex continuation — Arabic translation, emphasis and Tutor verification (2026-11-27)

- Tightened slide-translation validation for Arabic negation (including `دون`), Arabic-Indic digits, source structure and key medical terms. A live jaundice lecture slide 4 translation now renders as a separate Arabic section while leaving the uploaded source unchanged.
- Added a per-slide list of bold, underlined, colored and highlighted phrases. Fixed term matching to compare against keyword names rather than incidental words in definitions, so “facilitated” no longer inherits Ligandin's definition. Unmatched phrases have their own contextual Tutor explanation action.
- Added Arabic catalog entries and `t()` wiring for the slide view's controls, phrase audit, warnings and accessible names.
- Verified Arabic Tutor read-aloud controls in Chrome and the context-aware diagram action. The action displayed the existing bilirubin-transport schematic and linked slide 4; novel bitmap generation and external image lookup are not implemented.
- `npm run typecheck`: passed. `npm run test:unit`: passed 50/50.
- Microphone permission in the test browser is denied, so actual speech transcription remains unverified. The Arabic UI catalog is not yet complete across all routes; missing messages still fall back to English. Safari, iPad/mobile viewport and complete route review remain outstanding.

## 2026-11-27 — Master upgrade (P0–P2)

- **P0** Login/logout use full page loads + 20 s request timeouts (fixes "Signing in…" hanging after env/secret changes); background polling stops on 401 and returns to sign-in once. Multi-provider router: Gemini, Groq (free plan, owner-confirmed), OpenRouter (`:free` + `max_price` 0), xAI and Experiential Labs disabled (no verified free API), Ollama last. Per-account per-provider consent re-checked every call. Distinct handling of 401/402/403/413/429-minute/429-day/400-region/5xx/timeouts. Persistent per-model quota + cooldowns (`.data/ai-quota.json`), provider-reported limits learned from 429 bodies and Groq headers. Quality model out of daily quota → fast model, not the slow local one. In-flight dedupe, jittered backoff, tutor capacity reserve. Isolated connection test. Transparent audit re-prices old local-inference costs to $0 (originals kept). Saved-key/SESSION_SECRET rotation bug and `safeNext` open redirect fixed.
- **P1** `knowledge.json` per lecture; final revision, flashcards and games use it instead of the full lecture. Express Revision / Complete / Custom modes; Express MCQs count toward Complete; regenerate selected sections (checkpoints backed up). Checkpoint keys no longer depend on the answering model (legacy keys still found). Sections not run keep their saved content; failed slide chunks keep earlier pages. Robust structured output: JSON repair, per-item salvage, shape coercion; MCQ/keyword top-ups and game repair cached; coverage-driven keyword top-up; clinical clues always valid.
- **P2** Deterministic medical checks (organism class, duplicate options, answer key range) in generation and tutor; Shigella/E. coli regression test. AI Control Centre (admin) with modes, provider controls, quota/usage dashboard.
- Gemini project verified on the **Free Tier** (Google's 429 body: `GenerateRequestsPerMinutePerProjectPerModel-FreeTier`, 15 RPM for 3.5-flash-lite; 3.8-flash 20 requests/day).
- Gram-negative gastroenteritis lecture (36 slides) completed 11/11 and passes every completion check.
- Tests: `npm run test:unit` 35/35; `npx tsc --noEmit` clean.

### Acceptance tests run on 2026-11-27 (real app, synthetic lectures, demo accounts)
| # | Test | Result |
|---|---|---|
| 1 | Owner account login | NOT TESTED (needs the owner's password) |
| 2 | Demo login (button) | PASS — full page load, works even in a hidden browser |
| 3 | Existing lectures accessible | PASS — 5 accounts, all lecture folders intact |
| 4 | Gemini connectivity | PASS — 922 ms (Control Centre test) |
| 5–6 | Groq / OpenRouter | NOT TESTED — no keys configured |
| 7 | Paid routes blocked | PASS — xAI refused server-side; unit tests for paid models |
| 8 | Ollama | PASS — 488 ms |
| 9 | New short lecture (2 slides, Express) | PASS — first content 1.7 s, 15 s total |
| 10/12 | New 24-slide lecture, Complete | PARTIAL — 9/11 in 3 min 51 s, 33 calls, 96k in / 102k out tokens, first content 2.4 s; summaries + clinical failed (causes fixed afterwards, not re-run) |
| 11 | Express | PARTIAL — 4/6 first run; rapid revision passes after the schema fix |
| 13 | Custom sections | PASS |
| 14 | Progressive display | PASS — overview at 2 s while others generate |
| 15–18 | MCQs / flashcards / diagrams / games content | PASS (35 MCQs balanced, keys checked; 40 cards; 6 diagrams, 12 loops; 25 game types). Interactive playback not re-tested |
| 19 | Image-only slide (OCR) | PASS after fixing a normalisation bug that had dropped every OCR result |
| 20 | AI Tutor + follow-up | PASS — correct Winter's formula answer citing p.13, follow-up in context |
| 21–22 | Daily quota / rate limit handling | PASS — real 3.8-flash daily limit moved work to flash-lite; mocked tests |
| 23 | Switch to another free provider | PASS (mocked; no second key) |
| 24 | Local fallback | PASS (real, 2026-11-26 with rejected key) |
| 25–26 | Resume / no regeneration | PASS — Custom re-run used 0 calls |
| 27 | Login with invalid key | PASS (2026-11-26, key genuinely rejected) |
| 28–30 | Storage after logout/restart, isolation | PASS |
| 31 | Launcher | not re-tested (unchanged) |
| 32 | Regression tests | `npm run test:unit` 39/39; Playwright e2e not runnable in this sandbox |

## 2026-11-27 (later) — Complete Arabic study content + working bilingual voiceover

Root causes found
- Slide "Translate to Arabic" failed: the old route sent the whole section JSON (ids, pages, answer indices) and rejected the result if any field changed; its term check was hard-coded to bilirubin vocabulary; one repair attempt; generic error shown.
- Voiceover silent/unreliable: speak() issued in the same tick as cancel() (dropped by Chrome), utterances not kept referenced (Chrome GC → onend never fires), getVoices() empty before "voiceschanged", errors swallowed, pause()/resume() unreliable; it existed only in the tutor. New narration UI also caused a hydration mismatch (fixed: renders after mount).
- Tutor said it "cannot create images": it was never told the app renders diagrams.

What now exists
- `src/lib/translate/engine.ts`: per account+lecture translation memory (`.data/translations/<user>/<lecture>/ar/tm.json`); only human-readable fields are sent (ids, pages, answer indices, enums, crossword answers never); batches with the medical glossary (`glossary.ts`); per-string checks (Arabic present, every number preserved, no omission); failed strings re-requested once; still-failing strings stay English and are counted. Assembled Arabic copies keep the exact shape, so every tab renders Arabic with no per-component work. Whole-lecture job with per-section progress, pause, resume/retry; coverage audit per section.
- Lecture page: English / العربية / Bilingual switch, coverage chip, "ترجمة المحاضرة بالكامل إلى العربية · Translate entire lecture into Arabic". Arabic mode swaps overview, slides, summaries, concepts, atlas, keywords, final revision, games, flashcards, MCQs, clinical cases; Bilingual shows the Arabic version under each English slide.
- Narrator (`src/lib/speech/narrator.ts`) + player (`src/components/speech/NarrationPlayer.tsx`) on tutor answers, every slide, "Listen to this lecture" (highlight, skip slide, resume position), summaries, MCQs (explanation only after answering), flashcards (back only after flip), final revision, animations (narration drives play/pause). Mac `say` fallback at `/api/tts` (execFile, cached per account). Settings → Voice diagnostics with English/Arabic tests.
- Tutor: answers in Arabic automatically when studying in Arabic; draws new labelled diagrams on request (English or Arabic), schema-validated, rendered with the atlas renderer, saved in history.
- Language + voice preferences saved to the account (profile.studyPrefs) and restored on any device; a choice made on the page wins over the loading account copy.

Verified in the real app (2026-11-27)
- Whole synthetic lecture translated in 69 s: 817/817 items (100%), 0 failures; every MCQ kept id, answer index and pages; Arabic MCQ graded correctly with Arabic explanations.
- Jaundice slide 5 (the screenshot failure): 29/29 items translated in 8.5 s; survives logout/login.
- Arabic mode, Bilingual mode, back to English, Arabic interface with dir=rtl, Arabic sidebar/tabs — all checked.
- Owner report: in Chrome the browser's Arabic voice (Majed) spoke one word and stopped (a Chrome/macOS limitation). Fix: Auto now reads Arabic with the Mac voice through /api/tts (full sentences, next sentence prefetched, audio unlocked on the click); English stays on the browser voice. Verified: the Arabic test played its full 5.0 s; slide narration advanced sentence 1 → 2 → 3 continuously. **Owner confirmed on 2026-11-27: the full Arabic test sentence is audible.**
- Speech: browser reported speech running for the English test (Daniel), the Arabic test (Majed) and Arabic slide narration; pause/resume/stop work; Mac fallback produced a 5 s Arabic WAV. Audible output needs the owner's confirmation (the test browser cannot be heard).
- Tutor: English question → Arabic answer (p.2); "ارسم مخططًا…" → drawn 5-node Arabic diagram rendered in the panel.
- Interface catalog: 539 Arabic entries. Not yet audited: every public/legal/admin page string; Safari and iPad not tested.

## 2026-11-27 — iPad version (P0)

Built: LAN access (dev server already listens on all interfaces; `allowedDevOrigins` = this Mac's private IPs + Bonjour name), `/connect` page (iPad URL, QR code, `<mac>.local` name, firewall/guest-Wi-Fi troubleshooting), launcher prints Mac/iPad URLs + terminal QR + Ollama/provider/Mac-voice status and starts Ollama as fallback, Home Screen install (manifest, 180/192/512 icons, Apple web-app meta, viewport-fit cover, safe-area padding), narration: browser speech → automatic Mac-audio fallback per language, Media Session lock-screen controls, honest "paused" when iPadOS interrupts audio, Safari NotAllowed → "press Listen again"; polling stops while the tab is hidden and refreshes on return; section picker below 1024 px; Settings → This device & connection (real checks + server/audio/animation tests).

Tested in the app (Chromium pane through http://192.168.1.109:3100 at iPad sizes — not WebKit; no WebKit browser available to these tools):
| Test | Result |
|---|---|
| Open via Mac network address, /connect QR + Bonjour name | PASS |
| Login over network address (button) | PASS |
| Overflow audit, 15 pages + 5 lecture tabs at 768 / 1024 / 507 px | PASS after fixing one chip row on /smle |
| Section picker, MCQ hint + answer, flashcard flip | PASS |
| Sorting game completed with taps only (6/6) | PASS (other 24 games use the same tap-to-place helper; not each re-tested) |
| Arabic Mac audio played in the browser over Wi-Fi (full 5.0 s) | PASS |
| AI Tutor over Wi-Fi (1.8 s, cited pages) | PASS |
| Physical iPad: Safari audio, touch, Home Screen launch, rotation, keyboard | NEEDS OWNER CONFIRMATION |
| Offline downloads / service worker | NOT IMPLEMENTED — needs HTTPS (local CA on iPad); documented |

Physical-iPad checklist (owner): 1) scan the launcher QR → page opens; 2) sign in; 3) open a lecture, switch sections with the picker; 4) Settings → Test English voice and اختبار الصوت العربي — both audible from the iPad; 5) Listen to this lecture — moves slide to slide; lock screen → Resume works; 6) answer an MCQ, flip a flashcard, play Sorting with taps; 7) rotate portrait/landscape; 8) Share → Add to Home Screen → open from the icon; 9) upload a PDF via the Files picker.

## Current status (read this first)

### Codex continuation — bilingual voice and Arabic localization (2026-11-27)

- Added a persistent English/Arabic interface switch and basic Arabic/RTL shell support, a typed message catalog with unit coverage, and independent device-local interface, speech input, Tutor answer, study content, TTS speed and auto-read preferences.
- Added browser-native English (`en-US`) / Saudi Arabic (`ar-SA`) speech recognition and system TTS controls inside the existing Tutor. Browser recognition may use the browser's speech service; no raw audio is stored by the app. Mixed-language recognition is not guaranteed. No paid API, new provider key, or model download was enabled.
- Reused the existing Tutor request and authorized provider flow for answer-language prompting. Added an account-isolated on-demand translation endpoint/cache for lecture sections and individual study items; originals are not overwritten. Exposed per-item translation for slides, summaries, activities, flashcards, MCQs and clinical questions.
- Added `VOICE_TUTOR_HANDOFF.md` and `LOCALIZATION_HANDOFF.md` with file/contract notes, verification and limitations.
- Verification: `npm run typecheck` passed; `npm run test:unit` passed 41/41. In the live app, Arabic public navigation and private lecture navigation rendered, with RTL on both. Static content remains only partly wired after removing unsafe DOM rewriting. A real slide translation produced incomplete English text and a React client error while replacing slide content; the display now appends separately and translation validation requires Arabic prose with a new cache version. Retest of that latest fix remains outstanding. No real mic, physical device, Safari or iPad test was performed.
- Existing Claude edits to landing/demo/Tutor files and user data were preserved. This is a partial localization catalog; uncatalogued UI and ungenerated Arabic study content remain English and are explicitly not represented as translated.

Project folder: `~/Desktop/SMLE-Study-Aid-Final` (git). Launcher: `Start SMLE Study Aid.command`. App: <http://localhost:3100>.

### Done in this stage
- Root cause of the "54 min / queued / 2 of 11 sections" stall: a fair-scheduling yield after failed sections plus shortest-first picking kept re-running a 4-page lecture whose decision-tree game never validated, so the 29-slide lectures sat queued; and the local model (~25 tok/s, 13–73 s reloads) cannot meet the time targets. Fixed by removing the single-job queue/yield loop and moving to a hosted free provider.
- New provider layer (`src/lib/ai/config.ts`, `provider.ts`): Gemini free tier via the OpenAI-compatible endpoint; streaming; 60 s call limit; 30 s no-token watchdog; 2 retries with backoff (honours Retry-After); shared pool `AI_CONCURRENCY=4`; per-model RPM limiter; unsupported-parameter discovery (json_schema → json_object, thinking level minimal → low → off); automatic Ollama fallback; `AI_REQUIRE_FREE` zero-cost guard enforced in the backend before any request.
- Pipeline (`pipeline.ts`): 11 sections as parallel tasks (overview starts immediately, vision in parallel), each with only its relevant slide text and a prompt cap; fast model first, quality model only on escalation (and for MCQs/clinical); each section persisted the moment it validates; `progress.json` with done/total, model, per-section ms and failure reasons; `timings.json` per call.
- Jobs (`jobs.ts`): every job starts immediately (no "queued" wait), resumes from cached sections after restart, cross-process worker lock.
- Consent: per-account `cloudConsent` (Settings PATCH `/api/auth/me`). Without it, generation and the tutor stay on the local model. Card on the lecture page explains that text goes to Google, free-tier data may be used by Google, and the project must have no billing.
- Live banner (`GenerationBanner.tsx`): polls every 2 s, done/total, model in use, per-section status/timing/failure reason, retry, pause, Quick → Complete upgrade; no-key banner with 3 steps.
- Tutor: typed follow-up questions use the last 6 turns; answers cite pages; conversation saved per account per lecture (`.data/tutor/<user>/<lecture>.json`) and reloaded.
- Tests: `npm run test:unit` 24/24 (adds zero-cost guard, streaming, retry→fallback, watchdog, invalid key, consent gate). `npx tsc --noEmit` clean.

- Fixed: a local Ollama fallback answer was priced as a paid model ($5/$25 per M tokens) whenever Gemini was the configured provider — phantom costs that could trip the $5 per-job stop. Usage now records the answering provider; local models are always $0.
- Fixed: a rejected key / exhausted quota now skips the hosted provider for 10 minutes (no repeated requests carrying lecture text) and the lecture page shows the reason and the fix.
- Owner settings list only supported providers (Anthropic option removed).

### Verified
- Earlier today (until 19:03): Gemini key worked — model list HTTP 200; small calls 1–3 s; a real 4.5k-token slide chunk in 23 s (~194 tok/s).
- 20:55: Google now rejects the key (HTTP 401 "API key not valid", with both `Authorization: Bearer` and `x-goog-api-key`). Cloud generation is blocked until a new key is pasted into `.env.local`; Ollama fallback is active.
- In the real app (demo student account, synthetic 6-page lecture): job started 1 ms after the click; key rejection detected in 2 s and generation moved to the local model; first section (Overview) on screen 18 s after the click; dev-server restart mid-job resumed in 3 s without regenerating finished sections; logout/login keeps lecture, progress and consent; other accounts' lectures return 404 (page, generate, tutor APIs).

### Waiting on the owner
- **Create a new Gemini API key** (the current one is rejected) and paste it after `AI_API_KEY=` in `.env.local`, then restart the app.
- Confirm the Gemini project has no billing account (cannot be read through the API key).
- Authorise (or not) cloud processing of your own private lectures; tests use synthetic lectures until then.
- Rotate the previously pasted Experiential Labs key and the `SESSION_SECRET` (coordinated; see final report).

---

## Earlier history

## Codex continuation (2026-11-26)

- Created a recovery checkpoint before editing the running project.
- Added owner identity from server-only `OWNER_EMAIL`; matching non-demo account gets permanent Advanced entitlements and admin routes without a subscription. Ordinary accounts still use normal plan gates and quotas.
- Owner identity is intentionally development-only for this local prototype; production deployments must use a verified account/identity workflow.
- Owner generation count is unlimited, while the existing monthly provider budget remains and each job now has its own configurable cost stop.
- Added owner-only provider settings with server-side AES-GCM key storage (requires a real `SESSION_SECRET`), plus Anthropic, OpenAI, Gemini and Ollama adapters. Paid connection tests and lecture generation require a cost acknowledgement.
- Added development-only plan preview, enabled only for the configured owner during development.
- Added phrase grouping for adjacent emphasized text runs and `/demo` route. No real course lecture was made public; the route explains that no public synthetic sample is configured.
- Added a Mac setup and provider guide in `README.md`.
- `npm run typecheck`: passed.
- `npm run build`: passed and includes `/demo` plus owner settings routes.
- `npm run test:unit`: passed (5/5).
- `npm run validate:content`: micro gastritis fixture passes; heme synthesis lacks its MCQ bank; pathology malabsorption lacks flashcards and MCQs. Both are reported incomplete by the validator.
- `npm run test:e2e`: not available in this checkout (no Playwright tests/config were found; runner reported “No tests found”).
- Local Ollama is installed but has no downloaded models. No inference was attempted. Paid provider calls were not made.

## Run it
- Dev server: started through the Claude app preview (`.claude/launch.json`, `npm run dev`, port 3100). The sandbox blocks port binding from the shell (needs `sandbox.network.allowLocalBinding: true`).
- Sign in: login page is still in progress. Workaround: in the browser console run `fetch('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({demo:'advanced'})})` (also `basic`, `admin`, `free`).
- Validate content: `node --import tsx scripts/validate-content.ts` (use `node --import tsx`; the `tsx` CLI fails in the sandbox).

## Done (built, typechecks)
- Stack: Next 15.5.4, React 19, TS, Tailwind v4, Zod, pdfjs-dist, JSZip, ts-fsrs, gifenc, @anthropic-ai/sdk 1.8.0.
- Content schema `src/lib/schema/lecture.ts` and validator `src/lib/content/validate.ts`, which checks every §22 completion criterion.
- **Lecture 1 (Microbiology, Gastritis & viral GE) is COMPLETE**: the validator passes every check (40 flashcards, 35+8 MCQs, 25 activity types, 16 loops, 104 sentences explained 4–5 ways, keyword audit 372/376).
- Auth: HMAC session cookie, demo accounts, scrypt passwords. Server JSON DB in `.data/db.json`.
- Entitlements are enforced server-side (`src/config/plans.ts`, `gate()` in `src/lib/api.ts`). Premium flashcards/questions are served only through API routes.
- Mock billing provider with lifecycle and an HMAC-verified webhook. Real providers are disabled stubs.
- Live AI pipeline: staged, Zod-validated with one repair retry, cached per stage, with budget and allowance guards and a job queue (`src/lib/ai/*`, `/api/generate`). The tutor works offline (lecture retrieval) and live.
- Browser extraction for PDF/PPTX/DOCX/images (`src/lib/extract/browser.ts`). Upload page has a queue, honest errors, an editable preview, and save/generate.
- Lecture page with all 13 tabs, a slide viewer and a tutor drawer. Diagram renderer, 8 loop templates with real GIF export, FlashcardDeck (FSRS, swipe/flip/keys/modes/custom cards/Anki CSV), McqPlayer (study/exam, 2 hints, per-option explanations, confidence, clue highlighting, report).
- Pages: dashboard, lectures, upload, revision, atlas, games, keywords, tutor, flashcards, qbank (filters, mock exams, analytics), clinical, weaknesses, smle, progress.
- Activity engine (`src/components/activities/engine.tsx`) and all 25 type files (2 written by me, 23 by agents; final agent check still pending).

## In progress when the session stopped (background agents, may have finished)
- Workflow `build-activity-components`: check that the files in `src/components/activities/types/` typecheck and that `tests/e2e/drivers/part1.ts` and `part2.ts` exist.
- Workflows generating Pathology (`path-malabsorption-diarrhoea`) and Biochemistry (`biochem-heme-synthesis`) content. Run the validator on both.
- Workflow `build-public-account-pages`: landing `/`, `/pricing`, `/login`, `/signup`, `/onboarding`, `/terms`, `/privacy`, `/refunds`, `/settings`, `/admin`.

## Next steps
1. `npx tsc --noEmit` and fix errors. Click through every tab in the preview and check the browser console.
2. Write Playwright tests (`playwright.config.ts`, using `.playwright-browsers` from `PLAYWRIGHT_BROWSERS_PATH`). Cover the 25 activities using the drivers, flashcards, MCQs, entitlement 403s, pricing $10/$20, upload of invalid/corrupted files, and progress persistence. The shell cannot reach localhost:3100 yet, so the user must allow local binding first.
3. `/demo` page and a synthetic public demo lecture (original content).
4. Docs: README (Mac setup), ARCHITECTURE, DATABASE (`db/schema.sql`), AI provider setup, COST + monetisation, DEPLOYMENT, COMPETITOR_ANALYSIS.md (the nibmed.com report is in the session transcript), PROJECT_SPEC.md.
5. Git: the sandbox blocks creating `.git` in this app-made folder. Move the project to a real folder, then `git init` and commit.

## Known limitations
- Browser PDF extraction does not detect underlines; the Python dev tool does. Colour detection is approximate.
- No OCR without live AI (scanned pages are flagged for review).
- Mock billing only.

## 2026-11-27 — Med Nexus SMLE Aid update (commits 3296cce … 86624a3)
Done and tested once each (unit tests 61/61, typecheck clean, checked in the browser at 375 px and 1024 px, English and Arabic):
- **Loop labels** wrap and pills size to their text inside the 480×300 frame (no clipped words). **Diagram arrows** always point source → target; wider row spacing (the glycogen "Organ-Specific Glycogenolysis Fate" diagram now renders 4/4 arrows correctly).
- **Raw LaTeX** (`$\alpha$`, `CO$_2$`, `\rightarrow`) becomes symbols in study text, tutor answers and narration (`src/lib/text/math.ts`); prompts forbid LaTeX.
- **MCQ "When this answer would be correct"** must describe a different situation; repeats of "why not" are rejected during generation and hidden in the player.
- **Tutor draws on its own**: picture requests (pic, photo, image, diagram, Arabic رسم/صورة…) draw a diagram (live) or attach the closest lecture diagram (offline); process/comparison questions get the matching lecture diagram automatically with no extra AI call.
- **Branding** renamed to Med Nexus SMLE Aid (titles, manifest, headers, legal pages, launcher text). Database ids unchanged.
- **New landing page** (`src/components/tour/Landing.tsx`) and **one reusable FeatureTour** (`src/components/tour/FeatureTour.tsx`, content in `content.ts`): 15 features, every state, prepared bilingual sample content, dark-mode preview, no AI calls or login. The first dashboard visit opens the tour once ("Replay the feature tour" reopens it). Codex's landing is kept in `backups/landing-page.codex.tsx.bak`.
- **Public demo** (`/demo`, Codex's content) is fully Arabic without login; the flashcard deck now follows the interface language.

Deferred (optional):
- Real attributed medical images for the tutor (e.g. Wikimedia Commons search with licence and source shown). Needs an external search service, relevance checks and a privacy decision about sending queries out.
- Offline downloads / HTTPS on the iPad, and the physical-iPad and Safari (WebKit) checks.
- A few remaining English interface strings outside the demo and tour; renaming the launcher file itself (`Start SMLE Study Aid.command`).

## Planned (after the guest upload system passes end-to-end testing) — Smart Active Recall upgrade
Not implemented yet. Upgrade Quick Active Recall to cover every distinct examinable fact in red, bold, coloured, highlighted and underlined slide content; slide headings are context only, never standalone questions. Priority: red and highlighted = very high; underlined, bold and other meaningful colours = high. Remove the fixed two-question limit. Answers hidden by default, two progressive hints, reveal answer, Remembered / Needs revision tracking with counts, previous / next / restart (reference: "Smart active recall" card, e.g. 1/15). Reuse the existing extraction emphasis data and cached knowledge to minimise AI use; apply to existing and future lectures.
