# Med Nexus SMLE Aid

> **Upload. Understand. Practice. Master.**

Free, local-first AI study aid for SMLE students. Drop in any medical lecture — PDF, PPTX, DOCX or image — and get slide explanations, revision sheets, animated diagrams, 25 learning games, flashcards, MCQs, clinical cases, bilingual EN/AR voice narration, and a slide-cited AI tutor. Built by Umar Channa.

**Hackathon judges:** run `npm run dev` and open `/judge` for a 3-minute tour (no login, no API key, no AI call).

**New and strongest: Class Pulse** (first step of `/judge`, and a section in every lecture). What is the whole class sure about, but wrong? Every student has the same guide, answers the quick questions, taps how sure they are, and sends one short code in the class WhatsApp group. The teacher pastes the whole chat and sees: "Start with slide 4. About 27 of 39 students were certain, and wrong", with the wrong answer most of them chose, the right one, and the slide. Slides: [Slides/Med-Nexus-Slides.pdf](Slides/Med-Nexus-Slides.pdf).
- No server, no accounts, no AI. The code holds no name, and one answer in five inside it is replaced at random, so no single answer can be proved. The random part is taken out again for the class (randomised response). For a class of 40 the counts are right to about 3 students.
- The result stays closed until 5 students have sent a code. In a group chat people still see who sent a message, so a student can also send the code straight to the teacher.
- The teacher can keep a result and compare it after teaching (then and now), and copy a short teaching note, for example for the "Course Improvement Plan" part of a course report.
- Why "certain but wrong" comes first: according to PubMed, mistakes made with high confidence are corrected more readily than other mistakes when students get feedback (Metcalfe 2017, [doi:10.1146/annurev-psych-010416-044022](https://doi.org/10.1146/annurev-psych-010416-044022)), but they are also more likely to come back if the right answer is forgotten (Butler 2011, [doi:10.3758/s13423-011-0173-y](https://doi.org/10.3758/s13423-011-0173-y)). So teach them first, and ask again a week later.
- Limits: only the quick questions count, not the clinical ones. Everybody needs the same copy of the guide. It has not been tried with a real class yet. Code: `src/lib/class-pulse.ts`, tests: `tests/unit/class-pulse.test.ts`.

**Also only here: the Arabic Patient Room** (`/patient-room`). The patient answers in everyday Saudi Arabic, the student has 8 questions and then writes the note in English. The review shows which danger signs were never asked, lost, or changed in translation (for example «جلطة في القلب», a heart attack, written as “stroke”). Three prepared patients, no AI. The note is checked by matching words, so it can be wrong and the student can correct it. The Arabic is an AI draft and still needs a check by a native-speaking clinician.

Local Next.js study app for turning medical lecture files into slide explanations, summaries, diagrams, activities, flashcards and questions. The built-in prepared lectures are local course material and are intentionally not public demo content.

## Free for everyone: the open edition

`npm run build:public` turns the same app into a plain website (`public-edition/site`) that any free host, for example GitHub Pages, can serve. It has no server and no accounts. Every student uses their own free Google AI key, so nobody can use up anybody else's allowance and running it costs nothing. How to put it online, what is different and what to watch: [`public-edition/README.md`](public-edition/README.md).

## Share a guide with classmates

On a finished lecture, **Share with classmates** saves the whole guide as one small `.mednexus` file. A classmate opens it under **My Lectures → Open a shared guide**, on their own copy of the app or on the open edition, and studies at once: it uses no AI. The file holds the guide and the lecture's text, not the original slides and not your answers. Only share lectures you are allowed to share.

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

## Use it on your iPad (same Wi-Fi)

1. Start the app on the Mac with **Start SMLE Study Aid.command**. Its window shows the **iPad address** (for example `http://192.168.1.109:3100`) and a **QR code**; the same is at `http://localhost:3100/connect` on the Mac and in Settings → *This device & connection*.
2. On the iPad, scan the QR code with the Camera (or type the address in Safari). The address can change after the Mac restarts — `http://<your-mac-name>.local:3100` usually keeps working.
3. Sign in with your usual account: the iPad uses the same server, database, lectures, translations and progress as the Mac.
4. Install: Safari → Share → **Add to Home Screen**. It opens full-screen with the app icon.
5. Read-aloud: English uses the iPad's own voice; Arabic (and any voice the iPad lacks) is spoken by the Mac's voices, generated on the Mac and **played on the iPad's speaker/headphones**. If the browser voice fails, the app switches to the Mac voice automatically.

If the iPad cannot connect: same Wi-Fi (not a guest network), allow incoming connections for `node` in System Settings → Network → Firewall → Options (do not turn the firewall off), keep the launcher window open and the Mac awake. The app is reachable only on your local network; Ollama and AI keys stay on the Mac.

Limits: offline downloads need HTTPS, which a plain Wi-Fi address does not provide — study while the Mac is on. Safari may pause narration when the screen locks or you switch apps (press Resume).

## AI providers (zero-cost, multi-provider)

All AI features go through one router (`src/lib/ai/provider.ts`) with a capability registry (`src/lib/ai/registry.ts`), owner settings (`.data/ai-settings.json`) and a persistent quota/cooldown tracker (`.data/ai-quota.json`). Keys live only in `.env.local` (never committed, never sent to the browser); every option is documented in `.env.example`.

| Provider | Default models | Zero-cost guarantee | Status by default |
|---|---|---|---|
| Google Gemini | A ladder of free models on one key: gemini-3.5-flash-lite and gemini-3.1-flash-lite (fast, about 500 requests/day each), gemini-3.8-flash, gemini-3.6-flash, gemini-helium and gemini-4-hydrogen (quality, about 20/day each), gemma-4-26b-a4b-it and gemma-4-31b-it (backup, slow, about 14,400/day each) | Free tier only; project must have no billing (verified from Google's FreeTier quota errors) | on |
| Groq | openai/gpt-oss-20b, openai/gpt-oss-120b (qwen/qwen3.8-27b for images) | Free plan; you confirm "no payment method" in the AI Control Centre (Groq gives no machine check) | needs key + confirmation |
| OpenRouter | openrouter/free | Only `:free` routes, no paid fallback list, every request capped with `max_price` 0 | needs key; last cloud backup |
| xAI Grok | — | No free API tier → refused | disabled |
| Experiential Labs | — | Not verified free | disabled |
| Ollama (this Mac) | qwen2.5:7b, qwen2.5vl:7b (images), qwen2.5:3b | Local, $0 | always available |

How routing works: each account ticks which cloud providers may receive its lecture text (lecture page → "Free cloud AI"). For every call the router walks only those providers, in the order set by the Control Centre mode (Auto, Fastest, Highest quality, Lowest quota use, Local only, Manual), then falls back to Ollama. Consent is re-checked before every call. A per-minute 429 waits the provider's hinted delay; a used-up daily quota puts only that model in cooldown until the provider's reset (Gemini: midnight Pacific) and its work moves to the next free model on the same key (`role` in `registry.ts`: fast → backup → quality for normal work, quality → fast → backup for MCQs and clinical cases); a rejected key, 402 payment request, 403 or region error skips the provider; 5xx/timeouts/stalls retry with jittered backoff. Groq requests are fitted into its 8K tokens/minute free limit and use non-streamed structured output. Identical requests in flight are sent once; generation leaves 2 requests/minute free for the tutor.

**AI Control Centre** (Settings, owner/administrator only): provider status, eligibility with reasons, free-plan confirmation, model choice, isolated one-request connection test, cooldown reset, requests/tokens today, remaining allowance (marked estimated or provider-reported), reset times, actual external cost.

### Add a provider key safely
1. Create the key on the provider's site (Gemini: <https://aistudio.google.com/apikey>; Groq: <https://console.groq.com/keys>; OpenRouter: <https://openrouter.ai/keys>). Keep accounts on free plans without a payment method.
2. Paste it in `.env.local` (`AI_API_KEY=` for Gemini, `GROQ_API_KEY=`, `OPENROUTER_API_KEY=`). Never paste keys in chat, screenshots or commits.
3. Restart the app. For Groq, tick "free plan" in the AI Control Centre. Then tick the provider on a lecture page.

## Generation modes
- **Express Revision** — overview, high-yield keywords, five-minute/sixty-second summaries, summary formats (mechanisms, comparisons), 10 MCQs, final revision. Upgrade to Complete later; finished work (including the 10 MCQs) is reused.
- **Complete Study Guide** — all 11 sections.
- **Custom** — on a lecture, "Generate or regenerate only some sections": generate missing parts of chosen sections, or regenerate them (old checkpoints are moved to `stages/_replaced-…`, current content stays until the new version validates).

Every section is checkpointed; a retry or resume never repeats finished calls (checkpoint keys do not depend on which provider answered). Items that passed validation are banked, so a second try only asks for the missing ones. When every free model is used up, the job waits (`status: "waiting"`, `resumeAt`) and continues by itself after the reset, also after a restart. Learning games the AI did not return are built from the finished guide without AI (`src/lib/content/guide-games.ts`). A per-lecture knowledge base (`knowledge.json`: page terms, essentials, keywords with page references, master summary, review flags) is built once and reused by final revision, flashcards and learning games instead of re-sending the lecture.

## Medical accuracy checks
Deterministic checks (no AI calls) reject generated items that misclassify organisms (e.g. calling Shigella or E. coli viruses), have duplicate options or an answer key outside the options; rejected items are re-requested. Tutor answers that fail the check get a visible correction and are flagged for review. Content keeps its provenance (lecture / simplified / supplementary / review).

## Plan preview

When signed in as the configured owner during `npm run dev`, Settings shows a development-only plan preview. It uses a short-lived, HTTP-only cookie to test Basic, Advanced, Lifetime and no-plan access. The control is unavailable outside development and does not alter any other account.

## Checks

`npm run typecheck`, `npm run validate:content`, `npm run test:unit` (includes regression tests for every generation bug found so far), and `npm run test:e2e` are the targeted project checks. Unit tests mock `fetch`: no key, network or model is needed and no provider is called.
