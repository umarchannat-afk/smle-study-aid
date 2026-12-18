"use client";
/**
 * Code-split study tabs. Each tab is its own chunk, so opening a study guide downloads and parses
 * only the shell plus the visible tab (Overview). The other tabs are prefetched once the browser is
 * idle, so switching stays instant. A failed chunk (offline, or an old tab after a redeploy) shows a
 * retry card instead of a blank section.
 */
import dynamic from "next/dynamic";
import { Component, type ErrorInfo, type ReactNode } from "react";

export const TAB_LOADERS = {
  slides: () => import("./tabs/Slides"),
  summaries: () => import("./tabs/Summaries"),
  concepts: () => import("./tabs/Concepts"),
  atlas: () => import("./tabs/Atlas"),
  games: () => import("./tabs/GameLab"),
  keywords: () => import("./tabs/KeywordCenter"),
  flashcards: () => import("./tabs/Premium"),
  mcq: () => import("./tabs/Premium"),
  clinical: () => import("./tabs/Premium"),
  cases: () => import("./tabs/PatientCases"),
  sim: () => import("./tabs/ErSimulator"),
  osce: () => import("./tabs/HistoryTaking"),
  saudi: () => import("./tabs/SaudiLens"),
  radar: () => import("./tabs/ExamRadar"),
  bluff: () => import("./tabs/BluffTest"),
  twin: () => import("./tabs/ExamTwin"),
  weakness: () => import("./tabs/Weakness"),
  final: () => import("./tabs/FinalRevision"),
  coverage: () => import("./tabs/Coverage"),
  tutor: () => import("../tutor/TutorPanel"),
} as const;

/** Reserves space while a tab chunk loads, so the layout does not jump (CLS). */
export function TabLoading() {
  return <div className="space-y-3" aria-busy="true" aria-live="polite" data-testid="tab-loading">
    <div className="h-6 w-1/3 animate-pulse rounded-lg bg-sunken" />
    <div className="h-28 animate-pulse rounded-2xl bg-sunken" />
    <div className="h-28 animate-pulse rounded-2xl bg-sunken" />
  </div>;
}

export const Slides = dynamic(() => TAB_LOADERS.slides().then((m) => m.Slides), { loading: TabLoading });
export const Summaries = dynamic(() => TAB_LOADERS.summaries().then((m) => m.Summaries), { loading: TabLoading });
export const Concepts = dynamic(() => TAB_LOADERS.concepts().then((m) => m.Concepts), { loading: TabLoading });
export const Atlas = dynamic(() => TAB_LOADERS.atlas().then((m) => m.Atlas), { loading: TabLoading });
export const GameLab = dynamic(() => TAB_LOADERS.games().then((m) => m.GameLab), { loading: TabLoading });
export const KeywordCenter = dynamic(() => TAB_LOADERS.keywords().then((m) => m.KeywordCenter), { loading: TabLoading });
export const PremiumFlashcards = dynamic(() => TAB_LOADERS.flashcards().then((m) => m.PremiumFlashcards), { loading: TabLoading });
export const PremiumQuestions = dynamic(() => TAB_LOADERS.mcq().then((m) => m.PremiumQuestions), { loading: TabLoading });
export const PatientCases = dynamic(() => TAB_LOADERS.cases().then((m) => m.PatientCases), { loading: TabLoading });
export const ErSimulator = dynamic(() => TAB_LOADERS.sim().then((m) => m.ErSimulator), { loading: TabLoading });
export const HistoryTaking = dynamic(() => TAB_LOADERS.osce().then((m) => m.HistoryTaking), { loading: TabLoading });
export const SaudiLens = dynamic(() => TAB_LOADERS.saudi().then((m) => m.SaudiLens), { loading: TabLoading });
export const ExamRadar = dynamic(() => TAB_LOADERS.radar().then((m) => m.ExamRadar), { loading: TabLoading });
export const BluffTest = dynamic(() => TAB_LOADERS.bluff().then((m) => m.BluffTest), { loading: TabLoading });
export const ExamTwin = dynamic(() => TAB_LOADERS.twin().then((m) => m.ExamTwin), { loading: TabLoading });
export const Weakness = dynamic(() => TAB_LOADERS.weakness().then((m) => m.Weakness), { loading: TabLoading });
export const FinalRevision = dynamic(() => TAB_LOADERS.final().then((m) => m.FinalRevision), { loading: TabLoading });
export const Coverage = dynamic(() => TAB_LOADERS.coverage().then((m) => m.Coverage), { loading: TabLoading });
export const TutorPanel = dynamic(() => TAB_LOADERS.tutor().then((m) => m.TutorPanel), { loading: TabLoading });

/** Warm one tab's chunk (hover/focus) or all of them (idle). Errors are ignored: the boundary handles them on render. */
export function prefetchTab(id: string) {
  const load = (TAB_LOADERS as Record<string, (() => Promise<unknown>) | undefined>)[id];
  if (load) void load().catch(() => {});
}
export function prefetchAllTabsWhenIdle() {
  if (typeof window === "undefined") return () => {};
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
  const run = () => { for (const id of Object.keys(TAB_LOADERS)) prefetchTab(id); };
  if (w.requestIdleCallback) { const h = w.requestIdleCallback(run, { timeout: 4000 }); return () => w.cancelIdleCallback?.(h); }
  const h = window.setTimeout(run, 2500); // Safari has no requestIdleCallback
  return () => window.clearTimeout(h);
}

/** Keeps one broken section from blanking the whole study guide. Remount it with a new `key` to reset. */
export class SectionBoundary extends Component<{ children: ReactNode; title: string; retry: string }, { error: Error | null; attempt: number }> {
  state: { error: Error | null; attempt: number } = { error: null, attempt: 0 };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(_error: Error, _info: ErrorInfo) { /* shown to the learner below; nothing is lost server-side */ }
  render() {
    const { error, attempt } = this.state;
    if (!error) return <div key={attempt}>{this.props.children}</div>;
    const chunk = /chunk|loading .*failed|dynamically imported module|importing a module script/i.test(`${error.name} ${error.message}`);
    return <section role="alert" className="card space-y-3 p-5" data-testid="section-error">
      <h2 className="text-lg font-bold">{this.props.title}</h2>
      <p className="text-sm text-muted">{chunk ? "This section could not be downloaded (connection dropped, or the site was just updated)." : "Something went wrong while showing this section. Your study data is safe."}</p>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => (chunk ? location.reload() /* a failed lazy chunk stays rejected until reload */ : this.setState({ error: null, attempt: attempt + 1 }))}>{this.props.retry}</button>
    </section>;
  }
}
