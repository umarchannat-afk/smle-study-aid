"use client";
import { useLanguageSettings } from "@/lib/language-settings";
import { useLocale } from "@/components/i18n/LocaleProvider";

export function LanguagePreferences() {
  const [settings, update] = useLanguageSettings();
  const { t } = useLocale();
  const field = "input min-h-[44px] max-w-md";
  return (
    <section className="card p-5 sm:p-6" aria-labelledby="language-preferences-title" data-testid="language-preferences">
      <p className="card-tab">04 · {t("Language")}</p>
      <h2 id="language-preferences-title" className="mt-1 text-2xl font-bold">{t("Study preferences")}</h2>
      <p className="mt-1 text-sm text-muted">{t("Saved on this device")}. {t("Medical terms remain in English alongside Arabic explanations.")}</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-semibold">{t("Spoken input language")}
          <select className={field} value={settings.speech} onChange={(e) => update({ speech: e.target.value as "en-US" | "ar-SA" })}>
            <option value="en-US">English</option><option value="ar-SA">العربية (السعودية)</option>
          </select>
          <span className="text-xs font-normal text-muted">Automatic and mixed-language recognition depend on your browser's speech engine.</span>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">{t("Tutor answer language")}
          <select className={field} value={settings.answer} onChange={(e) => update({ answer: e.target.value as "en" | "ar" | "both" })}>
            <option value="en">English</option><option value="ar">العربية + English medical terms</option><option value="both">English + العربية</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">{t("Study content language")}
          <select className={field} value={settings.content} onChange={(e) => update({ content: e.target.value as "en" | "ar" | "both" })}>
            <option value="en">English</option><option value="ar">العربية + English medical terms</option><option value="both">English + العربية</option>
          </select>
          <span className="text-xs font-normal text-muted">{t("Arabic translations are shown only when available.")}</span>
        </label>
        <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold sm:col-span-2">
          <input type="checkbox" checked={settings.speakNewAnswers} onChange={(e) => update({ speakNewAnswers: e.target.checked })} />
          Read new Tutor answers aloud automatically
        </label>
      </div>
    </section>
  );
}
