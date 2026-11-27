# English / Arabic localization handoff

## Current behavior

- Persistent English/العربية selector is available in public navigation, the signed-in application shell, and Settings. It stores an interface-language preference separately from the legacy study profile language and applies `lang` and `dir` to the document root.
- RTL styles cover the main shell, navigation, text alignment and mixed-direction fields. Arabic paragraphs can use RTL while English medical strings retain their natural direction.
- `src/lib/i18n.ts` is the typed English-source/Arabic catalog. `LocaleProvider` owns the persistent locale and document `lang`/`dir`; React components use `useLocale().t()` or `LocalizedText` for messages. It does not rewrite React-managed DOM nodes.
- Legal pages show a notice that Arabic legal wording requires review by qualified counsel. Existing legal content is not represented as approved Arabic legal advice.
- Added an authenticated `POST /api/lectures/[id]/translation` path for on-demand Arabic translation of overview, a slide/page, concepts and interlinks, atlas items, keywords, revision, an individual summary format, activity, flashcard, MCQ or clinical item. The server gets the source from the account-scoped store, checks existing entitlement/provider consent, validates JSON structure, Arabic prose coverage and key facts, and stores a separate per-user translation cache keyed by source revision/locale/section/validator version. Source originals/PDFs are not edited.
- Lecture view can display translated overview, concepts/interlinks, atlas, keywords, final revision, summaries and slide items when valid results exist. Flashcards, MCQs and activities have per-item translation entry points that display a separate Arabic version when validation succeeds. A missing or rejected translation remains clearly unavailable; it is not represented as already translated.

## Files changed for localization

- `src/lib/i18n.ts`, `src/components/i18n/LocaleProvider.tsx`, `LanguageSwitch.tsx`, `LocalizedText.tsx`, `LegalTranslationNotice.tsx`
- `src/lib/prefs.ts`, `src/lib/language-settings.ts`, `src/components/account/LanguagePreferences.tsx`, `src/components/account/Settings.tsx`
- `src/app/layout.tsx`, `src/app/globals.css`, `src/components/public/PublicHeader.tsx`, `src/components/public/LegalPage.tsx`, `src/components/shell/AppShell.tsx`
- `src/app/api/lectures/[id]/translation/route.ts`, `src/components/lecture/LectureView.tsx`, `context.tsx`, `StudyTranslationButton.tsx`, `tabs/Slides.tsx`, `tabs/Summaries.tsx`, `src/components/activities/ActivityRenderer.tsx`, `src/components/quiz/McqPlayer.tsx`, `src/components/flashcards/FlashcardDeck.tsx`, `src/components/hub/Hub.tsx`
- `tests/unit/i18n.test.ts`

## API and preservation rules

Request JSON: `{ "section": string, "itemId"?: string }`; response on success: `{ translated, locale: "ar", status: "generated" | "cached", revision }`. The server does not accept source content from the client. Cache files are separate under `.data/translations/<user>/<lecture>/`. Failed structure/fact validation returns a non-success status and is not cached. Study content translation uses only the existing authorized generation provider and does not change subscription, allowance, referral or billing rules.

## Verification and known limits

- `npm run typecheck` passed; `npm run test:unit` passed 41/41.
- The running authenticated lecture UI displayed Arabic navigation and RTL. A first real slide attempt failed structure validation. A later attempt produced an incomplete translation with untranslated explanation strings and exposed a React client `removeChild` error while replacing slide content. That cache uses the old validator version and is ignored by the tightened validator; originals remain unchanged. The UI now appends translations as a separate display and the validator requires Arabic prose, but a full end-to-end retest after these fixes remains outstanding. Do not claim generated educational content in Arabic is complete.
- The static catalog is a starter coverage set, not proof that every visible phrase on every route is translated. Uncatalogued English currently falls back to its original text. Route-by-route catalog completion and accessibility review remain.
- A live UI test found a React `removeChild` runtime error during slide translation display. The translation display was changed to append a separate Arabic section, and the global DOM text rewriting was removed. The app recovered on reload; verify the latest translation interaction again before relying on it.
- Per-section translation has a size limit and individual translated activities/questions/cards are on demand. Full bulk translation, offline exports in Arabic, and all public/authenticated routes have not been fully audited. Existing generated English content is not translated automatically.
- Automatic translation provider use is consent- and zero-cost-provider-gated. Large model downloads and paid APIs were not enabled. Medical terms, numeric values, units, negation, identifiers, answer indices, and citations are checked conservatively; this may reject otherwise useful output rather than risk altering facts.
- Arabic legal translations need qualified review. Manual QA remains for public navigation, all private routes, iPad/mobile RTL, physical microphone permission and speech, Safari, and generated-content fidelity.
