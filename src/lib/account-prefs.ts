"use client";
import { STATIC_DEMO } from "./static-demo";
/**
 * Language and voice preferences are saved to the signed-in account (profile.studyPrefs) as well as this device,
 * so they survive refresh, logout/login, another browser and a cleared cache.
 */
export type StudyPrefs = Partial<{ interfaceLanguage: "en" | "ar"; content: "en" | "ar" | "both"; answer: "en" | "ar" | "both"; speech: "en-US" | "ar-SA"; speechRate: number; speakNewAnswers: boolean; voiceRate: number; voices: Partial<Record<"en" | "ar", string>>; engine: "auto" | "browser" | "mac" }>;
let pending: StudyPrefs = {};
let timer: ReturnType<typeof setTimeout> | undefined;
/** set once the student changes something on this page: the account copy then never overrides it */
let changedHere = false;
export function pushAccountPrefs(patch: StudyPrefs) {
  changedHere = true;
  pending = { ...pending, ...patch };
  clearTimeout(timer);
  timer = setTimeout(() => {
    const body = pending;
    pending = {};
    if (!STATIC_DEMO) void fetch("/api/auth/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ studyPrefs: body }) }).catch(() => undefined);
  }, 600);
}
/** Copy the account's saved preferences into this device's storage, then tell open components to re-read them. */
export async function pullAccountPrefs(): Promise<StudyPrefs | null> {
  if (STATIC_DEMO) return null;
  const r = await fetch("/api/auth/me", { cache: "no-store" }).catch(() => null);
  if (!r?.ok) return null;
  const sp = ((await r.json()) as { user?: { profile?: { studyPrefs?: StudyPrefs } } }).user?.profile?.studyPrefs;
  if (!sp || changedHere) return null; // a choice made on this page wins over the copy still loading
  try {
    const lang = JSON.parse(localStorage.getItem("sa:language-settings") || "{}");
    localStorage.setItem("sa:language-settings", JSON.stringify({ ...lang, ...Object.fromEntries(Object.entries({ content: sp.content, answer: sp.answer, speech: sp.speech, speechRate: sp.speechRate, speakNewAnswers: sp.speakNewAnswers }).filter(([, v]) => v !== undefined)) }));
    const voice = JSON.parse(localStorage.getItem("sa:voice-prefs") || "{}");
    localStorage.setItem("sa:voice-prefs", JSON.stringify({ ...voice, ...(sp.voiceRate ? { rate: sp.voiceRate } : {}), ...(sp.voices ? { voice: { ...voice.voice, ...sp.voices } } : {}), ...(sp.engine ? { engine: sp.engine } : {}) }));
  } catch { /* device storage unavailable: account copy still applies on the next load */ }
  window.dispatchEvent(new Event("sa:prefs-sync"));
  return sp;
}
