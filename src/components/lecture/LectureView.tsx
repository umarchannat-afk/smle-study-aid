"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, X, Bot, Lock, FlaskConical, Layers, Star, Image } from "lucide-react";
import type { Activity, LectureMeta, StudyContent } from "@/lib/schema/lecture";
import type { ValidationReport } from "@/lib/content/validate";
import type { CoverageRow } from "@/lib/content/coverage";
import { LectureProvider } from "./context";
import { markPageRead, setLectureFlag } from "@/lib/progress/client";
import { Numbers } from "./tabs/Numbers";
import { Overview } from "./tabs/Overview";
import { Slides } from "./tabs/Slides";
import { Summaries } from "./tabs/Summaries";
import { Concepts } from "./tabs/Concepts";
import { Atlas } from "./tabs/Atlas";
import dynamic from "next/dynamic";
// three.js is 150 KB+; it must not load until a student opens the anatomy tab.
const Anatomy3D = dynamic(() => import("./tabs/Anatomy3D").then(m => m.Anatomy3D), { ssr: false, loading: () => <p className="card p-5 text-sm text-muted" role="status">Loading 3D anatomy…</p> });
import { lectureHasAnatomy } from "@/lib/anatomy/relevance";
import { GameLab } from "./tabs/GameLab";
import { KeywordCenter } from "./tabs/KeywordCenter";
import { Weakness } from "./tabs/Weakness";
import { FinalRevision } from "./tabs/FinalRevision";
import { Coverage } from "./tabs/Coverage";
import { PremiumFlashcards, PremiumQuestions } from "./tabs/Premium";
import { TutorPanel } from "../tutor/TutorPanel";
import { UpgradePanel } from "../ui/Upgrade";
import { GenerationBanner } from "./GenerationBanner";
import { LectureArtwork, StudyShortcuts } from "./StudyVisuals";
import { SourceSlideViewer } from "./SourceSlideViewer";
import { useOverflowFades } from "../ui/useOverflowFades";
import { Languages, Info as TInfo, Layers as TLayers, FileText as TFile, Link2 as TLink, Image as TImage, Gamepad2 as TGame, Tag as TTag, Copy as TCards, ListChecks as TList, Stethoscope as TSteth, Target as TTarget, Flag as TFlag, Hash as THash, BookOpen as TBook, BarChart3 as TChart } from "lucide-react";
const TAB_ICONS: Record<string, typeof TInfo> = { overview: TInfo, slides: TLayers, summaries: TFile, concepts: TLink, atlas: TImage, games: TGame, keywords: TTag, flashcards: TCards, mcq: TList, clinical: TSteth, weakness: TTarget, final: TFlag, numbers: THash, related: TBook, coverage: TChart };
import { useLanguageSettings } from "@/lib/language-settings";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { SourceSlide } from "./SourceSlide";

export type AuditData = { total: number; matched: number; rows: { text: string; pages: number[]; kinds: string[]; matched: boolean; excluded?: string }[] } | null;

import { RelatedLectures } from "./tabs/LectureEvidence";

const ALL_TABS = [
  ["overview", "1 · Overview"],
  ["slides", "2 · Slide-by-slide"],
  ["summaries", "3–4 · Summaries"],
  ["concepts", "Concepts & Interlinks"],
  ["atlas", "5 · Atlas & Loops"],
  ["anatomy", "Anatomy 3D"],
  ["games", "6 · Game Lab"],
  ["keywords", "7 · Keyword Match"],
  ["flashcards", "8 · Flashcards"],
  ["mcq", "9 · 35 MCQs"],
  ["clinical", "10 · 8 Clinical"],
  ["weakness", "11 · Weaknesses"],
  ["final", "12 · Final Revision"],
  ["numbers", "Number Summary"],
  ["related", "Related Lectures"],
  ["coverage", "13 · Coverage"],
] as const;
type TabId = (typeof ALL_TABS)[number][0];

export function LectureView(props: {
  meta: LectureMeta;
  study: StudyContent;
  activities: Activity[];
  slides: (string | null)[];
  originalKind?: "pdf" | "image" | "document";
  pageText: { n: number; text: string; needsReview: boolean }[];
  coverage: CoverageRow[];
  counts: { flashcards: number; mcqs: number; clinical: number };
  audit: AuditData;
  report: ValidationReport | null;
  initialTab?: string;
  initialPage?: number;
  premium: { flashcards: boolean; qbank: boolean; tutor: boolean };
  userLecture: boolean;
  generation?: { partial: boolean; progress: { mode: string; sections: Record<string, string>; failures: string[] } | null };
}) {
  const { meta, study } = props;
  const requestedPage = props.initialPage;
  const initialPage = requestedPage && Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= meta.pageCount ? requestedPage : undefined;
  const [tab, setTab] = useState<TabId>(() => (ALL_TABS.find((item) => item[0] === props.initialTab)?.[0] ?? (study.pages.length ? "slides" : "overview")));
  const [viewer, setViewer] = useState<{ open: boolean; n: number }>({ open: !!initialPage, n: initialPage ?? study.pages[0]?.n ?? 1 });
  const [slideJump, setSlideJump] = useState({ page: initialPage, serial: 0 });
  const [summaryFormat, setSummaryFormat] = useState<"master" | "flowcharts" | "mnemonics">("master");
  const [tutorOpen, setTutorOpen] = useState(false);
  const [translationResults, setTranslationResults] = useState<Record<string, unknown>>({});
  const [translationBusy, setTranslationBusy] = useState<string | null>(null);
  const [translationNote, setTranslationNote] = useState("");
  const [languageSettings, updateLanguageSettings] = useLanguageSettings();
  const { t, locale } = useLocale();
  // "Explain this slide": which slide the Slide-by-slide tab must open at (stamp forces a re-open of the same slide)
  const [focusSlide, setFocusSlide] = useState<{ n: number; at: number } | null>(null);
  // plain text of every slide: the anatomy tab reads it to decide which bowel regions this lecture is about
  const anatomyText = useMemo(() => study.pages.map(p => [p.title, ...p.essentials, ...p.sentences.map(s => s.source)].join(" ")).join(" "), [study.pages]);
  // the 3D bowel tab is only offered when the lecture actually talks about the bowel
  const hasAnatomy = useMemo(() => lectureHasAnatomy(meta.title, anatomyText), [meta.title, anatomyText]);
  const tabs = useMemo(() => ALL_TABS.filter(([id]) => id !== "anatomy" || hasAnatomy), [hasAnatomy]);
  // a link to ?tab=anatomy on a non-bowel lecture must not leave the panel empty
  useEffect(() => {
    if (!tabs.some(([id]) => id === tab)) setTab(tabs[0][0]);
  }, [tabs, tab]);

  const translateSection = useCallback(async (section: string, itemId?: string) => {
    const response = await fetch(`/api/lectures/${encodeURIComponent(meta.id)}/translation`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ section, itemId }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.translated) throw new Error(result.reason || result.error || t("Arabic translation unavailable."));
    const cov = result.coverage as { total: number; translated: number } | undefined;
    return { translated: result.translated as unknown, status: result.status as "cached" | "generated", complete: !!result.complete, note: result.complete ? undefined : `${cov?.translated ?? 0}/${cov?.total ?? 0} ${t("items translated")} — ${t("the rest stays in English; try again to translate only those.")}` };
  }, [meta.id, t]);

  // ---- whole-lecture Arabic: assembled copies of every section from the account's translation memory ----
  type Bundle = { overview?: StudyContent["overview"]; slides?: StudyContent["pages"]; summaries?: StudyContent["summaries"]; concepts?: { concepts: StudyContent["concepts"]; interlinks: StudyContent["interlinks"] }; atlas?: { diagrams: StudyContent["diagrams"]; loops: StudyContent["loops"] }; keywords?: StudyContent["keywords"]; final?: StudyContent["finalRevision"]; games?: Activity[]; flashcards?: unknown[]; mcqs?: unknown[]; clinical?: unknown[] };
  type TStatus = { coverage: { total: number; translated: number; complete: boolean; sections: Record<string, { total: number; translated: number; complete: boolean }> }; job: { status: string; current?: string; progress: Record<string, { done: number; total: number }>; failures: number; error?: string } | null; bundle?: Bundle };
  const [tstatus, setTstatus] = useState<TStatus | null>(null);
  const wantArabic = languageSettings.content !== "en";
  const loadTranslation = useCallback(async (withBundle: boolean) => {
    const r = await fetch(`/api/lectures/${encodeURIComponent(meta.id)}/translation/all${withBundle ? "?bundle=1" : ""}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) {
      const j = (await r.json()) as TStatus;
      setTstatus((prev) => ({ ...j, bundle: j.bundle ?? prev?.bundle }));
    }
  }, [meta.id]);
  useEffect(() => { void loadTranslation(wantArabic); }, [wantArabic, loadTranslation]);
  const tRunning = tstatus?.job?.status === "running";
  useEffect(() => {
    if (!tRunning) return;
    const timer = setInterval(() => { if (!document.hidden) void loadTranslation(wantArabic); }, 3000);
    return () => { clearInterval(timer); void loadTranslation(wantArabic); };
  }, [tRunning, wantArabic, loadTranslation]);
  const translationAction = async (action: "start" | "pause" | "retry") => {
    setTranslationNote("");
    const r = await fetch(`/api/lectures/${encodeURIComponent(meta.id)}/translation/all`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) }).catch(() => null);
    if (!r?.ok) setTranslationNote(t("Arabic translation unavailable."));
    if (action !== "pause" && languageSettings.content === "en") updateLanguageSettings({ content: "ar" });
    void loadTranslation(true);
  };

  const translatedStudy = useMemo(() => {
    const b = tstatus?.bundle;
    const out = { ...study };
    if (b?.overview) out.overview = b.overview;
    if (b?.slides) out.pages = b.slides;
    if (b?.summaries) out.summaries = b.summaries;
    if (b?.concepts) { out.concepts = b.concepts.concepts; out.interlinks = b.concepts.interlinks; }
    if (b?.atlas) { out.diagrams = b.atlas.diagrams; out.loops = b.atlas.loops; }
    if (b?.keywords) out.keywords = b.keywords;
    if (b?.final) out.finalRevision = b.final;
    if (translationResults.overview) out.overview = translationResults.overview as typeof study.overview;
    if (translationResults.conceptsAndInterlinks) {
      const pair = translationResults.conceptsAndInterlinks as { concepts: typeof study.concepts; interlinks: typeof study.interlinks };
      out.concepts = pair.concepts; out.interlinks = pair.interlinks;
    }
    if (translationResults.atlas) {
      const atlas = translationResults.atlas as { diagrams: typeof study.diagrams; loops: typeof study.loops };
      out.diagrams = atlas.diagrams; out.loops = atlas.loops;
    }
    if (translationResults.keywords) out.keywords = translationResults.keywords as typeof study.keywords;
    if (translationResults.finalRevision) out.finalRevision = translationResults.finalRevision as typeof study.finalRevision;
    return out;
  }, [study, translationResults, tstatus?.bundle]);

  const currentTranslationSection = ({ overview: "overview", concepts: "conceptsAndInterlinks", atlas: "atlas", keywords: "keywords", final: "finalRevision" } as Record<string, string>)[tab];
  async function translateCurrentSection() {
    if (!currentTranslationSection || translationBusy) return;
    setTranslationBusy(currentTranslationSection); setTranslationNote("");
    try {
      const result = await translateSection(currentTranslationSection);
      setTranslationResults((all) => ({ ...all, [currentTranslationSection]: result.translated }));
      updateLanguageSettings({ content: "ar" });
      setTranslationNote(result.note ?? (result.status === "cached" ? t("Arabic translation loaded from cache.") : t("Arabic translation is ready.")));
    } catch (e) { setTranslationNote(`${t("Arabic translation unavailable.")} ${(e as Error).message}`); }
    finally { setTranslationBusy(null); }
  }

  const openPage = useCallback((n: number) => setViewer({ open: true, n: Math.min(Math.max(1, n), meta.pageCount) }), [meta.pageCount]);
  const contentLang = languageSettings.content;
  const arabic = useMemo(() => (tstatus?.bundle ? { slides: tstatus.bundle.slides, flashcards: tstatus.bundle.flashcards, mcqs: tstatus.bundle.mcqs, clinical: tstatus.bundle.clinical } as import("./context").ArabicBundle : null), [tstatus?.bundle]);
  const studyForDisplay = contentLang === "ar" ? translatedStudy : contentLang === "both" ? { ...study, overview: translatedStudy.overview } : study;
  const ctx = useMemo(() => ({ lectureId: meta.id, title: meta.title, pageCount: meta.pageCount, diagrams: studyForDisplay.diagrams, keywords: studyForDisplay.keywords, openPage, translateSection, contentLang, arabic, slides: props.slides }), [props.slides, meta, studyForDisplay, openPage, translateSection, contentLang, arabic]);
  const activitiesForDisplay = contentLang === "ar" && tstatus?.bundle?.games ? tstatus.bundle.games : props.activities;

  useEffect(() => {
    setLectureFlag(meta.id, { title: meta.title, opened: Date.now() });
  }, [meta.id, meta.title]);
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", url);
  }, [tab]);
  useEffect(() => {
    if (viewer.open) markPageRead(meta.id, viewer.n);
  }, [viewer, meta.id]);
  // extracted text as a readable slide: first line is the title, bare page numbers dropped, broken lines re-joined
  const slideLines = (() => {
    const raw = (pageInfo?.text ?? "").split(/\n+/).map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l && !/^\d{1,3}$/.test(l));
    const out: string[] = [];
    for (const l of raw) {
      const prev = out[out.length - 1];
      if (prev && out.length > 1 && /^[a-z(]/.test(l) && !/[.:;!?]$/.test(prev)) out[out.length - 1] = `${prev} ${l}`;
      else out.push(l);
    }
    return out;
  })();
  const slideSheet = (
    <div className="slide-sheet max-h-[62dvh] overflow-auto" dir="auto" data-testid="slide-text">
      {slideLines.length ? <><h3>{slideLines[0]}</h3>{slideLines.length > 1 && <ul>{slideLines.slice(1).map((l, i) => <li key={i}>{l}</li>)}</ul>}</> : <p className="text-[15px] text-muted">{t("No extracted text for this page.")}</p>}
    </div>
  );

  const locked = (t: TabId) => (t === "flashcards" && !props.premium.flashcards) || ((t === "mcq" || t === "clinical") && !props.premium.qbank);
  const pageInfo = props.pageText.find((p) => p.n === viewer.n);
  const digestive = /\b(ibd|git|gi|bowel|intestin\w*|gastro\w*|digestion|diarrh\w*|crohn|colitis)\b/i.test(`${meta.title} ${meta.module}`);
  const generation = props.generation;
  /** An empty section is never shown as a blank page: say whether it failed (with the reason) or was not generated. */
  const unavailable = (empty: boolean, section: string) => {
    if (!empty) return null;
    const status = generation?.progress?.sections[section];
    const reason = generation?.progress?.failures.find((f) => f.startsWith(`${section}:`))?.slice(section.length + 1).trim();
    return (
      <div className="card p-5" role="status" data-testid={`section-unavailable-${section}`}>
        <p className="font-display text-lg font-bold">{status === "running" || status === "pending" ? t("This section is still being generated.") : status === "failed" ? t("This section could not be generated.") : t("This section has not been generated for this lecture.")}</p>
        {reason && <p className="mt-1 text-sm text-bad" dir="auto">{reason}</p>}
        {status !== "running" && status !== "pending" && <p className="mt-2 text-sm text-muted">{t("Use “Resume / retry failed sections” at the top of this lecture. Sections that already succeeded are kept and are not regenerated.")}</p>}
      </div>
    );
  };
  const generationFinished = generation?.progress && !generation.partial && Object.values(generation.progress.sections).every((status) => status === "done" || status === "skipped");
  const highYield = study.summaries.master.some((group) => group.points.some((point) => point.priority === "high"));
  const tabLabel = (id: TabId, label: string) => {
    if (id === "mcq") return props.counts.mcqs ? `${props.counts.mcqs} ${t("MCQs")}` : t("MCQs");
    if (id === "clinical") return t("Clinical Scenarios");
    if (id === "slides") return t("Slide by Slide");
    if (id === "concepts") return t("Concepts & Links");
    return t(label).replace(/^[\d–]+\s·\s/, "");
  };

  // ---- section tab bar: edge fades/arrows, and the active pill always fully in view ----
  const tabScroller = useRef<HTMLDivElement>(null);
  const tabFades = useOverflowFades(tabScroller);
  /** Scroll the tab bar (horizontally only, never the page) so the tab sits inside it with ~3rem to spare. */
  const revealTab = useCallback((id: string, behavior: ScrollBehavior = "smooth") => {
    const scroller = tabScroller.current;
    const button = document.getElementById(`study-tab-${id}`);
    if (!scroller || !button || !scroller.contains(button)) return;
    const pad = Math.min(parseFloat(getComputedStyle(document.documentElement).fontSize) * 3, scroller.clientWidth / 4);
    const box = scroller.getBoundingClientRect();
    const rect = button.getBoundingClientRect();
    const delta = rect.left < box.left + pad ? rect.left - (box.left + pad) : rect.right > box.right - pad ? rect.right - (box.right - pad) : 0;
    if (Math.abs(delta) > 1) scroller.scrollBy({ left: delta, behavior });
  }, []);
  // instant on first paint and after a language switch (labels and direction change), smooth when the tab changes
  const revealedFor = useRef<string | null>(null);
  useEffect(() => {
    const instant = revealedFor.current !== locale;
    revealedFor.current = locale;
    const frame = requestAnimationFrame(() => revealTab(tab, instant ? "instant" : "smooth"));
    return () => cancelAnimationFrame(frame);
  }, [tab, tabs, locale, revealTab]);

  return (
    <LectureProvider value={ctx}>
      <div className="mn-lecture">
        <div className="min-w-0">
          <header className="mn-hero">
            <LectureArtwork digestive={digestive} />
            <div className="mn-hero-content">
              <Link className="mn-back-link" href="/lectures"><ChevronLeft size={16} className="rtl:rotate-180" />{t("My Lectures")}</Link>
              <h1 dir="auto">{meta.title}</h1>
              <div className="mn-hero-tags">
                {meta.module && <span className="chip"><Layers size={14} />{meta.module}</span>}
                {meta.subject && <span className="chip"><FlaskConical size={14} />{meta.subject}</span>}
                {highYield && <span className="chip"><Star size={14} />{t("High Yield")}</span>}
              </div>
            </div>
          </header>

          {generation && !generationFinished && (generation.partial || generation.progress) && <GenerationBanner lectureId={meta.id} progress={generation.progress} />}
          <div className="mn-tabbar-section">
            <p className="mn-kicker mb-2">{t("Choose a study section")}</p>
            <div className="mn-tabbar-panel">
              <div className="mn-tabbar" data-more-start={tabFades.start} data-more-end={tabFades.end}>
                <button type="button" className="mn-tabbar-arrow" data-side="start" aria-hidden tabIndex={-1} hidden={!tabFades.start} onClick={() => tabFades.scrollByPage(-1)}>
                  <ChevronLeft size={18} aria-hidden />
                </button>
                <div ref={tabScroller} className="mn-tabbar-scroller" role="tablist" aria-label={t("Study guide sections")}>
                  {tabs.map(([id, label]) => {
                    const Icon = TAB_ICONS[id] ?? TInfo;
                    return <button type="button" key={id} className="mn-tab" role="tab" id={`study-tab-${id}`} aria-selected={tab === id} aria-controls="study-panel" data-testid={`tab-${id}`} tabIndex={tab === id ? 0 : -1} onKeyDown={(event) => {
                      const index = tabs.findIndex(([key]) => key === id);
                      const rtl = document.documentElement.dir === "rtl";
                      const delta = event.key === "ArrowRight" ? (rtl ? -1 : 1) : (rtl ? 1 : -1);
                      const next = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs.at(-1) :
                        event.key === "ArrowLeft" || event.key === "ArrowRight" ? tabs[(index + delta + tabs.length) % tabs.length] : undefined;
                      if (!next) return;
                      event.preventDefault();
                      document.getElementById(`study-tab-${next[0]}`)?.focus();
                      setTab(next[0]);
                    }} onClick={() => {
                      // a newly selected tab is revealed by the effect below; only re-reveal the current one here
                      // (two smooth scrollBy calls in the same frame can overshoot in some browsers)
                      setTab(id);
                      if (id === tab) revealTab(id);
                    }}>
                      <Icon size={17} aria-hidden />
                      <span>{tabLabel(id, label)}</span>
                      {locked(id) && <Lock size={13} className="mn-tab-lock" aria-label={t("Advanced plan")} />}
                    </button>;
                  })}
                </div>
                <button type="button" className="mn-tabbar-arrow" data-side="end" aria-hidden tabIndex={-1} hidden={!tabFades.end} onClick={() => tabFades.scrollByPage(1)}>
                  <ChevronRight size={18} aria-hidden />
                </button>
              </div>
            </div>
          </div>

          <div role="tabpanel" id="study-panel" aria-labelledby={`study-tab-${tab}`}>
            {currentTranslationSection && <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2">
              <button className="btn btn-ghost btn-sm" onClick={() => void translateCurrentSection()} disabled={!!translationBusy} aria-label={t("Translate this section into Arabic")} data-testid="translate-current-section">
                <Languages size={15} />{translationBusy ? t("Translating…") : t("Translate this section into Arabic")}
              </button>
              <span className="text-xs text-muted">{translationNote || t("Saved as a separate translation; your source material stays unchanged.")}</span>
            </div>}
            {tab === "overview" && <Overview meta={meta} study={studyForDisplay} report={props.report} onTab={(id) => setTab(id as TabId)} activityCount={props.activities.length} />}
            {tab === "slides" && <Slides key={slideJump.serial} initialPage={slideJump.page} sourcePages={props.pageText} study={contentLang === "ar" ? translatedStudy : study} audit={props.audit}
              shortcuts={<StudyShortcuts title={meta.title} study={studyForDisplay} counts={props.counts} onSelect={(id, anchor) => {
                if (id === "summaries") setSummaryFormat(anchor === "flowcharts" || anchor === "mnemonics" ? anchor : "master");
                setTab(id);
                requestAnimationFrame(() => {
                  document.getElementById(`study-tab-${id}`)?.scrollIntoView({ block: "start", inline: "nearest" });
                });
              }} />}
            />}
            {tab === "summaries" && <Summaries initialFormat={summaryFormat} pages={contentLang === "ar" ? translatedStudy.pages : study.pages} s={contentLang === "ar" ? translatedStudy.summaries : study.summaries} />}
            {tab === "concepts" && (unavailable(!studyForDisplay.concepts?.length && !studyForDisplay.interlinks?.length, "detailed-summaries") ?? <Concepts study={studyForDisplay} />)}
            {tab === "atlas" && (unavailable(!studyForDisplay.diagrams?.length && !studyForDisplay.loops?.length, "diagrams") ?? <Atlas study={studyForDisplay} />)}
            {tab === "anatomy" && <Anatomy3D text={anatomyText} />}
            {tab === "games" && (unavailable(!activitiesForDisplay.length, "activities") ?? <GameLab activities={activitiesForDisplay} />)}
            {tab === "keywords" && (unavailable(!studyForDisplay.keywords?.length, "keywords") ?? <KeywordCenter keywords={studyForDisplay.keywords} audit={props.audit} />)}
            {tab === "flashcards" && (props.premium.flashcards ? <PremiumFlashcards lectureId={meta.id} /> : <UpgradePanel feature="Flashcards" />)}
            {tab === "mcq" && (props.premium.qbank ? <PremiumQuestions lectureId={meta.id} kind="short" /> : <UpgradePanel feature="MCQs" />)}
            {tab === "clinical" && (props.premium.qbank ? <PremiumQuestions lectureId={meta.id} kind="clinical" /> : <UpgradePanel feature="clinical scenarios" />)}
            {tab === "weakness" && <Weakness study={studyForDisplay} activities={activitiesForDisplay} />}
            {tab === "final" && (unavailable(!studyForDisplay.finalRevision || !Object.values(studyForDisplay.finalRevision).some((v) => Array.isArray(v) ? v.length : !!v), "final-revision") ?? <FinalRevision study={studyForDisplay} />)}
            {tab === "numbers" && <Numbers pages={props.pageText} />}
            {tab === "related" && <RelatedLectures key={meta.id} id={meta.id} />}
            {tab === "coverage" && <Coverage rows={props.coverage} audit={props.audit} report={props.report} />}
          </div>

          {generationFinished && generation && <details className="mn-labeled-details card mt-4 px-3 py-2">
            <summary><Layers size={18} aria-hidden /><strong>{t("Generation details")}</strong><span className="mn-disclosure-action"><span className="mn-when-closed">{t("Show details")}</span><span className="mn-when-open">{t("Hide details")}</span><ChevronDown size={18} aria-hidden /></span></summary>
            <div className="pt-3"><GenerationBanner lectureId={meta.id} progress={generation.progress} /></div>
          </details>}
          <details className="mn-labeled-details card mt-4 px-3 py-2" data-testid="arabic-panel">
            <summary><Languages size={18} aria-hidden /><strong>{t("Study content language")}</strong>{contentLang !== "en" && <span className="chip">{contentLang === "ar" ? "العربية" : t("Bilingual")}</span>}<span className="mn-disclosure-action"><span className="mn-when-closed">{t("Show language options")}</span><span className="mn-when-open">{t("Hide language options")}</span><ChevronDown size={18} aria-hidden /></span></summary>
            <div className="pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <Languages size={16} className="text-teal" />
              <div role="group" aria-label={t("Study content language")} className="flex gap-1">
                {([["en", "English"], ["ar", "العربية"], ["both", t("Bilingual")]] as const).map(([id, label]) => (
                  <button key={id} className={`btn btn-sm ${contentLang === id ? "btn-primary" : "btn-ghost"}`} onClick={() => updateLanguageSettings({ content: id })} aria-pressed={contentLang === id} data-testid={`content-lang-${id}`}>{label}</button>
                ))}
              </div>
              {tstatus && <span className="chip" data-testid="arabic-coverage">{t("Arabic")}: {tstatus.coverage.total ? Math.round((tstatus.coverage.translated / tstatus.coverage.total) * 100) : 0}% ({tstatus.coverage.translated}/{tstatus.coverage.total})</span>}
              <div className="ms-auto flex flex-wrap gap-2">
                {tRunning ? <button className="btn btn-ghost btn-sm" onClick={() => void translationAction("pause")} data-testid="translate-pause">{t("Pause translation")}</button>
                  : !tstatus?.coverage.complete && <button className="btn btn-primary btn-sm" onClick={() => void translationAction(tstatus?.job?.status === "paused" || (tstatus?.coverage.translated ?? 0) > 0 ? "retry" : "start")} data-testid="translate-all">{(tstatus?.coverage.translated ?? 0) > 0 ? t("Resume / retry Arabic translation") : "ترجمة المحاضرة بالكامل إلى العربية · Translate entire lecture into Arabic"}</button>}
              </div>
            </div>
            {tstatus && (tRunning || (tstatus.coverage.translated > 0 && !tstatus.coverage.complete)) && (
              <ul className="mt-2 flex flex-wrap gap-1.5 text-xs" data-testid="arabic-sections">
                {Object.entries(tstatus.coverage.sections).map(([k, v]) => {
                  const live = tstatus.job?.current === k;
                  return <li key={k} className={`chip ${v.complete ? "chip-teal" : live ? "chip-saffron" : ""}`}>{t(k)} {v.translated}/{v.total}{live && tstatus.job?.progress[k] ? ` · ${tstatus.job.progress[k].done}/${tstatus.job.progress[k].total}` : ""}</li>;
                })}
              </ul>
            )}
            {tstatus?.coverage.complete && <p className="mt-1 text-xs text-ok">{t("Every text item in this lecture has a validated Arabic translation.")}</p>}
            {tstatus?.job?.error && <p className="mt-1 text-xs text-bad">{tstatus.job.error}</p>}
            {(tstatus?.job?.failures ?? 0) > 0 && !tRunning && <p className="mt-1 text-xs text-bad">{tstatus?.job?.failures} {t("items failed the translation check and stay in English — press Resume / retry to translate only those.")}</p>}
            {contentLang !== "en" && tstatus && !tstatus.coverage.complete && <p className="mt-1 text-xs text-muted">{t("Untranslated items are shown in English until their translation is ready.")}</p>}
            </div>
          </details>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted" dir="auto">
            <span>{meta.university} · {t("source:")} {meta.sourceFile}</span>
            <span className={`chip ${meta.reviewStatus === "reviewed" ? "chip-teal" : "chip-saffron"}`}>{meta.reviewStatus === "reviewed" ? t("Educator reviewed") : t("AI-generated · not yet educator-reviewed")}</span>
            {props.report && <span className={`chip ${props.report.complete ? "chip-teal" : "chip-coral"}`} data-testid="completion-chip">{props.report.complete ? `✓ ${t("Fully generated")}` : t("Incomplete — see Coverage")}</span>}
          </p>
        </div>

      </div>

      {viewer.open && <SourceSlideViewer lectureId={meta.id} kind={props.originalKind} preparedImage={props.slides[viewer.n - 1]}
        n={viewer.n} total={meta.pageCount} text={pageInfo?.text} onNavigate={openPage}
        onClose={() => setViewer((current) => ({ ...current, open: false }))}
        onExplain={() => {
          setSlideJump((current) => ({ page: viewer.n, serial: current.serial + 1 }));
          setTab("slides");
          setViewer((current) => ({ ...current, open: false }));
          requestAnimationFrame(() => document.querySelector(".mn-slide-nav")?.scrollIntoView({ block: "start" }));
        }}
      />}
      {!viewer.open && (
        <button className="mn-slide-dock btn btn-ghost fixed bottom-5 z-30 bg-surface shadow-lg" onClick={() => openPage(viewer.n)} data-testid="open-slides">
          <Image size={18} aria-hidden /> {t("Original slides")}
        </button>
      )}
      <button className="btn btn-primary mn-fab-end fixed bottom-5 end-4 z-30 shadow-lg" onClick={() => setTutorOpen(true)} data-testid="open-tutor">
        <Bot size={16} /> {t("Ask tutor")}
      </button>
      {tutorOpen && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={t("AI tutor")}>
          <button className="absolute inset-0 bg-black/40" aria-label={t("Close tutor")} onClick={() => setTutorOpen(false)} />
          <div className="relative flex h-full w-full max-w-[460px] flex-col bg-paper shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <strong className="font-display">{t("AI Tutor")} · {meta.title}</strong>
              <button className="btn btn-ghost btn-sm" onClick={() => setTutorOpen(false)} aria-label="Close"><X size={16} /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">{props.premium.tutor ? <TutorPanel lectureId={meta.id} /> : <UpgradePanel feature="the AI tutor" compact />}</div>
          </div>
        </div>
      )}
    </LectureProvider>
  );
}
