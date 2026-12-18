"use client";
import { useLocale } from "./LocaleProvider";

/** Makes the unfinished policy translation explicit; no Arabic legal text is represented as approved. */
export function LegalTranslationNotice() {
  const { locale } = useLocale();
  if (locale !== "ar") return null;
  return (
    <div role="note" lang="ar" dir="rtl" className="mt-3 rounded-xl border border-saffron/50 bg-saffron-soft px-4 py-3 text-sm">
      <strong>ترجمة قانونية — تحتاج إلى مراجعة.</strong> نص السياسة أدناه متاح بالإنجليزية حاليًا. يجب إعداد الترجمة العربية ومراجعتها من مستشار قانوني مختص قبل الاعتماد أو النشر.
    </div>
  );
}
