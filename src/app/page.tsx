import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight, BookOpen, Bot, Check, FileSearch, Film, Gamepad2, Layers, ListChecks, Minus, Puzzle, ScrollText, ShieldCheck, Target, Upload,
} from "lucide-react";
import { getViewer } from "@/lib/auth/session";
import { effectivePlans } from "@/lib/db/store";
import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";
import { HeroIllustration } from "@/components/public/HeroIllustration";
import { formatUsd, priceSuffix, purchasable } from "@/components/public/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Umar Channa's SMLE Study Aid — Upload. Understand. Practice. Master." },
  description:
    "Upload your own medical lecture slides and get slide-by-slide explanations, 10 summary formats, an animated atlas, 25 interactive activities, flashcards and MCQs — each linked back to the slide it came from.",
};

const STEPS = [
  { n: "01", word: "Upload", text: "Add your lecture as a PDF, PowerPoint, Word file or slide photos. It stays private to your account.", icon: Upload },
  { n: "02", word: "Understand", text: "Every slide explained in plain English, each sentence rephrased 4–5 ways until one clicks.", icon: BookOpen },
  { n: "03", word: "Practice", text: "Activities, keyword match, flashcards and MCQs built from what your lecturer actually taught.", icon: Gamepad2 },
  { n: "04", word: "Master", text: "Spaced repetition and weakness analysis show you what to revisit — and what you already know.", icon: Target },
] as const;

type Feat = { kicker: string; title: string; text: string; icon: React.ComponentType<{ size?: number; className?: string }>; tier: "basic" | "advanced" };
const FEATURES: Feat[] = [
  { kicker: "Explain", title: "Slide-by-slide explanations", text: "Each sentence on each slide, explained and paraphrased 4–5 different ways, with the source slide number beside it.", icon: BookOpen, tier: "basic" },
  { kicker: "Revise", title: "10 summary formats", text: "Master summary, 5-minute sheet, 60-second sheet, slide keywords, comparison tables, flowcharts, mind map, mnemonics, exam traps and keyword → answer triggers.", icon: ScrollText, tier: "basic" },
  { kicker: "See", title: "Illustrated atlas & looping animations", text: "Schematic diagrams of the lecture's mechanisms, plus short looping animations you can export as a GIF for your own notes.", icon: Film, tier: "basic" },
  { kicker: "Play", title: "25 interactive activity types", text: "Sequencing, labelling, sorting, crossword, clinical detective, virtual lab, decision trees, boss battle and more — active recall instead of re-reading.", icon: Gamepad2, tier: "basic" },
  { kicker: "Match", title: "Keyword match", text: "Built from the terms your lecturer bolded, underlined or coloured — so you drill exactly what they emphasised.", icon: Puzzle, tier: "basic" },
  { kicker: "Recall", title: "30–40 FSRS flashcards", text: "Flippable cards per lecture, scheduled with the FSRS spaced-repetition algorithm so reviews land just before you'd forget.", icon: Layers, tier: "advanced" },
  { kicker: "Test", title: "35 short + 8 clinical MCQs", text: "Original single-best-answer questions per lecture, each with 2 hints and an explanation for every option — not just the right one.", icon: ListChecks, tier: "advanced" },
  { kicker: "Audit", title: "Coverage report", text: "Checks that every slide and emphasised keyword made it into the study material, and tells you plainly what's missing.", icon: FileSearch, tier: "basic" },
  { kicker: "Ask", title: "Lecture-aware AI tutor", text: "Ask follow-up questions and get answers grounded in the lecture you're studying, with daily message allowances per plan.", icon: Bot, tier: "basic" },
  { kicker: "Improve", title: "Weakness analysis", text: "Built from your answers, delayed flashcard recall and activity scores — not from how many pages you clicked.", icon: Target, tier: "basic" },
];

const PROV = [
  { label: "Lecture", cls: "chip-teal", text: "Directly supported by your uploaded slides." },
  { label: "Simplified", cls: "chip-plum", text: "An explanation added to make lecture content easier." },
  { label: "Supplementary", cls: "chip-saffron", text: "Extra knowledge that is not in your lecture — clearly marked." },
  { label: "Needs review", cls: "chip-coral", text: "Uncertain — flagged so you check it with your teacher." },
];

type Cell = { v: "yes" | "no" | "some"; t: string };
const COMPARE: { row: string; chat: Cell; bank: Cell; us: Cell }[] = [
  {
    row: "Built from your own lecture slides",
    chat: { v: "some", t: "Only what you paste in, one chat at a time" },
    bank: { v: "no", t: "A fixed question set, not your lectures" },
    us: { v: "yes", t: "Every lecture you upload, slide by slide" },
  },
  {
    row: "Each item points to its source slide",
    chat: { v: "no", t: "Not by default" },
    bank: { v: "no", t: "Not applicable" },
    us: { v: "yes", t: "Slide references (p.12) on explanations, cards and questions" },
  },
  {
    row: "Says what came from the lecture vs. what was added",
    chat: { v: "no", t: "Usually blended together" },
    bank: { v: "no", t: "Not applicable" },
    us: { v: "yes", t: "Lecture · Simplified · Supplementary · Needs review labels" },
  },
  {
    row: "Checks that nothing in the lecture was skipped",
    chat: { v: "no", t: "No coverage check" },
    bank: { v: "no", t: "Not applicable" },
    us: { v: "yes", t: "A coverage report for every lecture" },
  },
  {
    row: "Huge bank of questions across every topic",
    chat: { v: "some", t: "Can write questions on request" },
    bank: { v: "yes", t: "Usually their main strength" },
    us: { v: "no", t: "No — questions are original and limited to your lectures" },
  },
  {
    row: "Reviewed by educators",
    chat: { v: "no", t: "No" },
    bank: { v: "some", t: "Varies by provider" },
    us: { v: "no", t: "Not yet — AI-generated unless marked “Educator reviewed”" },
  },
];

function Mark({ c }: { c: Cell }) {
  const icon = c.v === "yes" ? <Check size={16} className="text-ok" /> : c.v === "no" ? <Minus size={16} className="text-muted" /> : <span className="inline-block size-2.5 rounded-full border-2 border-saffron" />;
  const sr = c.v === "yes" ? "Yes" : c.v === "no" ? "No" : "Partly";
  return (
    <span className="flex items-start gap-2 text-[14.5px]">
      <span className="mt-1 grid size-4 shrink-0 place-items-center" aria-hidden>{icon}</span>
      <span><span className="sr-only">{sr}: </span>{c.t}</span>
    </span>
  );
}

export default async function LandingPage() {
  const viewer = await getViewer();
  const plans = effectivePlans();
  const teaser = [plans.basic, plans.advanced, plans.lifetime];

  return (
    <>
      <PublicHeader signedIn={!!viewer} />
      <main id="main">
        {/* ---------------- hero ---------------- */}
        <section className="mx-auto grid max-w-[1200px] items-center gap-10 px-4 pb-14 pt-10 sm:px-6 md:pt-16 lg:grid-cols-[1.05fr_1fr]">
          <div className="anim-rise">
            <p className="card-tab">
              <span className="inline-block size-2 rounded-full bg-coral" aria-hidden /> For Batterjee Medical College students &amp; SMLE prep
            </p>
            <h1 className="mt-4 text-[2.5rem] font-extrabold leading-[1.02] sm:text-6xl">
              <span className="block">Upload.</span>
              <span className="block">Understand.</span>
              <span className="block text-teal">Practice.</span>
              <span className="block">
                <span className="relative inline-block">
                  Master.
                  <svg className="absolute -bottom-2 left-0 h-3 w-full" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden>
                    <path d="M2 8 C 50 2, 120 12, 198 4" fill="none" stroke="var(--saffron)" strokeWidth="4" strokeLinecap="round" />
                  </svg>
                </span>
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-[17.5px] leading-relaxed text-ink/85">
              Turn your own lecture slides into a complete study set — plain-English explanations, summaries, animations, games, flashcards and exam-style questions — with every item traced back to the slide it came from.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href={viewer ? "/dashboard" : "/signup"} className="btn btn-primary">
                {viewer ? "Open your dashboard" : "Get started"} <ArrowRight size={16} />
              </Link>
              <Link href="/demo" className="btn btn-ghost">Check demo availability</Link>
            </div>
            <p className="mt-4 text-sm text-muted">Plans from {formatUsd(plans.basic.priceUsd ?? 10)}/month · demonstration billing, nothing is charged yet.</p>
          </div>
          <div className="relative">
            <div className="card relative overflow-hidden p-3 sm:p-5">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="card-tab">Specimen · one slide, four outputs</span>
                <span className="chip">Example</span>
              </div>
              <HeroIllustration />
            </div>
          </div>
        </section>

        {/* ---------------- four steps ---------------- */}
        <section aria-labelledby="steps-h" className="border-y border-line bg-surface/70">
          <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
            <h2 id="steps-h" className="sr-only">How it works</h2>
            <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s) => {
                const Icon = s.icon;
                return (
                  <li key={s.n} className="relative pl-14">
                    <span className="absolute left-0 top-0 grid size-11 place-items-center rounded-xl border border-line bg-paper text-teal">
                      <Icon size={20} />
                    </span>
                    <div className="font-mono text-[11px] tracking-[.12em] text-muted">STEP {s.n}</div>
                    <h3 className="text-xl font-bold">{s.word}</h3>
                    <p className="mt-1 text-[15px] text-muted">{s.text}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* ---------------- features ---------------- */}
        <section id="features" aria-labelledby="features-h" className="mx-auto max-w-[1200px] scroll-mt-20 px-4 py-16 sm:px-6">
          <div className="max-w-2xl">
            <p className="card-tab">What you get from every lecture</p>
            <h2 id="features-h" className="mt-2 text-3xl font-bold sm:text-4xl">One upload. Ten ways to learn it.</h2>
            <p className="mt-3 text-[16.5px] text-muted">
              Everything below is generated from the lecture you upload, not from a generic syllabus. Items marked <span className="chip chip-teal align-middle">Advanced</span> need the Advanced or Student Lifetime plan.
            </p>
          </div>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => {
              const Icon = f.icon;
              return (
                <li key={f.title} className="card flex flex-col p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="card-tab">
                      <span className="font-bold text-ink">{String(i + 1).padStart(2, "0")}</span> · {f.kicker}
                    </span>
                    <span className={`chip ${f.tier === "advanced" ? "chip-teal" : ""}`}>{f.tier === "advanced" ? "Advanced" : "All plans"}</span>
                  </div>
                  <div className="mt-4 flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sunken text-ink"><Icon size={19} /></span>
                    <h3 className="pt-1.5 text-lg font-bold">{f.title}</h3>
                  </div>
                  <p className="mt-3 text-[15px] leading-relaxed text-muted">{f.text}</p>
                </li>
              );
            })}
            <li className="card flex flex-col justify-between border-dashed bg-transparent p-5 shadow-none sm:col-span-2 lg:col-span-2">
              <div>
                <span className="card-tab">See it before you sign up</span>
                <p className="mt-3 text-lg font-bold">No public sample lecture is configured yet. Private course lectures stay private; open the demo page for details or sign in to study your own.</p>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href="/demo" className="btn btn-teal">Open the demo <ArrowRight size={16} /></Link>
                <Link href="/pricing" className="btn btn-ghost">Compare plans</Link>
              </div>
            </li>
          </ul>
        </section>

        {/* ---------------- how it compares ---------------- */}
        <section aria-labelledby="compare-h" className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6">
          <div className="max-w-2xl">
            <p className="card-tab">How it compares — honestly</p>
            <h2 id="compare-h" className="mt-2 text-3xl font-bold sm:text-4xl">Narrow on purpose: your lectures, covered properly.</h2>
            <p className="mt-3 text-[16.5px] text-muted">This isn&apos;t a replacement for a big question bank or your textbooks. It&apos;s built to make sure you&apos;ve genuinely learned what was on your slides.</p>
          </div>

          <div className="card mt-8 overflow-hidden">
            <div className="hidden grid-cols-[1.2fr_1fr_1fr_1.15fr] gap-4 border-b border-line bg-sunken px-5 py-3 md:grid" aria-hidden>
              <span className="card-tab">Question</span>
              <span className="card-tab">General AI chatbot</span>
              <span className="card-tab">Generic question bank</span>
              <span className="card-tab !text-teal">This study aid</span>
            </div>
            <ul>
              {COMPARE.map((r) => (
                <li key={r.row} className="grid gap-3 border-b border-line px-5 py-4 last:border-b-0 md:grid-cols-[1.2fr_1fr_1fr_1.15fr] md:gap-4">
                  <h3 className="text-[15.5px] font-bold">{r.row}</h3>
                  <div><span className="card-tab mb-1 md:hidden">General AI chatbot</span><Mark c={r.chat} /></div>
                  <div><span className="card-tab mb-1 md:hidden">Generic question bank</span><Mark c={r.bank} /></div>
                  <div className="rounded-xl bg-teal-soft/60 p-2 md:-m-2"><span className="card-tab mb-1 !text-teal md:hidden">This study aid</span><Mark c={r.us} /></div>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-[1fr_1.4fr]">
            <div className="card p-5">
              <span className="card-tab">Provenance labels</span>
              <h3 className="mt-2 text-xl font-bold">You always know where a sentence came from.</h3>
              <p className="mt-2 text-[15px] text-muted">Every explanation carries one of four labels, so supplementary material never quietly mixes with what your lecturer said.</p>
            </div>
            <ul className="card grid gap-3 p-5 sm:grid-cols-2">
              {PROV.map((p) => (
                <li key={p.label} className="flex flex-col gap-1.5">
                  <span className={`chip ${p.cls} self-start !text-[12px]`}>{p.label}</span>
                  <span className="text-[14.5px] text-muted">{p.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------------- pricing teaser ---------------- */}
        <section aria-labelledby="pricing-h" className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <p className="card-tab">Pricing</p>
              <h2 id="pricing-h" className="mt-2 text-3xl font-bold sm:text-4xl">Two monthly plans. One student offer in the works.</h2>
            </div>
            <Link href="/pricing" className="btn btn-ghost">Full pricing &amp; comparison <ArrowRight size={16} /></Link>
          </div>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {teaser.map((p) => (
              <li key={p.id} className={`card relative p-5 ${p.recommended ? "ring-2 ring-teal" : ""}`}>
                <div className="flex items-center justify-between">
                  <span className="card-tab">{p.billing === "monthly" ? "Monthly" : "One-time"}</span>
                  {p.recommended && <span className="chip chip-teal">Recommended</span>}
                </div>
                <h3 className="mt-2 text-xl font-bold">{p.name}</h3>
                <p className="mt-1 min-h-[3rem] text-[15px] text-muted">{p.tagline}</p>
                <p className="mt-3 font-mono text-3xl font-bold">
                  {p.priceUsd != null ? formatUsd(p.priceUsd) : "—"}
                  <span className="ml-1 text-sm font-medium text-muted">{p.priceUsd != null ? priceSuffix(p) : "Price not set yet"}</span>
                </p>
                {!purchasable(p) && <p className="mt-1 text-sm text-saffron">Coming soon · waitlist open</p>}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted">Billing is a demonstration right now: no money is charged and no card details are requested.</p>
        </section>

        {/* ---------------- honesty ---------------- */}
        <section aria-labelledby="trust-h" className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="card overflow-hidden">
            <div className="h-2 bg-[repeating-linear-gradient(135deg,var(--saffron)_0_10px,transparent_10px_20px)] opacity-60" aria-hidden />
            <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1fr_1.6fr]">
              <div>
                <p className="card-tab"><ShieldCheck size={13} /> Read before you rely on it</p>
                <h2 id="trust-h" className="mt-2 text-3xl font-bold">What this is — and isn&apos;t.</h2>
                <p className="mt-3 text-[15.5px] text-muted">We&apos;d rather you trust it for the right reasons.</p>
              </div>
              <ul className="grid gap-5 sm:grid-cols-2">
                <li>
                  <h3 className="font-bold">Independent</h3>
                  <p className="mt-1 text-[15px] text-muted">Not affiliated with, or endorsed by, Batterjee Medical College or the Saudi Commission for Health Specialties (SCFHS). Curriculum mapping isn&apos;t verified with any university.</p>
                </li>
                <li>
                  <h3 className="font-bold">AI can be wrong</h3>
                  <p className="mt-1 text-[15px] text-muted">Content is AI-generated from your lecture and can contain errors. Check anything important against your slides, your teachers and your references.</p>
                </li>
                <li>
                  <h3 className="font-bold">Educational aid only</h3>
                  <p className="mt-1 text-[15px] text-muted">For studying, not for clinical decisions or patient care. Practice questions are original — they are not past exam papers.</p>
                </li>
                <li>
                  <h3 className="font-bold">Your lectures stay private</h3>
                  <p className="mt-1 text-[15px] text-muted">Uploads are visible only to your account. When live AI generation is on, extracted lecture text is sent to an AI provider to produce your material — see <Link href="/privacy" className="font-semibold text-teal underline-offset-2 hover:underline">Privacy</Link>.</p>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* ---------------- final CTA ---------------- */}
        <section className="mx-auto max-w-[1200px] px-4 pt-16 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-rail p-6 text-rail-ink sm:p-10 md:flex-row md:items-center">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[.14em] text-rail-ink/60">Start with one lecture</p>
              <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Pick the lecture you&apos;re most worried about.</h2>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href={viewer ? "/upload" : "/signup"} className="btn btn-teal">{viewer ? "Upload a lecture" : "Create an account"}</Link>
              <Link href="/demo" className="btn border-white/25 text-white hover:bg-white/10">Try the demo first</Link>
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
