"use client";
import { Languages } from "lucide-react";
import { useLocale } from "./LocaleProvider";

export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, t } = useLocale();
  const next = locale === "en" ? "ar" : "en";
  return (
    <button
      type="button"
      onClick={() => setLocale(next)}
      lang={next === "ar" ? "ar" : "en"}
      aria-label={`${t("Switch language")}: ${next === "ar" ? "العربية" : "English"}`}
      title={t("Switch language")}
      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-2 sm:px-3 text-sm font-bold hover:border-teal focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal"
      data-testid="language-switch"
    >
      <Languages size={16} className={compact ? "min-[360px]:max-[639px]:hidden" : undefined} aria-hidden />
      <span className={compact ? "max-[359px]:hidden" : undefined}>{next === "ar" ? (compact ? "عربي" : "العربية") : "EN"}</span>
    </button>
  );
}

