"use client";
import { NarrationPlayer, useNarrator } from "@/components/speech/NarrationPlayer";
import { segmentsOf, type Segment } from "@/lib/speech/narrator";
import { missingSlideNotes } from "@/lib/content/slide-notes";
import type { SlideText } from "@/lib/content/slide-filter";
import { slideTexts } from "@/lib/speech/texts";
import { useMemo, useState } from "react";
import { Sparkles, ChevronDown, Lightbulb, AlertTriangle, Brain, Search, Eye, Wand2, BookOpenCheck, Languages, Target } from "lucide-react";
import type { PageExplanation, StudyContent } from "@/lib/schema/lecture";
import { ProvBadge, Refs, SectionTitle } from "../bits";
import { useLecture } from "../context";
import { DiagramView } from "../../visuals/Diagram";
import type { Diagram } from "@/lib/schema/lecture";
import { StudyMd } from "../bits";
import { answerView } from "@/lib/text/chain-diagram";
import { markPageRead, useProgress } from "@/lib/progress/client";
import { useLocale } from "@/components/i18n/LocaleProvider";
import type { AuditData } from "../LectureView";
import { useLanguageSettings } from "@/lib/language-settings";
import type { Keyword } from "@/lib/schema/lecture";
import { findEmphasisKeyword } from "@/lib/emphasis";
import { GoogleImages } from "./GoogleImages";
import { entityTerms, imageSubject, type ImageContext } from "@/lib/media/medical-image-query";
import type { TrustedImage } from "@/lib/media/trusted-image";
/** College names, departments and dates are layout, not study content: never list them as emphasized phrases. */
const ADMIN_PHRASE = /batterjee|medical college|college of medicine|university|faculty of|department of|academic year|^\s*dr\.?\s/i;

const ANGLES = ["Plain words", "Analogy", "Cause → effect", "Patient angle", "Exam lens"];

type Simple = { title: string; terms: { term: string; meaning: string }[]; steps: string[]; exam: string; pages: number[] };

/** Built from the lecture's own explanation when live AI is off (no extra cost). */
function simpleFromSentence(s: PageExplanation["sentences"][number], page: number): Simple {
  const steps = (s.why || s.paraphrases[2] || s.paraphrases[0] || "").split(/(?<=[.;])\s+|\s*(?:→|->)\s*/).map((x) => x.trim().replace(/[.;]$/, "")).filter((x) => x.length > 3).slice(0, 5);
  return { title: s.source.length > 70 ? `${s.source.slice(0, 67)}…` : s.source, terms: [], steps, exam: s.paraphrases[4] ?? s.paraphrases[s.paraphrases.length - 1] ?? "", pages: [page] };
}

function removeDiagramPlaceholder(text: string): string {
  return text.replace(/\n?\[Diagram:\s*[\s\S]*\]\s*$/i, "").trim();
}

function SimpleCard({ v }: { v: Simple }) {
  const { t } = useLocale();
  return <div className="anim-rise mn-simple mn-measure mt-4 p-5" dir="auto" data-testid="simple-card">
    <p className="mn-kicker mn-kicker-accent"><Sparkles size={15} aria-hidden />{t("Simplified explanation")}</p>
    <h4 className="mt-2.5 font-display text-lg font-semibold leading-snug tracking-tight sm:text-xl">{v.title}</h4>
    {v.terms.length > 0 && <dl className="mn-defs mt-4">{v.terms.map((x, i) => <div key={i} className="mn-def"><dt>{x.term}</dt><dd>{x.meaning}</dd></div>)}</dl>}
    {v.steps.length > 0 && <div className="mt-5">
      <p className="mn-kicker mb-3">{t("How does it happen?")}</p>
      <ol className="mn-steps mn-read-text">{v.steps.map((st, i) => <li key={i} className="mn-step">
        <span className="mn-step-badge">{i + 1}</span>
        <div className="mn-step-body">{st}</div>
      </li>)}</ol>
    </div>}
    {v.exam && <div className="mn-callout mt-5" data-tone="exam"><p className="mn-kicker"><Target size={15} aria-hidden />{t("Exam keyword")}</p><p className="mn-read-text">{v.exam}</p></div>}
    {v.pages.length > 0 && <p className="mt-4 text-[0.8125rem] text-muted">{t("Source: Lecture page")} {v.pages.join(", ")}</p>}
  </div>;
}

/** this slide's own search context: its title plus the lecture's organisms, diseases, anatomy and drugs */
function useImageContext(slideTitle?: string): ImageContext {
  const { keywords } = useLecture();
  return useMemo(() => ({ title: slideTitle, entities: entityTerms(keywords) }), [slideTitle, keywords]);
}

function ImageGallery({ topic, images }: { topic: string; images: TrustedImage[] }) {
  const { locale } = useLocale();
  const [broken, setBroken] = useState<Set<string>>(() => new Set());
  return <div className="space-y-3">
        {images.length > 0 && <div className="grid gap-4 sm:grid-cols-2">{images.filter(image => !broken.has(image.url)).map((image) => <figure key={image.url} className="overflow-hidden rounded-xl border border-line/70 bg-paper">
          <img src={image.url} alt={image.title} loading="lazy" referrerPolicy="no-referrer" className="mx-auto max-h-[440px] w-full object-contain" onError={() => setBroken(prev => new Set(prev).add(image.url))} />
          <figcaption className="space-y-1 border-t border-line/70 px-3.5 py-2.5 text-xs leading-relaxed text-muted">
            <p><a href={image.pageUrl} target="_blank" rel="noreferrer" className="font-semibold text-teal underline">{image.title} · {image.creator}</a></p>
            <p>{locale === "ar" ? "المصدر:" : "Listed source:"} {image.source} · <a href={image.licenseUrl} target="_blank" rel="noreferrer" className="text-teal underline">{image.license}</a></p>
          </figcaption>
        </figure>)}</div>}
        {images.length === 0 && <p className="rounded-xl border border-dashed border-line px-4 py-3 text-sm text-muted" data-testid="no-reference-images">{locale === "ar" ? "لم يُعثر على صور مرجعية ذات صلة. جرّب بحثًا آخر." : "No relevant reference images found. Try another search."}</p>}
        {topic && <GoogleImages topic={topic} />}
  </div>;
}

function ReferencePhotos({ source, terms, slideTitle }: { source: string; terms: string[]; slideTitle?: string }) {
  const { t } = useLocale();
  const [images, setImages] = useState<TrustedImage[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const ctx = useImageContext(slideTitle);
  const subject = useMemo(() => imageSubject(source, terms, ctx), [source, terms, ctx]);
  // a sentence that names no medical subject gets no image search at all, rather than a guess
  if (!subject) return null;
  const topic = subject.label;
  async function search() {
    setBusy(true);
    setFailed(false);
    try {
      const { findTrustedMedicalImages } = await import("@/lib/media/trusted-image");
      setImages(await findTrustedMedicalImages(source, terms, 4, ctx));
    } catch { setFailed(true); setImages([]); }
    finally { setBusy(false); }
  }
  return <div className="mt-3 space-y-3">
    {(images === null || failed) && <button type="button" className="btn btn-ghost btn-sm" onClick={search} disabled={busy}>{busy ? t("Finding images…") : t("Find reference images")}</button>}
    {failed && <p className="text-sm text-muted">{t("Image search is busy right now. Try again in a minute.")}</p>}
    {images !== null && !failed && <ImageGallery topic={topic} images={images} />}
  </div>;
}

function Sentence({ s, page, emphasizedTerms, slideTitle }: { s: PageExplanation["sentences"][number]; page: number; emphasizedTerms: string[]; slideTitle?: string }) {
  const [k, setK] = useState(0);
  const { t, locale } = useLocale();
  const { lectureId, diagrams } = useLecture();
  const [languageSettings] = useLanguageSettings();
  const [deep, setDeep] = useState<{ text: string; diagram: Diagram | null; images: TrustedImage[]; imageStatus?: "found" | "not-found" | "unavailable" } | null>(null);
  const imageCtx = useImageContext(slideTitle);
  const imageLabel = useMemo(() => imageSubject(s.source, emphasizedTerms, imageCtx)?.label ?? "", [s.source, emphasizedTerms, imageCtx]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const cacheKey = `sa:simple:${lectureId}:${s.id}:${languageSettings.answer}`;
  const [simple, setSimple] = useState<Simple | null>(null);
  const [simpleBusy, setSimpleBusy] = useState(false);
  // one tutor call per point, remembered on this device so reopening costs nothing
  async function simplify() {
    if (simple) { setSimple(null); return; }
    try { const c = localStorage.getItem(cacheKey); if (c) { setSimple(JSON.parse(c)); return; } } catch { /* no cache */ }
    setSimpleBusy(true);
    try {
      const r = await fetch("/api/tutor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lectureId, action: "simplify", q: s.source, answerLanguage: languageSettings.answer }) });
      const j = await r.json().catch(() => ({}));
      const v: Simple = j.simple ? { ...j.simple, pages: j.simple.pages?.length ? j.simple.pages : [page] } : simpleFromSentence(s, page);
      setSimple(v);
      if (j.simple) try { localStorage.setItem(cacheKey, JSON.stringify(v)); } catch { /* full */ }
    } catch { setSimple(simpleFromSentence(s, page)); }
    finally { setSimpleBusy(false); }
  }
  // on demand only (one tutor call when clicked): the mechanism behind every finding in this sentence
  async function explainWhy() {
    const key = JSON.stringify(["mn:deep-v3", lectureId, page, s.source, languageSettings.answer, emphasizedTerms.slice(0, 8)]);
    try {
      const cached = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (cached?.until > Date.now() && Array.isArray(cached.value?.images)) {
        setDeep(cached.value);
        if (!cached.value.images.length && !cached.imagesChecked) {
          const { findTrustedMedicalImages } = await import("@/lib/media/trusted-image");
          const images = await findTrustedMedicalImages(s.source, emphasizedTerms, 4, imageCtx).catch(() => []);
          const value = { ...cached.value, images };
          setDeep(value);
          try { sessionStorage.setItem(key, JSON.stringify({ ...cached, value, imagesChecked: true })); } catch { /* private browsing */ }
        }
        return;
      }
    } catch { /* Storage can be unavailable. */ }
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/tutor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lectureId, action: "why", q: `“${s.source}” — for each sign, symptom or finding here, explain WHY it happens (underlying mechanism), step by step.`, imageTerms: emphasizedTerms.slice(0, 12), imageContext: imageCtx, answerLanguage: languageSettings.answer }) });
      const j = await r.json();
      if (!r.ok) throw new Error();
      const attached: Diagram | null = j.diagram ?? (j.diagramId ? diagrams.find((d) => d.id === j.diagramId) ?? null : null);
      const view = answerView(removeDiagramPlaceholder(String(j.answer ?? "")), !!attached, j.pages ?? []);
      let images: TrustedImage[] = Array.isArray(j.images) ? j.images : [];
      // the server could not search (offline tutor, static demo): search here, with the same strict subject check
      if (!images.length && j.imageStatus === "unavailable" && imageLabel) {
        const { findTrustedMedicalImages } = await import("@/lib/media/trusted-image");
        images = await findTrustedMedicalImages(s.source, emphasizedTerms, 4, imageCtx).catch(() => []);
      }
      const value = { text: view.text, diagram: attached ?? view.diagram, images, imageStatus: images.length ? "found" as const : j.imageStatus };
      setDeep(value);
      if (j.mode !== "offline" && j.imageStatus !== "unavailable") {
        try { sessionStorage.setItem(key, JSON.stringify({ until: Date.now() + 3600000, value })); } catch { /* Storage full. */ }
      }
    } catch { setErr(t("The tutor could not explain this phrase right now.")); }
    finally { setBusy(false); }
  }
  return (
    <li className="mn-sentence p-5" data-testid="sentence">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <p className="mn-quote min-w-0 flex-1">“{s.source}”</p>
        <ProvBadge p={s.provenance} />
      </div>
      <div className="mn-angles" role="tablist" aria-label="Explanations">
        {s.paraphrases.map((_, i) => (
          <button key={i} role="tab" aria-selected={k === i} onClick={() => setK(i)} className="mn-angle">
            {i + 1}. {t(ANGLES[i] ?? `Way ${i + 1}`)}
          </button>
        ))}
      </div>
      <p className="anim-rise mn-paraphrase" key={k}>
        {s.paraphrases[k]}
      </p>
      {s.why && (
        <div className="mn-callout mn-measure mt-4" data-tone="mechanism">
          <p className="mn-kicker"><Brain size={15} aria-hidden />{t("Why / how:").replace(/\s*[:：]\s*$/, "")}</p>
          <p className="mn-read-text">{s.why}</p>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {!deep && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void explainWhy()} data-testid="why-deep">{busy ? t("Thinking…") : t("Explain why in depth")}</button>}
        <button type="button" className="btn btn-ghost btn-sm" disabled={simpleBusy} aria-expanded={!!simple} onClick={() => void simplify()} data-testid="simplify"><Sparkles size={14} />{simpleBusy ? t("Thinking…") : simple ? t("Hide simplified explanation") : t("Simplified explanation")}</button>
      </div>
      <p className="mn-measure mt-2.5 text-[0.8125rem] leading-relaxed text-muted">{locale === "ar" ? "يستخدم البحث موضوع الشريحة للعثور على صور مرجعية مع ذكر مصدرها. يمكنك عرض نتائج إضافية في صور Google." : "Image search uses the slide topic to find attributed reference images. Google Images can show additional results."}</p>
      {simple && <SimpleCard v={simple} />}
      {!deep && <ReferencePhotos source={s.source} terms={emphasizedTerms} slideTitle={slideTitle} />}
      {deep && <div className="mn-well mt-4 space-y-5 p-5 sm:p-6" dir="auto"><StudyMd text={deep.text} />
        {imageLabel && <ImageGallery topic={imageLabel} images={deep.images} />}
        {deep.diagram && <DiagramView d={deep.diagram} />}
      </div>}
      {err && <p role="alert" className="mt-2 text-sm text-bad">{err}</p>}
    </li>
  );
}

function EmphasizedPhrases({ page, rows, keywords, lectureId }: { page: number; rows: NonNullable<AuditData>["rows"]; keywords: Keyword[]; lectureId: string }) {
  const { t } = useLocale();
  const [languageSettings] = useLanguageSettings();
  const [answers, setAnswers] = useState<Record<string, { text: string; diagram: Diagram | null }>>({});
  const { diagrams } = useLecture();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const terms = rows.filter((row) => row.pages.includes(page) && !row.excluded && !ADMIN_PHRASE.test(row.text));
  if (!terms.length) return null;
  async function explain(phrase: string) {
    if (busy) return;
    setBusy(phrase); setError("");
    try {
      const response = await fetch("/api/tutor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lectureId, action: "ask", q: `Explain the emphasized phrase “${phrase}” word by word in the context of this lecture. Keep the English term and explain it simply.`, answerLanguage: languageSettings.answer }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? t("The tutor could not explain this phrase right now."));
      const attached: Diagram | null = result.diagram ?? (result.diagramId ? diagrams.find((d) => d.id === result.diagramId) ?? null : null);
      const view = answerView(String(result.answer ?? ""), !!attached, result.pages ?? []);
      setAnswers((current) => ({ ...current, [phrase]: { text: view.text, diagram: attached ?? view.diagram } }));
    } catch { setError(t("The tutor could not explain this phrase right now.")); }
    finally { setBusy(null); }
  }
  return <section className="mn-phrases p-5 sm:p-6" aria-label={t("Emphasized phrases from the PDF")}>
    <h4 className="mn-kicker mn-phrases-title">{t("Emphasized phrases from the PDF")}</h4>
    <p className="mn-measure mt-1.5 text-sm leading-relaxed text-muted">{t("Each detected bold, underlined, coloured, or highlighted phrase is listed separately.")}</p>
    <ul className="mt-4 space-y-3">
      {terms.map((row) => {
        const keyword = findEmphasisKeyword(row.text, keywords, page);
        return <li key={`${page}:${row.text}`} className="mn-phrase p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5"><strong dir="auto" className="font-semibold">{row.text}</strong><span className="text-[0.8125rem] text-muted">{row.kinds.map((kind) => t(kind)).join(" · ")}</span>{!row.matched && <span className="chip chip-saffron">{t("Explanation missing")}</span>}</div>
          {keyword && <p className="mn-read-text mn-measure mt-2" dir="auto"><span className="font-semibold">{t("Meaning")}: </span>{keyword.definition}</p>}
          {keyword && <p className="mn-measure mt-1.5 text-sm leading-relaxed text-muted" dir="auto">{keyword.sentence}</p>}
          {answers[row.text] && <div className="mn-well mt-3 space-y-4 p-4 sm:p-5" dir="auto"><StudyMd text={answers[row.text].text} />{answers[row.text].diagram && <DiagramView d={answers[row.text].diagram!} />}</div>}
          {!answers[row.text] && <button type="button" className="btn btn-ghost btn-sm mt-3" disabled={busy !== null} onClick={() => void explain(row.text)}>{busy === row.text ? t("Thinking…") : t("Explain this phrase separately")}</button>}
        </li>;
      })}
    </ul>
    {error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}
  </section>;
}

function PageCard({ p, defaultOpen, audit, keywords }: { p: PageExplanation; defaultOpen: boolean; audit: AuditData; keywords: Keyword[] }) {
  const { lectureId, openPage, diagrams, translateSection, contentLang, arabic, translationOff } = useLecture();
  const { t } = useLocale();
  const [ownArabic, setArabicPage] = useState<PageExplanation | null>(null);
  // bilingual mode: the Arabic version of this slide (from the whole-lecture translation) appears under the English
  const bundled = contentLang === "both" ? arabic?.slides?.find((x) => x.n === p.n) ?? null : null;
  const arabicPage = ownArabic ?? (bundled && bundled.title !== p.title ? bundled : null);
  const [showArabicState, setShowArabic] = useState<boolean | null>(null);
  const showArabic = showArabicState ?? contentLang === "both";
  const [translationBusy, setTranslationBusy] = useState(false);
  const [translationError, setTranslationError] = useState("");
  const [open, setOpen] = useState(defaultOpen);
  const [reveal, setReveal] = useState<Set<number>>(new Set());
  const read = useProgress((x) => x.lectures[lectureId]?.pagesRead.includes(p.n) ?? false);
  const diagram = diagrams.find((d) => d.id === p.diagramId) ?? diagrams.find((d) => d.pages.includes(p.n));
  const emphasizedTerms = [...new Set([
    ...(audit?.rows ?? []).filter((row) => row.pages.includes(p.n) && !row.excluded).map((row) => row.text),
    ...p.terms.map((item) => item.term),
    ...keywords.filter((item) => item.pages.includes(p.n)).map((item) => item.term),
  ].filter(Boolean))];
  async function translatePage() {
    setTranslationBusy(true); setTranslationError("");
    try {
      const result = await translateSection("pages", String(p.n));
      setArabicPage(result.translated as PageExplanation); setShowArabic(true);
      if (result.note) setTranslationError(result.note);
    } catch (e) { setTranslationError(`${t("Arabic translation failed.")} ${(e as Error).message}`); }
    finally { setTranslationBusy(false); }
  }
  return (
    <article id={`page-${p.n}`} className="card scroll-mt-32 overflow-hidden" data-testid={`page-card-${p.n}`}>
      <button
        className="flex w-full items-center gap-4 px-5 py-4 text-start transition-colors hover:bg-[var(--surface-inset)]"
        onClick={() => {
          setOpen((o) => !o);
          markPageRead(lectureId, p.n);
        }}
        aria-expanded={open}
      >
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl font-mono text-sm font-bold ${read ? "bg-teal text-white dark:text-[#04201c]" : "bg-sunken"}`}>{p.n}</span>
        <span className="min-w-0 flex-1">
          <span className="mn-title block text-lg leading-snug sm:text-xl" dir="auto">{p.title}</span>
          <span className="mt-1 block text-[0.8125rem] text-muted">{p.sentences.length} {t("sentences explained")} · {p.terms.length} {t("terms")}</span>
        </span>
        {p.needsReview && <span className="chip chip-coral"><AlertTriangle size={12} /> {t("Review")}</span>}
        <ChevronDown size={18} className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <div className="px-5 pb-5 sm:ps-[4.75rem]">
        {p.essentials.length > 0 && <ul className="mn-read mn-bullets" data-dot="coral">
          {p.essentials.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>}
        <div className={`${p.essentials.length > 0 ? "mt-4 " : ""}flex flex-wrap items-center gap-2`}>
          <button className="btn btn-ghost btn-sm" onClick={() => openPage(p.n)}><Eye size={14} /> {t("View slide")} {p.n}</button>
          <NarrationPlayer compact label={t("Listen to this slide")} texts={slideTexts(p)} testid={`slide-narration-${p.n}`} />
          {!open && <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}><Wand2 size={14} /> {t("Explain in detail")}</button>}
          {translationOff ? null : arabicPage ? <button className="btn btn-ghost btn-sm" onClick={() => setShowArabic((v) => !v)}>{showArabic ? t("Hide Arabic translation") : t("Show Arabic translation")}</button> : <button className="btn btn-ghost btn-sm" disabled={translationBusy} onClick={() => void translatePage()}><Languages size={14} />{translationBusy ? t("Translating…") : t("Translate this slide to Arabic")}</button>}
          {translationError && <span role="status" className="text-sm text-bad">{translationError}</span>}
        </div>
      </div>
      {open && (
        <div className="anim-rise mn-notes mn-stack px-5 py-6 sm:px-6">
          {audit && <EmphasizedPhrases page={p.n} rows={audit.rows} keywords={keywords} lectureId={lectureId} />}
          {p.needsReview && <p className="mn-callout mn-measure mn-read-text" data-tone="warn" dir="auto">{p.reviewNote ?? t("This page could not be interpreted reliably and needs review. Nothing has been invented for it.")}</p>}
          {p.sentences.length > 0 && (
            <div>
              <h4 className="mn-kicker mb-3">{t("Every point, explained 4–5 different ways")}</h4>
              <ul className="space-y-4">{p.sentences.map((s) => <Sentence key={s.id} s={s} page={p.n} emphasizedTerms={emphasizedTerms} slideTitle={p.title} />)}</ul>
            </div>
          )}
          {p.terms.length > 0 && (
            <div>
              <h4 className="mn-kicker mb-3">{t("Difficult words")}</h4>
              <dl className="mn-defs" data-cols="2" data-on="inset">
                {p.terms.map((x) => (
                  <div key={x.term} className="mn-def">
                    <dt>{x.term}</dt>
                    <dd>{x.meaning}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {p.mechanism && <div className="mn-callout mn-measure" data-tone="mechanism" dir="auto"><p className="mn-kicker"><Brain size={15} aria-hidden />{t("Mechanism")}</p><p className="mn-read-text">{p.mechanism}</p></div>}
          {diagram && (
            <div className="mn-well p-4 sm:p-5" data-on="inset">
              <div className="mb-3 flex flex-wrap items-center gap-2 text-sm font-semibold">{diagram.title} <span className="chip">{t("Schematic")}</span></div>
              <DiagramView d={diagram} />
            </div>
          )}
          {(p.memoryTip || p.examTrap) && <div className={`grid gap-4 ${p.memoryTip && p.examTrap ? "sm:grid-cols-2" : "mn-measure"}`}>
            {p.memoryTip && <div className="mn-callout" data-tone="tip" dir="auto"><p className="mn-kicker"><Lightbulb size={15} aria-hidden />{t("Memory tip")}</p><p className="mn-read-text">{p.memoryTip}</p></div>}
            {p.examTrap && <div className="mn-callout" data-tone="trap" dir="auto"><p className="mn-kicker"><AlertTriangle size={15} aria-hidden />{t("Exam trap")}</p><p className="mn-read-text">{p.examTrap}</p></div>}
          </div>}
          {p.recall.length > 0 && (
            <div>
              <h4 className="mn-kicker mb-3"><BookOpenCheck size={15} aria-hidden />{t("Quick active recall")}</h4>
              <ul className="space-y-3">
                {p.recall.map((r, i) => (
                  <li key={i} className="mn-well p-4 sm:p-5" data-on="inset">
                    <p className="mn-read-text mn-measure font-semibold">{r.q}</p>
                    {reveal.has(i) ? <p className="anim-rise mn-read-text mn-measure mt-2 text-[color:var(--term-ink)]">{r.a}</p> : <button className="btn btn-ghost btn-sm mt-3" onClick={() => setReveal(new Set(reveal).add(i))}>{t("Reveal answer")}</button>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div><Refs pages={[p.n]} /></div>
        </div>
      )}
      {arabicPage && showArabic && <section dir="rtl" lang="ar" className="mn-ar-notes space-y-5 px-5 py-6 text-right sm:px-6" aria-label={t("Arabic translation")}>
        <NarrationPlayer compact label="استمع بالعربية" texts={slideTexts(arabicPage)} lang="ar" testid={`slide-narration-ar-${p.n}`} />
        <h4 className="mn-title text-xl">{arabicPage.title}</h4>
        {arabicPage.essentials.length > 0 && <ul className="mn-read mn-bullets" data-dot="coral">{arabicPage.essentials.map((item, index) => <li key={index}>{item}</li>)}</ul>}
        {arabicPage.sentences.map((sentence) => <div key={sentence.id} className="rounded-2xl bg-surface p-4 sm:p-5">
          {sentence.source && <p className="font-semibold" dir="auto">{sentence.source}</p>}
          <ul className="mn-read mt-2.5 list-disc space-y-1.5 ps-5">{sentence.paraphrases.map((line, index) => <li key={index}>{line}</li>)}</ul>
          {sentence.why && <p className="mn-read mt-3">{sentence.why}</p>}
        </div>)}
        {arabicPage.terms.length > 0 && <dl className="mn-defs" data-cols="2">{arabicPage.terms.map((term) => <div key={term.term} className="mn-def"><dt dir="auto">{term.term}</dt><dd>{term.meaning}</dd></div>)}</dl>}
        {arabicPage.mechanism && <p className="mn-callout mn-read-text mn-measure" data-tone="mechanism">{arabicPage.mechanism}</p>}
        {arabicPage.memoryTip && <p className="mn-callout mn-read-text mn-measure" data-tone="tip">{arabicPage.memoryTip}</p>}
        {arabicPage.examTrap && <p className="mn-callout mn-read-text mn-measure" data-tone="trap">{arabicPage.examTrap}</p>}
      </section>}
    </article>
  );
}

export function Slides({ study, audit, sourcePages }: { sourcePages: SlideText[]; study: StudyContent; audit: AuditData }) {
  const [q, setQ] = useState("");
  const { t } = useLocale();
  const pages = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return study.pages;
    return study.pages.filter((p) => [p.title, ...p.essentials, ...p.sentences.map((s) => s.source), ...p.terms.map((x) => x.term)].join(" ").toLowerCase().includes(t));
  }, [q, study.pages]);
  const missing = useMemo(() => missingSlideNotes(sourcePages, study), [sourcePages, study]);
  const query = q.trim().toLowerCase();
  const rows = [
    ...pages.map((page) => ({ n: page.n, card: <PageCard key={page.n} p={page} defaultOpen={page.n === study.pages[0]?.n && !q} audit={audit} keywords={study.keywords} /> })),
    ...missing.filter(page => [page.source, ...page.notes].join(" ").toLowerCase().includes(query)).map(page => ({
      n: page.n,
      card: <details key={page.n} className="card p-5">
        <summary className="cursor-pointer font-display text-lg font-semibold">Slide {page.n} · Source notes</summary>
        <p className="mb-3 mt-2 text-sm text-muted">Detailed explanation pending.</p>
        {page.notes.length > 0 && <ul className="mn-read mb-4 list-disc space-y-1.5 ps-5">{page.notes.map(note => <li key={note}>{note}</li>)}</ul>}
        <p className="mn-read mb-3 whitespace-pre-line" dir="auto">{page.source || "This slide needs review. Open the original slide to read it."}</p>
        <Refs pages={[page.n]} />
        {page.source && <ReferencePhotos source={page.source} terms={study.keywords.filter(k => k.pages.includes(page.n)).map(k => k.term)} />}
      </details>,
    })),
  ].sort((a, b) => a.n - b.n);
  return (
    <div className="space-y-5">
      <SectionTitle kicker={t("Section 2")} title={t("Complete slide-by-slide explanation")}>
        {t("Essentials first. Tap a slide to see every sentence explained in 4–5 different ways, difficult words, the mechanism, memory tips, exam traps and active-recall questions.")}
      </SectionTitle>
      <label className="relative block">
        <Search size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
        <input className="input !ps-10" placeholder={t("Search this lecture's slides…")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("Search slides")} />
      </label>
      <LectureListen pages={study.pages} />
      {rows.map(row => row.card)}
      {!rows.length && <p className="text-muted">{t("No slides match")} “{q}”.</p>}
    </div>
  );
}


/** "Listen to this lecture": every slide in order, sentence by sentence; the slide being read is scrolled to and highlighted. */
function LectureListen({ pages }: { pages: PageExplanation[] }) {
  const { lectureId } = useLecture();
  const { t } = useLocale();
  const { state } = useNarrator();
  const segs = useMemo<Segment[]>(() => pages.flatMap((p) => segmentsOf(slideTexts(p), undefined, `page-${p.n}`)), [pages]);
  const posKey = `sa:listen:${lectureId}`;
  const onSegment = (s: Segment, i: number) => {
    try { localStorage.setItem(posKey, String(i)); } catch { /* resume point is a convenience */ }
    document.querySelectorAll("[data-reading]").forEach((el) => el.removeAttribute("data-reading"));
    const el = s.ref ? document.getElementById(s.ref) : null;
    if (el) { el.setAttribute("data-reading", "true"); el.scrollIntoView({ behavior: "smooth", block: "start" }); }
  };
  const reading = state.ref?.startsWith("page-") ? state.ref.slice(5) : null;
  return (
    <div className="mn-listen p-4 sm:p-5" data-testid="lecture-listen">
      <p className="mb-2 text-sm font-semibold">{t("Listen to this lecture")}{reading && state.status === "playing" ? ` · ${t("Slide")} ${reading}` : ""}</p>
      <NarrationPlayer segments={segs} onSegment={onSegment} skipRefs label={t("Listen to this lecture")} testid="lecture-narration" startAt={() => { try { return Number(localStorage.getItem(posKey) || 0); } catch { return 0; } }} />
    </div>
  );
}
