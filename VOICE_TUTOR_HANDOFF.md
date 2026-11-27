# Bilingual Voice Tutor handoff

## Implemented

- Added a microphone control to the existing Tutor input. It starts only after a student presses it, shows a live recording indicator and elapsed time, places editable final/interim text in the input, and supports stop/cancel without submitting automatically. Typed questions remain available.
- Uses browser `SpeechRecognition` / `webkitSpeechRecognition` when present. The selected recognition locale is English (`en-US`) or Saudi Arabic (`ar-SA`); automatic mixed-language recognition is not claimed. Actual language quality depends on the browser's speech service.
- Added independent Tutor answer-language selection (English, Arabic with key English terms, or both) to the existing `/api/tutor` path. Existing authorized Tutor providers and entitlement/quota checks are reused; no new provider or key was added.
- Added response read-aloud, replay, pause/resume, stop, English/Arabic/both playback selection, language-matched system voice when available, and 0.75×–2× speed. Raw Markdown/URLs are stripped before speech. Auto-read of new Tutor replies is opt-in and saved with local preferences.
- Releases recognition and speech playback on Tutor unmount. The browser may send speech to its configured recognition service; the app does not persist raw recordings.

## Modified files and contracts

- `src/components/tutor/TutorPanel.tsx` — voice controls, editable transcript, TTS and existing Tutor pipeline integration. Tutor POST now includes optional `answerLanguage: "en" | "ar" | "both"`.
- `src/app/api/tutor/route.ts` — incorporates the selected answer language in the existing Tutor prompt; no billing or entitlement rules changed.
- `src/lib/language-settings.ts` — device-local voice and answer preferences shared with localization.
- `src/components/account/LanguagePreferences.tsx` — opt-in automatic read-aloud and study language controls.
- `src/lib/i18n.ts`, `src/components/i18n/*`, `src/lib/prefs.ts`, `src/app/layout.tsx` — language switch labels, translation catalog and shared preferences.
- `src/app/globals.css` — RTL and mixed-direction layout support.
- `VOICE_TUTOR_HANDOFF.md` and `LOCALIZATION_HANDOFF.md` — handoff details.

## Configuration and costs

No additional provider key, paid API, model download, or audio storage is configured. Browser speech recognition availability and processing location are browser-dependent; Chrome's support is not evidence that audio is processed locally. If unsupported, the typed input continues to work. Arabic TTS voices depend on voices installed by the device/browser.

## Verification performed

- `npm run typecheck` — passed after implementation.
- `npm run test:unit` — passed, 41/41 tests.
- Inspected the running `http://localhost:3100` project and authenticated jaundice lecture in Chrome. Confirmed Arabic navigation, switch state and RTL placement. The tested per-slide Arabic translation was rejected by structural/fact validation; no translated result was shown and the source remained unchanged.
- No real microphone recording, physical-device test, Safari test, or iPad viewport test was performed. No voice question was sent in the browser. Manual verification still needed on devices/browsers the owner wants to support.

## Known limitations / owner actions

- Native browser recognition support differs. Arabic is offered through `ar-SA`; code-switching inside one utterance is not guaranteed and must not be advertised as reliably supported.
- TTS voice selection is automatic by language where a system voice is available; the browser does not consistently expose dependable voice choice across platforms.
- The actual microphone permission flow and Arabic/English speech quality still need owner testing. A permission prompt was not accepted during this implementation.
- On-device Arabic text translation depends on an authorized existing zero-cost provider. In the real slide test the result failed validation, so no content translation can be claimed as successful yet.
