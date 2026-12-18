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

## Verification performed (2026-11-27 continuation)

- `npm run typecheck` — passed.
- `npm run test:unit` — passed, 50/50 tests after adding translation, tutor-context and emphasis-matching regressions.
- On the signed-in jaundice lecture at `http://localhost:3100`, Arabic navigation and persistent locale were visible, an Arabic slide translation rendered with Arabic explanations and retained medical terminology, and the Tutor's Arabic read-aloud control entered playback mode.
- The “Turn this into a diagram” Tutor action returned the bilirubin transport schematic from lecture slide 4, with a source-slide link. This reuses the lecture's existing validated diagram renderer; it does not generate a new bitmap image or search external image sources.
- The browser showed microphone permission denied. Text input remained available. No actual speech transcription was verified; the owner must allow microphone access for `localhost:3100` in browser site settings and then test Arabic/English speech.
- No physical-device, Safari, or iPad viewport test was completed.

## Known limitations / owner actions

- Native browser recognition support differs. Arabic is offered through `ar-SA`; code-switching inside one utterance is not guaranteed and must not be advertised as reliably supported.
- TTS voice selection is automatic by language where a system voice is available; the browser does not consistently expose dependable voice choice across platforms.
- The actual microphone permission flow and Arabic/English speech quality still need owner testing; this browser session reported denied permission.
- Arabic text translation depends on the existing authorized provider and can still fail validation. The verified slide-4 result succeeded; this does not mean all lecture sections have been translated.
- Native browser voice is not guaranteed to exist on every browser/device. No new paid API or model download was added.

## 2026-11-27 update (Claude)
Tutor read-aloud now uses the shared narrator (`src/lib/speech/narrator.ts`, `NarrationPlayer`): segment-based playback, awaited voices, kept utterance references, honest start watchdog, Arabic only with an Arabic voice, Mac `say` fallback (`/api/tts`). Diagnostics in Settings → Voice. The tutor also draws diagrams on request. See PROGRESS.md.
