"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getPrefs, setPrefs } from "@/lib/prefs";
import { pullAccountPrefs, pushAccountPrefs } from "@/lib/account-prefs";
import { STATIC_DEMO } from "@/lib/static-demo";
import { translate, type Locale } from "@/lib/i18n";

type LocaleContextValue = { locale: Locale; setLocale: (locale: Locale) => void; t: (source: string) => string };
const LocaleContext = createContext<LocaleContextValue | null>(null);

function applyLocale(locale: Locale) {
  const root = document.documentElement;
  root.lang = locale === "ar" ? "ar" : "en";
  root.dir = locale === "ar" ? "rtl" : "ltr";
  root.dataset.locale = locale;
}

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");
  useEffect(() => {
    const preferences = getPrefs();
    const saved = preferences.interfaceLanguage ?? (preferences.language === "ar-en" ? "ar" : "en");
    const next: Locale = saved === "ar" ? "ar" : "en";
    setLocaleState(next);
    applyLocale(next);
    // The account's saved choice wins on another device. The public static edition has no accounts:
    // skipping it removes a 404 round-trip from every page load on iPad.
    if (STATIC_DEMO) return;
    void pullAccountPrefs().then((sp) => {
      if (sp?.interfaceLanguage && sp.interfaceLanguage !== next) { setLocaleState(sp.interfaceLanguage); applyLocale(sp.interfaceLanguage); setPrefs({ interfaceLanguage: sp.interfaceLanguage }); }
    });
  }, []);
  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    applyLocale(next);
    setPrefs({ interfaceLanguage: next });
    // Arabic mode means the whole app: study content follows the interface language (Bilingual stays as chosen)
    try {
      const ls = JSON.parse(localStorage.getItem("sa:language-settings") || "{}");
      if (next === "ar" && ls.content !== "both") ls.content = "ar";
      if (next === "en" && ls.content === "ar") ls.content = "en";
      localStorage.setItem("sa:language-settings", JSON.stringify(ls));
      window.dispatchEvent(new Event("sa:prefs-sync"));
      pushAccountPrefs({ interfaceLanguage: next, content: ls.content });
    } catch {
      pushAccountPrefs({ interfaceLanguage: next });
    }
  }, []);
  const t = useCallback((source: string) => translate(source, locale), [locale]);
  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error("useLocale must be used within LocaleProvider");
  return value;
}
