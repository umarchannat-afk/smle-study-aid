"use client";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight, FileText, X, Bot, Lock, AlertTriangle } from "lucide-react";
import type { Activity, LectureMeta, StudyContent } from "@/lib/schema/lecture";
import type { ValidationReport } from "@/lib/content/validate";
import type { CoverageRow } from "@/lib/content/coverage";
import { LectureProvider, SectionActive } from "./context";
import { GoBack, useCameFrom } from "@/components/shell/GoBack";
import { markPageRead, setLectureFlag } from "@/lib/progress/client";
import { Numbers } from "./tabs/Numbers";
import { Overview } from "./tabs/Overview";
import { Slides } from "./tabs/Slides";
import { Summaries } from "./tabs/Summaries";
import { Concepts } from "./tabs/Concepts";
import { Atlas } from "./tabs/Atlas";
import { GameLab } from "./tabs/GameLab";
import { KeywordCenter } from "./tabs/KeywordCenter";
import { Weakness } from "./tabs/Weakness";
import { FinalRevision } from "./tabs/FinalRevision";
import { Coverage } from "./tabs/Coverage";
import { PremiumFlashcards, PremiumQuestions } from "./tabs/Premium";
import { TutorPanel } from "../tutor/TutorPanel";
import { UpgradePanel } from "../ui/Upgrade";
import { GenerationBanner } from "./GenerationBanner";
import { Languages, Info as TInfo, Layers as TLayers, FileText as TFile, Link2 as TLink, Image as TImage, Gamepad2 as TGame, Tag as TTag, Copy as TCards, ListChecks as TList, Stethoscope as TSteth, Target as TTarget, Flag as TFlag, Hash as THash, BookOpen as TBook, BarChart3 as TChart, Siren as TSiren, ClipboardList as TOsce, Compass as TSaudi, Dna as TTwin, ShieldAlert as TBluff, Radar as TRadar, HeartPulse as TPulse } from "lucide-react";
const TAB_ICONS: Record<string, typeof TInfo> = { overview: TInfo, slides: TLayers, summaries: TFile, concepts: TLink, atlas: TImage, games: TGame, keywords: TTag, flashcards: TCards, mcq: TList, clinical: TSteth, sim: TSiren, osce: TOsce, saudi: TSaudi, twin: TTwin, bluff: TBluff, radar: TRadar, pulse: TPulse, weakness: TTarget, final: TFlag, numbers: THash, related: TBook, coverage: TChart };
import { useLanguageSettings } from "@/lib/language-settings";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ShareGuide } from "./ShareGuide";
import { SourceSlide } from "./SourceSlide";

export type AuditData = { total: number; matched: number; rows: { text: string; pages: number[]; kinds: string[]; matched: boolean; excluded?: string }[] } | null;

import { RelatedLectures } from "./tabs/LectureEvidence";
import { ErSimulator } from "./tabs/ErSimulator";
import { HistoryTaking } from "./tabs/HistoryTaking";
import { SaudiLens } from "./tabs/SaudiLens";
import { ExamRadar } from "./tabs/ExamRadar";
import { BluffTest } from "./tabs/BluffTest";
import { ExamTwin } from "./tabs/ExamTwin";
import { ClassPulse } from "./tabs/ClassPulse";
import { OPEN_EDITION } from "@/lib/edition";

const TABS = [
  ["overview", "1 · Overview"],
  ["radar", "Exam Radar"],
  ["slides", "2 · Slide-by-slide"],
  ["summaries", "3–4 · Summaries"],
  ["concepts", "Concepts & Interlinks"],
  ["atlas", "5 · Atlas & Loops"],
  ["games", "6 · Game Lab"],
  ["keywords", "7 · Keyword Match"],
  ["flashcards", "8 · Flashcards"],
  ["mcq", "9 · 35 MCQs"],
  ["clinical", "10 · Clinical"],
  ["sim", "ER Simulator"],
  ["osce", "History taking (OSCE)"],
  ["saudi", "Saudi Lens (SMLE)"],
  ["bluff", "Bluff Test"],
  ["twin", "Exam Twin"],
  ["pulse", "Class Pulse"],
  ["weakness", "11 · Weaknesses"],
  ["final", "12 · Final Revision"],
  ["numbers", "Number Summary"],
  ["related", "Related Lectures"],
  ["coverage", "13 · Coverage"],
] as const;
type TabId = (typeof TABS)[number][0];

/** A section that stays in the page while another is open. It is not drawn again until the student returns. */
const KeptSection = memo(function KeptSection({ active, children }: { active: boolean; children: React.ReactNode }) {
  return <SectionActive.Provider value={active}><div hidden={!active}>{children}</div></SectionActive.Provider>;
}, (before, now) => !before.active && !now.active);

export function LectureView(props: {
  meta: LectureMeta;
  study: StudyContent;
  activities: Activity[];
  slides: (string | null)[];
  pageText: { n: number; text: string; needsReview: boolean }[];
  coverage: CoverageRow[];
  audit: AuditData;
  report: ValidationReport | null;
  initialTab?: string;
  initialPage?: number;
  premium: { flashcards: boolean; qbank: boolean; tutor: boolean };
  userLecture: boolean;
  generation?: { partial: boolean; progress: { mode: string; sections: Record<string, string>; failures: string[] } | null };
}) {
  const { meta, study } = props;
  const [tab, setTab] = useState<TabId>((TABS.find((t) => t[0] === props.initialTab)?.[0] as TabId) ?? "overview");
  // sections already opened stay in the page, so leaving one never loses answers, cards or a running case
  const [opened, setOpened] = useState<TabId[]>([tab]);
  const [trail, setTrail] = useState<{ tab: TabId; y: number }[]>([]);
  const places = useRef<Partial<Record<TabId, number>>>({});
  const cameFrom = useCameFrom();
  const scrollBack = (y: number | undefined) => { if (y !== undefined) setTimeout(() => window.scrollTo({ top: y, behavior: "instant" }), 0); };
  const show = (to: TabId) => { places.current[tab] = window.scrollY; setOpened((all) => (all.includes(to) ? all : [...all, to])); setTab(to); };
  /** Open a section and remember this one for "Back to…". A jump to a slide does its own scrolling. */
  const goTo = (to: TabId, jump = false) => {
    if (to === tab && !jump) return;
    setTrail((all) => [...all.slice(-19), { tab, y: window.scrollY }]);
    show(to);
    if (!jump) scrollBack(places.current[to]);
  };
  const goBack = () => {
    const last = trail.at(-1);
    if (!last) return;
    setTrail((all) => all.slice(0, -1));
    show(last.tab);
    scrollBack(last.y);
  };
  const kept = (id: TabId, section: React.ReactNode) => (tab === id || opened.includes(id)) && <KeptSection key={id} active={tab === id}>{section}</KeptSection>;
  const nameOf = (id: TabId) => t(TABS.find((x) => x[0] === id)![1]).replace(/^[\d–]+\s·\s/, "");
  const [viewer, setViewer] = useState<{ open: boolean; n: number }>({ open: !!props.initialPage, n: props.initialPage ?? 1 });
  const [showText, setShowText] = useState(false);
  // "Explain this slide": which slide the Slide-by-slide tab must open at (stamp forces a re-open of the same slide)
  const [focusSlide, setFocusSlide] = useState<{ n: number; at: number } | null>(null);
  const [tutorOpen, setTutorOpen] = useState(false);
  const [translationResults, setTranslationResults] = useState<Record<string, unknown>>({});
  const [translationBusy, setTranslationBusy] = useState<string | null>(null);
  const [translationNote, setTranslationNote] = useState("");
  const [languageSettings, updateLanguageSettings] = useLanguageSettings();
  const { t } = useLocale();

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

  const locked = (t: TabId) => (t === "flashcards" && !props.premium.flashcards) || ((t === "mcq" || t === "clinical") && !props.premium.qbank);
  const pageInfo = props.pageText.find((p) => p.n === viewer.n);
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

  return (
    <LectureProvider value={ctx}>
      <div className={`grid gap-6 ${viewer.open ? "xl:grid-cols-[minmax(0,1fr)_380px]" : ""}`}>
        <div className="mn-big min-w-0">
          <header className="mb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip chip-teal">{meta.subject}</span>
              <span className="chip">{meta.module}</span>
              <span className="chip">{meta.pageCount} {t("slides")}</span>
              <span className={`chip ${meta.reviewStatus === "reviewed" ? "chip-teal" : "chip-saffron"}`}>{meta.reviewStatus === "reviewed" ? t("Educator reviewed") : t("AI-generated · not yet educator-reviewed")}</span>
              {props.report && <span className={`chip ${props.report.complete ? "chip-teal" : "chip-coral"}`} data-testid="completion-chip">{props.report.complete ? `✓ ${t("Fully generated")}` : t("Incomplete — see Coverage")}</span>}
            </div>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{meta.title}</h1>
            <p className="mt-1 text-sm text-muted" dir="auto">{meta.university} · {t("source:")} {meta.sourceFile}</p>
            {props.userLecture && !props.generation?.partial && <div className="mt-3"><ShareGuide lectureId={meta.id} title={meta.title} /></div>}
          </header>

          {props.generation && (props.generation.partial || props.generation.progress) && <GenerationBanner lectureId={meta.id} progress={props.generation.progress} />}
          <section className="card mb-4 p-3" data-testid="arabic-panel">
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
          </section>
          <div className="sticky top-14 z-20 -mx-4 mb-5 border-b border-line bg-paper/90 px-4 backdrop-blur sm:-mx-6 sm:px-6">
            <label className="flex items-center gap-2 pt-2 lg:hidden">
              <span className="text-xs font-bold text-muted">{t("Section")}</span>
              <select className="input !min-h-[44px] flex-1" value={tab} onChange={(e) => goTo(e.target.value as TabId)} aria-label={t("Study guide sections")} data-testid="tab-select">
                {TABS.map(([id, label]) => <option key={id} value={id}>{t(label)}{locked(id) ? " 🔒" : ""}</option>)}
              </select>
            </label>
            <div role="tablist" aria-label={t("Study guide sections")} className="no-scrollbar flex gap-1.5 overflow-x-auto rounded-2xl border border-line bg-surface/70 p-1.5">
              {TABS.map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={tab === id}
                  data-testid={`tab-${id}`}
                  onClick={() => goTo(id)}
                  className={`flex min-h-[64px] min-w-[92px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors ${tab === id ? "bg-teal text-white shadow-sm" : "text-muted hover:bg-sunken hover:text-ink"}`}
                >
                  {(() => { const I = TAB_ICONS[id] ?? TInfo; return <I size={20} aria-hidden />; })()}
                  <span className="whitespace-nowrap">{t(label).replace(/^[\d–]+\s·\s/, "")}</span>
                  {locked(id) && <Lock size={12} className="text-saffron" />}
                </button>
              ))}
            </div>
          </div>

          <div role="tabpanel" data-tab={tab} aria-label={t(TABS.find((item) => item[0] === tab)?.[1] ?? "Study guide sections")}>
            {currentTranslationSection && <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2">
              <button className="btn btn-ghost btn-sm" onClick={() => void translateCurrentSection()} disabled={!!translationBusy} aria-label={t("Translate this section into Arabic")} data-testid="translate-current-section">
                <Languages size={15} />{translationBusy ? t("Translating…") : t("Translate this section into Arabic")}
              </button>
              <span className="text-xs text-muted">{translationNote || t("Saved as a separate translation; your source material stays unchanged.")}</span>
            </div>}
            {tab === "overview" && <Overview meta={meta} study={studyForDisplay} report={props.report} onTab={(t) => goTo(t as TabId)} activityCount={props.activities.length} />}
            {kept("radar", <ExamRadar study={study} pageText={props.pageText} />)}
            {kept("slides", <Slides sourcePages={props.pageText} study={contentLang === "ar" ? translatedStudy : study} original={study} audit={props.audit} focusSlide={focusSlide} />)}
            {kept("summaries", <Summaries pages={contentLang === "ar" ? translatedStudy.pages : study.pages} s={contentLang === "ar" ? translatedStudy.summaries : study.summaries} />)}
            {kept("concepts", <Concepts study={studyForDisplay} />)}
            {kept("atlas", <Atlas study={studyForDisplay} />)}
            {kept("games", <GameLab activities={activitiesForDisplay} />)}
            {kept("keywords", <KeywordCenter keywords={studyForDisplay.keywords} audit={props.audit} />)}
            {kept("flashcards", (props.premium.flashcards ? <PremiumFlashcards lectureId={meta.id} /> : <UpgradePanel feature="Flashcards" />))}
            {kept("mcq", (props.premium.qbank ? <PremiumQuestions lectureId={meta.id} kind="short" /> : <UpgradePanel feature="the 35 short MCQs" />))}
            {kept("clinical", (props.premium.qbank ? <PremiumQuestions lectureId={meta.id} kind="clinical" /> : <UpgradePanel feature="the 8 clinical scenarios" />))}
            {kept("sim", <ErSimulator />)}
            {kept("osce", <HistoryTaking />)}
            {kept("saudi", <SaudiLens />)}
            {kept("bluff", <BluffTest />)}
            {kept("twin", <ExamTwin />)}
            {kept("pulse", <ClassPulse onQuestions={() => goTo("mcq")} />)}
            {tab === "weakness" && <Weakness study={studyForDisplay} activities={activitiesForDisplay} />}
            {kept("final", <FinalRevision study={studyForDisplay} />)}
            {tab === "numbers" && <Numbers pages={props.pageText} />}
            {tab === "related" && <RelatedLectures key={meta.id} id={meta.id} />}
            {tab === "coverage" && <Coverage rows={props.coverage} audit={props.audit} report={props.report} />}
          </div>
        </div>

        {/* persistent source-slide viewer */}
        {viewer.open && (
          <aside className="fixed inset-x-0 bottom-0 z-40 max-h-[70dvh] overflow-y-auto rounded-t-2xl border-t border-line bg-surface p-3 shadow-2xl xl:sticky xl:top-[72px] xl:z-0 xl:max-h-[calc(100dvh-88px)] xl:rounded-2xl xl:border xl:shadow-none" aria-label={t("Source slide viewer")} data-testid="slide-viewer">
            <div className="mb-2 flex items-center gap-2">
              <BookOpen size={16} className="text-teal" />
              <strong className="flex-1 font-display">{t("Slide")} {viewer.n} <span className="font-normal text-muted">/ {meta.pageCount}</span></strong>
              <button className="btn btn-ghost btn-sm" onClick={() => openPage(viewer.n - 1)} disabled={viewer.n <= 1} aria-label={t("Previous slide")}><ChevronLeft size={16} /></button>
              <button className="btn btn-ghost btn-sm" onClick={() => openPage(viewer.n + 1)} disabled={viewer.n >= meta.pageCount} aria-label={t("Next slide")}><ChevronRight size={16} /></button>
              <button className="btn btn-ghost btn-sm" onClick={() => setViewer((v) => ({ ...v, open: false }))} aria-label={t("Close slide viewer")}><X size={16} /></button>
            </div>
            {pageInfo?.needsReview && <p className="mb-2 flex items-center gap-1.5 rounded-lg bg-saffron-soft px-2 py-1 text-xs text-saffron"><AlertTriangle size={13} /> {t("Mostly image content — text extraction flagged for review.")}</p>}
            {props.slides[viewer.n - 1] && !showText ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={props.slides[viewer.n - 1]!} alt={`Original lecture slide ${viewer.n}`} className="w-full rounded-2xl border border-line bg-white shadow-[0_12px_32px_-14px_rgba(0,0,0,.6)]" />
            ) : !showText && props.userLecture ? (
              <SourceSlide key={viewer.n} lectureId={meta.id} n={viewer.n} fallback={slideSheet} />
            ) : slideSheet}
            <div className="mt-2 flex flex-wrap gap-2">
              {(props.slides[viewer.n - 1] || props.userLecture) && <button className="btn btn-ghost btn-sm" onClick={() => setShowText((s) => !s)}><FileText size={14} /> {showText ? t("Show slide image") : t("Show extracted text")}</button>}
              <button className="btn btn-ghost btn-sm" onClick={() => { setFocusSlide({ n: viewer.n, at: Date.now() }); goTo("slides", true); }}>{t("Explain this slide")}</button>
            </div>
            <p className="mt-2 text-[11px] text-muted">{t(OPEN_EDITION ? "Original slide from your lecture. It stays in this browser." : "Original slide from your uploaded lecture (private to your account).")}</p>
          </aside>
        )}
      </div>

      {(trail.length > 0 || cameFrom) && <div className="fixed bottom-20 left-4 z-[41] rounded-xl shadow-lg lg:bottom-5 lg:left-[420px]">
        {trail.length > 0
          ? <button type="button" className="btn btn-teal" onClick={goBack} data-testid="back-to-section"><ArrowLeft size={15} className="rtl:rotate-180" aria-hidden /> {t("Go back to")} {nameOf(trail.at(-1)!.tab)}</button>
          : <GoBack from={cameFrom!} label="Go back to where I was studying" />}
      </div>}
      {!viewer.open && (
        <button className="btn btn-ghost fixed bottom-5 left-4 z-30 bg-surface shadow-lg lg:left-[284px]" onClick={() => openPage(viewer.n)} data-testid="open-slides">
          <BookOpen size={16} /> {t("Slides")}
        </button>
      )}
      <button className="btn btn-primary fixed bottom-5 right-4 z-30 shadow-lg" onClick={() => setTutorOpen(true)} data-testid="open-tutor">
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
