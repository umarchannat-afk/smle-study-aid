"use client";
/** Mobile-first animated landing page. Bilingual static copy; every preview comes from the shared FeatureTour. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { UploadCloud, ArrowUp, ArrowRight, PlayCircle, Sparkles, ShieldCheck, Tablet, Volume2, Lock, Upload, Wand2, GraduationCap } from "lucide-react";
import { FeatureTour, Preview, ICONS, TONE, useBi, useMedia } from "./FeatureTour";
import { FEATURES, type Bi, type FeatureId } from "./content";
import { Showcase } from "./Showcase";
import { CasePass, PillCta } from "./HeroPass";
import { RadarStory } from "./RadarStory";
import { BluffStory } from "./BluffStory";
import { TwinStory } from "./TwinStory";
import { UploadStage, useSmoothWheel, useAutoDrift } from "./UploadStage";
import { FeatureStack } from "./FeatureStack";
import { ExplainDemo } from "./ExplainDemo";
import { ScrollStory } from "./ScrollStory";
import { GameBoard } from "./GameBoard";

const b = (en: string, ar: string): Bi => ({ en, ar });
const H = {
  eyebrow: b("AI study guides for SMLE & medical students", "أدلة دراسة بالذكاء الاصطناعي لطلاب الطب واختبار الهيئة"),
  title: b("Turn your lectures into", "حوّل محاضراتك إلى"),
  accent: b("patients you can solve.", "حالات مرضى تحلّها بنفسك."),
  sub: b("Upload a lecture and get slide-by-slide explanations, flashcards, MCQs and step-by-step patient cases — every answer linked back to your own slides.", "ارفع محاضرتك واحصل على شرح كل شريحة وبطاقات وأسئلة وحالات مرضى خطوة بخطوة — وكل إجابة مرتبطة بشرائح محاضرتك."),
  lines: [b("Upload a lecture", "ارفع محاضرتك"), b("Slide-by-slide explanations", "شرح كل شريحة"), b("Flashcards", "بطاقات"), b("MCQs", "أسئلة"), b("Step-by-step patient cases", "حالات مرضى خطوة بخطوة"), b("Every answer linked back to your own slides", "كل إجابة مرتبطة بشرائحك")],
  pills: [b("Your own lectures", "محاضراتك أنت"), b("Lecture → Patient cases", "من المحاضرة إلى المريض"), b("ER patient simulator", "محاكي مريض الطوارئ"), b("AI tutor", "مدرّس ذكي"), b("English & عربي", "عربي و English"), b("3D anatomy", "تشريح ثلاثي الأبعاد")],
  upload: b("Upload your lecture", "ارفع محاضرتك"), choose: b("Choose your lecture", "اختر محاضرتك"),
  noAccount: b("No account needed", "لا حاجة إلى حساب"), noLecture: b("Don't have a lecture ready?", "ليست لديك محاضرة جاهزة؟"),
  signIn: b("Sign in", "تسجيل الدخول"), learn: b("Learn in English or Arabic · Interactive medical education", "تعلّم بالعربية أو الإنجليزية · تعليم طبي تفاعلي"),
  start: b("Start free", "ابدأ مجانًا"), dash: b("Open dashboard", "افتح لوحة التحكم"), demo: b("Try our demo", "جرّب العرض التجريبي"),
  trust: [b("Zero-cost AI", "ذكاء اصطناعي بلا تكلفة"), b("Works on iPad", "يعمل على iPad"), b("Arabic voiceover", "تعليق صوتي عربي"), b("Private by default", "خاص افتراضيًا")],
  how: [[b("Upload", "ارفع"), b("Drop in a PDF or PowerPoint — typed or scanned.", "أضف ملف PDF أو PowerPoint — مكتوبًا أو ممسوحًا ضوئيًا.")], [b("Generate", "ولّد"), b("Free AI builds the full guide section by section.", "يبني الذكاء الاصطناعي المجاني الدليل كاملًا قسمًا بعد قسم.")], [b("Study", "ادرس"), b("Learn, test yourself and fix your weak spots.", "تعلّم واختبر نفسك وعالج نقاط ضعفك.")]] as [Bi, Bi][],
  tourEyebrow: b("FEATURE TOUR · 20 TOOLS", "جولة الميزات · ٢٠ أداة"),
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

/** Prepared sample answers (clearly labelled) — anonymous homepage visits never spend live AI quota. */
const ASK: [Bi, Bi][] = [
  [b("Explain", "اشرح"), b("Jaundice is yellow skin from excess bilirubin. When red cells break down faster than the liver can conjugate and excrete bilirubin, or when bile cannot drain, bilirubin builds up and stains the skin and eyes.", "اليرقان اصفرار ناتج عن زيادة البيليروبين. عندما تتكسر كريات الدم الحمراء أسرع مما يستطيع الكبد اقترانه وإطراحه، أو عندما يتعذر تصريف الصفراء، يتراكم البيليروبين ويصبغ الجلد والعينين.")],
  [b("Compare", "قارن"), b("Hemolysis: indirect (unconjugated) bilirubin rises, urine bilirubin absent. Obstruction: direct (conjugated) bilirubin rises, dark urine and pale stools.", "انحلال الدم: يرتفع البيليروبين غير المباشر ولا يظهر في البول. الانسداد: يرتفع البيليروبين المباشر مع بول داكن وبراز شاحب.")],
  [b("Draw it", "ارسمه"), b("Heme → unconjugated bilirubin (albumin) → liver: UGT1A1 conjugation → bile → gut bacteria → urobilinogen → stool colour.", "الهيم ← بيليروبين غير مقترن (ألبومين) ← الكبد: اقتران UGT1A1 ← الصفراء ← بكتيريا الأمعاء ← يوروبيلينوجين ← لون البراز.")],
  [b("Quiz me", "اختبرني"), b("Q: A urine dipstick is positive for bilirubin. Which fraction is it? → Conjugated bilirubin (water-soluble, filtered by the kidney).", "س: شريط البول إيجابي للبيليروبين. أي جزء هو؟ ← البيليروبين المقترن (ذائب في الماء وتُرشّحه الكلية).")],
  [b("Memory trick", "حيلة للحفظ"), b("Hemolysis: LDH goes up, haptoglobin goes down — the two H-markers move in opposite directions.", "انحلال الدم: يرتفع LDH وينخفض الهابتوغلوبين — مؤشران يتحركان في اتجاهين متعاكسين.")],
];
function AskBox() {
  const { L } = useBi();
  const [k, setK] = useState<number | null>(null);
  return <div className="mx-auto mt-5 max-w-md rounded-3xl border border-line bg-surface p-4 text-start lg:mx-0" data-testid="ask-box">
    <p className="flex items-center gap-2 font-bold"><Sparkles size={16} className="text-teal" />{L(b("Ask Med Nexus AI", "اسأل Med Nexus AI"))}</p>
    <div className="mt-3 flex items-center gap-2 rounded-2xl bg-sunken px-3 py-3 text-sm"><span className="min-w-0 flex-1">{L(b("Explain why jaundice causes yellow skin…", "اشرح لماذا يسبب اليرقان اصفرار الجلد…"))}</span><ArrowUp size={16} className="shrink-0 text-teal" /></div>
    <div className="mt-3 flex flex-wrap gap-2">{ASK.map(([chip], i) => <button type="button" key={i} onClick={() => setK(k === i ? null : i)} aria-pressed={k === i} className={`rounded-full border px-3 py-1.5 text-sm transition ${k === i ? "border-teal bg-teal-soft text-teal" : "border-line hover:border-teal"}`}>{L(chip)}</button>)}</div>
    {k !== null && <div className="mn-rise mt-3 rounded-2xl bg-teal-soft/50 p-3 text-sm"><p>{L(ASK[k][1])}</p><p className="mt-2 text-[12.5px] text-muted">{L(b("Prepared sample answer. Upload a lecture to ask the live AI tutor about your own content.", "إجابة نموذجية مُعدّة مسبقًا. ارفع محاضرة لتسأل المدرّس الذكي المباشر عن محتواك."))}</p></div>}
  </div>;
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
          <span className="chip shrink-0 text-[12.5px]">{L(f.states[s])}</span>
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
  useSmoothWheel();
  useAutoDrift();
  // Pause the CSS animations of parts of the page that are off-screen, so phones and iPads only animate what is visible.
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle("mn-off", !e.isIntersecting)), { rootMargin: "200px 0px" });
    document.querySelectorAll("#main > *, #main > section:first-of-type > div > div > *").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  const { L } = useBi();
  const primary = signedIn ? "/dashboard" : "/signup";
  return <main id="main" className="overflow-x-clip" data-testid="landing">
    <section className="relative isolate">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden>
        <div className="mn-blob absolute -top-28 start-[-12%] size-[440px] rounded-full bg-teal/15 blur-3xl" />
        <div className="mn-blob absolute end-[-10%] top-44 size-[380px] rounded-full bg-coral/15 blur-3xl" style={{ animationDelay: "-7s" }} />
        <div className="absolute inset-0 opacity-50 [background-image:radial-gradient(var(--color-line)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_80%)]" />
      </div>
      <div className="mn-rise mx-auto max-w-[1200px] px-4 pt-10 text-center sm:px-6 sm:pt-16 lg:text-start">
        <p className="flex items-center justify-center gap-3 text-[13px] font-bold uppercase tracking-[0.22em] text-coral lg:justify-start"><span className="h-[2px] w-8 rounded bg-coral" aria-hidden />{L(H.eyebrow)}</p>
        <h1 className="mt-5 max-w-[1050px] font-display text-[2.9rem] font-extrabold leading-[1.02] tracking-tight sm:text-7xl xl:text-[5.2rem]">
          {L(H.title)}{" "}<span className="mn-accent">{L(H.accent)}</span>
          <svg className="mn-swoosh mx-auto lg:mx-0" viewBox="0 0 560 14" preserveAspectRatio="none" aria-hidden><path d="M4 10 C 140 2, 380 2, 556 7" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" /></svg>
        </h1>
      </div>
      {/* three live demo windows, full width under the headline: 5 ways · simplified flowchart · Game Lab */}
      <div className="mt-8 lg:mt-12"><ExplainDemo /></div>
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-10 px-4 pb-10 pt-8 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pb-14 lg:pt-14">
        <div className="mn-rise min-w-0 text-center lg:text-start">
          <p className="sr-only">{L(H.sub)}</p>
          <FeatureStack lines={H.lines} />
          <ul className="mx-auto mt-6 flex max-w-xl flex-wrap justify-center gap-2 lg:mx-0 lg:justify-start" aria-label="Features">
            {H.pills.map((p, k) => <li key={k} className="mn-pill mn-pill-in" style={{ ["--i" as string]: k }}><i aria-hidden />{L(p)}</li>)}
          </ul>
          <div className="mx-auto mt-7 max-w-md lg:mx-0" data-testid="hero-upload">
            <UploadStage title={L(H.upload)} />
            <PillCta href="/try/" className="mt-5 w-full justify-center">{L(H.choose)}</PillCta>
            <p className="mt-3 text-center text-sm text-muted">PDF · PPTX · DOCX · {L(b("Images", "صور"))} · {L(H.noAccount)}</p>
          </div>
          <div className="mx-auto mt-4 flex max-w-md flex-wrap items-center justify-between gap-2 text-base lg:mx-0">
            <span className="text-muted">{L(H.noLecture)}</span>
            <Link href="/demo/" className="font-semibold text-teal">{L(H.demo)}</Link>
            <Link href="/login/" className="font-semibold text-muted hover:text-ink">{L(H.signIn)}</Link>
          </div>
          <AskBox />
          <p className="mt-4 text-sm text-muted">{L(H.learn)}</p>
        </div>
        <div className="flex min-w-0 flex-col gap-10 lg:self-start lg:pt-16">
          <CasePass />
          <GameBoard />
        </div>
      </div>
    </section>

    <ScrollStory />

    <RadarStory />

    <BluffStory />

    <TwinStory />

    <Showcase signedIn={signedIn} />

    <section className="border-y border-line bg-surface/60">
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-3 px-4 py-10 sm:grid-cols-3 sm:gap-4 sm:px-6 sm:py-12">
        {H.how.map(([t, d], k) => { const I = HOW_ICONS[k]; return <Reveal key={k} delay={k * 120}>
          <div className="flex h-full items-start gap-3 rounded-3xl border border-line bg-paper p-5">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-ink text-paper"><I size={20} /></span>
            <div><p className="text-sm font-bold text-muted" dir="ltr">0{k + 1}</p><p className="text-xl font-extrabold">{L(t)}</p><p className="mt-0.5 text-base text-muted">{L(d)}</p></div>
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
