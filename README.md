# SMLE Study Aid

Local Next.js study app for turning medical lecture files into slide explanations, summaries, diagrams, activities, flashcards and questions. The built-in prepared lectures are local course material and are intentionally not public demo content.

## Start the app (Mac, every day)

Double-click **Start SMLE Study Aid.command** in this folder. It checks Node.js and Ollama, starts Ollama if needed, downloads any missing local model, refuses to start a second copy, starts the app on <http://localhost:3100> and opens your browser. Keep its Terminal window open while you study (closing it stops the app; unfinished generation resumes automatically next time).

Terminal alternative: `cd ~/Desktop/SMLE-Study-Aid-Final && npm run dev`

All data (accounts, lectures, generated study guides, checkpoints, progress) is in `.data/` inside this folder (override with `SMLE_DATA_DIR`). Back it up together with `.env.local`.

## How lecture generation works

Upload a PDF/PPTX/DOCX/image on **Upload Lecture** and choose **Save & generate complete guide** or **Quick Study (faster)**. Generation starts automatically (Gemini free tier after you consent, otherwise the local Ollama model). Sections are generated in priority order — overview, high-yield keywords, rapid revision, slide-by-slide explanations, MCQs, detailed summaries/concepts, diagrams and looping animations, flashcards, clinical scenarios, the 25 learning games — and each validated section appears on the lecture page immediately. A failed section is recorded and the next one continues; **Resume / retry failed sections** regenerates only what is missing. Quick Study can be upgraded to the complete guide without regenerating finished sections.

Item counts scale with the real amount of lecture content (35 MCQs / 8 clinical cases / 30–40 flashcards for full-length lectures; fewer for short lectures instead of inventing material). Image-only pages are transcribed by Gemini vision (or the local `qwen2.5vl:7b`) and stay marked for review.

## First-time setup

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env.local`.
3. Set a unique `SESSION_SECRET` (at least 32 characters) and `OWNER_EMAIL` to the email address you will use to create your account.
4. Keep `DEMO_MODE=true` only for local development. Seeded demo sign-in is enabled only when the app runs in development mode.
5. Run `npm install`, then `npm run dev` and open <http://localhost:3100>.
6. Create the normal account whose email matches `OWNER_EMAIL`. That account receives free Advanced access. No payment or demo administrator login is needed.

The owner account is resolved from server configuration and cannot be claimed by changing browser data. This owner grant is deliberately active only while the app runs locally in development mode; do not use it as production identity management. Ordinary user plan checks and allowances remain active. Owner API credentials are encrypted in `.data/ai-config.json` using `SESSION_SECRET`; keep both `.env.local` and `.data` private and backed up.

## AI providers

All AI features (study-guide sections, tutor, flashcards, MCQs, clinical cases, games) go through one OpenAI-compatible provider layer (`src/lib/ai/provider.ts`). Settings live in `.env.local`; every option is listed with a one-line comment in `.env.example`.

### Fast free generation with Google Gemini (default)

1. Open <https://aistudio.google.com/apikey> and click **Create API key** (no card needed). Keep the Google Cloud project **without a billing account**: then the free tier cannot charge you.
2. Open `.env.local` and paste the key after `AI_API_KEY=`. Keep `AI_PROVIDER=gemini`, `AI_MODEL_FAST=gemini-3.5-flash-lite`, `AI_MODEL_QUALITY=gemini-3.8-flash`, `AI_REQUIRE_FREE=true`.
3. Restart the app. On a lecture page, tick the consent box ("my project is on the free tier with no billing; send my lecture text to Google") — until you do, your lectures are generated only on your Mac.

Zero-cost policy: with `AI_REQUIRE_FREE=true` the server refuses any model that is not on the free-tier list before a request is sent, and free models are recorded at $0. On the free tier Google may use submitted text to improve its products, which is why consent is per account and can be turned off at any time.

Speed: every section is its own streamed call that uses only the relevant slide text; up to `AI_CONCURRENCY` (4) calls run at once, all lectures share that pool, and each call has a 60 s limit, a 30 s no-token watchdog and 2 retries with backoff. The lecture page shows live progress (done/total, the model in use, per-section timings) and each finished section appears immediately.

### Ollama on this Mac (automatic fallback, fully offline)

If a hosted call fails for a provider reason (no key, quota, rate limit, outage, stall), the same call is retried on the local model (`AI_FALLBACK=ollama`). Without cloud consent or without a key, everything runs locally.

1. Open the **Ollama** app (`/Applications`). It serves `http://127.0.0.1:11434`.
2. Download the models once: `ollama pull qwen2.5:7b` and `ollama pull qwen2.5vl:7b` (image-only slides).
3. Local generation is free and private but slow (about 20–28 tokens/second on an Apple M5 16 GB; a 30-page lecture takes a few hours). To use only Ollama set `AI_PROVIDER=ollama`.

Every AI response is generated under a JSON Schema, each item is validated, page references are checked and only missing items are re-requested (bounded retries, quality model only on escalation). Rejected items are logged in `.data/user-lectures/<user>/<lecture>/stages/_rejects.log`; per-call timings are in `timings.json` in the same folder.

`AI_JOB_BUDGET_USD` and `AI_MONTHLY_BUDGET_USD` still apply if you ever switch to a paid model (`AI_REQUIRE_FREE=false`); free models cost $0 and never hit those limits.

## Plan preview

When signed in as the configured owner during `npm run dev`, Settings shows a development-only plan preview. It uses a short-lived, HTTP-only cookie to test Basic, Advanced, Lifetime and no-plan access. The control is unavailable outside development and does not alter any other account.

## Checks

`npm run typecheck`, `npm run validate:content`, `npm run test:unit` (includes regression tests for every generation bug found so far), and `npm run test:e2e` are the targeted project checks. Unit tests mock `fetch`: no key, network or model is needed and no provider is called.
