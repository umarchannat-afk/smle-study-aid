"use client";
import { NarrationPlayer, useNarrator } from "@/components/speech/NarrationPlayer";
import { segmentsOf, type Segment } from "@/lib/speech/narrator";
import { missingSlideNotes } from "@/lib/content/slide-notes";
import { isStudySlide, type SlideText } from "@/lib/content/slide-filter";
import { slideTexts } from "@/lib/speech/texts";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Layers, ImageIcon, ChevronLeft, ChevronRight, Sparkles, ArrowDown, ChevronDown, Lightbulb, AlertTriangle, Brain, Search, Eye, BookOpen, BookOpenCheck, Languages } from "lucide-react";
import type { PageExplanation, StudyContent } from "@/lib/schema/lecture";
import { ProvBadge, Refs } from "../bits";
import { useLecture } from "../context";
import { DiagramView } from "../../visuals/Diagram";
import type { Diagram } from "@/lib/schema/lecture";
import { MiniMd } from "../bits";
import { answerView } from "@/lib/text/chain-diagram";
import { markPageRead, useProgress } from "@/lib/progress/client";
import { useLocale } from "@/components/i18n/LocaleProvider";
import type { AuditData } from "../LectureView";
import { useLanguageSettings } from "@/lib/language-settings";
import type { Keyword } from "@/lib/schema/lecture";
import { findEmphasisKeyword } from "@/lib/emphasis";
import { imageQueries } from "@/lib/media/image-topic";
import type { TrustedImage } from "@/lib/media/trusted-image";
import { BarrierIllustration, CausePreview } from "../StudyVisuals";

const ANGLES = ["Plain words", "Analogy", "Cause → effect", "Patient angle", "Exam lens"];

type Definition = PageExplanation["terms"][number];
type Simple = { title: string; plain: string; terms: Definition[]; steps: string[]; exam: string; pages: number[] };

/** Built from the lecture's own explanation when live AI is off (no extra cost). */
function simpleFromSentence(s: PageExplanation["sentences"][number], page: number, definitions: Definition[]): Simple {
  const plain = s.paraphrases[0] ?? s.source;
  const mechanism = s.paraphrases[2] || s.why || "";
  const steps = mechanism === plain ? [] : mechanism.split(/(?<=[.;])\s+|\s*(?:→|->)\s*/).map((step) => step.trim()).filter(Boolean);
  const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const used = ` ${normalize(s.source + " " + plain + " " + mechanism)} `;
  const terms = definitions.filter(({ term }) => {
    const word = normalize(term);
    return word && used.includes(` ${word} `);
  }).slice(0, 4);
  return { title: s.source.length > 70 ? `${s.source.slice(0, 67)}…` : s.source, plain, terms, steps, exam: s.paraphrases[4] ?? "", pages: [page] };
}

function removeDiagramPlaceholder(text: string): string {
  return text.replace(/\n?\[Diagram:\s*[\s\S]*\]\s*$/i, "").trim();
}

function SimpleCard({ v }: { v: Simple }) {
  const { t } = useLocale();
  return <div className="anim-rise mt-2 max-w-xl rounded-2xl border border-teal/25 bg-teal-soft/40 p-4" dir="auto" data-testid="simple-card">
    <p className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={16} className="text-teal" />{t("Simplified explanation")}</p>
    <h4 className="mt-2 font-display text-xl font-bold leading-snug">{v.title}</h4>
    <p className="mt-2">{v.plain}</p>
    {v.terms.length > 0 && <dl className="mt-3 space-y-2.5 border-t border-line pt-3">{v.terms.map((x, i) => <div key={i}><dt className="text-sm font-bold">{x.term}</dt><dd className="mt-0.5 text-[15px] leading-relaxed">{x.meaning}</dd></div>)}</dl>}
    {v.steps.length > 0 && <div className="mt-3 border-t border-line pt-3">
      <p className="mb-2 text-sm font-bold">{t("How does it happen?")}</p>
      <ol className="flex flex-col items-stretch">{v.steps.map((st, i) => <li key={i} className="flex flex-col items-center">
        {i > 0 && <ArrowDown size={14} className="my-1 text-teal" aria-hidden />}
        <span className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-center text-sm">{st}</span>
      </li>)}</ol>
    </div>}
    {v.exam && <div className="mt-3 rounded-xl bg-saffron-soft/60 p-3"><Lightbulb size={16} className="text-saffron" /><p className="mt-1 text-sm font-bold">{t("Exam keyword")}</p><p className="text-sm">{v.exam}</p></div>}
    {v.pages.length > 0 && <p className="mt-3 text-xs text-muted">{t("Source: Lecture page")} {v.pages.join(", ")}</p>}
  </div>;
}

function ImageGallery({ images }: { images: TrustedImage[] }) {
  const { locale, t } = useLocale();
  const [broken, setBroken] = useState<Set<string>>(() => new Set());
  const [usingOriginal, setUsingOriginal] = useState<Set<string>>(() => new Set());
  const visible = images.filter(image => !broken.has(image.url));
  if (!visible.length) return <p role="status" className="text-sm text-muted">{t("Matching reference images could not be displayed.")}</p>;
  return <div className="space-y-2">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{visible.map((image) => <figure key={image.url} className="overflow-hidden rounded-xl border border-line bg-paper">
          <img src={usingOriginal.has(image.url) ? image.fallbackUrl : image.url} alt={image.title} decoding="async" referrerPolicy="no-referrer" className="mx-auto h-64 w-full bg-white object-contain" onError={() => {
            if (image.fallbackUrl && !usingOriginal.has(image.url)) setUsingOriginal(prev => new Set(prev).add(image.url));
            else setBroken(prev => new Set(prev).add(image.url));
          }} />
          <figcaption className="space-y-1 border-t border-line px-3 py-2 text-xs text-muted">
            <p className="font-semibold">{t("Image topic")}: {image.keyword}</p>
            <p><a href={image.pageUrl} target="_blank" rel="noreferrer" className="font-semibold text-teal underline">{image.title} · {image.creator}</a></p>
            <p>{locale === "ar" ? "المصدر:" : "Listed source:"} {image.source} · <a href={image.licenseUrl} target="_blank" rel="noreferrer" className="text-teal underline">{image.license}</a></p>
          </figcaption>
        </figure>)}</div>
  </div>;
}

function ReferencePhotos({ source, terms, mechanism = "", context = "", requested = false, page }: {
  source: string; terms: string[]; mechanism?: string; context?: string; requested?: boolean; page?: number;
}) {
  const { t } = useLocale();
  const { openPage } = useLecture();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; images: TrustedImage[]; failed?: boolean }>();
  const query = imageQueries(source, terms, mechanism, context)[0];
  const active = requested || attempt > 0;
  const termsKey = JSON.stringify(terms);
  const stableTerms = useMemo(() => JSON.parse(termsKey) as string[], [termsKey]);
  const key = JSON.stringify([source, termsKey, mechanism, context, attempt]);
  const match = result?.key === key ? result : undefined;
  useEffect(() => {
    if (!active || !query) return;
    let ignored = false;
    void import("@/lib/media/trusted-image")
      .then(({ findTrustedMedicalImages }) => findTrustedMedicalImages(source, stableTerms, 4, mechanism, context))
      .then(images => { if (!ignored) setResult({ key, images }); },
        () => { if (!ignored) setResult({ key, images: [], failed: true }); });
    return () => { ignored = true; };
  }, [active, context, key, mechanism, query, source, stableTerms]);
  if (!active) return query ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAttempt(1)}><ImageIcon size={16} aria-hidden />{t("Find reference images")}</button> : null;
  return <section className="mt-2 basis-full space-y-2 rounded-lg border border-line bg-surface p-3" aria-label={t("Reference images")}>
    {query && !match ? <p role="status" className="text-sm text-muted">{t("Finding images…")}</p>
      : match?.images.length ? <ImageGallery key={key} images={match.images} />
        : <p role="status" className="text-sm text-muted">{t(match?.failed ? "Image search is temporarily unavailable." : "No closely matching reference image was found for this point.")}</p>}
    {match?.failed && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAttempt(attempt + 1)}>{t("Try image search again")}</button>}
    {query && match?.images.length === 0 && <a className="ms-2 text-sm text-teal underline" target="_blank" rel="noreferrer" href={`https://commons.wikimedia.org/wiki/Special:MediaSearch?type=image&search=${encodeURIComponent(query)}`}>{t("Search Wikimedia Commons")}</a>}
    {page && <button type="button" className="btn btn-ghost btn-sm" onClick={() => openPage(page)}>{t("View original slide")}</button>}
  </section>;
}

function Sentence({ s, page, emphasizedTerms, definitions, slideTitle, featured = false }: {
  s: PageExplanation["sentences"][number]; page: number; emphasizedTerms: string[]; definitions: Definition[]; slideTitle: string; featured?: boolean;
}) {
  const [k, setK] = useState(0);
  const { t } = useLocale();
  const { lectureId, title } = useLecture();
  const [languageSettings] = useLanguageSettings();
  const [deepOpen, setDeepOpen] = useState(false);
  const [simpleOpen, setSimpleOpen] = useState(false);
  const [imagesOpen, setImagesOpen] = useState(false);
  const [expanded, setExpanded] = useState<{ key: string; view: { text: string; diagram: Diagram | null } }>();
  const [busy, setBusy] = useState(false);
  const [extraError, setExtraError] = useState(false);
  const simple = simpleFromSentence(s, page, definitions);
  const imageContext = slideTitle + " " + title;
  const query = imageQueries(s.source, emphasizedTerms, s.why, imageContext)[0];
  const cacheKey = JSON.stringify(["sa:expanded-v2", lectureId, page, s.id, s.source, languageSettings.answer]);
  const extra = expanded?.key === cacheKey ? expanded.view : undefined;

  useEffect(() => {
    try {
      const view = JSON.parse(localStorage.getItem(cacheKey) ?? "null");
      setExpanded(view ? { key: cacheKey, view } : undefined);
    } catch { setExpanded(undefined); }
    setExtraError(false);
  }, [cacheKey]);

  async function addDetail() {
    if (busy || extra) return;
    setBusy(true);
    setExtraError(false);
    try {
      const response = await fetch("/api/tutor", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          lectureId, action: "why", pointPage: page, q: s.source.slice(0, 1500), answerLanguage: languageSettings.answer,
        }),
        signal: AbortSignal.timeout(20_000),
      });
      const result = await response.json();
      if (!response.ok || result.mode !== "live" || !result.answer?.trim()) throw new Error("No new explanation");
      const view = answerView(removeDiagramPlaceholder(result.answer), false, [page]);
      setExpanded({ key: cacheKey, view });
      try { localStorage.setItem(cacheKey, JSON.stringify(view)); } catch { /* storage unavailable */ }
    } catch {
      setExtraError(true);
    } finally {
      setBusy(false);
    }
  }
  const deepParts = [
    { label: "Why / how:", text: s.why || s.paraphrases[2] },
    { label: "Cause → effect", text: s.paraphrases[2] },
    { label: "Analogy", text: s.paraphrases[1] },
    { label: "Exam lens", text: s.paraphrases[4] },
  ].filter((part, index, list) => part.text && list.findIndex(other => other.text === part.text) === index);
  return (
    <li className={`mn-sentence ${featured ? "mn-sentence-featured" : "card p-4"}`} data-testid="sentence">
      <div className="mn-quote">
        <p dir="auto">“{s.source}”</p>
        <ProvBadge p={s.provenance} />
      </div>
      <div className="mn-angle-tabs" role="tablist" aria-label={t("Explanations")}>
        {s.paraphrases.map((_, i) => (
          <button type="button" key={i} role="tab" aria-selected={k === i} onClick={() => setK(i)}>
            {i + 1}. {t(ANGLES[i] ?? `Way ${i + 1}`)}
          </button>
        ))}
      </div>
      <p className="mn-paraphrase anim-rise" dir="auto" key={k}>
        {s.paraphrases[k]}
      </p>
      {s.why && (
        <p className="mn-why">
          <Lightbulb size={22} className="mt-0.5 shrink-0 text-saffron" aria-hidden />
          <span><strong>{t("Why / how:")} </strong>{s.why}</span>
        </p>
      )}
      <div className="mn-study-actions">
        <button type="button" className="btn btn-primary btn-sm" aria-expanded={deepOpen} onClick={() => setDeepOpen(value => !value)} data-testid="why-deep">
          <BookOpen size={16} aria-hidden />{t(deepOpen ? "Hide detailed explanation" : "Explain in depth")}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" aria-expanded={simpleOpen} onClick={() => setSimpleOpen(value => !value)} data-testid="simplify">
          <Sparkles size={15} aria-hidden />{t(simpleOpen ? "Hide simplified explanation" : "Simplified explanation")}
        </button>
        {query && !deepOpen && <button type="button" className="btn btn-ghost btn-sm" aria-expanded={imagesOpen} onClick={() => setImagesOpen(value => !value)}>
          <ImageIcon size={16} aria-hidden />{t(imagesOpen ? "Hide reference images" : "Find reference images")}
        </button>}
      </div>
      {simpleOpen && <SimpleCard v={simple} />}
      {deepOpen && <section className="mt-2 space-y-3 rounded-lg border border-teal/30 bg-surface p-3" data-testid="deep-lecture-answer">
        <h4 className="font-bold">{t("Detailed explanation from your study guide")}</h4>
        {deepParts.map(({ label, text }) => <div key={label} dir="auto"><strong>{t(label)} </strong><MiniMd text={text!} /></div>)}
        <Refs pages={[page]} />
        {extra ? <div className="space-y-2 border-t border-line pt-3" dir="auto">
          <h4 className="font-bold">{t("Expanded AI explanation")}</h4><MiniMd text={extra.text} />{extra.diagram && <DiagramView d={extra.diagram} />}
        </div> : <button type="button" className="btn btn-ghost btn-sm" onClick={() => void addDetail()} disabled={busy} data-testid="expand-with-ai">
          <Sparkles size={15} aria-hidden />{t(busy ? "Generating extra detail…" : "Add more detail with AI")}
        </button>}
        {extraError && <p role="status" className="text-sm text-muted">{t("Extra detail could not load. Your saved explanation is still available above.")}</p>}
      </section>}
      {(deepOpen || imagesOpen) && <ReferencePhotos source={s.source} terms={emphasizedTerms} mechanism={s.why} context={imageContext} requested page={page} />}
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
  const terms = rows.filter((row) => row.pages.includes(page) && !row.excluded);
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
  return <section className="rounded-xl border border-saffron/30 bg-saffron-soft/30 p-3" aria-label={t("Emphasized phrases from the PDF")}>
    <h4 className="font-display font-bold">{t("Emphasized phrases from the PDF")}</h4>
    <p className="mb-2 text-xs text-muted">{t("Each detected bold, underlined, coloured, or highlighted phrase is listed separately.")}</p>
    <ul className="space-y-2">
      {terms.map((row) => {
        const keyword = findEmphasisKeyword(row.text, keywords);
        return <li key={`${page}:${row.text}`} className="rounded-lg bg-surface p-2.5">
          <div className="flex flex-wrap items-center gap-2"><strong dir="auto">{row.text}</strong><span className="text-xs text-muted">{row.kinds.map((kind) => t(kind)).join(" · ")}</span>{!row.matched && <span className="chip chip-saffron">{t("Explanation missing")}</span>}</div>
          {keyword && <p className="mt-1 text-sm" dir="auto"><span className="font-semibold">{t("Meaning")}: </span>{keyword.definition}</p>}
          {keyword && <p className="mt-1 text-xs text-muted" dir="auto">{keyword.sentence}</p>}
          {answers[row.text] && <div className="mt-2 space-y-2 rounded-lg bg-teal-soft/60 p-2 text-sm" dir="auto"><MiniMd text={answers[row.text].text} />{answers[row.text].diagram && <DiagramView d={answers[row.text].diagram!} />}</div>}
          {!answers[row.text] && <button type="button" className="btn btn-ghost btn-sm mt-1" disabled={busy !== null} onClick={() => void explain(row.text)}>{busy === row.text ? t("Thinking…") : t("Explain this phrase separately")}</button>}
        </li>;
      })}
    </ul>
    {error && <p role="alert" className="mt-2 text-xs text-bad">{error}</p>}
  </section>;
}

function PageCard({ p, defaultOpen, audit, keywords, focus, shortcuts, flowchart }: {
  p: PageExplanation;
  defaultOpen: boolean;
  audit: AuditData;
  keywords: Keyword[];
  focus: boolean;
  shortcuts?: ReactNode;
  flowchart?: StudyContent["summaries"]["flowcharts"][number];
}) {
  const { lectureId, openPage, diagrams, translateSection, contentLang, arabic, slides } = useLecture();
  const slideImg = slides?.[p.n - 1] ?? null;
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
  const featured = focus ? p.sentences[0] : undefined;
  const barrier = featured && /\b(tight|intercellular)\s+junctions?\b/i.test(`${featured.source} ${featured.why ?? ""}`) && /\b(intestinal|gut|bowel)\b/i.test(`${featured.source} ${featured.why ?? ""}`);
  const remaining = focus ? [] : p.sentences;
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
    <article id={`page-${p.n}`} className="scroll-mt-24" data-testid={`page-card-${p.n}`}>
      {focus && <>
        <div className="mn-slide-preview">
          <div className="mn-slide-art">
            {barrier ? <BarrierIllustration /> : slideImg ? (
              <div className="mn-slide-image">
                <img src={slideImg} alt={`${t("Slide")} ${p.n}: ${p.title}`} />
              </div>
            ) : diagram ? <div className="mn-preview-diagram"><DiagramView d={diagram} animate={false} /></div>
              : <div className="mn-slide-image-empty"><BookOpen size={34} aria-hidden /><strong dir="auto">{p.title}</strong></div>}
            <button type="button" className="btn btn-ghost mn-open-original" onClick={() => openPage(p.n)}>
              <ImageIcon size={19} aria-hidden />{t("View original slide")}
            </button>
          </div>
          {featured ? <div className="min-w-0"><h4 className="mb-2 font-display font-bold">{t("Every point, explained 4–5 different ways")}</h4><ul className="space-y-3">{p.sentences.map((s) => <Sentence key={s.id} s={s} page={p.n} emphasizedTerms={emphasizedTerms} definitions={p.terms} slideTitle={p.title} />)}</ul></div>
            : <div className="min-w-0"><h3 className="text-xl font-bold" dir="auto">{p.title}</h3><ul className="mt-2 list-disc space-y-2 ps-5">{p.essentials.map((item, index) => <li key={index} dir="auto">{item}</li>)}</ul></div>}
        </div>
        <div className="mn-study-support">
          {shortcuts}
          <CausePreview diagram={diagram} flowchart={flowchart} explanation={featured?.paraphrases[2] ?? p.mechanism} />
        </div>
      </>}
      <div className="card overflow-hidden">
      <button
        type="button"
        className="mn-notes-toggle"
        onClick={() => {
          setOpen((o) => !o);
          markPageRead(lectureId, p.n);
        }}
        aria-expanded={open}
        aria-controls={`notes-${p.n}`}
      >
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl font-mono text-sm font-bold ${read ? "bg-teal text-white" : "bg-sunken"}`}>{p.n}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-bold leading-tight" dir="auto">{focus ? t("Slide notes & active recall") : p.title}</span>
          <span className="mn-notes-count">{p.recall.length} {t("recall questions")} · {p.terms.length} {t("terms")}</span>
        </span>
        {p.needsReview && <span className="chip chip-coral"><AlertTriangle size={12} /> {t("Review")}</span>}
        <span className="mn-disclosure-action">
          {open ? t("Hide notes and questions") : t("Show notes and questions")}
          <ChevronDown size={19} aria-hidden className={open ? "rotate-180" : ""} />
        </span>
      </button>
      <div className="border-t border-line px-4 py-3">
        <ul className="space-y-1">
          {p.essentials.map((e, i) => (
            <li key={i} className="flex gap-2">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-coral" /> {e}
            </li>
          ))}
        </ul>
        <div className="mt-2 flex flex-wrap gap-2">
          {!focus && <button type="button" className="btn btn-ghost" onClick={() => openPage(p.n)}><Eye size={17} aria-hidden /> {t("View original slide")} {p.n}</button>}
          <NarrationPlayer compact label={t("Listen to this slide")} texts={slideTexts(p)} testid={`slide-narration-${p.n}`} />
          {arabicPage ? <button className="btn btn-ghost btn-sm" onClick={() => setShowArabic((v) => !v)}>{showArabic ? t("Hide Arabic translation") : t("Show Arabic translation")}</button> : <button className="btn btn-ghost btn-sm" disabled={translationBusy} onClick={() => void translatePage()}><Languages size={14} />{translationBusy ? t("Translating…") : t("Translate this slide to Arabic")}</button>}
          {translationError && <span role="status" className="text-xs text-bad">{translationError}</span>}
        </div>
      </div>
      <div id={`notes-${p.n}`} hidden={!open}>{open && (
        <div className="anim-rise border-t border-line bg-paper/40 px-4 py-4 sm:px-5">
        <div className="min-w-0 space-y-4">
          {audit && <EmphasizedPhrases page={p.n} rows={audit.rows} keywords={keywords} lectureId={lectureId} />}
          {p.needsReview && <p className="rounded-lg bg-coral-soft px-3 py-2 text-sm text-bad" dir="auto">{p.reviewNote ?? t("This page could not be interpreted reliably and needs review. Nothing has been invented for it.")}</p>}
          {remaining.length > 0 && (
            <div>
              <h4 className="mb-2 font-display font-bold">{t("Every point, explained 4–5 different ways")}</h4>
              <ul className="space-y-2">{remaining.map((s) => <Sentence key={s.id} s={s} page={p.n} emphasizedTerms={emphasizedTerms} definitions={p.terms} slideTitle={p.title} />)}</ul>
            </div>
          )}
          {p.terms.length > 0 && (
            <div>
              <h4 className="mb-2 font-display font-bold">{t("Difficult words")}</h4>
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
          {p.mechanism && <p className="rounded-xl border-l-4 border-teal bg-surface px-3 py-2" dir="auto"><strong className="flex items-center gap-1.5"><Brain size={16} /> {t("Mechanism")}</strong>{p.mechanism}</p>}
          {diagram && (
            <div className="rounded-xl border border-line bg-surface p-3">
              <div className="mb-1 text-sm font-bold">{diagram.title} <span className="chip ml-1">{t("Schematic")}</span></div>
              <DiagramView d={diagram} />
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {p.memoryTip && <p className="rounded-xl bg-plum-soft px-3 py-2 text-sm" dir="auto"><strong className="flex items-center gap-1.5"><Lightbulb size={15} /> {t("Memory tip")}</strong>{p.memoryTip}</p>}
            {p.examTrap && <p className="rounded-xl bg-coral-soft px-3 py-2 text-sm" dir="auto"><strong className="flex items-center gap-1.5"><AlertTriangle size={15} /> {t("Exam trap")}</strong>{p.examTrap}</p>}
          </div>
          {p.recall.length > 0 && (
            <div>
              <h4 className="mb-2 flex items-center gap-1.5 font-display font-bold"><BookOpenCheck size={16} /> {t("Quick active recall")}</h4>
              <ul className="space-y-2">
                {p.recall.map((r, i) => (
                  <li key={i} className="rounded-xl border border-line p-3">
                    <p className="font-semibold">{r.q}</p>
                    {reveal.has(i) ? <p className="anim-rise mt-1 text-teal">{r.a}</p> : <button className="btn btn-ghost btn-sm mt-2" onClick={() => setReveal(new Set(reveal).add(i))}>{t("Reveal answer")}</button>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Refs pages={[p.n]} />
        </div>
        </div>
      )}</div>
      {arabicPage && showArabic && <section dir="rtl" lang="ar" className="space-y-3 border-t border-teal/30 bg-teal-soft/30 px-4 py-4 text-right" aria-label={t("Arabic translation")}>
        <NarrationPlayer compact label="استمع بالعربية" texts={slideTexts(arabicPage)} lang="ar" testid={`slide-narration-ar-${p.n}`} />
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
      </div>
    </article>
  );
}

/** "Slide 2 of 47" with progress, previous / next, auto-advance and a show-all toggle. */
function SlideNav({ ns, pageCount, idx, setPage, all, setAll }: { ns: number[]; pageCount: number; idx: number; setPage: (n: number) => void; all: boolean; setAll: (v: boolean) => void }) {
  const { t } = useLocale();
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    if (!auto || all) return;
    const id = setTimeout(() => (idx + 1 < ns.length ? setPage(ns[idx + 1]) : setAuto(false)), 25000);
    return () => clearTimeout(id);
  }, [auto, all, idx, ns, setPage]);
  if (!ns.length) return null;
  const total = Math.max(pageCount, ns[ns.length - 1]);
  const progress = (ns[idx] / total) * 100;
  return <div className="mn-slide-nav" data-testid="slide-nav" data-all={all}>
    <button type="button" disabled={all || idx === 0} className="btn btn-ghost mn-nav-button" onClick={() => setPage(ns[idx - 1])} aria-label={t("Previous slide")}><ChevronLeft size={19} className="rtl:rotate-180" aria-hidden />{t("Previous")}</button>
    <span className="mn-slide-number" aria-live="polite">{all ? t("All slides") : <>{t("Slide")} {ns[idx]} {t("of")} {total}</>}</span>
    <button type="button" disabled={all || idx >= ns.length - 1} className="btn btn-ghost mn-nav-button" onClick={() => setPage(ns[idx + 1])} aria-label={t("Next slide")}>{t("Next")}<ChevronRight size={19} className="rtl:rotate-180" aria-hidden /></button>
    <div className="mn-slide-progress" aria-hidden><div style={{ width: `${all ? 100 : progress}%` }} /></div>
    <label className="mn-auto-switch"><span>{t("Auto-advance")}</span><input type="checkbox" role="switch" checked={auto && !all} disabled={all || (!auto && idx >= ns.length - 1)} onChange={(event) => setAuto(event.target.checked)} /></label>
    <button type="button" className="btn btn-ghost mn-nav-button" onClick={() => setAll(!all)} aria-pressed={all}>
      <Layers size={18} aria-hidden />{t(all ? "One slide at a time" : "Show all slides")}
    </button>
  </div>;
}

export function Slides({ study, audit, sourcePages, initialPage, shortcuts }: { sourcePages: SlideText[]; study: StudyContent; audit: AuditData; initialPage?: number; shortcuts?: ReactNode }) {
  const [q, setQ] = useState("");
  const [selected, setPage] = useState(initialPage);
  const [all, setAll] = useState(false);
  const { lectureId, title, pageCount, openPage } = useLecture();
  const { t } = useLocale();
  const pages = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return study.pages;
    return study.pages.filter((p) => [p.title, ...p.essentials, ...p.sentences.map((s) => s.source), ...p.terms.map((x) => x.term)].join(" ").toLowerCase().includes(t));
  }, [q, study.pages]);
  const missing = useMemo(() => missingSlideNotes(sourcePages, study), [sourcePages, study]);
  const query = q.trim().toLowerCase();
  const focus = !all && !query;
  const matchingNotes = useMemo(() => missing.filter((page) => [page.source, ...page.notes].join(" ").toLowerCase().includes(query)), [missing, query]);
  const slideNumbers = useMemo(() => [...pages.map((page) => page.n), ...matchingNotes.map((page) => page.n)].sort((a, b) => a - b), [pages, matchingNotes]);
  const firstStudyPage = slideNumbers.find((n) => {
    const source = sourcePages.find((page) => page.n === n);
    return source ? isStudySlide(source, pageCount) : n !== 1 || pages[0]?.title.toLowerCase().trim() !== title.toLowerCase().trim();
  });
  const idx = Math.max(0, slideNumbers.indexOf(selected ?? firstStudyPage ?? -1));
  const current = slideNumbers[idx];
  useEffect(() => { if (focus && current) markPageRead(lectureId, current); }, [focus, current, lectureId]);
  const showAll = useCallback((value: boolean) => {
    setAll(value);
    if (!value) setQ("");
  }, []);
  const rows = [
    ...pages.map((page) => ({
      n: page.n,
      card: <PageCard key={`${page.n}:${focus}`} p={page} defaultOpen={!focus && page.n === study.pages[0]?.n && !query}
        focus={focus} audit={audit} keywords={study.keywords} shortcuts={shortcuts}
        flowchart={focus ? study.summaries.flowcharts.find((flow) => flow.pages.includes(page.n)) : undefined} />,
    })),
    ...matchingNotes.map(page => ({
      n: page.n,
      card: <details key={page.n} open={focus || undefined} className="card p-4 mn-labeled-details">
        <summary>
          <strong>{t("Slide")} {page.n} · {t("Source notes")}</strong>
          <span className="mn-disclosure-action"><span className="mn-when-closed">{t("Show notes")}</span><span className="mn-when-open">{t("Hide notes")}</span><ChevronDown size={18} aria-hidden /></span>
        </summary>
        <p className="my-2 text-sm text-muted">Detailed explanation pending.</p>
        {page.notes.length > 0 && <ul className="mb-3 list-disc space-y-1 pl-5">{page.notes.map(note => <li key={note}>{note}</li>)}</ul>}
        <p className="whitespace-pre-line" dir="auto">{page.source || "This slide needs review. Open the original slide to read it."}</p>
        <button type="button" className="btn btn-ghost mt-2" onClick={() => openPage(page.n)}><ImageIcon size={18} aria-hidden />{t("View original slide")}</button>
        {page.source && <ReferencePhotos source={page.source} terms={study.keywords.filter(k => k.pages.includes(page.n)).map(k => k.term)} />}
      </details>,
    })),
  ].sort((a, b) => a.n - b.n);
  return (
    <div>
      <SlideNav ns={slideNumbers} pageCount={pageCount} idx={idx} setPage={setPage} all={!focus} setAll={showAll} />
      {(focus ? rows.filter((row) => row.n === current) : rows).map(row => <div key={row.n} id={`slide-${row.n}`} className={focus ? "scroll-mt-24" : "mt-3 scroll-mt-24"}>{row.card}</div>)}
      {!rows.length && <p className="text-muted">{t("No slides match")} “{q}”.</p>}
      {focus && !pages.some((page) => page.n === current) && shortcuts && <div className="mt-4">{shortcuts}</div>}
      <div className="mt-3 grid items-start gap-2 md:grid-cols-2">
        <label className="relative block">
          <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input !ps-9" placeholder={t("Search this lecture's slides…")} value={q} onChange={(event) => setQ(event.target.value)} aria-label={t("Search slides")} />
        </label>
        <LectureListen pages={study.pages} />
      </div>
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
    <div className="rounded-xl border border-teal/30 bg-teal-soft/30 p-3" data-testid="lecture-listen">
      <p className="mb-1 text-sm font-bold">{t("Listen to this lecture")}{reading && state.status === "playing" ? ` · ${t("Slide")} ${reading}` : ""}</p>
      <NarrationPlayer segments={segs} onSegment={onSegment} skipRefs label={t("Listen to this lecture")} testid="lecture-narration" startAt={() => { try { return Number(localStorage.getItem(posKey) || 0); } catch { return 0; } }} />
    </div>
  );
}
