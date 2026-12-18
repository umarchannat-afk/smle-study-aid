"use client";
export type Prefs = { theme?: "light" | "dark"; reduceMotion?: boolean; sound?: boolean; language?: "en" | "ar-en"; interfaceLanguage?: "en" | "ar"; dismissedNotice?: boolean };
export function getPrefs(): Prefs {
  try { return JSON.parse(localStorage.getItem("sa:prefs") || "{}"); } catch { return {}; }
}
export function setPrefs(p: Partial<Prefs>) {
  const next = { ...getPrefs(), ...p };
  try { localStorage.setItem("sa:prefs", JSON.stringify(next)); } catch {}
  const el = document.documentElement;
  if (next.theme) el.dataset.theme = "dark"; // dark mode only for now
  if (next.reduceMotion) el.dataset.motion = "reduce"; else delete el.dataset.motion;
  return next;
}
