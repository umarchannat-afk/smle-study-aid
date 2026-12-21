"use client";
import { NarrationPlayer, useNarrator } from "@/components/speech/NarrationPlayer";
import { segmentsOf, type Segment } from "@/lib/speech/narrator";
import { missingSlideNotes } from "@/lib/content/slide-notes";
import { isStudySlide, type SlideText } from "@/lib/content/slide-filter";
import { slideTexts } from "@/lib/speech/texts";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Layers, ImageIcon, ChevronLeft, ChevronRight, Sparkles, ChevronDown, Lightbulb, AlertTriangle, Brain, Search, Eye, BookOpen, BookOpenCheck, Languages, Target } from "lucide-react";
import type { PageExplanation, StudyContent } from "@/lib/schema/lecture";
import { ProvBadge, Refs } from "../bits";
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
import { imageQueries } from "@/lib/media/image-topic";
import type { TrustedImage } from "@/lib/media/trusted-image";
import { BarrierIllustration, CausePreview } from "../StudyVisuals";
import { buildDetailedExplanation } from "@/lib/text/deep-explanation";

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
  return <div className="mn-simple-card anim-rise mt-4 max-w-2xl rounded-2xl bg-teal-soft/40 p-5 text-[length:var(--mn-read-size)] leading-[1.7] sm:p-6" dir="auto" data-testid="simple-card">
    <p className="mn-kicker" data-accent="teal"><Sparkles size={15} aria-hidden />{t("Simplified explanation")}</p>
    <h4 className="mn-title mt-2 text-[1.15rem] sm:text-[1.25rem]">{v.title}</h4>
    <p className="mn-measure mt-3">{v.plain}</p>
    {v.terms.length > 0 && <dl className="mn-defs mt-5">{v.terms.map((x, i) => <div key={i} className="mn-def"><dt>{x.term}</dt><dd>{x.meaning}</dd></div>)}</dl>}
    {v.steps.length > 0 && <div className="mt-6">
      <p className="mn-kicker mb-3">{t("How does it happen?")}</p>
      <ol role="list" className="mn-steps mn-measure">{v.steps.map((st, i) => <li key={i} className="mn-step">
        <span className="mn-step-badge">{i + 1}</span>
        <div className="mn-step-body pt-[.2rem]">{st}</div>
      </li>)}</ol>
    </div>}
    {v.exam && <div className="mn-callout mn-measure mt-6" data-tone="exam"><p className="mn-kicker"><Target size={15} aria-hidden />{t("Exam keyword")}</p><p>{v.exam}</p></div>}
    {v.pages.length > 0 && <p className="mt-5 text-sm text-muted">{t("Source: Lecture page")} {v.pages.join(", ")}</p>}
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
/** Short textbook search for one point: the slide's disease (or its heading) plus the point's own topic. */
function textbookQuery(source: string, terms: string[], context = "") {
  const topic = imageTopic(source, terms, context);
  const head = slideDisease(context, source) || context.replace(/[:|—–-]/g, " ").replace(/\b(?:morphology|pathogenesis|clinical features?|overview|introduction|summary|part \d+)\b/gi, "").replace(/\s+/g, " ").trim();
  const parts = [head, topic].filter((x, i, all) => x && all.findIndex((y) => y.toLowerCase().includes(x.toLowerCase()) || x.toLowerCase().includes(y.toLowerCase())) === i);
  return parts.join(" ").split(" ").slice(0, 8).join(" ");
}

          </figcaption>
        </figure>)}</div>
  </div>;
}

function ReferencePhotos({ source, terms, mechanism = "", context = "", siblings = [], requested = false, page }: {
  source: string; terms: string[]; mechanism?: string; context?: string; siblings?: string[]; requested?: boolean; page?: number;
}) {
  const { t } = useLocale();
  const { openPage } = useLecture();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; images: TrustedImage[]; failed?: boolean }>();
  const query = imageQueries(source, terms, mechanism, context)[0];
  const active = requested || attempt > 0;
  const termsKey = JSON.stringify(terms);
  const stableTerms = useMemo(() => JSON.parse(termsKey) as string[], [termsKey]);
  const key = JSON.stringify([source, termsKey, mechanism, context, siblings, attempt]);
  const match = result?.key === key ? result : undefined;
  useEffect(() => {
    if (!active || !query) return;
    let ignored = false;
    void import("@/lib/media/trusted-image")
      .then(({ findTrustedMedicalImages }) => findTrustedMedicalImages(source, stableTerms, 8, mechanism, context, siblings))
      .then(images => { if (!ignored) setResult({ key, images }); },
        () => { if (!ignored) setResult({ key, images: [], failed: true }); });
    return () => { ignored = true; };
  }, [active, context, key, mechanism, query, source, stableTerms, siblings]);
  if (!active) return query ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAttempt(1)}><ImageIcon size={16} aria-hidden />{t("Find reference images")}</button> : null;
  return <section className="mn-well mt-4 basis-full space-y-3" aria-label={t("Reference images")}>
    {query && !match ? <p role="status" className="text-sm text-muted">{t("Finding images…")}</p>
      : match?.images.length ? <ImageGallery key={key} images={match.images} />
        : <p role="status" className="text-sm text-muted">{t(match?.failed ? "Image search is temporarily unavailable." : "No closely matching reference image was found for this point.")}</p>}
    {match?.failed && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAttempt(attempt + 1)}>{t("Try image search again")}</button>}
    {query && match?.images.length === 0 && <a className="ms-2 text-sm text-teal underline" target="_blank" rel="noreferrer" href={`https://commons.wikimedia.org/wiki/Special:MediaSearch?type=image&search=${encodeURIComponent(query)}`}>{t("Search Wikimedia Commons")}</a>}
    {page && <button type="button" className="btn btn-ghost btn-sm" onClick={() => openPage(page)}>{t("View original slide")}</button>}
  </section>;
    <TextbookLinks query={textbookQuery(source, terms, context)} />
}

function Sentence({ s, page, emphasizedTerms, definitions, slideTitle, pageData, featured = false }: {
 s: PageExplanation["sentences"][number]; page: number; emphasizedTerms: string[]; definitions: Definition[]; slideTitle: string; pageData: PageExplanation; featured?: boolean;
}) {
  const [k, setK] = useState(0);
  const { t } = useLocale();
  const { lectureId, title } = useLecture();
 const [deepOpen, setDeepOpen] = useState(false);
 const [simpleOpen, setSimpleOpen] = useState(false);
 const [imagesOpen, setImagesOpen] = useState(false);
 const simple = simpleFromSentence(s, page, definitions);
 const imageContext = slideTitle + " " + title;
 const siblingKey = pageData.sentences.map((x) => x.id).join(",");
 const siblings = useMemo(
   () => pageData.sentences.filter((x) => x.id !== s.id).map((x) => x.source),
   // eslint-disable-next-line react-hooks/exhaustive-deps
   [siblingKey],
 );
 const query = imageQueries(s.source, emphasizedTerms, s.why, imageContext)[0];
 const detailed = buildDetailedExplanation({
 sentence: { source: s.source, why: s.why },
 page: pageData,
 siblings: pageData.sentences.filter((x) => x.id !== s.id).map((x) => x.source),
 emphasized: emphasizedTerms,
 });
  return (
    <li className={`mn-sentence ${featured ? "mn-sentence-featured" : "card p-5"}`} data-testid="sentence">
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
        <div className="mn-why mn-callout" data-tone="mechanism">
          <p className="mn-kicker"><Lightbulb size={15} aria-hidden />{t("Why / how:").replace(/\s*[:：]\s*$/, "")}</p>
          <p className="mn-measure" dir="auto">{s.why}</p>
        </div>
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
      {deepOpen && <section className="mn-well mn-deep-answer mt-4 p-5 sm:p-6" data-testid="deep-lecture-answer">
        <h4 className="mn-kicker mb-4" data-accent="teal"><BookOpen size={15} aria-hidden />{t("Detailed explanation from your study guide")}</h4>
        <StudyMd text={detailed} />
        <Refs pages={[page]} className="mt-5" />
      </section>}
      {(deepOpen || imagesOpen) && <ReferencePhotos source={s.source} terms={emphasizedTerms} mechanism={s.why} context={imageContext} siblings={siblings} requested page={page} />}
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
  return <section className="rounded-2xl bg-saffron-soft/45 p-5 sm:p-6" aria-label={t("Emphasized phrases from the PDF")}>
    <h4 className="mn-kicker" data-accent="amber">{t("Emphasized phrases from the PDF")}</h4>
    <p className="mn-measure mt-1.5 text-sm text-muted">{t("Each detected bold, underlined, coloured, or highlighted phrase is listed separately.")}</p>
    <ul className="mt-4 space-y-3">
      {terms.map((row) => {
        const keyword = findEmphasisKeyword(row.text, keywords);
        return <li key={`${page}:${row.text}`} className="rounded-xl bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5"><strong dir="auto" className="font-semibold">{row.text}</strong><span className="text-sm text-muted">{row.kinds.map((kind) => t(kind)).join(" · ")}</span>{!row.matched && <span className="chip chip-saffron">{t("Explanation missing")}</span>}</div>
          {keyword && <p className="mn-measure mt-2" dir="auto"><span className="font-semibold">{t("Meaning")}: </span>{keyword.definition}</p>}
          {keyword && <p className="mn-measure mt-1.5 text-sm text-muted" dir="auto">{keyword.sentence}</p>}
          {answers[row.text] && <div className="mt-4 space-y-4 rounded-xl bg-teal-soft/50 p-4 sm:p-5" dir="auto"><StudyMd text={answers[row.text].text} />{answers[row.text].diagram && <DiagramView d={answers[row.text].diagram!} />}</div>}
          {!answers[row.text] && <button type="button" className="btn btn-ghost btn-sm mt-3" disabled={busy !== null} onClick={() => void explain(row.text)}>{busy === row.text ? t("Thinking…") : t("Explain this phrase separately")}</button>}
        </li>;
      })}
    </ul>
    {error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}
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
          {featured ? <div className="min-w-0"><h4 className="mn-kicker mb-4">{t("Every point, explained 4–5 different ways")}</h4><ul className="space-y-4">{p.sentences.map((s) => <Sentence key={s.id} s={s} page={p.n} emphasizedTerms={emphasizedTerms} definitions={p.terms} slideTitle={p.title} pageData={p} />)}</ul></div>
            : <div className="min-w-0"><h3 className="mn-title" dir="auto">{p.title}</h3><ul className="mn-read mt-4 list-disc space-y-2 ps-5 marker:text-coral">{p.essentials.map((item, index) => <li key={index} dir="auto">{item}</li>)}</ul></div>}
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
      <div className="border-t border-[color:var(--line-soft)] px-5 py-5 sm:px-6">
        {p.essentials.length > 0 && <ul className="mn-read space-y-2">
          {p.essentials.map((e, i) => (
            <li key={i} className="flex gap-3" dir="auto">
              <span className="mt-[.7em] size-1.5 shrink-0 rounded-full bg-coral" aria-hidden /><span className="min-w-0">{e}</span>
            </li>
          ))}
        </ul>}
        <div className="mt-4 flex flex-wrap items-center gap-2 first:mt-0">
          {!focus && <button type="button" className="btn btn-ghost" onClick={() => openPage(p.n)}><Eye size={17} aria-hidden /> {t("View original slide")} {p.n}</button>}
          <NarrationPlayer compact label={t("Listen to this slide")} texts={slideTexts(p)} testid={`slide-narration-${p.n}`} />
          {arabicPage ? <button className="btn btn-ghost btn-sm" onClick={() => setShowArabic((v) => !v)}>{showArabic ? t("Hide Arabic translation") : t("Show Arabic translation")}</button> : <button className="btn btn-ghost btn-sm" disabled={translationBusy} onClick={() => void translatePage()}><Languages size={14} />{translationBusy ? t("Translating…") : t("Translate this slide to Arabic")}</button>}
          {translationError && <span role="status" className="text-sm text-bad">{translationError}</span>}
        </div>
      </div>
      <div id={`notes-${p.n}`} hidden={!open}>{open && (
        <div className="mn-notes-body anim-rise bg-[color:var(--surface-inset)] px-5 py-6 text-[length:var(--mn-read-size)] leading-[1.7] sm:px-6">
        <div className="mn-stack min-w-0">
          {audit && <EmphasizedPhrases page={p.n} rows={audit.rows} keywords={keywords} lectureId={lectureId} />}
          {p.needsReview && <p className="mn-measure rounded-xl bg-coral-soft px-4 py-3 text-sm text-bad" dir="auto">{p.reviewNote ?? t("This page could not be interpreted reliably and needs review. Nothing has been invented for it.")}</p>}
          {remaining.length > 0 && (
            <div>
              <h4 className="mn-kicker mb-4">{t("Every point, explained 4–5 different ways")}</h4>
              <ul className="space-y-4">{remaining.map((s) => <Sentence key={s.id} s={s} page={p.n} emphasizedTerms={emphasizedTerms} definitions={p.terms} slideTitle={p.title} pageData={p} />)}</ul>
            </div>
          )}
          {p.terms.length > 0 && (
            <div>
              <h4 className="mn-kicker mb-3">{t("Difficult words")}</h4>
              <dl className="mn-defs mn-defs-2">
                {p.terms.map((x) => (
                  <div key={x.term} className="mn-def bg-surface" dir="auto">
                    <dt>{x.term}</dt>
                    <dd>{x.meaning}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {p.mechanism && <div className="mn-callout" data-tone="mechanism" dir="auto"><p className="mn-kicker"><Brain size={15} aria-hidden />{t("Mechanism")}</p><p className="mn-measure">{p.mechanism}</p></div>}
          {diagram && (
            <div className="rounded-2xl bg-surface p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center gap-2 text-sm font-semibold">{diagram.title} <span className="chip">{t("Schematic")}</span></div>
              <DiagramView d={diagram} />
            </div>
          )}
          {(p.memoryTip || p.examTrap) && <div className="grid gap-4 sm:grid-cols-2">
            {p.memoryTip && <div className="mn-callout" data-tone="tip" dir="auto"><p className="mn-kicker"><Lightbulb size={15} aria-hidden />{t("Memory tip")}</p><p className="mn-measure">{p.memoryTip}</p></div>}
            {p.examTrap && <div className="mn-callout" data-tone="trap" dir="auto"><p className="mn-kicker"><AlertTriangle size={15} aria-hidden />{t("Exam trap")}</p><p className="mn-measure">{p.examTrap}</p></div>}
          </div>}
          {p.recall.length > 0 && (
            <div>
              <h4 className="mn-kicker mb-3"><BookOpenCheck size={15} aria-hidden />{t("Quick active recall")}</h4>
              <ul className="space-y-3">
                {p.recall.map((r, i) => (
                  <li key={i} className="mn-well bg-surface p-4 sm:p-5">
                    <p className="mn-measure font-semibold" dir="auto">{r.q}</p>
                    {reveal.has(i) ? <p className="anim-rise mn-measure mt-2 text-teal" dir="auto">{r.a}</p> : <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={() => setReveal(new Set(reveal).add(i))}>{t("Reveal answer")}</button>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Refs pages={[p.n]} />
        </div>
        </div>
      )}</div>
      {arabicPage && showArabic && <section dir="rtl" lang="ar" className="space-y-4 border-t border-teal/25 bg-teal-soft/30 px-5 py-6 text-right leading-[1.75] sm:px-6" aria-label={t("Arabic translation")}>
        <NarrationPlayer compact label="استمع بالعربية" texts={slideTexts(arabicPage)} lang="ar" testid={`slide-narration-ar-${p.n}`} />
        <h4 className="font-display text-xl font-semibold leading-snug">{arabicPage.title}</h4>
        <ul className="space-y-2">{arabicPage.essentials.map((item, index) => <li key={index}>• {item}</li>)}</ul>
        {arabicPage.sentences.map((sentence) => <div key={sentence.id} className="rounded-xl bg-surface p-4 sm:p-5">
          {sentence.source && <p className="font-semibold" dir="auto">{sentence.source}</p>}
          <ul className="mt-3 list-disc space-y-1.5 pr-5">{sentence.paraphrases.map((line, index) => <li key={index}>{line}</li>)}</ul>
          {sentence.why && <p className="mt-3">{sentence.why}</p>}
        </div>)}
        {arabicPage.terms.map((term) => <div key={term.term} className="rounded-xl bg-surface p-4"><strong dir="auto" className="font-semibold">{term.term}</strong><p className="mt-1">{term.meaning}</p></div>)}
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
      card: <details key={page.n} open={focus || undefined} className="card p-5 mn-labeled-details">
        <summary>
          <strong>{t("Slide")} {page.n} · {t("Source notes")}</strong>
          <span className="mn-disclosure-action"><span className="mn-when-closed">{t("Show notes")}</span><span className="mn-when-open">{t("Hide notes")}</span><ChevronDown size={18} aria-hidden /></span>
        </summary>
        <p className="mt-4 mb-3 text-sm text-muted">Detailed explanation pending.</p>
        {page.notes.length > 0 && <ul className="mn-read mb-4 list-disc space-y-1.5 ps-5">{page.notes.map(note => <li key={note}>{note}</li>)}</ul>}
        <p className="mn-read whitespace-pre-line" dir="auto">{page.source || "This slide needs review. Open the original slide to read it."}</p>
        <button type="button" className="btn btn-ghost mt-4" onClick={() => openPage(page.n)}><ImageIcon size={18} aria-hidden />{t("View original slide")}</button>
        {page.source && <ReferencePhotos source={page.source} terms={study.keywords.filter(k => k.pages.includes(page.n)).map(k => k.term)} />}
      </details>,
    })),
  ].sort((a, b) => a.n - b.n);
  const slideNumbers = rows.map((row) => row.n).join(",");
  // Opened from "Explain this slide": show exactly that slide, then bring it into view.
  useEffect(() => {
    if (!focusSlide) return;
    const ns = slideNumbers.split(",").map(Number);
    const i = ns.indexOf(focusSlide.n);
    if (i < 0) return;
    setQ(""); setAll(false); setIdx(i);
    let tries = 0;
    const find = () => {
      const el = document.getElementById(`slide-${focusSlide.n}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      else if (tries++ < 30) setTimeout(find, 100);
    };
    setTimeout(find, 50);
  }, [focusSlide, slideNumbers]);
  return (
    <div>
      <SlideNav ns={slideNumbers} pageCount={pageCount} idx={idx} setPage={setPage} all={!focus} setAll={showAll} />
      {(focus ? rows.filter((row) => row.n === current) : rows).map(row => <div key={row.n} id={`slide-${row.n}`} className={focus ? "scroll-mt-24" : "mt-4 scroll-mt-24"}>{row.card}</div>)}
      {!rows.length && <p className="mt-4 text-muted">{t("No slides match")} “{q}”.</p>}
      {focus && !pages.some((page) => page.n === current) && shortcuts && <div className="mt-5">{shortcuts}</div>}
      <div className="mt-6 grid items-start gap-3 md:grid-cols-2">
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
    <div className="rounded-2xl border border-teal/20 bg-teal-soft/30 p-4" data-testid="lecture-listen">
      <p className="mb-2 text-sm font-semibold">{t("Listen to this lecture")}{reading && state.status === "playing" ? ` · ${t("Slide")} ${reading}` : ""}</p>
      <NarrationPlayer segments={segs} onSegment={onSegment} skipRefs label={t("Listen to this lecture")} testid="lecture-narration" startAt={() => { try { return Number(localStorage.getItem(posKey) || 0); } catch { return 0; } }} />
    </div>
  );
}
