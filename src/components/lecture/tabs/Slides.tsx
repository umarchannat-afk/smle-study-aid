"use client";
import { NarrationPlayer, useNarrator } from "@/components/speech/NarrationPlayer";
import { segmentsOf, type Segment } from "@/lib/speech/narrator";
import { slideSubject } from "@/lib/content/slide-subject";
import { missingSlideNotes } from "@/lib/content/slide-notes";
import { guideNotes, pointCount } from "@/lib/content/slide-points";
import { smartRecall, type RecallCard, type RecallKind } from "@/lib/content/smart-recall";
import { joinPoints, withPoints, type MorePoints } from "@/lib/content/more-points";
import { POINT_BATCH } from "@/lib/content/more-limits";
import { OPEN_EDITION } from "@/lib/edition";
import type { SlideText } from "@/lib/content/slide-filter";
import { slideTexts } from "@/lib/speech/texts";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Maximize2, Minimize2, ImageIcon, ChevronLeft, ChevronRight, Sparkles, ArrowDown, ChevronDown, Lightbulb, AlertTriangle, Brain, Search, Eye, EyeOff, Wand2, BookOpenCheck, Languages, Hand, Highlighter } from "lucide-react";
import { recallHints } from "@/lib/content/recall-hints";
import type { PageExplanation, StudyContent } from "@/lib/schema/lecture";
import { ProvBadge, Refs, SectionTitle } from "../bits";
import { useLecture } from "../context";
import { DiagramView } from "../../visuals/Diagram";
import type { Diagram } from "@/lib/schema/lecture";
import { MiniMd } from "../bits";
import { buildDetailedExplanation } from "@/lib/text/deep-explanation";
import { markPageRead, useProgress } from "@/lib/progress/client";
import { useLocale } from "@/components/i18n/LocaleProvider";
import type { AuditData } from "../LectureView";
import { useLanguageSettings } from "@/lib/language-settings";
import type { Keyword } from "@/lib/schema/lecture";
import { findEmphasisKeyword } from "@/lib/emphasis";
import { GoogleImages } from "./GoogleImages";
import { imageTopic, slideDisease } from "@/lib/media/image-topic";
import { TextbookLinks } from "../TextbookLinks";
import { noteSlide } from "@/lib/place";
import type { TrustedImage } from "@/lib/media/trusted-image";

const ANGLES = ["Plain words", "Analogy", "Cause → effect", "Patient angle", "Exam lens"];

type Simple = { title: string; terms: { term: string; meaning: string }[]; steps: string[]; exam: string; pages: number[] };

/** Built from the lecture's own explanation when live AI is off (no extra cost). */
function simpleFromSentence(s: PageExplanation["sentences"][number], page: number): Simple {
  const steps = (s.why || s.paraphrases[2] || s.paraphrases[0] || "").split(/(?<=[.;])\s+|\s*(?:→|->)\s*/).map((x) => x.trim().replace(/[.;]$/, "")).filter((x) => x.length > 3).slice(0, 5);
  return { title: s.source.length > 70 ? `${s.source.slice(0, 67)}…` : s.source, terms: [], steps, exam: s.paraphrases[4] ?? s.paraphrases[s.paraphrases.length - 1] ?? "", pages: [page] };
}

const KIND: Record<RecallKind, string> = { clue: "Exam clue", why: "Why / how", compare: "Compare", trap: "Exam trap", steps: "Mechanism", link: "Link", fact: "Key fact" };

/** Active-recall question written for one slide. The answer stays hidden until the student asks for it. */
function RecallQuestion({ card: { q, a, kind }, index, page }: { card: RecallCard; index: number; page: PageExplanation }) {
  const { t } = useLocale();
  const uid = useId();
  const [shown, setShown] = useState(false);
  const [hintsShown, setHintsShown] = useState(0);
  const hints = useMemo(() => recallHints(q, a, page), [q, a, page]);
  const id = `${uid}-answer-${index}`;
  return (
    <li className="rounded-xl border border-line p-3">
      <p className="mb-1.5"><span className="chip" data-testid="recall-kind">{t(KIND[kind])}</span></p>
      <p className="font-semibold" dir="auto">{q}</p>
      {hintsShown > 0 && !shown && <ol className="mt-2 space-y-1.5">
        {hints.slice(0, hintsShown).map((h, i) => <li key={i} className="anim-rise flex gap-2 rounded-lg border border-saffron/30 bg-saffron-soft/40 px-3 py-2 text-[15px]" dir="auto">
          <span className="shrink-0 font-bold text-saffron">{t("Hint")} {i + 1}</span><span>{h}</span>
        </li>)}
      </ol>}
      <div id={id}>{shown && <p className="anim-rise mt-1 text-teal" dir="auto">{a}</p>}</div>
      <div className="mt-2 flex flex-wrap gap-2">
        {!shown && hintsShown < 2 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setHintsShown((n) => n + 1)} data-testid="recall-hint">
          <Hand size={14} aria-hidden /> {hintsShown === 0 ? t("Give me a hint") : t("Second hint")} <span className="text-muted">({hintsShown}/2)</span>
        </button>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShown((s) => !s)} aria-expanded={shown} aria-controls={id} data-testid={shown ? "hide-answer" : "show-answer"}>
          {shown ? <><EyeOff size={14} aria-hidden /> {t("Hide answer")}</> : t("Show answer")}
        </button>
      </div>
    </li>
  );
}

function removeDiagramPlaceholder(text: string): string {
  return text.replace(/\n?\[Diagram:\s*[\s\S]*\]\s*$/i, "").trim();
}

/** Six questions of different kinds first; the rest on request. */
function RecallList({ page, study }: { page: PageExplanation; study: StudyContent }) {
  const { t } = useLocale();
  const [all, setAll] = useState(false);
  const cards = useMemo(() => smartRecall(page, study), [page, study]);
  if (!cards.length) return null;
  return <div data-testid="recall-list">
    <h4 className="mb-2 flex items-center gap-1.5 font-display font-bold"><BookOpenCheck size={16} /> {t("Quick active recall")}</h4>
    <ul className="space-y-2">
      {(all ? cards : cards.slice(0, 6)).map((card, i) => <RecallQuestion key={card.q} card={card} index={i} page={page} />)}
    </ul>
    {cards.length > 6 && <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => setAll((x) => !x)} aria-expanded={all}>{all ? t("Show fewer questions") : `${t("More questions")} (${cards.length - 6})`}</button>}
  </div>;
}

function SimpleCard({ v }: { v: Simple }) {
  const { t } = useLocale();
  return <div className="anim-rise mt-2 max-w-xl rounded-2xl border border-teal/25 bg-teal-soft/40 p-4" dir="auto" data-testid="simple-card">
    <p className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={16} className="text-teal" />{t("Simplified explanation")}</p>
    <h4 className="mt-2 font-display text-xl font-bold leading-snug">{v.title}</h4>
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

/** Short textbook search for one point: the slide's disease (or its heading) plus the point's own topic. */
function textbookQuery(source: string, terms: string[], context = "") {
  const topic = imageTopic(source, terms, context);
  const head = slideDisease(context, source) || context.replace(/[:|—–-]/g, " ").replace(/\b(?:morphology|pathogenesis|clinical features?|overview|introduction|summary|part \d+)\b/gi, "").replace(/\s+/g, " ").trim();
  const parts = [head, topic].filter((x, i, all) => x && all.findIndex((y) => y.toLowerCase().includes(x.toLowerCase()) || x.toLowerCase().includes(y.toLowerCase())) === i);
  return parts.join(" ").split(" ").slice(0, 8).join(" ");
}

function ImageGallery({ topic, images }: { topic: string; images: TrustedImage[] }) {
  const { locale } = useLocale();
  const [broken, setBroken] = useState<Set<string>>(() => new Set());
  const related = images.find((image) => image.related)?.related;
  return <div className="space-y-2">
        {related && <p className="text-xs text-muted">{locale === "ar" ? "صور مرخّصة مرتبطة بموضوع الشريحة:" : "Licensed images related to this slide topic:"} <span className="font-semibold">{related}</span></p>}
        {images.length > 0 && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{images.filter(image => !broken.has(image.url)).map((image) => <figure key={image.url} className="overflow-hidden rounded-xl border border-line bg-paper">
          <img src={image.url} alt={image.title} loading="lazy" referrerPolicy="no-referrer" className="mx-auto h-64 w-full bg-white object-contain" onError={() => setBroken(prev => new Set(prev).add(image.url))} />
          <figcaption className="space-y-1 border-t border-line px-3 py-2 text-xs text-muted">
            <p><a href={image.pageUrl} target="_blank" rel="noreferrer" className="font-semibold text-teal underline">{image.title} · {image.creator}</a></p>
            <p>{locale === "ar" ? "المصدر:" : "Listed source:"} {image.source} · <a href={image.licenseUrl} target="_blank" rel="noreferrer" className="text-teal underline">{image.license}</a></p>
          </figcaption>
        </figure>)}</div>}
        <GoogleImages topic={topic} hasImages={images.length > 0} />
  </div>;
}

function ReferencePhotos({ source, terms, context, subject }: { source: string; terms: string[]; context?: string; subject?: string }) {
  const { t } = useLocale();
  const [images, setImages] = useState<TrustedImage[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const topic = imageTopic(source, terms, context);
  if (!topic) return null;
  async function search() {
    setBusy(true);
    setFailed(false);
    try {
      const { findTrustedMedicalImages } = await import("@/lib/media/trusted-image");
      setImages(await findTrustedMedicalImages(source, terms, 8, context));
    } catch { setFailed(true); setImages([]); }
    finally { setBusy(false); }
  }
  return <div className="mt-2 space-y-2">
    {(images === null || failed) && <button type="button" className="btn btn-ghost" onClick={search} disabled={busy}><ImageIcon size={16} />{busy ? t("Finding images…") : t("Find reference images")}</button>}
    {images !== null && <ImageGallery topic={topic} images={images} />}
    <TextbookLinks query={textbookQuery(source, terms, context)} sentence={source} subject={subject} />
  </div>;
}

/** One point of the slide. `notes` = what the guide says about a point that has no explanation of its own yet. */
function Sentence({ s, page, pageTitle, pageData, emphasizedTerms, notes, subject }: { notes?: string[]; subject: string; s: PageExplanation["sentences"][number]; page: number; pageTitle: string; pageData: PageExplanation; emphasizedTerms: string[] }) {
  const [k, setK] = useState(0);
  const { t, locale } = useLocale();
  const { lectureId, diagrams, openPage } = useLecture();
  const [languageSettings] = useLanguageSettings();
  const [deep, setDeep] = useState<{ text: string; diagram: Diagram | null; images: TrustedImage[]; imageStatus?: "found" | "not-found" | "unavailable"; diagramId?: string | null } | null>(null);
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
 // on demand only: one free, deterministic explanation built from the study guide; images are licensed Commons results
 async function explainWhy() {
 // Postgres-less cache key: lectureId+hash(source sentence) — re-open = instant
 const hash = (str: string) => { let h = 0; for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0; return Math.abs(h).toString(36); };
 const cacheKey2 = `why:v10:${lectureId}:${languageSettings.answer}:${hash(s.source)}`;
 try {
 const cached = JSON.parse(localStorage.getItem(cacheKey2) ?? "null");
 if (cached?.text) {
 const attached: Diagram | null = cached.diagram ?? (cached.diagramId ? diagrams.find((d) => d.id === cached.diagramId) ?? null : null);
 setDeep({ text: cached.text, diagram: attached, images: (cached.images ?? []).slice(0, 8), imageStatus: cached.imageStatus, diagramId: cached.diagramId });
 return;
 }
 } catch { /* private browsing or old cache */ }
 const diagramId = pageData.diagramId ?? null;
 const attached: Diagram | null = diagramId ? diagrams.find((d) => d.id === diagramId) ?? null : null;
 const text = buildDetailedExplanation({
 sentence: { source: s.source, why: s.why },
 page: { title: pageData.title, essentials: pageData.essentials, terms: pageData.terms, mechanism: pageData.mechanism, memoryTip: pageData.memoryTip, examTrap: pageData.examTrap },
 siblings: pageData.sentences.filter((x) => x.id !== s.id).map((x) => x.source),
 emphasized: emphasizedTerms,
 });
 const baseText = removeDiagramPlaceholder(text);
 setDeep({ text: baseText, diagram: attached, images: [], imageStatus: undefined, diagramId });
 setBusy(true);
 setErr("");
 try {
 // Ask the live tutor for a much deeper explanation while the licensed image search runs in parallel.
 const aiPromise = fetch("/api/tutor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lectureId, action: "deep", q: s.source, answerLanguage: languageSettings.answer }) })
  .then((r) => r.json())
  .then((j) => typeof j?.text === "string" && j.text.length > 200 ? j.text as string : null)
  .catch(() => null);
 const imagePromise = import("@/lib/media/trusted-image")
  .then(({ findTrustedMedicalImages }) => findTrustedMedicalImages(s.source, [imageTopic(s.source, emphasizedTerms, pageTitle), ...emphasizedTerms].slice(0, 8), 8, pageTitle))
  .then((images) => ({ images, status: images.length ? "found" as const : "not-found" as const }))
  .catch(() => ({ images: [] as TrustedImage[], status: "unavailable" as const }));
 const [aiText, imageResult] = await Promise.all([aiPromise, imagePromise]);
 const value = { text: aiText ?? baseText, diagram: attached, images: imageResult.images, imageStatus: imageResult.status, diagramId };
 setDeep(value);
 if (imageResult.images.length) try { localStorage.setItem(cacheKey2, JSON.stringify(value)); } catch { /* full */ }
 } catch {
 setDeep({ text: baseText, diagram: attached, images: [], imageStatus: "unavailable", diagramId });
 }
 finally { setBusy(false); }
 }
  return (
    <li className="rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-6" data-testid="sentence">
      <div className="flex flex-wrap items-start gap-3">
        <p className="flex-1 text-lg font-bold leading-snug sm:text-xl">“{s.source}”</p>
        <ProvBadge p={s.provenance} />
      </div>
      {notes && <div className="mt-3 rounded-xl border-s-4 border-saffron bg-saffron-soft/40 px-4 py-3" data-testid="point-notes">
        <p className="text-sm font-bold">{t(notes.length ? "From your guide" : "Not explained yet")}</p>
        {notes.length > 0 ? <ul className="mt-1 list-disc space-y-1 ps-5 text-[16px] leading-relaxed">{notes.map((x) => <li key={x} dir="auto">{x}</li>)}</ul>
          : <p className="mt-1 text-[15px]">{t("The guide has no note on this point. Use the button below to explain it.")}</p>}
      </div>}
      {!notes && <><div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Explanations">
        {s.paraphrases.map((_, i) => (
          <button key={i} role="tab" aria-selected={k === i} onClick={() => setK(i)} className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${k === i ? "bg-teal text-white" : "border border-line text-muted hover:text-ink"}`}>
            {i + 1}. {t(ANGLES[i] ?? `Way ${i + 1}`)}
          </button>
        ))}
      </div>
      <p className="anim-rise mt-4 rounded-xl border-s-4 border-teal bg-sunken/60 px-4 py-3 text-[17px] leading-relaxed" key={k}>
        {s.paraphrases[k]}
      </p></>}
      {s.why && (
        <p className="mt-3 flex gap-3 rounded-xl border border-ok/30 bg-ok/10 px-4 py-3 text-[15.5px] leading-relaxed">
          <Lightbulb size={22} className="mt-0.5 shrink-0 text-saffron" aria-hidden />
          <span><strong>{t("Why / how:")} </strong>{s.why}</span>
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {!deep && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void explainWhy()} data-testid="why-deep">{busy ? t("Thinking…") : t("Explain why in depth")}</button>}
        <button type="button" className="btn btn-ghost" disabled={simpleBusy} aria-expanded={!!simple} onClick={() => void simplify()} data-testid="simplify"><Sparkles size={14} />{simpleBusy ? t("Thinking…") : simple ? t("Hide simplified explanation") : t("Simplified explanation")}</button>
        <button type="button" className="btn btn-ghost" onClick={() => openPage(page)} data-testid="point-view-slide"><Eye size={16} /> {t("View slide")} {page}</button>
      </div>
      <p className="mt-1 text-xs text-muted">{locale === "ar"
        ? deep && deep.images.length > 0
          ? "الصور المرخّصة أدناه مرتبطة بموضوع الشريحة. كل صورة تفتح المصدر الأصلي وتذكر المنشئ والترخيص."
          : deep && !busy ? "لم تُعثر على صورة مرخّصة مطابقة لهذه النقطة. رابط صور Google يبحث عن المزيد."
            : "يستخدم البحث موضوع الشريحة للعثور على صور مرجعية مع ذكر مصدرها. يمكنك عرض نتائج إضافية في صور Google."
        : deep && deep.images.length > 0
          ? "Licensed images below are matched to this slide topic. Each caption links to its creator, license, and original source."
          : deep && !busy ? "No licensed image matched this exact point. Use “Read this in textbooks” to open the topic in medical textbooks."
            : "Image search uses the slide topic to find attributed reference images. Google Images can show additional results."}</p>
      {simple && <SimpleCard v={simple} />}
      {!deep && <ReferencePhotos source={s.source} terms={emphasizedTerms} context={pageTitle} subject={subject} />}
      {deep && <div className="mt-2 space-y-3 rounded-lg border border-teal/30 bg-surface px-3 py-2 text-sm" dir="auto"><MiniMd text={deep.text} />
 {busy && <p className="text-xs text-muted">{locale === "ar" ? "أكتب شرحًا أعمق وأبحث عن صور مرخّصة…" : "Writing a deeper explanation and finding licensed images…"}</p>}
        {!busy && (deep.images.length > 0 || imageTopic(s.source, emphasizedTerms, pageTitle)) && <ImageGallery topic={imageTopic(s.source, emphasizedTerms, pageTitle)} images={deep.images} />}
        {!busy && <TextbookLinks query={textbookQuery(s.source, emphasizedTerms, pageTitle)} sentence={s.source} subject={subject} />}
        {deep.diagram && <DiagramView d={deep.diagram} />}
      </div>}
      {err && <p role="alert" className="mt-1 text-xs text-bad">{err}</p>}
    </li>
  );
}

type Phrase = { text: string; kinds: string[]; keyword: Keyword };
/** The slide's emphasized phrases that the guide explains. The rest are mostly single words and cut-off lines; the full list stays in Keyword Match. */
const explainedPhrases = (page: number, audit: AuditData, keywords: Keyword[]): Phrase[] => (audit?.rows ?? []).filter((row) => row.pages.includes(page) && !row.excluded)
  .flatMap((row) => { const keyword = findEmphasisKeyword(row.text, keywords); return keyword ? [{ text: row.text, kinds: row.kinds, keyword }] : []; });

function EmphasizedPhrases({ page, phrases }: { page: number; phrases: Phrase[] }) {
  const { t } = useLocale();
  return <section className="anim-rise mt-3 rounded-xl border border-saffron/30 bg-saffron-soft/30 p-3" aria-label={t("Emphasized phrases from the PDF")}>
    <h4 className="font-display font-bold">{t("Emphasized phrases from the PDF")}</h4>
    <p className="mb-2 text-xs text-muted">{t("Bold, underlined, coloured or highlighted phrases on this slide, explained one by one.")}</p>
    <ul className="space-y-2">
      {phrases.map((row) => {
        const keyword = row.keyword;
        return <li key={`${page}:${row.text}`} className="rounded-lg bg-surface p-2.5">
          <div className="flex flex-wrap items-center gap-2"><strong dir="auto">{row.text}</strong><span className="text-xs text-muted">{row.kinds.map((kind) => t(kind)).join(" · ")}</span></div>
          <p className="mt-1 text-sm" dir="auto"><span className="font-semibold">{t("Meaning")}: </span>{keyword.definition}</p>
          <p className="mt-1 text-xs text-muted" dir="auto">{keyword.sentence}</p>
        </li>;
      })}
    </ul>
  </section>;
}

type Filler = { busy: number | "all" | null; error: string; explain: (slide?: number) => Promise<void> };

function PageCard({ p, defaultOpen, audit, study, focus, missing, filler, subject }: { subject: string; p: PageExplanation; defaultOpen: boolean; audit: AuditData; study: StudyContent; focus?: boolean; missing: string[]; filler: Filler }) {
  const { keywords } = study;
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
   const read = useProgress((x) => x.lectures[lectureId]?.pagesRead.includes(p.n) ?? false);
  const diagram = diagrams.find((d) => d.id === p.diagramId) ?? diagrams.find((d) => d.pages.includes(p.n));
  const phrases = useMemo(() => explainedPhrases(p.n, audit, keywords), [p.n, audit, keywords]);
  const [phrasesOpen, setPhrasesOpen] = useState(false);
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
          <span className="text-xs text-muted" data-testid={`points-${p.n}`}>{missing.length ? `${p.sentences.length} ${t("of")} ${p.sentences.length + missing.length} ${t("points explained")}` : `${t("All")} ${p.sentences.length} ${t("points explained")}`} · {p.terms.length} {t("terms")}</span>
        </span>
        {p.needsReview && <span className="chip chip-coral"><AlertTriangle size={12} /> {t("Review")}</span>}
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
          <button className="btn btn-ghost btn-sm" onClick={() => openPage(p.n)}><Eye size={14} /> {t("View slide")} {p.n}</button>
          <NarrationPlayer compact label={t("Listen to this slide")} texts={slideTexts(p)} testid={`slide-narration-${p.n}`} />
          {!open && <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}><Wand2 size={14} /> {t("Explain in detail")}</button>}
          {arabicPage ? <button className="btn btn-ghost btn-sm" onClick={() => setShowArabic((v) => !v)}>{showArabic ? t("Hide Arabic translation") : t("Show Arabic translation")}</button> : <button className="btn btn-ghost btn-sm" disabled={translationBusy} onClick={() => void translatePage()}><Languages size={14} />{translationBusy ? t("Translating…") : t("Translate this slide to Arabic")}</button>}
          {phrases.length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setPhrasesOpen((v) => !v)} aria-expanded={phrasesOpen} data-testid={`phrases-${p.n}`}><Highlighter size={14} /> {t(phrasesOpen ? "Hide emphasized phrases" : "Emphasized phrases explained")}</button>}
          {translationError && <span role="status" className="text-xs text-bad">{translationError}</span>}
        </div>
        {phrasesOpen && phrases.length > 0 && <EmphasizedPhrases page={p.n} phrases={phrases} />}
      </div>
      {open && (
        <div className={`anim-rise border-t border-line bg-paper/40 px-4 py-4 sm:px-5 ${focus ? "grid gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]" : ""}`}>
        {focus && <div className="lg:sticky lg:top-24 lg:self-start">
          {slideImg ? <button type="button" onClick={() => openPage(p.n)} className="block w-full overflow-hidden rounded-2xl border border-line bg-white shadow-sm" aria-label={`${t("View slide")} ${p.n}`}><img src={slideImg} alt={`${t("Slide")} ${p.n}: ${p.title}`} className="w-full object-contain" loading="lazy" /></button>
            : diagram ? <div className="rounded-2xl border border-line bg-surface p-3"><DiagramView d={diagram} /></div>
            : <div className="grid aspect-[4/3] place-items-center rounded-2xl border border-line bg-sunken p-6 text-center text-muted"><p className="font-display text-xl font-bold text-ink" dir="auto">{p.title}</p></div>}
        </div>}
        <div className="min-w-0 space-y-4">
          {p.needsReview && <p className="rounded-lg bg-coral-soft px-3 py-2 text-sm text-bad" dir="auto">{p.reviewNote ?? t("This page could not be interpreted reliably and needs review. Nothing has been invented for it.")}</p>}
          {p.sentences.length > 0 && (
            <div>
              <h4 className="mb-2 font-display font-bold">{t("Every point, explained 4–5 different ways")}</h4>
              <ul className="space-y-2">{p.sentences.map((s) => <Sentence key={s.id} s={s} page={p.n} pageTitle={p.title} pageData={p} emphasizedTerms={emphasizedTerms} subject={subject} />)}</ul>
            </div>
          )}
          {missing.length > 0 && (
            <div data-testid="other-points">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <h4 className="flex-1 font-display font-bold">{t("The other points on this slide")} ({missing.length})</h4>
                {!OPEN_EDITION && <button type="button" className="btn btn-primary btn-sm" disabled={filler.busy !== null} onClick={() => void filler.explain(p.n)} data-testid="explain-slide-points"><Wand2 size={14} /> {filler.busy === p.n ? t("Explaining…") : t("Explain these in full (1 AI request)")}</button>}
              </div>
              {filler.error && <p role="alert" className="mb-2 rounded-lg bg-saffron-soft px-3 py-2 text-sm">{t(filler.error)}</p>}
              <ul className="space-y-2">{missing.map((text, i) => <Sentence key={text} s={{ id: `p${p.n}-m${i}`, source: text, provenance: "lecture", paraphrases: [] }} notes={guideNotes(text, p, study)} page={p.n} pageTitle={p.title} pageData={p} emphasizedTerms={emphasizedTerms} subject={subject} />)}</ul>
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
          <RecallList page={p} study={study} />
          <Refs pages={[p.n]} />
        </div>
        </div>
      )}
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
    </article>
  );
}

/** "Slide 2 of 47" with progress, previous / next, auto-advance and a show-all toggle. */
function SlideNav({ ns, idx, setIdx, all, setAll }: { ns: number[]; idx: number; setIdx: (i: number) => void; all: boolean; setAll: (v: boolean) => void }) {
  const { t } = useLocale();
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    if (!auto || all) return;
    const id = setTimeout(() => (idx + 1 < ns.length ? setIdx(idx + 1) : setAuto(false)), 25000);
    return () => clearTimeout(id);
  }, [auto, all, idx, ns.length, setIdx]);
  if (ns.length < 2) return null;
  // Advance in place: navigation must never scroll the lecture page.
  const go = (i: number) => setIdx(Math.max(0, Math.min(ns.length - 1, i)));
  return <div className="sticky top-2 z-20 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface/95 px-3 py-2.5 shadow-sm backdrop-blur" data-testid="slide-nav">
    <button type="button" disabled={all || idx === 0} className="grid size-10 place-items-center rounded-xl border border-line hover:bg-sunken disabled:opacity-40" onClick={() => go(idx - 1)} aria-label={t("Previous slide")}><ChevronLeft size={18} className="rtl:rotate-180" /></button>
    <span className="whitespace-nowrap text-[15px] font-bold">{all ? t("All slides") : <>{t("Slide")} {ns[idx]} {t("of")} {ns[ns.length - 1]}</>}</span>
    <button type="button" disabled={all || idx >= ns.length - 1} className="grid size-10 place-items-center rounded-xl border border-line hover:bg-sunken disabled:opacity-40" onClick={() => go(idx + 1)} aria-label={t("Next slide")}><ChevronRight size={18} className="rtl:rotate-180" /></button>
    <div className="h-2 min-w-[80px] flex-1 overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full bg-teal transition-[width] duration-300" style={{ width: `${all ? 100 : ((idx + 1) / ns.length) * 100}%` }} /></div>
    <label className="flex items-center gap-2 text-sm text-muted"><span>{t("Auto-advance")}</span><input type="checkbox" role="switch" className="size-4 accent-teal" checked={auto} disabled={all} onChange={(e) => setAuto(e.target.checked)} /></label>
    <button type="button" className="grid size-10 place-items-center rounded-xl border border-line hover:bg-sunken" onClick={() => setAll(!all)} aria-pressed={all} aria-label={all ? t("One slide at a time") : t("Show all slides")} title={all ? t("One slide at a time") : t("Show all slides")}>{all ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>
  </div>;
}

export function Slides({ study: given, original, audit, sourcePages, focusSlide }: { sourcePages: SlideText[]; study: StudyContent; /** the untranslated guide */ original: StudyContent; audit: AuditData; focusSlide?: { n: number; at: number } | null }) {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const [all, setAll] = useState(false);
  const [at, setAt] = useState<number | null>(null); // the slide to come back to; its card is open in the full list
  const [ready, setReady] = useState(false);
  const { t } = useLocale();
  const { lectureId } = useLecture();
  const [extra, setExtra] = useState<MorePoints>({});
  // Every point of every slide: explained ones, those added now, and those still open.
  const { study, points } = useMemo(() => {
    const text = new Map(sourcePages.map((s) => [s.n, s.text]));
    const full = withPoints(original.pages, extra, (n) => text.get(n) ?? "");
    const base = new Map(full.map((p) => [p.n, p]));
    const pages = given === original ? full : given.pages.map((p) => {
      const have = new Set(p.sentences.map((s) => s.id));
      return { ...p, sentences: [...p.sentences, ...(base.get(p.n)?.sentences ?? []).filter((s) => !have.has(s.id))] };
    });
    return { study: { ...given, pages }, points: pointCount(full, sourcePages) };
  }, [given, original, extra, sourcePages]);
  const [busy, setBusy] = useState<Filler["busy"]>(null);
  const [error, setError] = useState("");
  const stop = useRef(false);
  const open = points.total - points.explained;
  /** One request for a single slide, or request after request until every point is explained. All answers are saved. */
  async function explain(slide?: number) {
    setBusy(slide ?? "all"); setError(""); stop.current = false;
    try {
      for (let left = Infinity; left > 0 && !stop.current;) {
        const r = await fetch(`/api/lectures/${lectureId}/more`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "points", slide }) });
        const j = (await r.json().catch(() => ({}))) as { added?: MorePoints; left?: number; error?: string };
        if (!r.ok) { setError(j.error ?? "The points could not be explained right now."); break; }
        const added = j.added ?? {};
        setExtra((x) => joinPoints(x, added));
        if (slide) break;
        if (!Object.keys(added).length) { if (j.left) setError("The AI gave no usable answer this time. Everything made so far is kept."); break; }
        left = j.left ?? 0;
      }
    } catch { setError("The connection dropped. Everything made so far is kept."); }
    setBusy(null);
  }
  const filler: Filler = { busy, error, explain };
  const pages = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return study.pages;
    return study.pages.filter((p) => [p.title, ...p.essentials, ...p.sentences.map((s) => s.source), ...p.terms.map((x) => x.term)].join(" ").toLowerCase().includes(t));
  }, [q, study.pages]);
  const missing = useMemo(() => missingSlideNotes(sourcePages, study), [sourcePages, study]);
  const query = q.trim().toLowerCase();
  const rows = [
    ...pages.map((page) => ({ n: page.n, card: <PageCard key={page.n} p={page} subject={slideSubject(sourcePages, page.n, page.title)} defaultOpen={!all && !q ? true : page.n === (at ?? study.pages[0]?.n) && !q} focus={!all && !q} audit={audit} study={study} missing={points.missing.get(page.n) ?? []} filler={filler} /> })),
    ...missing.filter(page => [page.source, ...page.notes].join(" ").toLowerCase().includes(query)).map(page => ({
      n: page.n,
      card: <details key={page.n} className="card p-4">
        <summary className="cursor-pointer font-bold">Slide {page.n} · Source notes</summary>
        <p className="my-2 text-sm text-muted">Detailed explanation pending.</p>
        {page.notes.length > 0 && <ul className="mb-3 list-disc space-y-1 pl-5">{page.notes.map(note => <li key={note}>{note}</li>)}</ul>}
        <p className="whitespace-pre-line" dir="auto">{page.source || "This slide needs review. Open the original slide to read it."}</p>
        <Refs pages={[page.n]} />
        {page.source && <ReferencePhotos source={page.source} terms={study.keywords.filter(k => k.pages.includes(page.n)).map(k => k.term)} subject={slideSubject(sourcePages, page.n)} />}
      </details>,
    })),
  ].sort((a, b) => a.n - b.n);
  const slideNumbers = rows.map((row) => row.n).join(",");
  const bringIntoView = (n: number, behavior: ScrollBehavior) => {
    let tries = 0;
    const find = () => {
      const el = document.getElementById(`slide-${n}`);
      if (el) el.scrollIntoView({ behavior, block: "start" });
      else if (tries++ < 30) setTimeout(find, 100);
    };
    setTimeout(find, 50);
  };
  // The page's address says which slide the student was on (after a reload, or on the way back from a book).
  useEffect(() => {
    const from = new URLSearchParams(location.search);
    const n = Number(from.get("slide") ?? from.get("page"));
    const i = slideNumbers.split(",").map(Number).indexOf(n);
    if (!focusSlide && i > 0) {
      setAt(n); setIdx(i); setAll(from.has("all"));
      bringIntoView(n, "instant");
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const current = !all && !query ? rows[Math.min(idx, rows.length - 1)]?.n : undefined;
  useEffect(() => { if (ready && current) noteSlide(current, false); }, [ready, current]);
  // Opened from "Explain this slide": show exactly that slide, then bring it into view.
  useEffect(() => {
    if (!focusSlide) return;
    const ns = slideNumbers.split(",").map(Number);
    const i = ns.indexOf(focusSlide.n);
    if (i < 0) return;
    setQ(""); setAll(false); setIdx(i);
    bringIntoView(focusSlide.n, "smooth");
  }, [focusSlide, slideNumbers]);
  return (
    <div className="space-y-4">
      <SectionTitle kicker={t("Section 2")} title={t("Complete slide-by-slide explanation")}>
        {t("Essentials first. Tap a slide to see every sentence explained in 4–5 different ways, difficult words, the mechanism, memory tips, exam traps and active-recall questions.")}
      </SectionTitle>
      <label className="relative block">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input className="input !pl-9" placeholder={t("Search this lecture's slides…")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("Search slides")} />
      </label>
      <div className="card flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3" data-testid="points-bar">
        <p className="min-w-[210px] flex-1 text-[15px] font-semibold">{open ? <>{points.explained} {t("of")} {points.total} {t("points explained")}</> : <>{t("Every point on every slide is explained")} ({points.total})</>}</p>
        <div className="h-2 min-w-[120px] flex-1 overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full bg-teal transition-[width] duration-300" style={{ width: `${points.total ? (points.explained / points.total) * 100 : 100}%` }} /></div>
        {open > 0 && !OPEN_EDITION && (busy === "all"
          ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => { stop.current = true; }}>{t("Explaining…")} {t("Stop")}</button>
          : <button type="button" className="btn btn-primary btn-sm" disabled={busy !== null} onClick={() => void explain()} data-testid="explain-all-points"><Wand2 size={14} /> {t("Explain the other")} {open} ({t("AI requests used:")} {Math.ceil(open / POINT_BATCH)})</button>)}
        {open > 0 && <p className="w-full text-[13px] text-muted">{t("Until then, each open point shows what your guide already says about it. This uses no AI.")}</p>}
        {error && <p role="alert" className="w-full rounded-lg bg-saffron-soft px-3 py-2 text-sm">{t(error)}</p>}
      </div>
      <LectureListen pages={study.pages} />
      <SlideNav ns={rows.map(row => row.n)} idx={Math.min(idx, Math.max(0, rows.length - 1))} setIdx={setIdx} all={all || !!query} setAll={setAll} />
      {(all || query ? rows : rows.slice(Math.min(idx, rows.length - 1), Math.min(idx, rows.length - 1) + 1)).map(row => <div key={row.n} id={`slide-${row.n}`} className="scroll-mt-40" onClickCapture={() => noteSlide(row.n, all)}>{row.card}</div>)}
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
    <div className="rounded-xl border border-teal/30 bg-teal-soft/30 p-3" data-testid="lecture-listen">
      <p className="mb-1 text-sm font-bold">{t("Listen to this lecture")}{reading && state.status === "playing" ? ` · ${t("Slide")} ${reading}` : ""}</p>
      <NarrationPlayer segments={segs} onSegment={onSegment} skipRefs label={t("Listen to this lecture")} testid="lecture-narration" startAt={() => { try { return Number(localStorage.getItem(posKey) || 0); } catch { return 0; } }} />
    </div>
  );
}
