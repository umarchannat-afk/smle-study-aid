"use client";
/** Mobile-first animated landing page. Bilingual static copy; every preview comes from the shared FeatureTour. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, PlayCircle, Sparkles, ShieldCheck, Tablet, Volume2, Lock, Upload, Wand2, GraduationCap } from "lucide-react";
import { FeatureTour, Preview, ICONS, TONE, useBi, useMedia } from "./FeatureTour";
import { FEATURES, type Bi, type FeatureId } from "./content";

const b = (en: string, ar: string): Bi => ({ en, ar });
const H = {
  eyebrow: b("Free · Private · Arabic + English", "مجاني · خاص · عربي وإنجليزي"),
  title: b("Turn every lecture into a complete SMLE study guide.", "حوّل كل محاضرة إلى دليل دراسي متكامل لاختبار SMLE."),
  sub: b("Upload your slides. Med Nexus explains every slide, draws the pathways, writes the questions and cases, and tutors you — in English or Arabic, at zero cost.", "ارفع شرائحك، وسيشرح Med Nexus كل شريحة، ويرسم المسارات، ويكتب الأسئلة والحالات، ويدرّسك — بالعربية أو الإنجليزية ومن دون أي تكلفة."),
  start: b("Start free", "ابدأ مجانًا"), dash: b("Open dashboard", "افتح لوحة التحكم"), demo: b("Try the demo lecture", "جرّب المحاضرة التجريبية"),
  trust: [b("Zero-cost AI", "ذكاء اصطناعي بلا تكلفة"), b("Works on iPad", "يعمل على iPad"), b("Arabic voiceover", "تعليق صوتي عربي"), b("Private by default", "خاص افتراضيًا")],
  how: [[b("Upload", "ارفع"), b("Drop in a PDF or PowerPoint — typed or scanned.", "أضف ملف PDF أو PowerPoint — مكتوبًا أو ممسوحًا ضوئيًا.")], [b("Generate", "ولّد"), b("Free AI builds the full guide section by section.", "يبني الذكاء الاصطناعي المجاني الدليل كاملًا قسمًا بعد قسم.")], [b("Study", "ادرس"), b("Learn, test yourself and fix your weak spots.", "تعلّم واختبر نفسك وعالج نقاط ضعفك.")]] as [Bi, Bi][],
  tourEyebrow: b("FEATURE TOUR · 15 TOOLS", "جولة الميزات · ١٥ أداة"),
  tourTitle: b("Everything one lecture becomes", "كل ما تتحول إليه محاضرة واحدة"),
  tourSub: b("Pick a feature to preview it live. Every screen and state uses prepared sample content — no sign-in needed.", "اختر ميزة لمعاينتها مباشرة. كل شاشة وكل حالة بمحتوى نموذجي مُعدّ مسبقًا — دون تسجيل دخول."),
  ctaTitle: b("Ready to study smarter?", "مستعد لتدرس بذكاء؟"),
  ctaSub: b("Create a free account and upload your first lecture in under a minute.", "أنشئ حسابًا مجانيًا وارفع أول محاضرة في أقل من دقيقة."),
  disclaimer: b("Educational aid only — not medical advice. Always check against your original lecture.", "أداة تعليمية فقط — وليست استشارة طبية. راجع دائمًا محاضرتك الأصلية."),
};
const TRUST_ICONS = [Sparkles, Tablet, Volume2, Lock];
const HOW_ICONS = [Upload, Wand2, GraduationCap];
const SHOW: [FeatureId, number][] = [["generate", 1], ["slides", 0], ["atlas", 1], ["qbank", 1], ["tutor", 1], ["arabic", 2], ["flashcards", 1], ["progress", 1]];

function Reveal({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`mn-reveal ${className}`} data-in={shown ? "" : undefined} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}

/** Auto-playing device that cycles through the most visual features. */
function HeroDevice() {
  const { L } = useBi();
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const [k, setK] = useState(0);
  const [hold, setHold] = useState(false);
  useEffect(() => {
    if (reduced || hold) return;
    const id = setInterval(() => setK((x) => (x + 1) % SHOW.length), 3800);
    return () => clearInterval(id);
  }, [reduced, hold]);
  const [id, s] = SHOW[k];
  const f = FEATURES.find((x) => x.id === id)!;
  const I = ICONS[id];
  return <div className="relative mx-auto w-full min-w-0 max-w-[440px]" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
    <div className="mn-blob absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-br from-teal/25 via-plum/20 to-coral/25 blur-2xl" aria-hidden />
    <div className="mn-float rounded-[2.2rem] border border-line bg-surface p-2.5 shadow-[0_30px_80px_-30px_rgba(20,34,49,.55)]">
      <div className="overflow-hidden rounded-[1.7rem] bg-paper">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${TONE[f.tone]}`}><I size={16} /></span>
          <p className="min-w-0 flex-1 truncate text-sm font-bold" aria-live="polite">{L(f.title)}</p>
          <span className="chip shrink-0 text-[11px]">{L(f.states[s])}</span>
        </div>
        <div className="relative h-[360px] overflow-hidden p-3 sm:h-[380px]" aria-hidden>
          <div key={k} className="mn-rise pointer-events-none"><Preview f={f} s={s} go={() => {}} pick={null} setPick={() => {}} /></div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-paper" />
        </div>
      </div>
    </div>
    <div className="mt-4 flex justify-center gap-1.5">{SHOW.map(([sid], j) => <button type="button" key={sid} aria-label={L(FEATURES.find((x) => x.id === sid)!.title)} aria-current={j === k} onClick={() => setK(j)} className={`h-2 rounded-full transition-all ${j === k ? "w-7 bg-ink" : "w-2 bg-line hover:bg-muted"}`} />)}</div>
  </div>;
}

export function Landing({ signedIn }: { signedIn: boolean }) {
  const { L } = useBi();
  const primary = signedIn ? "/dashboard" : "/signup";
  return <main id="main" className="overflow-x-clip" data-testid="landing">
    <section className="relative isolate">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden>
        <div className="mn-blob absolute -top-28 start-[-12%] size-[440px] rounded-full bg-teal/15 blur-3xl" />
        <div className="mn-blob absolute end-[-10%] top-44 size-[380px] rounded-full bg-coral/15 blur-3xl" style={{ animationDelay: "-7s" }} />
        <div className="absolute inset-0 opacity-50 [background-image:radial-gradient(var(--color-line)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_80%)]" />
      </div>
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-10 px-4 pb-14 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:pb-24">
        <div className="mn-rise min-w-0">
          <p className="chip chip-teal w-fit"><ShieldCheck size={13} />{L(H.eyebrow)}</p>
          <h1 className="mt-4 font-display font-extrabold tracking-tight">
            <span className="block bg-gradient-to-r from-teal via-plum to-coral bg-clip-text pb-1 text-[2.6rem] leading-[1.05] text-transparent sm:text-7xl">Med Nexus</span>
            <span className="mt-2 block text-[1.55rem] leading-tight sm:text-4xl">{L(H.title)}</span>
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-muted sm:text-lg">{L(H.sub)}</p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link href={primary} className="btn btn-primary">{L(signedIn ? H.dash : H.start)}<ArrowRight size={17} className="rtl:rotate-180" /></Link>
            <Link href="/demo" className="btn btn-ghost"><PlayCircle size={17} />{L(H.demo)}</Link>
            <Link href="/judge" className="btn btn-ghost" data-testid="judge-link">{L({ en: "3-minute tour", ar: "جولة في 3 دقائق" })}</Link>
          </div>
          <ul className="mt-6 grid grid-cols-2 gap-2 text-sm font-semibold sm:flex sm:flex-wrap">{H.trust.map((t, k) => { const I = TRUST_ICONS[k]; return <li key={k} className="mn-rise flex items-center gap-1.5 rounded-full border border-line bg-surface/80 px-3 py-1.5" style={{ animationDelay: `${200 + k * 90}ms` }}><I size={14} className="shrink-0 text-teal" />{L(t)}</li>; })}</ul>
        </div>
        <HeroDevice />
      </div>
    </section>

    <section className="border-y border-line bg-surface/60">
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-3 px-4 py-10 sm:grid-cols-3 sm:gap-4 sm:px-6 sm:py-12">
        {H.how.map(([t, d], k) => { const I = HOW_ICONS[k]; return <Reveal key={k} delay={k * 120}>
          <div className="flex h-full items-start gap-3 rounded-3xl border border-line bg-paper p-5">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-ink text-paper"><I size={20} /></span>
            <div><p className="text-xs font-bold text-muted" dir="ltr">0{k + 1}</p><p className="text-lg font-extrabold">{L(t)}</p><p className="mt-0.5 text-sm text-muted">{L(d)}</p></div>
          </div>
        </Reveal>; })}
      </div>
    </section>

    <section id="features" className="mx-auto max-w-[1200px] scroll-mt-20 px-4 py-14 sm:px-6 sm:py-20">
      <Reveal>
        <p className="card-tab">{L(H.tourEyebrow)}</p>
        <h2 className="mt-3 font-display text-3xl font-extrabold sm:text-5xl">{L(H.tourTitle)}</h2>
        <p className="mt-3 max-w-2xl text-muted sm:text-lg">{L(H.tourSub)}</p>
      </Reveal>
      <div className="mt-8"><FeatureTour signedIn={signedIn} /></div>
    </section>

    <section className="px-4 pb-16 sm:px-6">
      <Reveal className="mx-auto max-w-[1200px]">
        <div className="relative overflow-hidden rounded-[2rem] bg-ink px-6 py-12 text-paper sm:px-12">
          <div className="mn-blob absolute -end-16 -top-20 size-72 rounded-full bg-teal/40 blur-3xl" aria-hidden />
          <div className="mn-blob absolute -bottom-24 start-1/3 size-64 rounded-full bg-coral/30 blur-3xl" style={{ animationDelay: "-5s" }} aria-hidden />
          <h2 className="relative font-display text-3xl font-extrabold sm:text-4xl">{L(H.ctaTitle)}</h2>
          <p className="relative mt-2 max-w-xl opacity-80">{L(H.ctaSub)}</p>
          <div className="relative mt-6 flex flex-wrap gap-2.5">
            <Link href={primary} className="btn border-transparent bg-paper text-ink hover:opacity-90">{L(signedIn ? H.dash : H.start)}<ArrowRight size={17} className="rtl:rotate-180" /></Link>
            <Link href="/demo" className="btn border-paper/30 bg-transparent text-paper hover:bg-paper/10"><PlayCircle size={17} />{L(H.demo)}</Link>
          </div>
          <p className="relative mt-6 text-xs opacity-60">{L(H.disclaimer)}</p>
        </div>
      </Reveal>
    </section>
  </main>;
}
