"use client";
/** Public marketing site (English / Arabic). All previews are live components on bundled synthetic content. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity, ArrowRight, BookOpen, Brain, Check, ChevronDown, ClipboardList, FileUp, Flag, Gamepad2, GraduationCap, Hash, Image as ImageIcon,
  Languages, Layers, Library, Lightbulb, ListChecks, Lock, Menu, MessageCircle, Network, ShieldCheck, Smartphone, Sparkles, Stethoscope, Tag, Target, Upload, Volume2, Wand2, X,
} from "lucide-react";
import { DEFAULT_PLANS } from "@/config/plans";
import { slides } from "@/app/demo/jaundice";
import { slideArabic } from "@/app/demo/copy";
import { DemoStudio, ExplainCard } from "./Demos";
import { ACCESS, CTA, DEMO, DEVICES, EXAM, FAQ, FEATURE_GROUPS, FEATURES_HEAD, FOOTER, HERO, LANGS, NAV, PILLARS, STEPS, TRUST, VISUAL, type Lang, type T } from "./copy";

const ICON: Record<string, typeof Brain> = {
  upload: FileUp, slides: Layers, styles: Sparkles, why: Lightbulb, tutor: MessageCircle, atlas: Activity, concepts: Network, summaries: ClipboardList, images: ImageIcon,
  mcq: ListChecks, clinical: Stethoscope, flash: Library, games: Gamepad2, keywords: Tag, final: Flag, weak: Target, smle: GraduationCap, numbers: Hash, progress: BookOpen,
  arabic: Languages, voice: Volume2, ipad: Smartphone,
};
const APP_TABS: T[] = [
  { en: "Overview", ar: "نظرة عامة" }, { en: "Slide by Slide", ar: "شريحة بشريحة" }, { en: "Summaries", ar: "الملخصات" }, { en: "Concepts", ar: "المفاهيم" },
  { en: "Atlas", ar: "الأطلس" }, { en: "Game Lab", ar: "مختبر الألعاب" }, { en: "Flashcards", ar: "البطاقات" }, { en: "MCQs", ar: "الأسئلة" }, { en: "Clinical", ar: "سريري" },
];

function Reveal({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setOn(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`mk-reveal ${className}`} data-in={on ? "" : undefined} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}

function Head({ eyebrow, title, sub, center = false, lang }: { eyebrow: T; title: T; sub?: T; center?: boolean; lang: Lang }) {
  return <Reveal className={center ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}>
    <p className="mk-eyebrow">{eyebrow[lang]}</p>
    <h2 className="mk-h2">{title[lang]}</h2>
    {sub && <p className="mk-lead">{sub[lang]}</p>}
  </Reveal>;
}

/** Product window: the real slide-by-slide layout (slide left, explanations right) on a synthetic lecture. */
function ProductWindow({ lang }: { lang: Lang }) {
  const ar = lang === "ar";
  const s = ar ? slideArabic[3] : slides[3];
  return <div className="mk-window" aria-label={HERO.preview[lang]}>
    <div className="mk-window-bar">
      <span className="mk-dots" aria-hidden><i /><i /><i /></span>
      <span className="truncate">Med Nexus · {ar ? "اليرقان لدى البالغين" : "Adult jaundice"}</span>
      <span className="mk-live">{HERO.preview[lang]}</span>
    </div>
    <div className="mk-window-tabs" aria-hidden>{APP_TABS.map((x, i) => <span key={i} data-on={i === 1 ? "" : undefined}>{x[lang]}</span>)}</div>
    <div className="mk-window-nav" aria-hidden>
      <span className="mk-chipbtn">‹ {ar ? "السابق" : "Previous"}</span>
      <strong>{ar ? "الشريحة ٤ من ٧" : "Slide 4 of 7"}</strong>
      <span className="mk-chipbtn">{ar ? "التالي" : "Next"} ›</span>
      <span className="mk-progress"><i style={{ width: "57%" }} /></span>
    </div>
    <div className="mk-window-body">
      <div className="mk-slide" aria-hidden>
        <p className="mk-slide-n">4</p>
        <p className="mk-slide-title">{s[0]}</p>
        <ul>{s[1].split(/(?<=\.)\s+|(?<=\.)$/).filter(Boolean).slice(0, 3).map((x) => <li key={x}>{x}</li>)}</ul>
        <span className="mk-slide-foot">{ar ? "الشريحة الأصلية" : "Original slide"}</span>
      </div>
      <ExplainCard lang={lang} compact />
    </div>
  </div>;
}

function Nav({ lang, signedIn }: { lang: Lang; signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const links: [string, T][] = [["#features", NAV.features], ["#demo", NAV.demo], ["#exam", NAV.exam], ["#access", NAV.access], ["#faq", NAV.faq]];
  return <header className="mk-nav" data-scrolled={scrolled ? "" : undefined}>
    <div className="mk-wrap flex h-16 items-center gap-6">
      <Link href={lang === "ar" ? "/ar" : "/"} className="flex items-center gap-2.5 font-display text-lg font-bold" aria-label="Med Nexus">
        <span className="mk-logo" aria-hidden><Activity size={17} strokeWidth={2.4} /></span>Med Nexus
      </Link>
      <nav className="hidden flex-1 items-center gap-1 lg:flex" aria-label={NAV.menu[lang]}>{links.map(([h, l]) => <a key={h} href={h} className="mk-navlink">{l[lang]}</a>)}</nav>
      <div className="ms-auto hidden items-center gap-2 lg:flex">
        <Link href={lang === "ar" ? "/" : "/ar"} className="mk-navlink" hrefLang={lang === "ar" ? "en" : "ar"} lang={lang === "ar" ? "en" : "ar"}>{NAV.lang[lang]}</Link>
        {signedIn ? <Link href="/dashboard" className="mk-btn mk-btn-primary mk-btn-sm">{NAV.dashboard[lang]}</Link> : <>
          <Link href="/login" className="mk-navlink">{NAV.login[lang]}</Link>
          <Link href="/signup" className="mk-btn mk-btn-primary mk-btn-sm">{NAV.signup[lang]}</Link>
        </>}
      </div>
      <button type="button" className="mk-iconbtn ms-auto lg:hidden" aria-expanded={open} aria-controls="mk-mobile" aria-label={NAV.menu[lang]} onClick={() => setOpen((v) => !v)}>{open ? <X size={20} /> : <Menu size={20} />}</button>
    </div>
    {open && <div id="mk-mobile" className="mk-mobile lg:hidden">
      {links.map(([h, l]) => <a key={h} href={h} onClick={() => setOpen(false)}>{l[lang]}</a>)}
      <Link href={lang === "ar" ? "/" : "/ar"} hrefLang={lang === "ar" ? "en" : "ar"}>{NAV.lang[lang]}</Link>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {signedIn ? <Link href="/dashboard" className="mk-btn mk-btn-primary col-span-2">{NAV.dashboard[lang]}</Link> : <>
          <Link href="/login" className="mk-btn mk-btn-ghost">{NAV.login[lang]}</Link>
          <Link href="/signup" className="mk-btn mk-btn-primary">{NAV.signup[lang]}</Link>
        </>}
      </div>
    </div>}
  </header>;
}

export type TrialOffer = { open: boolean; maxPages: number };
export function MarketingHome({ lang, signedIn = false, trial = { open: false, maxPages: 0 } }: { lang: Lang; signedIn?: boolean; trial?: TrialOffer }) {
  const L = (x: T) => x[lang];
  const ar = lang === "ar";
  const plans = [DEFAULT_PLANS.basic, DEFAULT_PLANS.advanced];
  const start = signedIn ? "/dashboard" : "/signup";
  return <div className="mk-site" data-theme="dark" dir={ar ? "rtl" : "ltr"} lang={lang}>
    <a href="#main" className="mk-skip">{ar ? "انتقل إلى المحتوى" : "Skip to content"}</a>
    <Nav lang={lang} signedIn={signedIn} />
    <main id="main">
      {/* 1 · Hero */}
      <section className="mk-hero">
        <div className="mk-wrap">
          <div className="mx-auto max-w-4xl text-center">
            <p className="mk-eyebrow mk-rise">{L(HERO.eyebrow)}</p>
            <h1 className="mk-h1 mk-rise" style={{ animationDelay: "60ms" }}>{L(HERO.title)}</h1>
            <p className="mk-lead mx-auto mk-rise" style={{ animationDelay: "120ms" }}>{L(HERO.sub)}</p>
            <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center mk-rise" style={{ animationDelay: "180ms" }}>
              <Link href={start} className="mk-btn mk-btn-primary mk-btn-lg" data-testid="hero-signup">{signedIn ? L(NAV.dashboard) : L(HERO.primary)}<ArrowRight size={18} className="rtl:rotate-180" aria-hidden /></Link>
              <a href="#demo" className="mk-btn mk-btn-ghost mk-btn-lg">{L(HERO.secondary)}</a>
            </div>
            <p className="mt-4 text-sm text-[var(--mk-muted)] mk-rise" style={{ animationDelay: "220ms" }}>{L(HERO.note)}</p>
          </div>
          <div className="mk-hero-stage mk-rise" style={{ animationDelay: "260ms" }}><ProductWindow lang={lang} /></div>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {PILLARS.map(([title, body], i) => { const I = [Brain, Activity, GraduationCap][i]; return <Reveal key={i} delay={i * 80} className="mk-pillar">
              <I size={20} className="text-[var(--mk-violet-2)]" aria-hidden /><h3 className="mt-3 font-display text-lg font-semibold">{L(title)}</h3><p className="mt-1 text-sm text-[var(--mk-muted)]">{L(body)}</p>
            </Reveal>; })}
          </div>
        </div>
      </section>

      {/* 2 · How it works */}
      <section className="mk-section" id="how">
        <div className="mk-wrap">
          <Head lang={lang} eyebrow={STEPS.eyebrow} title={STEPS.title} />
          <ol className="mk-steps mt-12">
            {STEPS.items.map(([title, body], i) => { const I = [Upload, Wand2, GraduationCap][i]; return <Reveal key={i} delay={i * 100} className="mk-step">
              <li className="list-none"><div className="flex items-center gap-3"><span className="mk-step-n">{i + 1}</span><I size={18} className="text-[var(--mk-violet-2)]" aria-hidden /></div>
                <h3 className="mt-5 font-display text-xl font-semibold">{L(title)}</h3><p className="mt-2 text-[var(--mk-muted)]">{L(body)}</p></li>
            </Reveal>; })}
          </ol>
        </div>
      </section>

      {/* 3 · Feature inventory */}
      <section className="mk-section mk-section-alt" id="features">
        <div className="mk-wrap">
          <Head lang={lang} eyebrow={FEATURES_HEAD.eyebrow} title={FEATURES_HEAD.title} sub={FEATURES_HEAD.sub} />
          <div className="mt-12 space-y-12">
            {FEATURE_GROUPS.map((g) => <div key={g.title.en} className="mk-group">
              <Reveal><h3 className="mk-group-title">{L(g.title)}</h3></Reveal>
              <div className="mk-feature-list">
                {g.items.map((f, i) => { const I = ICON[f.k] ?? Sparkles; return <Reveal key={f.k} delay={(i % 3) * 60} className="mk-feature">
                  <div className="flex items-start gap-4">
                    <span className="mk-ficon"><I size={18} aria-hidden /></span>
                    <div className="min-w-0">
                      <h4 className="flex flex-wrap items-center gap-2 font-semibold">{L(f.title)}{f.beta && <span className="mk-beta">{L(FEATURES_HEAD.beta)}</span>}</h4>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--mk-muted)]">{L(f.body)}</p>
                      {f.stat && <p className="mk-stat">{L(f.stat)}</p>}
                    </div>
                  </div>
                </Reveal>; })}
              </div>
            </div>)}
          </div>
        </div>
      </section>

      {/* 4 · Interactive demos */}
      <section className="mk-section" id="demo">
        <div className="mk-wrap">
          <Head lang={lang} eyebrow={DEMO.eyebrow} title={DEMO.title} sub={DEMO.sub} center />
          <Reveal className="mt-10"><DemoStudio lang={lang} /></Reveal>
        </div>
      </section>

      {/* 5 · Visual learning */}
      <section className="mk-section mk-section-alt" id="visual">
        <div className="mk-wrap grid items-center gap-12 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <Head lang={lang} eyebrow={VISUAL.eyebrow} title={VISUAL.title} sub={VISUAL.sub} />
            <ul className="mt-8 space-y-3">{VISUAL.points.map((p, i) => <Reveal key={i} delay={i * 80}><li className="flex items-center gap-3"><span className="mk-check"><Check size={14} aria-hidden /></span>{L(p)}</li></Reveal>)}</ul>
          </div>
          <Reveal><ConceptMap lang={lang} /></Reveal>
        </div>
      </section>

      {/* 6 · Exam prep */}
      <section className="mk-section" id="exam">
        <div className="mk-wrap">
          <Head lang={lang} eyebrow={EXAM.eyebrow} title={EXAM.title} sub={EXAM.sub} />
          <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-[var(--mk-line)] bg-[var(--mk-line)] sm:grid-cols-2 lg:grid-cols-4">
            {EXAM.points.map(([title, body], i) => <Reveal key={i} delay={i * 70} className="bg-[var(--mk-bg)] p-6">
              <span className="mk-step-n">{i + 1}</span><h3 className="mt-4 font-semibold">{L(title)}</h3><p className="mt-1 text-sm text-[var(--mk-muted)]">{L(body)}</p>
            </Reveal>)}
          </div>
          <Reveal className="mt-6"><QuestionPreview lang={lang} /></Reveal>
        </div>
      </section>

      {/* 7 · English & Arabic */}
      <section className="mk-section mk-section-alt" id="languages">
        <div className="mk-wrap">
          <Head lang={lang} eyebrow={LANGS.eyebrow} title={LANGS.title} sub={LANGS.sub} />
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            <Reveal className="mk-panel" ><p className="mk-kicker">English</p><div dir="ltr" lang="en"><h3 className="mk-h3">{slides[1][0]}</h3><p className="mt-2 leading-relaxed">{slides[1][1]}</p></div></Reveal>
            <Reveal className="mk-panel" delay={80}><p className="mk-kicker">العربية</p><div dir="rtl" lang="ar"><h3 className="mk-h3">{slideArabic[1][0]}</h3><p className="mt-2 text-lg leading-relaxed">{slideArabic[1][1]}</p></div></Reveal>
          </div>
          <p className="mt-4 flex items-start gap-2 text-sm text-[var(--mk-muted)]"><Languages size={16} className="mt-0.5 shrink-0" aria-hidden />{L(LANGS.beta)}</p>
        </div>
      </section>

      {/* 8 · Devices */}
      <section className="mk-section" id="devices">
        <div className="mk-wrap">
          <Head lang={lang} eyebrow={DEVICES.eyebrow} title={DEVICES.title} sub={DEVICES.sub} center />
          <div className="mk-devices mt-12">
            <Reveal className="mk-laptop"><div className="mk-laptop-screen"><ProductWindow lang={lang} /></div><div className="mk-laptop-base" aria-hidden /><p className="mk-caption">{L(DEVICES.desk)}</p></Reveal>
            <Reveal className="mk-tablet" delay={120}><div className="mk-tablet-screen"><TabletCards lang={lang} /></div><p className="mk-caption">{L(DEVICES.pad)}</p></Reveal>
          </div>
        </div>
      </section>

      {/* 9 · Early access */}
      <section className="mk-section mk-section-alt" id="access">
        <div className="mk-wrap grid gap-10 lg:grid-cols-[1fr_1.15fr] lg:items-start">
          <div>
            {trial.open
              ? <Head lang={lang} eyebrow={ACCESS.trialEyebrow} title={ACCESS.trialTitle} sub={{ en: ACCESS.trialSub.en.replace("{pages}", String(trial.maxPages)), ar: ACCESS.trialSub.ar.replace("{pages}", String(trial.maxPages)) }} />
              : <Head lang={lang} eyebrow={ACCESS.eyebrow} title={ACCESS.title} sub={ACCESS.sub} />}
            <Reveal className="mt-8"><Link href={start} className="mk-btn mk-btn-primary mk-btn-lg" data-testid="access-signup" data-trial={trial.open ? "open" : "closed"}>{signedIn ? L(NAV.dashboard) : L(trial.open ? ACCESS.trialCta : ACCESS.cta)}<ArrowRight size={18} className="rtl:rotate-180" aria-hidden /></Link></Reveal>
          </div>
          <Reveal className="mk-panel">
            <p className="mk-kicker">{L(ACCESS.planned)}</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {plans.map((p) => <div key={p.id} className="mk-plan">
                <p className="font-display text-lg font-semibold">{ar ? (p.id === "basic" ? "الأساسية" : "المتقدمة") : p.name}</p>
                <p className="mt-2"><span className="font-display text-3xl font-bold">${p.priceUsd}</span> <span className="text-sm text-[var(--mk-muted)]">{L(ACCESS.perMonth)}</span></p>
                <ul className="mt-4 space-y-2 text-sm">
                  <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[var(--mk-violet-2)]" aria-hidden />{p.allowances.lectureGenerationsPerMonth} {L(ACCESS.gen)}</li>
                  <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[var(--mk-violet-2)]" aria-hidden />{p.allowances.tutorMessagesPerDay} {L(ACCESS.tutor)}</li>
                  <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[var(--mk-violet-2)]" aria-hidden />{Math.round(p.allowances.storageMb / 1024)} {L(ACCESS.storage)}</li>
                </ul>
              </div>)}
            </div>
            <p className="mt-4 text-xs text-[var(--mk-muted)]">{L(ACCESS.plannedNote)}</p>
          </Reveal>
        </div>
      </section>

      {/* 10 · FAQ */}
      <section className="mk-section" id="faq">
        <div className="mk-wrap grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <Head lang={lang} eyebrow={NAV.faq} title={{ en: "Questions, answered.", ar: "إجابات أسئلتك." }} />
          <div className="mk-faq">{FAQ.map(([q, a], i) => <details key={i} className="group">
            <summary><span>{L(q)}</span><ChevronDown size={18} className="shrink-0 transition-transform group-open:rotate-180" aria-hidden /></summary>
            <p>{L(a)}</p>
          </details>)}</div>
        </div>
      </section>

      {/* 11 · Privacy & disclaimer */}
      <section className="mk-section mk-section-alt" id="privacy">
        <div className="mk-wrap">
          <Reveal><h2 className="mk-h2 text-center">{L(TRUST.title)}</h2></Reveal>
          <div className="mt-10 grid gap-4 md:grid-cols-3">{TRUST.items.map(([title, body], i) => { const I = [Lock, ShieldCheck, Stethoscope][i]; return <Reveal key={i} delay={i * 80} className="mk-panel">
            <I size={20} className="text-[var(--mk-violet-2)]" aria-hidden /><h3 className="mt-3 font-semibold">{L(title)}</h3><p className="mt-1 text-sm text-[var(--mk-muted)]">{L(body)}</p>
          </Reveal>; })}</div>
          <p className="mt-6 text-center text-sm"><Link href="/privacy" className="mk-link">{L(FOOTER.privacy)}</Link> · <Link href="/terms" className="mk-link">{L(FOOTER.terms)}</Link></p>
        </div>
      </section>

      {/* 12 · Final CTA */}
      <section className="mk-section">
        <div className="mk-wrap">
          <Reveal className="mk-cta">
            <h2 className="mk-h2">{L(CTA.title)}</h2>
            <p className="mk-lead mx-auto">{L(CTA.sub)}</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href={start} className="mk-btn mk-btn-primary mk-btn-lg">{signedIn ? L(NAV.dashboard) : L(HERO.primary)}<ArrowRight size={18} className="rtl:rotate-180" aria-hidden /></Link>
              {!signedIn && <Link href="/login" className="mk-btn mk-btn-ghost mk-btn-lg">{L(NAV.login)}</Link>}
            </div>
          </Reveal>
        </div>
      </section>
    </main>

    {/* 13 · Footer */}
    <footer className="mk-footer">
      <div className="mk-wrap grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div><p className="flex items-center gap-2.5 font-display text-lg font-bold"><span className="mk-logo" aria-hidden><Activity size={17} strokeWidth={2.4} /></span>Med Nexus</p><p className="mt-3 max-w-xs text-sm text-[var(--mk-muted)]">{L(FOOTER.tagline)}</p></div>
        <div><p className="mk-foot-h">{L(FOOTER.product)}</p><ul><li><a href="#features">{L(NAV.features)}</a></li><li><a href="#demo">{L(NAV.demo)}</a></li><li><Link href="/demo">{ar ? "المحاضرة النموذجية" : "Sample lecture"}</Link></li><li><Link href="/pricing">{L(FOOTER.pricing)}</Link></li></ul></div>
        <div><p className="mk-foot-h">{L(FOOTER.account)}</p><ul><li><Link href="/signup">{L(NAV.signup)}</Link></li><li><Link href="/login">{L(NAV.login)}</Link></li><li><Link href={ar ? "/" : "/ar"} hrefLang={ar ? "en" : "ar"}>{L(NAV.lang)}</Link></li></ul></div>
        <div><p className="mk-foot-h">{L(FOOTER.legal)}</p><ul><li><Link href="/privacy">{L(FOOTER.privacy)}</Link></li><li><Link href="/terms">{L(FOOTER.terms)}</Link></li><li><Link href="/refunds">{L(FOOTER.refunds)}</Link></li></ul></div>
      </div>
      <div className="mk-wrap border-t border-[var(--mk-line)] py-6 text-xs text-[var(--mk-muted)]">© {new Date().getFullYear()} {L(FOOTER.rights)}</div>
    </footer>
  </div>;
}

/** Concept map preview: the same node-and-link idea as the Concepts tab. */
function ConceptMap({ lang }: { lang: Lang }) {
  const ar = lang === "ar";
  const nodes = ar
    ? [["اليرقان", 50, 50], ["انحلال الدم", 18, 22], ["جيلبرت", 82, 22], ["الانسداد", 82, 78], ["الألبومين", 18, 78]]
    : [["Jaundice", 50, 50], ["Hemolysis", 18, 22], ["Gilbert", 82, 22], ["Obstruction", 82, 78], ["Albumin", 18, 78]];
  const links = ar ? ["يزيد الإنتاج", "يُضعف الاقتران", "يوقف الإفراز", "ينقل الصباغ"] : ["more production", "weaker conjugation", "blocked excretion", "carries pigment"];
  const [sel, setSel] = useState<number | null>(null);
  return <div className="mk-panel mk-map" role="group" aria-label={ar ? "خريطة مفاهيم" : "Concept map"}>
    <p className="mk-kicker">{ar ? "المفاهيم والروابط · اضغط على مفهوم" : "Concepts & interlinks · tap a concept"}</p>
    <div className="relative mt-3 aspect-[4/3] w-full">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
        {nodes.slice(1).map((n, i) => <line key={i} x1={50} y1={50} x2={Number(n[1])} y2={Number(n[2])} className="mk-map-line" data-on={sel === null || sel === i + 1 ? "" : undefined} vectorEffect="non-scaling-stroke" />)}
      </svg>
      {nodes.map((n, i) => <button key={i} type="button" className="mk-node" data-center={i === 0 ? "" : undefined} data-on={sel === i ? "" : undefined} style={{ left: `${n[1]}%`, top: `${n[2]}%` }} onClick={() => setSel(sel === i ? null : i)} aria-pressed={sel === i}>{n[0]}</button>)}
    </div>
    <p className="mt-3 min-h-6 text-sm text-[var(--mk-muted)]" aria-live="polite">{sel && sel > 0 ? `${nodes[sel][0]} → ${nodes[0][0]}: ${links[sel - 1]}` : ar ? "كل رابط يوضّح كيف يرتبط مفهومان." : "Each link explains how two concepts relate."}</p>
  </div>;
}

/** Static question preview for the exam section (the interactive version is in the demo above). */
function QuestionPreview({ lang }: { lang: Lang }) {
  const ar = lang === "ar";
  const [hints, setHints] = useState(0);
  return <div className="mk-panel">
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="mk-kicker">{ar ? "سؤال بأسلوب SMLE · من الشريحة ٣" : "SMLE-style MCQ · from slide 3"}</p><span className="mk-tag">{ar ? "متوسط" : "Medium"}</span></div>
    <p className="mt-3 font-semibold">{ar ? "فقر الدم وارتفاع الخلايا الشبكية وغلبة البيليروبين غير المباشر تشير إلى أي عملية؟" : "Anemia, reticulocytosis and indirect predominance point to what process?"}</p>
    <div className="mt-4 grid gap-2 sm:grid-cols-3">
      {(ar ? [["انسداد القنوات", "الانسداد يرفع الكسر المباشر."], ["انحلال الدم", ""], ["ركود صفراوي معزول", "لا يفسّر ارتفاع الخلايا الشبكية."]] : [["Duct obstruction", "Obstruction raises the direct fraction."], ["Hemolysis", ""], ["Isolated cholestasis", "Does not explain reticulocytosis."]]).map(([o, why], i) => <div key={i} className="mk-option" data-ok={i === 1 ? "" : undefined}>
        <span className="font-semibold">{String.fromCharCode(65 + i)}. {o}</span>{why ? <span className="mt-1 block text-xs text-[var(--mk-muted)]">✕ {why}</span> : <span className="mt-1 block text-xs text-[#6ee7b7]">✓ {ar ? "زيادة تكسّر كريات الدم الحمراء ترفع إنتاج البيليروبين." : "Faster red cell breakdown increases bilirubin production."}</span>}
      </div>)}
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <button type="button" className="mk-btn mk-btn-ghost mk-btn-sm" disabled={hints >= 2} onClick={() => setHints((h) => Math.min(2, h + 1))}><Lightbulb size={15} aria-hidden />{ar ? `تلميح ${Math.min(hints + 1, 2)} من ٢` : `Hint ${Math.min(hints + 1, 2)} of 2`}</button>
      {hints >= 1 && <span className="mk-note">{ar ? "فقر الدم مع ارتفاع الخلايا الشبكية يعني استبدالًا سريعًا لكريات الدم." : "Anemia plus reticulocytosis means red cells are being replaced quickly."}</span>}
      {hints >= 2 && <span className="mk-note">{ar ? "التكسّر الأسرع يرفع الكسر غير المباشر." : "Faster destruction raises the indirect fraction."}</span>}
    </div>
  </div>;
}

function TabletCards({ lang }: { lang: Lang }) {
  const ar = lang === "ar";
  const [flip, setFlip] = useState(false);
  return <div className="flex h-full flex-col gap-3 p-4">
    <div className="flex items-center justify-between text-xs text-[var(--mk-muted)]"><span>{ar ? "البطاقات · ٣ من ٦" : "Flashcards · 3 of 6"}</span><span>{ar ? "تكرار متباعد" : "Spaced repetition"}</span></div>
    <button type="button" className="mk-flash" data-flip={flip ? "" : undefined} onClick={() => setFlip((v) => !v)} aria-label={ar ? "اقلب البطاقة" : "Flip card"}>
      <span className="mk-flash-face">{ar ? "أي إنزيم يقرن البيليروبين؟" : "Which enzyme conjugates bilirubin?"}<small>{ar ? "اضغط للقلب" : "Tap to flip"}</small></span>
      <span className="mk-flash-face mk-flash-back">UGT1A1<small>{ar ? "يضيف حمض الغلوكورونيك في الخلايا الكبدية." : "Attaches glucuronic acid in hepatocytes."}</small></span>
    </button>
    <div className="grid grid-cols-3 gap-2 text-center text-xs">{(ar ? ["مجددًا", "جيد", "سهل"] : ["Again", "Good", "Easy"]).map((x) => <span key={x} className="mk-chipbtn justify-center">{x}</span>)}</div>
  </div>;
}

