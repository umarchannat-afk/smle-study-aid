"use client";
import { Bot, BookOpenCheck, ListChecks, ShieldCheck } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { DEMO_STATS, demoSlideUrl } from "./demo-lecture";
import { openDemo } from "./DemoLecture";

const DECK = [1, 2, 4, 5, 6, 7, 9, 12]; // slides shown in the slow-scrolling preview

const STATS: [number | string, string, string][] = [
  [DEMO_STATS.slides, "slides explained", "شريحة مشروحة"],
  [DEMO_STATS.sentences, "sentences, each explained 5 ways", "جملة، كلٌّ منها بخمس طرق"],
  [`${DEMO_STATS.mcqs} + ${DEMO_STATS.clinical}`, "MCQs + clinical cases", "سؤال اختيار + حالة سريرية"],
  [DEMO_STATS.flashcards, "flashcards", "بطاقة مراجعة"],
  [DEMO_STATS.games, "learning games", "نشاطًا تعليميًا"],
  [DEMO_STATS.animations, "animations", "رسمًا متحركًا"],
];

export function DemoHero() {
  const { locale } = useLocale();
  const ar = locale === "ar";
  const L = (en: string, a: string) => (ar ? a : en);
  return <section className="relative overflow-hidden rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-8 lg:p-10" aria-labelledby="demo-title" data-testid="demo-hero">
    <div className="pointer-events-none absolute -end-16 -top-20 size-64 rounded-full bg-teal/10 blur-3xl" aria-hidden />
    <div className="relative grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div dir={ar ? "rtl" : "ltr"}>
        <p className="card-tab"><ShieldCheck size={13} className="text-teal" />{L("MEDNEXUS LIVE DEMO · NO ACCOUNT · NO UPLOAD", "عرض MedNexus المباشر · بلا حساب · بلا رفع ملفات")}</p>
        <h1 id="demo-title" className="mt-3 max-w-3xl text-[2rem] font-extrabold leading-[1.1] sm:text-5xl">{L("Turn your medical lectures into complete AI study guides.", "حوّل محاضراتك الطبية إلى أدلة دراسية كاملة بالذكاء الاصطناعي.")}</h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">{L(
          "Explore Gastritis and Viral Gastroenteritis, a 30-slide Microbiology lecture. Every explanation, summary, question and flashcard here was generated from the lecture and checked against it. Click anything: nothing you do here changes any data.",
          "استكشف محاضرة «التهاب المعدة والتهاب المعدة والأمعاء الفيروسي»، وهي محاضرة ميكروبيولوجيا من 30 شريحة. كل شرح وملخص وسؤال وبطاقة هنا مولَّد من المحاضرة ومُتحقَّق منه مقابلها. جرّب كل شيء بحرية؛ لا شيء تفعله هنا يغيّر أي بيانات.",
        )}</p>
        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
          <button type="button" className="btn btn-primary col-span-2" onClick={() => openDemo("slides")} data-testid="hero-slides"><BookOpenCheck size={17} />{L("Start with the slides", "ابدأ بالشرائح")}</button>
          <button type="button" className="btn btn-ghost" onClick={() => openDemo("mcq")} data-testid="hero-mcq"><ListChecks size={17} />{L("Try the MCQs", "جرّب أسئلة الاختيار")}</button>
          <button type="button" className="btn btn-ghost" onClick={() => openDemo("overview", true)} data-testid="hero-tutor"><Bot size={17} />{L("Ask the tutor", "اسأل المعلّم")}</button>
        </div>
        <dl className="mt-7 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          {STATS.map(([n, en, a]) => <div key={en} className="border-s-2 border-teal/40 ps-3"><dt className="sr-only">{L(en, a)}</dt><dd><span className="block font-display text-2xl font-extrabold tabular-nums">{n}</span><span className="text-xs leading-snug text-muted">{L(en, a)}</span></dd></div>)}
        </dl>
      </div>
      <figure className="hidden lg:block">
        {/* The original deck drifts slowly downwards, slide after slide (paused on hover and for reduced motion). */}
        <div className="dh-deck aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-white shadow-sm" role="img" aria-label={L("The original lecture slides, scrolling slowly", "شرائح المحاضرة الأصلية تتحرك ببطء")}>
          <div className="dh-reel">
            {[...DECK, ...DECK].map((n, k) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={k} src={demoSlideUrl(n)} alt="" width={1000} height={750} className="aspect-[4/3] w-full object-contain" loading={k === 0 ? "eager" : "lazy"} fetchPriority={k === 0 ? "high" : "auto"} decoding="async" />
            ))}
          </div>
        </div>
        <figcaption className="mt-2 text-center text-xs text-muted">{L("30 slides · the original lecture", "30 شريحة · المحاضرة الأصلية")}</figcaption>
      </figure>
    </div>
    <p className="relative mt-7 border-t border-line pt-4 text-xs leading-relaxed text-muted" dir={ar ? "rtl" : "ltr"} data-testid="demo-credit">{L(
      "Source lecture: Batterjee Medical College, M2 Digestion and Defense II. Shown with credit to demonstrate MedNexus. Study content is AI-generated and not yet reviewed by an educator: use it alongside your own lecture.",
      "المحاضرة المصدر: كلية البترجي الطبية، M2 الهضم والدفاع II، وتُعرض مع نسبتها إليها لعرض إمكانات MedNexus. المحتوى الدراسي مولَّد بالذكاء الاصطناعي ولم يراجعه أستاذ بعد؛ استخدمه إلى جانب محاضرتك.",
    )}</p>
  </section>;
}
