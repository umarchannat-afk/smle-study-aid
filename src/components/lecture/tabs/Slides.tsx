"use client";
import { useMemo, useState } from "react";
import { ChevronDown, Lightbulb, AlertTriangle, Brain, Search, Eye, Wand2, BookOpenCheck, Languages } from "lucide-react";
import type { PageExplanation, StudyContent } from "@/lib/schema/lecture";
import { ProvBadge, Refs, SectionTitle } from "../bits";
import { useLecture } from "../context";
import { DiagramView } from "../../visuals/Diagram";
import { markPageRead, useProgress } from "@/lib/progress/client";
import { useLocale } from "@/components/i18n/LocaleProvider";

const ANGLES = ["Plain words", "Analogy", "Cause → effect", "Patient angle", "Exam lens"];

function Sentence({ s }: { s: PageExplanation["sentences"][number] }) {
  const [k, setK] = useState(0);
  return (
    <li className="rounded-xl border border-line p-3" data-testid="sentence">
      <div className="flex flex-wrap items-start gap-2">
        <p className="flex-1 text-[15px] font-semibold">“{s.source}”</p>
        <ProvBadge p={s.provenance} />
      </div>
      <div className="mt-2 flex flex-wrap gap-1" role="tablist" aria-label="Explanations">
        {s.paraphrases.map((_, i) => (
          <button key={i} role="tab" aria-selected={k === i} onClick={() => setK(i)} className={`rounded-lg px-2.5 py-1 text-xs font-bold ${k === i ? "bg-teal text-white" : "bg-sunken text-muted hover:text-ink"}`}>
            {i + 1}. {ANGLES[i] ?? `Way ${i + 1}`}
          </button>
        ))}
      </div>
      <p className="anim-rise mt-2 text-[15.5px] leading-relaxed" key={k}>
        {s.paraphrases[k]}
      </p>
      {s.why && (
        <p className="mt-2 rounded-lg bg-teal-soft/70 px-3 py-2 text-sm">
          <strong>Why / how: </strong>
          {s.why}
        </p>
      )}
    </li>
  );
}

function PageCard({ p, defaultOpen }: { p: PageExplanation; defaultOpen: boolean }) {
  const { lectureId, openPage, diagrams, translateSection } = useLecture();
  const { t } = useLocale();
  const [arabicPage, setArabicPage] = useState<PageExplanation | null>(null);
  const [showArabic, setShowArabic] = useState(false);
  const [translationBusy, setTranslationBusy] = useState(false);
  const [translationError, setTranslationError] = useState("");
  const [open, setOpen] = useState(defaultOpen);
  const [reveal, setReveal] = useState<Set<number>>(new Set());
  const read = useProgress((x) => x.lectures[lectureId]?.pagesRead.includes(p.n) ?? false);
  const diagram = diagrams.find((d) => d.id === p.diagramId) ?? diagrams.find((d) => d.pages.includes(p.n));
  async function translatePage() {
    setTranslationBusy(true); setTranslationError("");
    try {
      const result = await translateSection("pages", String(p.n));
      setArabicPage(result.translated as PageExplanation); setShowArabic(true);
    } catch (e) { setTranslationError((e as Error).message); }
    finally { setTranslationBusy(false); }
  }
  return (
    <article id={`page-${p.n}`} className="card scroll-mt-32 overflow-hidden" data-testid={`page-card-${p.n}`}>
      <button
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
        onClick={() => {
          setOpen((o) => !o);
          markPageRead(lectureId, p.n);
        }}
        aria-expanded={open}
      >
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl font-mono text-sm font-bold ${read ? "bg-teal text-white" : "bg-sunken"}`}>{p.n}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-bold leading-tight" dir="auto">{p.title}</span>
          <span className="text-xs text-muted">{p.sentences.length} sentences explained · {p.terms.length} terms</span>
        </span>
        {p.needsReview && <span className="chip chip-coral"><AlertTriangle size={12} /> Review</span>}
        <ChevronDown size={18} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <div className="border-t border-line px-4 py-3">
        <ul className="space-y-1">
          {p.essentials.map((e, i) => (
            <li key={i} className="flex gap-2 text-[15.5px]">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-coral" /> {e}
            </li>
          ))}
        </ul>
        <div className="mt-2 flex flex-wrap gap-2">
          <button className="btn btn-ghost btn-sm" onClick={() => openPage(p.n)}><Eye size={14} /> View slide {p.n}</button>
          {!open && <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}><Wand2 size={14} /> Explain in detail</button>}
          {arabicPage ? <button className="btn btn-ghost btn-sm" onClick={() => setShowArabic((v) => !v)}>{showArabic ? t("Hide Arabic translation") : t("Show Arabic translation")}</button> : <button className="btn btn-ghost btn-sm" disabled={translationBusy} onClick={() => void translatePage()}><Languages size={14} />{translationBusy ? t("Translating…") : t("Translate this slide to Arabic")}</button>}
          {translationError && <span role="status" className="text-xs text-bad">{translationError}</span>}
        </div>
      </div>
      {open && (
        <div className="anim-rise space-y-4 border-t border-line bg-paper/40 px-4 py-4">
          {p.needsReview && <p className="rounded-lg bg-coral-soft px-3 py-2 text-sm text-bad" dir="auto">{p.reviewNote ?? "This page could not be interpreted reliably and needs review. Nothing has been invented for it."}</p>}
          {p.sentences.length > 0 && (
            <div>
              <h4 className="mb-2 font-display font-bold">Every point, explained 4–5 different ways</h4>
              <ul className="space-y-2">{p.sentences.map((s) => <Sentence key={s.id} s={s} />)}</ul>
            </div>
          )}
          {p.terms.length > 0 && (
            <div>
              <h4 className="mb-2 font-display font-bold">Difficult words</h4>
              <dl className="grid gap-2 sm:grid-cols-2">
                {p.terms.map((t) => (
                  <div key={t.term} className="rounded-xl bg-sunken px-3 py-2">
                    <dt className="font-bold">{t.term}</dt>
                    <dd className="text-sm">{t.meaning}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {p.mechanism && <p className="rounded-xl border-l-4 border-teal bg-surface px-3 py-2" dir="auto"><strong className="flex items-center gap-1.5"><Brain size={16} /> Mechanism</strong>{p.mechanism}</p>}
          {diagram && (
            <div className="rounded-xl border border-line bg-surface p-3">
              <div className="mb-1 text-sm font-bold">{diagram.title} <span className="chip ml-1">Schematic</span></div>
              <DiagramView d={diagram} />
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {p.memoryTip && <p className="rounded-xl bg-plum-soft px-3 py-2 text-sm" dir="auto"><strong className="flex items-center gap-1.5"><Lightbulb size={15} /> Memory tip</strong>{p.memoryTip}</p>}
            {p.examTrap && <p className="rounded-xl bg-coral-soft px-3 py-2 text-sm" dir="auto"><strong className="flex items-center gap-1.5"><AlertTriangle size={15} /> Exam trap</strong>{p.examTrap}</p>}
          </div>
          {p.recall.length > 0 && (
            <div>
              <h4 className="mb-2 flex items-center gap-1.5 font-display font-bold"><BookOpenCheck size={16} /> Quick active recall</h4>
              <ul className="space-y-2">
                {p.recall.map((r, i) => (
                  <li key={i} className="rounded-xl border border-line p-3">
                    <p className="font-semibold">{r.q}</p>
                    {reveal.has(i) ? <p className="anim-rise mt-1 text-teal">{r.a}</p> : <button className="btn btn-ghost btn-sm mt-2" onClick={() => setReveal(new Set(reveal).add(i))}>Reveal answer</button>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Refs pages={[p.n]} />
        </div>
      )}
      {arabicPage && showArabic && <section dir="rtl" lang="ar" className="space-y-3 border-t border-teal/30 bg-teal-soft/30 px-4 py-4 text-right" aria-label={t("Arabic translation")}>
        <h4 className="font-display text-lg font-bold">{arabicPage.title}</h4>
        <ul className="space-y-1">{arabicPage.essentials.map((item, index) => <li key={index}>• {item}</li>)}</ul>
        {arabicPage.sentences.map((sentence) => <div key={sentence.id} className="rounded-xl border border-line bg-surface p-3">
          {sentence.source && <p className="font-semibold" dir="auto">{sentence.source}</p>}
          <ul className="mt-2 list-disc space-y-1 pr-5">{sentence.paraphrases.map((line, index) => <li key={index}>{line}</li>)}</ul>
          {sentence.why && <p className="mt-2">{sentence.why}</p>}
        </div>)}
        {arabicPage.terms.map((term) => <div key={term.term} className="rounded-xl bg-surface p-3"><strong dir="auto">{term.term}</strong><p>{term.meaning}</p></div>)}
        {arabicPage.mechanism && <p>{arabicPage.mechanism}</p>}
        {arabicPage.memoryTip && <p>{arabicPage.memoryTip}</p>}
        {arabicPage.examTrap && <p>{arabicPage.examTrap}</p>}
      </section>}
    </article>
  );
}

export function Slides({ study }: { study: StudyContent }) {
  const [q, setQ] = useState("");
  const pages = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return study.pages;
    return study.pages.filter((p) => [p.title, ...p.essentials, ...p.sentences.map((s) => s.source), ...p.terms.map((x) => x.term)].join(" ").toLowerCase().includes(t));
  }, [q, study.pages]);
  return (
    <div className="space-y-4">
      <SectionTitle kicker="Section 2" title="Complete slide-by-slide explanation">
        Essentials first. Tap a slide to see every sentence explained in 4–5 different ways, difficult words, the mechanism, memory tips, exam traps and active-recall questions.
      </SectionTitle>
      <label className="relative block">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input className="input !pl-9" placeholder="Search this lecture's slides…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search slides" />
      </label>
      {pages.map((p, i) => <PageCard key={p.n} p={p} defaultOpen={i === 0 && !q} />)}
      {!pages.length && <p className="text-muted">No slides match “{q}”.</p>}
    </div>
  );
}
