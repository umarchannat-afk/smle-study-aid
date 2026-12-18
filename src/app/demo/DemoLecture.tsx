"use client";
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { AlertTriangle, Languages, RefreshCw } from "lucide-react";
import type { Activity, LectureMeta, StudyContent } from "@/lib/schema/lecture";
import type { ValidationReport } from "@/lib/content/validate";
import type { CoverageRow } from "@/lib/content/coverage";
import { LectureView, type AuditData } from "@/components/lecture/LectureView";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ankiCsv, getDemoJson, installDemoApi, loadPractice } from "./demo-api";
import { DEMO_DATA, DEMO_STATS, demoSlideUrl, demoStart, type DemoTab } from "./demo-lecture";

type LectureData = { meta: LectureMeta; study: StudyContent; activities: Activity[]; pageText: { n: number; text: string; needsReview: boolean }[]; coverage: CoverageRow[]; audit: AuditData; report: ValidationReport };

const SLIDES = Array.from({ length: DEMO_STATS.slides }, (_, i) => demoSlideUrl(i + 1));
const PREMIUM = { flashcards: true, qbank: true, tutor: true };
export const OPEN_EVENT = "mednexus-demo:open";
/** Ask the demo study guide to open a section (used by the hero buttons). */
export function openDemo(tab: DemoTab, tutor = false) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { tab, tutor } }));
}

function whenIdle(fn: () => void) {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 4000 });
  else window.setTimeout(fn, 1500); // Safari has no requestIdleCallback
}

export function DemoLecture() {
  const { locale } = useLocale();
  const ar = locale === "ar";
  const [data, setData] = useState<LectureData | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<{ tab: DemoTab; tutor: boolean; key: number } | null>(null);

  useEffect(() => {
    let alive = true;
    let uninstall: (() => void) | undefined;
    setFailed(false);
    getDemoJson<LectureData>(DEMO_DATA.lecture)
      .then((d) => {
        if (!alive) return;
        uninstall = installDemoApi(d.study); // before the study guide mounts, so its API calls are answered locally
        setView((v) => v ?? { ...demoStart(window.location.search), key: 0 });
        setData(d);
        whenIdle(() => void loadPractice().catch(() => undefined)); // flashcards and questions are ready before they are opened
      })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; uninstall?.(); };
  }, [attempt]);

  // a link such as /demo/?tab=twin goes straight to that tool, not to the demo's introduction
  const direct = useRef(false);
  useEffect(() => { const tab = new URLSearchParams(window.location.search).get("tab"); direct.current = !!tab && tab !== "overview"; }, []);
  useEffect(() => {
    if (!data || !direct.current) return;
    direct.current = false;
    const id = setTimeout(() => (document.querySelector("#lecture [role=tabpanel]") ?? document.getElementById("lecture"))?.scrollIntoView({ block: "start" }), 120);
    return () => clearTimeout(id);
  }, [data]);

  // hero buttons open a section and bring the study guide into view
  useEffect(() => {
    const open = (e: Event) => {
      const d = (e as CustomEvent<{ tab: DemoTab; tutor: boolean }>).detail;
      setView((v) => ({ tab: d.tab, tutor: d.tutor, key: (v?.key ?? 0) + 1 }));
      const url = new URL(window.location.href);
      url.searchParams.set("tab", d.tab);
      url.searchParams.delete("section");
      window.history.replaceState(null, "", url);
      requestAnimationFrame(() => document.getElementById("lecture")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    };
    window.addEventListener(OPEN_EVENT, open);
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, []);

  // the flashcard "Anki CSV" link points at a server route; in the demo the file is built here instead
  const onClickCapture = useCallback((e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
    if (!a) return;
    const u = new URL(a.href, window.location.href);
    if (u.origin !== window.location.origin || !u.pathname.startsWith("/api/")) return;
    e.preventDefault();
    if (u.pathname.endsWith("/flashcards") && u.searchParams.get("format") === "anki") {
      void loadPractice().then((p) => {
        const href = URL.createObjectURL(new Blob([ankiCsv(p.flashcards)], { type: "text/csv;charset=utf-8" }));
        const link = Object.assign(document.createElement("a"), { href, download: "mednexus-gastritis-flashcards.csv" });
        document.body.append(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(href), 10_000);
      });
    }
  }, []);

  if (failed) {
    return <div role="alert" className="card flex flex-col items-start gap-3 p-6" data-testid="demo-error">
      <p className="flex items-center gap-2 font-bold"><AlertTriangle size={18} className="text-saffron" />{ar ? "تعذّر تحميل المحاضرة التجريبية" : "The demo lecture could not load"}</p>
      <p className="text-sm text-muted">{ar ? "يبدو أن الاتصال انقطع. لم يُفقد شيء؛ أعد المحاولة." : "Your connection seems to have dropped. Nothing is lost: try again."}</p>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => setAttempt((n) => n + 1)} data-testid="demo-retry"><RefreshCw size={15} />{ar ? "أعد المحاولة" : "Try again"}</button>
    </div>;
  }
  if (!data || !view) return <DemoSkeleton label={ar ? "جارٍ تحميل المحاضرة…" : "Loading the lecture…"} />;

  const notice = <section className="card mb-4 flex items-start gap-2.5 p-3 text-sm" data-testid="arabic-panel">
    <Languages size={17} className="mt-0.5 shrink-0 text-teal" />
    <p className="text-muted" dir="auto">{ar
      ? "المحتوى الدراسي في هذا العرض باللغة الإنجليزية كما في المحاضرة الأصلية، وواجهة الموقع متاحة بالعربية من زر اللغة أعلى الصفحة. في التطبيق الكامل يمكن ترجمة كل شرح وبطاقة وسؤال إلى العربية."
      : "This demo shows the lecture's study content in English, as in the original slides. The interface switches to Arabic with the language button at the top of the page. In the full app, every explanation, flashcard and question can also be translated into Arabic."}</p>
  </section>;

  return <div onClickCapture={onClickCapture} className="[&_.sticky.top-14]:top-[65px]" data-testid="demo-lecture">
    <LectureView key={view.key} meta={data.meta} study={data.study} activities={data.activities} slides={SLIDES} pageText={data.pageText} coverage={data.coverage} audit={data.audit} report={data.report} premium={PREMIUM} userLecture={false} initialTab={view.tab} initialTutor={view.tutor} translationUnavailable={notice} />
  </div>;
}

function DemoSkeleton({ label }: { label: string }) {
  return <div className="min-h-[70vh] space-y-4" role="status" aria-live="polite" data-testid="demo-loading">
    <span className="sr-only">{label}</span>
    <div className="flex gap-2">{[80, 150, 70, 200].map((w) => <span key={w} className="h-7 animate-pulse rounded-full bg-sunken" style={{ width: w }} />)}</div>
    <div className="h-10 w-3/4 max-w-xl animate-pulse rounded-xl bg-sunken" />
    <div className="h-12 animate-pulse rounded-2xl bg-sunken" />
    <div className="flex gap-2 overflow-hidden">{Array.from({ length: 7 }, (_, i) => <span key={i} className="h-9 w-28 shrink-0 animate-pulse rounded-lg bg-sunken" />)}</div>
    <div className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-40 animate-pulse rounded-2xl bg-sunken" />)}</div>
  </div>;
}
