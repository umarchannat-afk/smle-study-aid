# SMLE Study Aid

Local Next.js study app for turning medical lecture files into slide explanations, summaries, diagrams, activities, flashcards and questions. The built-in prepared lectures are local course material and are intentionally not public demo content.

## Start the app (Mac, every day)

Double-click **Start SMLE Study Aid.command** in this folder. It checks Node.js and Ollama, starts Ollama if needed, downloads any missing local model, refuses to start a second copy, starts the app on <http://localhost:3100> and opens your browser. Keep its Terminal window open while you study (closing it stops the app; unfinished generation resumes automatically next time).

Terminal alternative: `cd ~/Desktop/SMLE-Study-Aid-Final && npm run dev`

All data (accounts, lectures, generated study guides, checkpoints, progress) is in `.data/` inside this folder (override with `SMLE_DATA_DIR`). Back it up together with `.env.local`.

## How lecture generation works

Upload a PDF/PPTX/DOCX/image on **Upload Lecture** and choose **Save & generate complete guide** or **Quick Study (faster)**. With the free local provider (Ollama) generation starts automatically; lecture text never leaves your Mac. Sections are generated in priority order — overview, high-yield keywords, rapid revision, slide-by-slide explanations, MCQs, detailed summaries/concepts, diagrams and looping animations, flashcards, clinical scenarios, the 25 learning games — and each validated section appears on the lecture page immediately. A failed section is recorded and the next one continues; **Resume / retry failed sections** regenerates only what is missing. Quick Study can be upgraded to the complete guide without regenerating finished sections.

Every AI response is generated under a JSON Schema (Ollama structured outputs), each item is validated individually, page references are checked, duplicates are dropped and only missing items are re-requested (bounded retries). Item counts scale with the real amount of lecture content (35 MCQs / 8 clinical cases / 30–40 flashcards for full-length lectures; fewer for short lectures instead of inventing material). Image-only pages are transcribed by the local vision model (`OLLAMA_VISION_MODEL`, default `qwen2.5vl:7b`) and stay marked for review.

## First-time setup

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env.local`.
3. Set a unique `SESSION_SECRET` (at least 32 characters) and `OWNER_EMAIL` to the email address you will use to create your account.
4. Keep `DEMO_MODE=true` only for local development. Seeded demo sign-in is enabled only when the app runs in development mode.
5. Run `npm install`, then `npm run dev` and open <http://localhost:3100>.
6. Create the normal account whose email matches `OWNER_EMAIL`. That account receives free Advanced access. No payment or demo administrator login is needed.

The owner account is resolved from server configuration and cannot be claimed by changing browser data. This owner grant is deliberately active only while the app runs locally in development mode; do not use it as production identity management. Ordinary user plan checks and allowances remain active. Owner API credentials are encrypted in `.data/ai-config.json` using `SESSION_SECRET`; keep both `.env.local` and `.data` private and backed up.

## AI providers

Open **Settings → Owner controls** to select a provider, enter a key, set the model and test connectivity. Keys are sent only to the local server, encrypted at rest, omitted from responses and not written to browser storage. Set a real `SESSION_SECRET` before saving a key. Alternatively configure provider environment variables in `.env.local`.

Supported adapters: Anthropic API, OpenAI API, Google Gemini API and local Ollama. Ollama makes requests to the configured local server and has no per-call API fee. Download a model first and keep Ollama running. Codex CLI and Claude Code subscription sign-in are not used as API credentials; this app does not copy or impersonate their authentication. Use those tools directly for personal local coding or generation workflows instead.

### Free local generation with Ollama (recommended for personal use)

1. Open the **Ollama** app (installed in `/Applications`). It serves `http://127.0.0.1:11434`.
2. Download the model once (about 4.7 GB): `ollama pull qwen2.5:7b`
3. In `.env.local` set:
   ```
   AI_PROVIDER=ollama
   OLLAMA_BASE_URL=http://127.0.0.1:11434
   OLLAMA_MODEL=qwen2.5:7b
   OLLAMA_NUM_CTX=16384
   ```
4. Restart the app (`Ctrl+C`, then `npm run dev`). The lecture page shows **Generate study guide** enabled and no cost warning.

Local generation is free but slow: on an Apple M5 with 16 GB it produces roughly 15–20 tokens/second, so a 5-page section takes tens of minutes and a 30-page lecture can take a few hours. Jobs run in the background, save each finished stage, and **Retry** resumes from the last completed stage. Smaller local models give shorter, simpler explanations than cloud models; every item is still schema-validated and nothing invalid is saved as "generated". Rejected items are logged in `.data/user-lectures/<user>/<lecture>/stages/_rejects.log`.

If generation says Ollama is unreachable, open the Ollama app. If it says the model is not installed, run the `ollama pull` command above.

Paid-provider connection tests require a separate acknowledgement. Generation requires an acknowledgement before sending lecture content to the provider. `AI_JOB_BUDGET_USD` limits a single job and `AI_MONTHLY_BUDGET_USD` limits all AI usage, including owner use. These limits protect real provider costs; owner status removes only app subscription and generation-count restrictions.

## Plan preview

When signed in as the configured owner during `npm run dev`, Settings shows a development-only plan preview. It uses a short-lived, HTTP-only cookie to test Basic, Advanced, Lifetime and no-plan access. The control is unavailable outside development and does not alter any other account.

## Checks

`npm run typecheck`, `npm run validate:content`, `npm run test:unit` (includes regression tests for every generation bug found so far), and `npm run test:e2e` are the targeted project checks. Live provider generation is not run by tests. Use Ollama for no-per-call-cost local generation; keep paid provider requests within the displayed budget.
