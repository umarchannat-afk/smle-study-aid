"use client";
import Link from "next/link";
import { PlayCircle, Sparkles, Lock } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";

export function LiveOnly({ slug }: { slug: string }) {
  const ar = useLocale().locale === "ar";
  return <main id="main" className="mx-auto max-w-2xl px-4 py-16 text-center" dir="auto">
    <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-saffron-soft text-saffron"><Lock size={26} /></span>
    <h1 className="mt-4 font-display text-3xl font-extrabold">{ar ? "متاح في النسخة المباشرة فقط" : "Available in the live edition"}</h1>
    <p className="mt-3 text-muted">{ar
      ? "الحسابات قادمة قريبًا. يمكنك الآن رفع محاضرة واحدة مجانًا دون حساب، أو استكشاف المحاضرة التجريبية."
      : "Free accounts are coming soon. You can already upload one lecture free without an account, or explore the prepared demo lecture."}</p>
    <p className="mt-1 text-xs text-muted" dir="ltr">/{slug}</p>
    <div className="mt-6 flex flex-wrap justify-center gap-2">
      <Link href="/try/" className="btn btn-primary">{ar ? "ارفع أول محاضرة — مجانًا" : "Upload your first lecture — free"}</Link>
      <Link href="/demo/" className="btn btn-ghost"><PlayCircle size={17} />{ar ? "استكشف المحاضرة التجريبية" : "Explore the demo lecture"}</Link>
      <Link href="/#features" className="btn btn-ghost"><Sparkles size={17} />{ar ? "جولة الميزات" : "Feature tour"}</Link>
    </div>
  </main>;
}
