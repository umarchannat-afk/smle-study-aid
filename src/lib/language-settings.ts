"use client";
import { useEffect, useState } from "react";
import { pushAccountPrefs } from "./account-prefs";

export type AnswerLanguage = "en" | "ar" | "both";
export type SpeechLanguage = "en-US" | "ar-SA";
export type ContentLanguage = "en" | "ar" | "both";
export type LanguageSettings = {
  speech: SpeechLanguage;
  answer: AnswerLanguage;
  content: ContentLanguage;
  speakNewAnswers: boolean;
  speechRate: number;
};
export const DEFAULT_LANGUAGE_SETTINGS: LanguageSettings = { speech: "en-US", answer: "en", content: "en", speakNewAnswers: false, speechRate: 1 };
export const LANGUAGE_SETTINGS_KEY = "sa:language-settings";

export function readLanguageSettings(): LanguageSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(LANGUAGE_SETTINGS_KEY) || "{}");
    return {
      speech: raw.speech === "ar-SA" ? "ar-SA" : "en-US",
      answer: raw.answer === "ar" || raw.answer === "both" ? raw.answer : "en",
      content: raw.content === "ar" || raw.content === "both" ? raw.content : "en",
      speakNewAnswers: raw.speakNewAnswers === true,
      speechRate: [0.75, 1, 1.25, 1.5, 2].includes(raw.speechRate) ? raw.speechRate : 1,
    };
  } catch { return DEFAULT_LANGUAGE_SETTINGS; }
}

export function useLanguageSettings() {
  const [settings, setSettings] = useState<LanguageSettings>(DEFAULT_LANGUAGE_SETTINGS);
  useEffect(() => {
    setSettings(readLanguageSettings());
    const sync = () => setSettings(readLanguageSettings());
    window.addEventListener("sa:prefs-sync", sync);
    return () => window.removeEventListener("sa:prefs-sync", sync);
  }, []);
  const update = (patch: Partial<LanguageSettings>) => {
    const next = { ...readLanguageSettings(), ...patch };
    try { localStorage.setItem(LANGUAGE_SETTINGS_KEY, JSON.stringify(next)); } catch {}
    setSettings(next);
    pushAccountPrefs(patch);
  };
  return [settings, update] as const;
}
