# Marketing Site Handoff: Med Nexus

Public landing pages built inside the existing app. They reuse app components and make no AI calls.

## Public routes
| Route | File | Notes |
|---|---|---|
| `/` | `src/app/page.tsx` | English landing page (`MarketingHome lang="en"`) |
| `/ar` | `src/app/ar/page.tsx` | Arabic landing page, `dir="rtl"` |
| `/demo` | `src/app/demo/*` | Existing full sample lecture, unchanged |
| `/pricing`, `/signup`, `/login`, `/privacy`, `/terms`, `/refunds` | existing | Linked from the nav, CTAs and footer |
| `/robots.txt` | `src/app/robots.ts` | Allows public pages; blocks `/api/` and every app route |
| `/sitemap.xml` | `src/app/sitemap.ts` | Public pages, with hreflang en/ar |
| `/opengraph-image` | `src/app/opengraph-image.tsx` | 1200×630 PNG for WhatsApp and social previews (English only) |

- Authenticated pages are marked noindex/nofollow in `src/app/(app)/layout.tsx`.
- CTAs point to `/dashboard` for signed-in users and to `/signup` for everyone else.
- The previous landing component `src/components/tour/Landing.tsx` is kept but no longer routed.

## Files
- `src/components/marketing/copy.ts`: every string on the site, in English and Arabic. Edit claims here. The access section shows the free-trial offer only while the trial is open (`trialAvailability()`).
- `src/components/marketing/MarketingHome.tsx`: page sections (nav, hero product window, steps, features, demo, visual, exam, languages, devices, access, FAQ, trust, CTA, footer).
- `src/components/marketing/Demos.tsx`: interactive demos built on the real components (McqPlayer, FlashcardDeck, GameLab, LoopPlayer) inside a stubbed `LectureProvider`. The data is synthetic jaundice content from `src/app/demo/jaundice.ts`, and `translateSection` is a local stub.
- `src/app/marketing.css`: `.mk-*` styles, imported in `globals.css`.
  - Tokens are scoped to `.mk-site` and dark only.
  - Rules sit in `@layer components` so Tailwind's responsive utilities still win. Keep new rules inside that layer.
- `src/lib/site.ts`: `SITE_URL`, read from `NEXT_PUBLIC_SITE_URL`. `metadataBase` is set in `src/app/layout.tsx`.

## Feature claims and their sources
Every quantity on the page is taken from code. Update the copy if these change.

| Claim | Source |
|---|---|
| 11 study sections | `SECTIONS` in `src/lib/ai/pipeline.ts` |
| 4–5 explanation styles per point, plus in-depth and simplified versions | slide explanation schema in the pipeline |
| Up to 35 MCQs, 8 clinical cases, 40 flashcards, 40 keywords | `targetsFor()` in `src/lib/ai/pipeline.ts` |
| 2 hints per MCQ, plus a reason for each wrong option | MCQ schema, `McqPlayer` |
| 25 game types | GameLab activity kinds |
| Summaries: master, 5-minute, 60-second, tables, flowcharts, mind map, mnemonics | summaries section |
| Tutor cites slides and draws diagrams | tutor route |
| SMLE hub, question bank, weakness tracking, spaced repetition | `/smle`, `/qbank`, `/weaknesses`, flashcards |
| Plan prices and limits | `DEFAULT_PLANS` in `src/config/plans.ts` |

Rules the copy follows:
- No testimonials, user counts, pass rates, partnerships or endorsements.
- Plans are shown as indicative, with the note "payments not open".
- Limits are stated; nothing is advertised as unlimited.
- The site says the product is AI-assisted, educational only and not for clinical decisions.

## Beta labels and honest limits
- **Arabic** (beta): whole-lecture translation with a coverage meter.
  - Not verified on real iPad or phone hardware.
  - On `/ar` the demos are wrapped in `LocaleOverride locale="ar"`, so the embedded app components (McqPlayer, FlashcardDeck, GameLab, LoopPlayer, Keyword match) show Arabic labels and RTL.
  - The Clinical case and Keyword match demos use static, hand-written Arabic content (`CASE_AR`, `KEYWORDS_AR` in `Demos.tsx`); no live translation. Arabic medical terms were written for the demo and have not been reviewed by a clinician.
- **Read-aloud** (beta): uses the browser's speech engine, so voice quality and Arabic voices depend on the device. Not verified on devices.
- **OG preview:** the image renders at `/opengraph-image`. Its appearance inside WhatsApp has not been tested, because that needs a public URL.

## Early access
Payments are disabled in production. The free `none` plan has 0 generations per month, so a new user cannot generate lectures until the owner grants a plan through the admin config (`changePlan`). The "Get early access" CTA leads to sign-up and does not take payment. Never enable mock billing to work around this.

## Deploying
1. Set `NEXT_PUBLIC_SITE_URL=https://your-domain` before the build. Canonical URLs, the sitemap, robots and OG URLs all depend on it, and it defaults to `http://localhost:3100`.
2. Follow `DEPLOYMENT.md` for everything else.
3. After deploying, paste the URL into WhatsApp or a social card validator to confirm the preview.

## Verified (2026-12-02, local dev)
- Desktop and 375px mobile: no horizontal overflow; the mobile menu opens.
- `/ar` renders RTL with Arabic title, canonical and hreflang.
- All 8 demo tabs render. Hints, translate and flip work. The only network call is `/api/auth/me`.
- Signed-out users see `/signup` and `/login` CTAs, and `/dashboard` redirects them.
- Existing routes still return 200.
- Typecheck is clean, 78 of 78 unit tests pass, and the production build passes.
