"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { BookOpen, ChevronLeft, ChevronRight, X, Bot, Lock } from "lucide-react";
import type { Activity, LectureMeta, StudyContent } from "@/lib/schema/lecture";
import type { ValidationReport } from "@/lib/content/validate";
import type { CoverageRow } from "@/lib/content/coverage";
import { LectureProvider } from "./context";
import { initProgress, markPageRead, setLectureFlag } from "@/lib/progress/client";
import { Numbers } from "./tabs/Numbers";
import { Overview } from "./tabs/Overview";
// every other tab is a separate chunk, loaded on first open and prefetched when the browser is idle
import { Slides, Summaries, Concepts, Atlas, GameLab, KeywordCenter, Weakness, FinalRevision, Coverage, PremiumFlashcards, PremiumQuestions, PatientCases, ErSimulator, HistoryTaking, SaudiLens, ExamRadar, BluffTest, ExamTwin, TutorPanel, SectionBoundary, prefetchTab, prefetchAllTabsWhenIdle } from "./lazy";
import { UpgradePanel } from "../ui/Upgrade";
import { GenerationBanner } from "./GenerationBanner";
import { SlideDock } from "./SlideDock";
import { useOverflowFades } from "../ui/useOverflowFades";
import { Languages } from "lucide-react";
import { useLanguageSettings } from "@/lib/language-settings";
import { useLocale } from "@/components/i18n/LocaleProvider";

export type AuditData = { total: number; matched: number; rows: { text: string; pages: number[]; kinds: string[]; matched: boolean; excluded?: string }[] } | null;

const TABS = [
  ["overview", "1 · Overview"],
  ["radar", "Exam Radar"],
  ["slides", "2 · Slide-by-slide"],
  ["numbers", "Number Summary"],
  ["summaries", "3–4 · Summaries"],
  ["concepts", "Concepts & Interlinks"],
  ["atlas", "5 · Atlas & Loops"],
  ["games", "6 · Game Lab"],
  ["keywords", "7 · Keyword Match"],
  ["flashcards", "8 · Flashcards"],
  ["mcq", "9 · 35 MCQs"],
  ["clinical", "10 · 8 Clinical"],
  ["cases", "Lecture → Patient"],
  ["sim", "ER Simulator"],
  ["osce", "History taking (OSCE)"],
  ["saudi", "Saudi Lens (SMLE)"],
  ["bluff", "Bluff Test"],
  ["twin", "Exam Twin"],
  ["weakness", "11 · Weaknesses"],
  ["final", "12 · Final Revision"],
  ["coverage", "13 · Coverage"],
] as const;
type TabId = (typeof TABS)[number][0];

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
  /** shown instead of the Arabic translation controls where translation cannot run (the static public demo) */
  translationUnavailable?: ReactNode;
  initialTutor?: boolean;
}) {
  useEffect(() => { void initProgress("anon"); }, []); // no accounts here: restores the progress saved on this device
  const { meta, study } = props;
  const [tab, setTab] = useState<TabId>((TABS.find((t) => t[0] === props.initialTab)?.[0] as TabId) ?? "overview");
  const [viewer, setViewer] = useState<{ open: boolean; n: number }>({ open: !!props.initialPage, n: props.initialPage ?? 1 });
  const [tutorOpen, setTutorOpen] = useState(!!props.initialTutor);
  const [translationResults, setTranslationResults] = useState<Record<string, unknown>>({});
  const [translationBusy, setTranslationBusy] = useState<string | null>(null);
  const [translationNote, setTranslationNote] = useState("");
  const stopTranslation = useRef(false);
  const [languageSettings, updateLanguageSettings] = useLanguageSettings();
  const { t, locale } = useLocale();

  const translateSection = useCallback(async (section: string, itemId?: string) => {
    const guest = meta.id.startsWith("g-");
    const response = await fetch(guest ? "/api/guest/translation" : `/api/lectures/${encodeURIComponent(meta.id)}/translation`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ section, itemId, ...(guest ? { lectureId: meta.id } : {}) }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.translated) throw new Error(result.reason || result.error || t("Arabic translation unavailable."));
    const cov = result.coverage as { total: number; translated: number } | undefined;
    return { translated: result.translated as unknown, status: result.status as "cached" | "generated", complete: !!result.complete, note: result.complete ? undefined : `${cov?.translated ?? 0}/${cov?.total ?? 0} ${t("items translated")} — ${t("the rest stays in English; try again to translate only those.")}` };
  }, [meta.id, t]);

  // ---- whole-lecture Arabic: assembled copies of every section from the account's translation memory ----
  type Bundle = { overview?: StudyContent["overview"]; slides?: StudyContent["pages"]; summaries?: StudyContent["summaries"]; concepts?: { concepts: StudyContent["concepts"]; interlinks: StudyContent["interlinks"] }; atlas?: { diagrams: StudyContent["diagrams"]; loops: StudyContent["loops"] }; keywords?: StudyContent["keywords"]; final?: StudyContent["finalRevision"]; games?: Activity[]; flashcards?: unknown[]; mcqs?: unknown[]; clinical?: unknown[] };
  type TStatus = { coverage: { total: number; translated: number; complete: boolean; sourceComplete?: boolean; sections: Record<string, { total: number; translated: number; complete: boolean }> }; job: { status: string; current?: string; progress: Record<string, { done: number; total: number }>; failures: number; error?: string } | null; bundle?: Bundle };
  const [tstatus, setTstatus] = useState<TStatus | null>(null);
  const wantArabic = languageSettings.content !== "en";
  const loadTranslation = useCallback(async (withBundle: boolean) => {
    const guest = meta.id.startsWith("g-");
    const path = guest ? `/api/guest/translation/all?id=${encodeURIComponent(meta.id)}${withBundle ? "&bundle=1" : ""}` : `/api/lectures/${encodeURIComponent(meta.id)}/translation/all${withBundle ? "?bundle=1" : ""}`;
    const r = await fetch(path, { cache: "no-store" }).catch(() => null);
    if (r?.ok) {
      const j = (await r.json()) as TStatus;
      setTstatus((prev) => ({ ...j, bundle: j.bundle ?? prev?.bundle }));
    }
  }, [meta.id]);
  useEffect(() => { if (!props.translationUnavailable) void loadTranslation(wantArabic); }, [wantArabic, loadTranslation, props.translationUnavailable]);
  const tRunning = tstatus?.job?.status === "running";
  useEffect(() => {
    if (!tRunning) return;
    const timer = setInterval(() => { if (!document.hidden) void loadTranslation(wantArabic); }, 3000);
    return () => { clearInterval(timer); void loadTranslation(wantArabic); };
  }, [tRunning, wantArabic, loadTranslation]);
  const translationAction = async (action: "start" | "pause" | "retry") => {
    setTranslationNote("");
    const guest = meta.id.startsWith("g-");
    if (!guest) {
      const r = await fetch(`/api/lectures/${encodeURIComponent(meta.id)}/translation/all`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) }).catch(() => null);
      if (!r?.ok) setTranslationNote(t("Arabic translation unavailable."));
      if (action !== "pause" && languageSettings.content === "en") updateLanguageSettings({ content: "ar" });
      void loadTranslation(true); return;
    }
    if (action === "pause") { stopTranslation.current = true; setTstatus((s) => s ? { ...s, job: { ...s.job!, status: "paused" } } : s); return; }
    stopTranslation.current = false;
    if (languageSettings.content === "en") updateLanguageSettings({ content: "ar" });
    setTstatus((s) => s ? { ...s, job: { ...s.job!, status: "running", failures: 0 } } : s);
    let failures = 0;
    try {
      while (!stopTranslation.current) {
        const r = await fetch("/api/guest/translation/all", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lectureId: meta.id, action: "step" }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error ?? t("Arabic translation unavailable."));
        setTstatus((s) => s ? { ...s, ...(j as Partial<TStatus>), job: { ...s.job!, status: j.complete ? "done" : "running", current: j.item, progress: {}, failures } } : s);
        if (j.complete) break;
        if (j.waiting) { setTranslationNote("Translation will finish when all lecture sections have finished generating."); break; }
      }
    } catch (e) {
      failures++;
      setTranslationNote((e as Error).message);
    } finally {
      await loadTranslation(true);
      setTstatus((s) => s && !s.coverage.complete ? { ...s, job: { ...s.job!, status: "paused", failures } } : s);
    }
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
  const contentLang = props.translationUnavailable ? "en" : languageSettings.content;
  const arabic = useMemo(() => (tstatus?.bundle ? { slides: tstatus.bundle.slides, flashcards: tstatus.bundle.flashcards, mcqs: tstatus.bundle.mcqs, clinical: tstatus.bundle.clinical } as import("./context").ArabicBundle : null), [tstatus?.bundle]);
  const studyForDisplay = contentLang === "ar" ? translatedStudy : contentLang === "both" ? { ...study, overview: translatedStudy.overview } : study;
  const ctx = useMemo(() => ({ lectureId: meta.id, title: meta.title, pageCount: meta.pageCount, diagrams: studyForDisplay.diagrams, keywords: studyForDisplay.keywords, openPage, translateSection, contentLang, arabic, translationOff: !!props.translationUnavailable }), [!!props.translationUnavailable, meta, studyForDisplay, openPage, translateSection, contentLang, arabic]);
  const activitiesForDisplay = contentLang === "ar" && tstatus?.bundle?.games ? tstatus.bundle.games : props.activities;

  useEffect(() => prefetchAllTabsWhenIdle(), []);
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

  // ---- section tab bar: edge fades + arrows instead of clipped tabs; the active tab is always fully in view ----
  const tabScroller = useRef<HTMLDivElement>(null);
  const tabFades = useOverflowFades(tabScroller);
  const tabBarReady = useRef<string | null>(null);
  // the bar is display:none on phones; when the window widens past md, bring the active tab into view again
  const [tabBarShown, setTabBarShown] = useState(0);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const changed = () => setTabBarShown((n) => n + 1);
    mq.addEventListener("change", changed);
    return () => mq.removeEventListener("change", changed);
  }, []);
  useEffect(() => {
    // next frame: the locale provider applies lang/dir after this effect, and the labels need their final width
    const frame = requestAnimationFrame(() => {
      const scroller = tabScroller.current;
      const active = scroller?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
      if (!scroller || !active || !scroller.clientWidth) return; // the bar is hidden below md (the select is used there)
      const pad = 48; // keep the active tab clear of the edge fade and arrow
      const box = scroller.getBoundingClientRect();
      const item = active.getBoundingClientRect();
      const delta = item.left < box.left + pad ? item.left - box.left - pad : item.right > box.right - pad ? item.right - box.right + pad : 0;
      const first = tabBarReady.current !== locale; // first paint, or the language (labels, direction) just changed
      tabBarReady.current = locale;
      // horizontal only: scrollIntoView would also scroll the page. Instant on first paint, smooth (CSS) after that.
      if (Math.abs(delta) > 1) scroller.scrollTo({ left: scroller.scrollLeft + delta, ...(first ? { behavior: "instant" as ScrollBehavior } : {}) });
    });
    return () => cancelAnimationFrame(frame);
  }, [tab, tabBarShown, locale]);
  // roving focus: one tab stop for the whole bar; arrows move (RTL-aware), Home/End jump to the ends
  const onTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const index = TABS.findIndex(([id]) => id === tab);
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const next = event.key === "Home" ? 0
      : event.key === "End" ? TABS.length - 1
        : event.key === (rtl ? "ArrowLeft" : "ArrowRight") ? (index + 1) % TABS.length
          : event.key === (rtl ? "ArrowRight" : "ArrowLeft") ? (index - 1 + TABS.length) % TABS.length
            : -1;
    if (next < 0) return;
    event.preventDefault();
    const id = TABS[next][0];
    prefetchTab(id);
    setTab(id);
    document.getElementById(`study-tab-${id}`)?.focus({ preventScroll: true });
  };
  const explainSlide = () => {
    setTab("slides");
    setTimeout(() => document.getElementById(`page-${viewer.n}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };

  return (
    <LectureProvider value={ctx}>
      <div className="mn-big min-w-0">
        <header className="mb-6">
          <div className="flex flex-wrap items-center gap-2">
            {meta.subject && <span className="chip chip-teal">{meta.subject}</span>}
            {meta.module && <span className="chip">{meta.module}</span>}
            <span className="chip">{meta.pageCount} {t("slides")}</span>
            <span className={`chip ${meta.reviewStatus === "reviewed" ? "chip-teal" : "chip-saffron"}`}>{meta.reviewStatus === "reviewed" ? t("Educator reviewed") : t("AI-generated · not yet educator-reviewed")}</span>
            {props.report && <span className={`chip ${props.report.complete ? "chip-teal" : "chip-coral"}`} data-testid="completion-chip">{props.report.complete ? `✓ ${t("Fully generated")}` : t("Incomplete — see Coverage")}</span>}
          </div>
          <h1 className="mt-3 text-3xl font-bold leading-tight text-balance sm:text-4xl">{meta.title}</h1>
          {(meta.university || meta.sourceFile) && <p className="mt-2 text-sm text-muted" dir="auto">{meta.university} · {t("source:")} {meta.sourceFile}</p>}
        </header>

        {props.generation && (props.generation.partial || props.generation.progress) && <GenerationBanner lectureId={meta.id} progress={props.generation.progress} />}
        {props.translationUnavailable ?? <section className="card mb-6 p-4" data-testid="arabic-panel">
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
            <ul className="mt-3 flex flex-wrap gap-1.5 text-xs" data-testid="arabic-sections">
              {Object.entries(tstatus.coverage.sections).map(([k, v]) => {
                const live = tstatus.job?.current === k;
                return <li key={k} className={`chip ${v.complete ? "chip-teal" : live ? "chip-saffron" : ""}`}>{t(k)} {v.translated}/{v.total}{live && tstatus.job?.progress[k] ? ` · ${tstatus.job.progress[k].done}/${tstatus.job.progress[k].total}` : ""}</li>;
              })}
            </ul>
          )}
          {tstatus?.coverage.complete && <p className="mt-2 text-sm text-ok">{t("Every text item in this lecture has a validated Arabic translation.")}</p>}
          {tstatus?.job?.error && <p className="mt-2 text-sm text-bad">{tstatus.job.error}</p>}
          {(tstatus?.job?.failures ?? 0) > 0 && !tRunning && <p className="mt-2 text-sm text-bad">{tstatus?.job?.failures} {t("items failed the translation check and stay in English — press Resume / retry to translate only those.")}</p>}
          {contentLang !== "en" && tstatus && !tstatus.coverage.complete && <p className="mt-2 text-sm text-muted">{t("Untranslated items are shown in English until their translation is ready.")}</p>}
        </section>}

        {/* study sections: a select on small screens, a scrollable tab bar (fades + arrows, never a clipped tab) from lg */}
        <div className="sticky top-14 z-20 -mx-4 mb-6 border-b border-line/70 bg-paper/90 px-4 backdrop-blur sm:-mx-6 sm:px-6">
          <label className="flex items-center gap-3 py-2.5 md:hidden">
            <span className="mn-kicker">{t("Section")}</span>
            <select className="input !min-h-[44px] flex-1" value={tab} onChange={(e) => setTab(e.target.value as TabId)} aria-label={t("Study guide sections")} data-testid="tab-select">
              {TABS.map(([id, label]) => <option key={id} value={id}>{t(label)}{locked(id) ? " 🔒" : ""}</option>)}
            </select>
          </label>
          <div className="mn-tabbar hidden md:flex" data-more-start={tabFades.start} data-more-end={tabFades.end}>
            <button type="button" className="mn-tabbar-arrow" data-side="start" aria-hidden tabIndex={-1} hidden={!tabFades.start} onClick={() => tabFades.scrollByPage(-1)}>
              <ChevronLeft size={18} />
            </button>
            <div ref={tabScroller} className="mn-tabbar-scroller" role="tablist" aria-label={t("Study guide sections")} aria-orientation="horizontal" onKeyDown={onTabKeyDown}>
              {TABS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  id={`study-tab-${id}`}
                  className="mn-tab"
                  role="tab"
                  aria-selected={tab === id}
                  aria-controls="study-panel"
                  tabIndex={tab === id ? 0 : -1}
                  data-testid={`tab-${id}`}
                  onClick={() => setTab(id)}
                  onPointerEnter={() => prefetchTab(id)}
                  onFocus={() => prefetchTab(id)}
                >
                  {t(label)}
                  {locked(id) && <Lock size={13} className="mn-tab-lock" aria-hidden />}
                </button>
              ))}
            </div>
            <button type="button" className="mn-tabbar-arrow" data-side="end" aria-hidden tabIndex={-1} hidden={!tabFades.end} onClick={() => tabFades.scrollByPage(1)}>
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <div role="tabpanel" id="study-panel" data-tab={tab} aria-labelledby={`study-tab-${tab}`} aria-label={t(TABS.find((item) => item[0] === tab)?.[1] ?? "Study guide sections")}>
          {currentTranslationSection && !props.translationUnavailable && <div className="mn-well mb-6 flex flex-wrap items-center gap-3 px-4 py-2.5">
            <button className="btn btn-ghost btn-sm" onClick={() => void translateCurrentSection()} disabled={!!translationBusy} aria-label={t("Translate this section into Arabic")} data-testid="translate-current-section">
              <Languages size={15} />{translationBusy ? t("Translating…") : t("Translate this section into Arabic")}
            </button>
            <span className="text-sm text-muted">{translationNote || t("Saved as a separate translation; your source material stays unchanged.")}</span>
          </div>}
          <SectionBoundary key={tab} title={t("This section ran into a problem")} retry={t("Try again")}>
          {tab === "overview" && <Overview meta={meta} study={studyForDisplay} report={props.report} onTab={(t) => setTab(t as TabId)} activityCount={props.activities.length} />}
          {tab === "radar" && <ExamRadar study={study} pageText={props.pageText} />}
          {tab === "slides" && <Slides sourcePages={props.pageText} study={contentLang === "ar" ? translatedStudy : study} audit={props.audit} />}
          {tab === "numbers" && <Numbers pages={props.pageText} />}
          {tab === "summaries" && <Summaries pages={contentLang === "ar" ? translatedStudy.pages : study.pages} s={contentLang === "ar" ? translatedStudy.summaries : study.summaries} />}
          {tab === "concepts" && <Concepts study={studyForDisplay} />}
          {tab === "atlas" && <Atlas study={studyForDisplay} />}
          {tab === "games" && <GameLab activities={activitiesForDisplay} />}
          {tab === "keywords" && <KeywordCenter keywords={studyForDisplay.keywords} audit={props.audit} />}
          {tab === "flashcards" && (props.premium.flashcards ? <PremiumFlashcards lectureId={meta.id} /> : <UpgradePanel feature="Flashcards" />)}
          {tab === "mcq" && (props.premium.qbank ? <PremiumQuestions lectureId={meta.id} kind="short" /> : <UpgradePanel feature="the 35 short MCQs" />)}
          {tab === "clinical" && (props.premium.qbank ? <PremiumQuestions lectureId={meta.id} kind="clinical" /> : <UpgradePanel feature="the 8 clinical scenarios" />)}
          {tab === "cases" && <PatientCases />}
          {tab === "sim" && <ErSimulator />}
          {tab === "osce" && <HistoryTaking />}
          {tab === "saudi" && <SaudiLens />}
          {tab === "bluff" && <BluffTest />}
          {tab === "twin" && <ExamTwin />}
          {tab === "weakness" && <Weakness study={studyForDisplay} activities={activitiesForDisplay} />}
          {tab === "final" && <FinalRevision study={studyForDisplay} />}
          {tab === "coverage" && <Coverage rows={props.coverage} audit={props.audit} report={props.report} />}
          </SectionBoundary>
        </div>
      </div>

      {/* original-slide dock: strip, split or full view (src/components/lecture/SlideDock.tsx) */}
      {viewer.open && (
        <SlideDock
          n={viewer.n}
          total={meta.pageCount}
          image={props.slides[viewer.n - 1]}
          text={pageInfo?.text}
          needsReview={!!pageInfo?.needsReview}
          isPublic={!!meta.public}
          onNavigate={openPage}
          onClose={() => setViewer((v) => ({ ...v, open: false }))}
          onExplain={explainSlide}
        />
      )}

      {!viewer.open && (
        <button className="btn btn-ghost fixed bottom-5 start-4 z-30 bg-surface shadow-lg" onClick={() => openPage(viewer.n)} data-testid="open-slides">
          <BookOpen size={16} /> {t("Slides")}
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
