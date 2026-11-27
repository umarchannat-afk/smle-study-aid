"use client";
import { BookOpenCheck, Sparkles } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { demoArabic } from "./copy";

export function DemoIntro() {
  const { locale } = useLocale();
  const ar = locale === "ar";
  return <section className="relative overflow-hidden rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-8">
    <div className="pointer-events-none absolute -end-12 -top-16 size-56 rounded-full bg-teal/10 blur-3xl" aria-hidden />
    <div className="relative grid items-center gap-6 md:grid-cols-[1fr_auto]">
      <div><p className="card-tab"><Sparkles size={13} className="text-teal" /> {ar ? demoArabic.eyebrow : "A HANDS-ON PREVIEW · NO ACCOUNT NEEDED"}</p>
        <h1 className="mt-3 max-w-3xl text-3xl font-extrabold leading-tight sm:text-5xl" dir={ar?"rtl":"ltr"}>{ar?demoArabic.title:"Make one lecture easier to understand, remember and use."}</h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted sm:text-lg" dir={ar?"rtl":"ltr"}>{ar?demoArabic.intro:"Explore an original, synthetic jaundice case. Move from slide explanations to active recall, then ask a tutor question linked to the source material."}</p>
        <div className="mt-5 flex flex-wrap gap-2"><a className="btn btn-primary" href="#sample-tools"><BookOpenCheck size={17}/>{ar?"استكشف العينة":"Explore the demo"}</a><a className="btn btn-ghost" href="/signup">{ar?"حوّل محاضرتك إلى أدوات دراسة":"Create your own study set"}</a></div>
      </div>
      <div className="hidden md:block" aria-hidden><div className="grid size-28 place-items-center rounded-3xl bg-teal-soft text-teal"><BookOpenCheck size={48} strokeWidth={1.5}/></div><p className="mt-3 text-center text-xs font-semibold text-muted">{ar?"من المحاضرة إلى المراجعة":"SLIDES → STUDY TOOLS"}</p></div>
    </div>
  </section>;
}
