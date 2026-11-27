"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getPrefs, setPrefs } from "@/lib/prefs";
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
  }, []);
  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    applyLocale(next);
    setPrefs({ interfaceLanguage: next });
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

