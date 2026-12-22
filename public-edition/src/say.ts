import { useLocale } from "@/components/i18n/LocaleProvider";
/** Text of the open edition's own pages: say("English", "العربية"). */
export function useSay() {
  const { locale } = useLocale();
  return (en: string, ar: string) => (locale === "ar" ? ar : en);
}
export type Say = ReturnType<typeof useSay>;
