"use client";
/**
 * One reusable, data-driven feature tour. "browse" = landing page (list + live preview, auto-plays every state);
 * "steps" = first-run onboarding (one feature per step). Everything uses prepared sample content: no AI calls.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Highlighter, Share2, Brain, Puzzle, GraduationCap, Lightbulb, Upload, Sparkles, Presentation, ScrollText, Network, Gamepad2, Layers, ListChecks, Stethoscope, MessagesSquare, Languages, Volume2, TrendingUp, Tablet, ShieldCheck, Check, Loader2, Circle, PauseCircle, ChevronDown, ArrowRight, ArrowLeft, Moon, Sun, QrCode, FileText, CheckCircle2, XCircle, Timer, Cpu, Cloud, Lock, PlayCircle } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { DiagramView } from "@/components/visuals/Diagram";
import { NarrationPlayer } from "@/components/speech/NarrationPlayer";
import { narrator } from "@/lib/speech/narrator";
import { renderLoop, LIGHT, DARK } from "@/lib/loops";
import { GAME_TYPES, DEMO, FEATURES, UI, pathwayDiagram, tutorDiagram, type Bi, type Feature, type FeatureId, type Tone } from "./content";

export const ICONS: Record<FeatureId, LucideIcon> = { phrases: Highlighter, concepts: Share2, recall: Brain, match: Puzzle, smle: GraduationCap, upload: Upload, generate: Sparkles, slides: Presentation, revision: ScrollText, atlas: Network, games: Gamepad2, flashcards: Layers, qbank: ListChecks, clinical: Stethoscope, tutor: MessagesSquare, arabic: Languages, voice: Volume2, progress: TrendingUp, ipad: Tablet, ai: ShieldCheck };
export const TONE: Record<Tone, string> = { teal: "bg-teal-soft text-teal", coral: "bg-coral-soft text-coral", saffron: "bg-saffron-soft text-saffron", plum: "bg-plum-soft text-plum" };
const STATE_MS = 3400;
const SAMPLE_SECTION: Partial<Record<FeatureId, string>> = {
  slides: "Case & slides", concepts: "Case & slides", revision: "Revision sheets", atlas: "Animated atlas",
  games: "25 games", flashcards: "Flashcards", qbank: "Question bank", clinical: "Clinical mock exam",
  tutor: "Tutor preview", arabic: "Case & slides", progress: "Coverage & progress",
};
function openFeature(f: Feature) {
  if (f.id === "upload") return "/try/";
  if (f.id === "ai") return "/privacy/";
  const section = SAMPLE_SECTION[f.id];
  return `/demo/?section=${encodeURIComponent(section ?? "Case & slides")}#sample-tools`;
}

export function useBi() {
  const { locale } = useLocale();
  const ar = locale === "ar";
  return { ar, L: (x: Bi) => (ar ? x.ar : x.en) };
}

export function useMedia(q: string) {
  const [m, setM] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [q]);
  return m;
}

/** Looping animation from the atlas renderer; follows the nearest light/dark theme. */
function MiniLoop({ stages }: { stages: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const [frame, setFrame] = useState<{ t: number; dark: boolean } | null>(null);
  // only animate while on screen, at ~24 fps: every frame rebuilds the SVG markup, which at 60 fps
  // (and off-screen) kept iPad/iPhone Safari busy enough to stutter and freeze the page
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    let raf = 0;
    let last = -Infinity;
    const tick = (now: number) => {
      if (now - last >= 42) {
        last = now;
        const dark = ref.current?.closest("[data-theme]")?.getAttribute("data-theme") === "dark";
        setFrame({ t: reduced ? 0.35 : (now / 7000) % 1, dark });
      }
      if (!reduced && visible) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, visible]);
  return <div ref={ref} role="img" aria-label={stages.join(" → ")} className="min-h-[180px] overflow-hidden rounded-2xl border border-line [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={frame ? { __html: renderLoop("conveyor", stages, frame.t, frame.dark ? DARK : LIGHT) } : undefined} />;
}

function Bar({ v, of, tone = "bg-teal" }: { v: number; of: number; tone?: string }) {
  return <div className="h-2 overflow-hidden rounded-full bg-sunken"><div className={`h-full rounded-full ${tone} transition-[width] duration-700`} style={{ width: `${Math.round((v / of) * 100)}%` }} /></div>;
}

function VoiceDemo({ s, signedIn }: { s: number; signedIn?: boolean }) {
  const { L } = useBi();
  useEffect(() => () => { try { narrator().stop(); } catch { /* not started */ } }, []);
  const text = s === 1 ? DEMO.explain.ar : DEMO.explain.en;
  return <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
    <p dir={s === 1 ? "rtl" : "ltr"} lang={s === 1 ? "ar" : "en"} className="text-start text-[15px] leading-relaxed">{text}</p>
    {s === 0 || signedIn ? <NarrationPlayer texts={[text]} lang={s === 1 ? "ar" : "en"} label="Listen" testid="tour-voice" />
      : <p className="flex items-center gap-2 text-sm text-muted"><Volume2 size={16} className="shrink-0" />{L(DEMO.arabicVoice)}</p>}
  </div>;
}

type PreviewProps = { f: Feature; s: number; go: (n: number) => void; pick: number | null; setPick: (n: number | null) => void; signedIn?: boolean };

/** A live mock of one feature in one state. Interactive where it helps (answer, flip, reveal, listen). */
export function Preview({ f, s, go, pick, setPick, signedIn }: PreviewProps) {
  const { ar, L } = useBi();
  const card = "rounded-2xl border border-line bg-surface p-4";
  switch (f.id) {
    case "upload":
      return s === 0 ? (
        <div className="grid place-items-center gap-2 rounded-2xl border-2 border-dashed border-line bg-surface px-4 py-10 text-center">
          <Upload className="mn-float text-teal" size={34} />
          <p className="font-bold">{L(DEMO.drop)}</p>
          <p className="text-sm text-muted">{L(DEMO.dropHint)}</p>
          <button type="button" className="btn btn-teal btn-sm mt-2" onClick={() => go(1)}>PDF · PPTX</button>
        </div>
      ) : (
        <div className={`${card} space-y-3`}>
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-coral-soft text-coral"><FileText size={20} /></span>
            <div className="min-w-0 flex-1"><p className="truncate font-bold" dir="ltr">{DEMO.file}</p><p className="text-sm text-muted">{L(DEMO.fileMeta)}</p></div>
            {s === 2 ? <CheckCircle2 className="shrink-0 text-ok" /> : <Loader2 className="shrink-0 animate-spin text-teal" />}
          </div>
          {s === 1 ? <div className="h-2 overflow-hidden rounded-full bg-sunken"><div className="mn-load h-full w-1/3 rounded-full bg-teal" /></div>
            : <p className="flex items-center gap-2 text-sm font-semibold text-ok"><Check size={16} />{L(DEMO.readDone)}</p>}
        </div>
      );
    case "generate": {
      const status = [[2, 1, 0, 0, 0, 0], [2, 2, 2, 1, 0, 0], [2, 2, 2, 2, 2, 2], [2, 2, 2, 3, 0, 0]][s] ?? [];
      const done = status.filter((x) => x === 2).length;
      const icon = [<Circle key="q" size={15} className="shrink-0 text-muted" />, <Loader2 key="a" size={15} className="shrink-0 animate-spin text-teal" />, <CheckCircle2 key="d" size={15} className="shrink-0 text-ok" />, <PauseCircle key="p" size={15} className="shrink-0 text-saffron" />];
      return <div className={`${card} space-y-3`}>
        <div className="flex items-center justify-between text-sm font-semibold"><span>{L(f.states[s])}</span><span dir="ltr">{Math.round((done / 6) * 100)}%</span></div>
        <Bar v={done} of={6} tone={s === 3 ? "bg-saffron" : "bg-teal"} />
        <ul className="grid gap-1.5 sm:grid-cols-2">{DEMO.steps.map((st, k) => <li key={k} className="flex items-center gap-2 rounded-lg bg-sunken px-2.5 py-1.5 text-sm">{icon[status[k]]}<span className={status[k] === 0 ? "text-muted" : ""}>{L(st)}</span></li>)}</ul>
        {s === 1 && <p className="text-xs text-muted">{ar ? "يمكنك الدراسة من الأقسام الجاهزة الآن." : "You can already study the finished sections."}</p>}
        {s === 3 && <p className="rounded-xl bg-saffron-soft px-3 py-2 text-sm">{L(DEMO.paused)}</p>}
      </div>;
    }
    case "slides":
      return <div className="grid gap-3 sm:grid-cols-2">
        <div className={card}><p className="card-tab">{L(UI.slide)} 2</p><p className="mt-2 font-bold">{L(DEMO.slideTitle)}</p><p className="mt-1 text-sm text-muted">{L(DEMO.slideText)}</p></div>
        <div className="rounded-2xl bg-teal-soft p-4">
          {s === 0 ? <><p className="text-xs font-bold uppercase tracking-wide text-teal">{ar ? "الشرح المبسّط" : "Plain explanation"}</p><p className="mt-1 text-[15px] leading-relaxed">{L(DEMO.explain)}</p></>
            : <dl className="space-y-2">{DEMO.terms.map((t, k) => <div key={k}><dt className="font-bold text-teal">{L(t)}</dt><dd className="text-sm">{L(DEMO.termDefs[k])}</dd></div>)}</dl>}
        </div>
      </div>;
    case "phrases":
      return s === 0 ? <ul className={`${card} space-y-2`}>{DEMO.phrases.map((x, k) => <li key={k} className="flex items-center gap-2"><span className={`font-bold ${x.k === "red" ? "text-coral" : ""} ${x.k === "underline" ? "underline decoration-2 underline-offset-4" : ""}`}>{L(x.t)}</span><span className="chip text-[12.5px]">{x.k}</span></li>)}</ul>
        : <div className={card}><p className="font-bold">{L(DEMO.phrases[0].t)}</p><p className="mt-2 rounded-xl bg-teal-soft/60 p-3 text-sm">{L(DEMO.phraseExplain)}</p></div>;
    case "concepts":
      return s === 0 ? <ul className={`${card} space-y-2`}>{DEMO.links.map(([a, r, c], k) => <li key={k} className="flex flex-wrap items-center gap-2 text-sm"><span className="rounded-lg bg-teal-soft px-2 py-1 font-semibold">{L(a)}</span><span className="text-muted">— {L(r)} →</span><span className="rounded-lg bg-plum-soft px-2 py-1 font-semibold">{L(c)}</span></li>)}</ul>
        : <div className="rounded-2xl bg-teal-soft/60 p-4"><p className="text-xs font-bold uppercase text-teal">{ar ? "تشبيه" : "Analogy"}</p><p className="mt-1 text-[15px] leading-relaxed">{L(DEMO.concept)}</p></div>;
    case "recall":
      return <div className={card}>
        <div className="flex justify-between text-xs text-muted"><span>{ar ? "تذكرت ١ · يحتاج مراجعة ٠" : "Remembered 1 · Needs revision 0"}</span><span dir="ltr">2/15</span></div>
        <p className="mt-3 text-lg font-bold">{L(DEMO.recall.q)}</p>
        {s >= 1 && <p className="mn-rise mt-2 flex items-center gap-2 text-sm text-saffron"><Lightbulb size={15} />{L(DEMO.recall.hint)}</p>}
        {s === 2 ? <p className="mn-rise mt-3 rounded-xl bg-ok/10 px-3 py-2 font-semibold">{L(DEMO.recall.a)}</p>
          : <div className="mt-3 grid grid-cols-2 gap-2"><button type="button" className="btn btn-ghost btn-sm" onClick={() => go(1)}><Lightbulb size={14} />{ar ? "تلميح ١" : "Hint 1"}</button><button type="button" className="btn btn-primary btn-sm" onClick={() => go(2)}>{ar ? "اكشف الإجابة" : "Reveal answer"}</button></div>}
      </div>;
    case "match":
      return <div className={`${card} grid grid-cols-2 gap-2`}>{DEMO.pairs.map(([a, m], k) => <div key={k} className="contents"><span className={`rounded-xl border-2 px-3 py-2 text-sm font-semibold ${s ? "border-ok bg-ok/10" : "border-line"}`}>{L(a)}</span><span className={`rounded-xl border-2 px-3 py-2 text-sm ${s ? "border-ok bg-ok/10" : "border-line"}`} style={{ order: s ? 0 : (k + 1) % 3 }}>{L(DEMO.pairs[s ? k : (k + 1) % 3][1])}</span></div>)}</div>;
    case "smle":
      return <div className={card}>{s === 0 ? <ul className="space-y-3">{DEMO.blueprint.map((x, k) => <li key={k}><div className="mb-1 flex justify-between text-sm"><span>{L(x.l)}</span><span dir="ltr">{x.v}%</span></div><Bar v={x.v} of={100} tone={["bg-teal", "bg-saffron", "bg-plum"][k]} /></li>)}</ul>
        : <div><p className="chip chip-coral w-fit"><Timer size={13} />{L(DEMO.mock)}</p><p className="mt-3 font-bold">{L(DEMO.mcq.stem)}</p><ol className="mt-2 space-y-1.5 text-sm">{DEMO.mcq.options.map((o, k) => <li key={k} className="rounded-lg bg-sunken px-3 py-1.5">{"ABCD"[k]}. {L(o)}</li>)}</ol></div>}</div>;
    case "revision":
      return s === 0 ? <ul className={`${card} space-y-2`}>{DEMO.summary.map((x, k) => <li key={k} className="flex gap-2"><span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-plum-soft text-xs font-bold text-plum">{k + 1}</span><span>{L(x)}</span></li>)}</ul>
        : s === 1 ? <div className="rounded-2xl bg-plum-soft p-5"><p className="text-xs font-bold uppercase tracking-wide text-plum">{L(f.states[1])}</p><p className="mt-2 text-lg font-bold leading-snug">{L(DEMO.mnemonic)}</p></div>
        : <div className="overflow-x-auto rounded-2xl border border-line bg-surface"><table className="w-full text-sm"><thead className="bg-sunken"><tr>{DEMO.table.head.map((h, k) => <th key={k} className="px-3 py-2 text-start">{L(h)}</th>)}</tr></thead><tbody>{DEMO.table.rows.map((r, k) => <tr key={k} className="border-t border-line">{r.map((c, j) => <td key={j} className={`px-3 py-2 ${j === 0 ? "font-semibold" : ""}`}>{L(c)}</td>)}</tr>)}</tbody></table></div>;
    case "atlas":
      return s === 0 ? <div className="rounded-2xl border border-line bg-surface p-2"><DiagramView d={pathwayDiagram(ar)} showDetails={false} /></div> : <MiniLoop stages={ar ? DEMO.loop.ar : DEMO.loop.en} />;
    case "games": {
      const g = DEMO.game;
      const chosen = pick ?? (s === 1 ? g.answer : null);
      return <div className={card}>
        <p className="font-bold">{L(g.clue)}</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">{g.options.map((o, k) => {
          const st = chosen === null ? "border-line hover:border-saffron" : k === g.answer ? "border-ok bg-ok/10" : k === chosen ? "border-bad bg-bad/10" : "border-line opacity-60";
          return <button type="button" key={k} disabled={chosen !== null} onClick={() => { setPick(k); go(1); }} className={`min-h-[44px] rounded-xl border-2 px-3 py-2 font-semibold transition ${st}`}>{L(o)}</button>;
        })}</div>
        <div className="mt-3 flex flex-wrap gap-1">{GAME_TYPES.map((n, k) => <span key={n} className="mn-rise rounded-full bg-saffron-soft/70 px-2 py-0.5 text-[12px]" style={{ animationDelay: `${k * 40}ms` }}>{n}</span>)}</div>
        {chosen !== null && <p className="mn-rise mt-3 flex gap-2 text-sm">{chosen === g.answer ? <CheckCircle2 size={18} className="shrink-0 text-ok" /> : <XCircle size={18} className="shrink-0 text-bad" />}<span>{L(g.feedback)}</span></p>}
      </div>;
    }
    case "flashcards":
      return <div className="space-y-3">
        <button type="button" className="block w-full [perspective:1000px]" onClick={() => go(s === 0 ? 1 : 0)} aria-label={L(UI.flip)}>
          <div className="mn-flip relative h-40" data-flipped={s > 0 ? "" : undefined}>
            <div className="mn-face absolute inset-0 grid place-items-center rounded-2xl border border-line bg-surface p-4 text-lg font-bold">{L(DEMO.card.front)}<span className="absolute bottom-2 text-xs font-normal text-muted">{L(UI.flip)}</span></div>
            <div className="mn-face mn-back absolute inset-0 grid place-items-center rounded-2xl bg-ink p-4 text-lg font-bold text-paper">{L(DEMO.card.back)}</div>
          </div>
        </button>
        {s > 0 && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{DEMO.grades.map((g, k) => <button type="button" key={k} onClick={() => { setPick(k); go(2); }} className={`btn btn-sm ${(pick ?? (s === 2 ? 2 : -1)) === k ? "btn-teal" : "btn-ghost"}`}>{L(g)}</button>)}</div>}
        {s === 2 && <p className="text-sm text-muted">{ar ? "ستعود هذه البطاقة في الموعد المختار بخوارزمية FSRS." : "FSRS brings this card back at the interval you chose."}</p>}
      </div>;
    case "qbank": {
      const q = DEMO.mcq;
      const chosen = pick ?? (s === 1 ? 1 : null); // the auto demo shows a wrong pick so "why not" and "when correct" appear
      return <div className={card}>
        <p className="font-bold">{L(q.stem)}</p>
        {chosen === null && <p className="mt-1 text-xs text-muted">{L(UI.tap)}</p>}
        <ol className="mt-3 space-y-2">{q.options.map((o, k) => {
          const st = chosen === null ? "border-line hover:border-coral" : k === q.answer ? "border-ok bg-ok/10" : k === chosen ? "border-bad bg-bad/10" : "border-line";
          return <li key={k}>
            <button type="button" disabled={chosen !== null} onClick={() => { setPick(k); go(1); }} className={`flex min-h-[44px] w-full items-center gap-2 rounded-xl border-2 px-3 py-2 text-start font-semibold transition ${st}`}>
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-sunken text-xs" dir="ltr">{"ABCD"[k]}</span>{L(o)}
              {chosen !== null && k === q.answer && <CheckCircle2 size={18} className="ms-auto shrink-0 text-ok" />}
            </button>
            {chosen !== null && k !== q.answer && <div className="mt-1 space-y-0.5 ps-9 text-sm">
              <p><strong>{L(UI.whyNot)}</strong> {L(q.whyWrong[k])}</p>
              <p className="text-muted"><strong className="text-ink">{L(UI.whenRight)}</strong> {L(q.whenCorrect[k])}</p>
            </div>}
          </li>;
        })}</ol>
        {chosen !== null && <p className="mt-3 rounded-xl bg-teal-soft px-3 py-2 text-sm">{L(q.explanation)}</p>}
      </div>;
    }
    case "clinical":
      return <div className={card}>
        <p className="chip chip-coral w-fit"><Timer size={13} />{L(UI.timer)}</p>
        <ol className="mt-3 space-y-2">{DEMO.clues.slice(0, s === 0 ? 1 : 3).map((c, k) => <li key={k} className="mn-rise flex gap-2 rounded-xl bg-sunken px-3 py-2 text-sm"><span className="font-bold text-plum" dir="ltr">{k + 1}</span>{L(c)}</li>)}</ol>
        {s === 2 ? <p className="mn-rise mt-3 rounded-xl bg-plum-soft px-3 py-2 font-semibold">{L(DEMO.diagnosis)}</p>
          : <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={() => go(s + 1)}>{L(s === 0 ? UI.nextClue : UI.reveal)}</button>}
      </div>;
    case "tutor":
      return <div className="space-y-2">
        <div className="ms-auto w-fit max-w-[85%] rounded-2xl rounded-ee-sm bg-ink px-3 py-2 text-sm text-paper">{L(DEMO.ask)}</div>
        {s === 0 ? <div className="flex w-fit gap-1 rounded-2xl bg-sunken px-3 py-3" aria-hidden>{[0, 1, 2].map((k) => <span key={k} className="size-2 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${k * 120}ms` }} />)}</div>
          : s === 1 ? <div className="max-w-[96%] space-y-2 rounded-2xl rounded-es-sm border border-line bg-surface p-3 text-sm">
            <p>{L(DEMO.answer)} <span className="chip chip-teal">{L(UI.slide)} 4</span></p>
            <p className="font-semibold text-teal">{L(DEMO.drew)}</p>
            <DiagramView d={tutorDiagram(ar)} showDetails={false} />
          </div>
          : <div className="max-w-[96%] rounded-2xl rounded-es-sm border border-dashed border-line bg-surface p-3 text-sm"><p className="flex items-center gap-2 font-semibold"><Cpu size={16} className="text-teal" />{L(f.states[2])}</p><p className="mt-1 text-muted">{L(DEMO.offline)}</p><span className="chip chip-teal mt-2">{L(UI.slide)} 4</span></div>}
      </div>;
    case "arabic":
      return <div className="space-y-3">
        {s !== 1 && <p dir="ltr" lang="en" className={`${card} text-start text-[15px]`}>{DEMO.bilingual.en}</p>}
        {s !== 0 && <p dir="rtl" lang="ar" className="rounded-2xl bg-saffron-soft p-4 text-start text-base leading-loose">{DEMO.bilingual.ar}</p>}
        <p className="text-sm text-muted">{L(DEMO.translateNote)}</p>
      </div>;
    case "voice":
      return <VoiceDemo s={s} signedIn={signedIn} />;
    case "progress":
      return <div className={card}>
        {s === 0 ? <ul className="space-y-3">{DEMO.coverage.map((c, k) => <li key={k}><div className="mb-1 flex justify-between gap-2 text-sm"><span>{L(c.l)}</span><span dir="ltr" className="font-semibold">{c.v}/{c.of}</span></div><Bar v={c.v} of={c.of} tone={["bg-teal", "bg-coral", "bg-plum"][k]} /></li>)}</ul>
          : s === 1 ? <ul className="space-y-2">{DEMO.weak.map((w, k) => <li key={k} className="flex items-center gap-3 rounded-xl bg-sunken px-3 py-2"><span dir="ltr" className={`grid size-11 shrink-0 place-items-center rounded-full text-xs font-bold ${w.v < 50 ? "bg-coral-soft text-coral" : "bg-saffron-soft text-saffron"}`}>{w.v}%</span><span className="text-sm font-semibold">{L(w.l)}</span></li>)}</ul>
          : <ul className="grid gap-2 sm:grid-cols-3">{DEMO.due.map((d, k) => <li key={k} className="rounded-xl bg-teal-soft px-3 py-3 text-sm font-semibold text-teal">{L(d)}</li>)}</ul>}
      </div>;
    case "ipad":
      return s === 0 ? <div className={`${card} grid items-center gap-4 sm:grid-cols-[auto_1fr]`}>
        <div className="grid size-28 place-items-center rounded-2xl bg-ink text-paper"><QrCode size={72} strokeWidth={1.25} /></div>
        <ol className="space-y-2">{DEMO.ipadSteps.map((x, k) => <li key={k} className="flex gap-2 text-sm"><span dir="ltr" className="grid size-6 shrink-0 place-items-center rounded-full bg-teal-soft text-xs font-bold text-teal">{k + 1}</span>{L(x)}</li>)}</ol>
      </div>
        : <div className="mx-auto max-w-sm rounded-[1.6rem] border-[6px] border-ink/80 bg-paper p-3 shadow-lg">
          <div className="mb-2 flex items-center gap-2"><span className="size-2 rounded-full bg-ok" /><span className="text-xs font-semibold">Med Nexus · iPad</span></div>
          <div className="grid grid-cols-3 gap-1.5">{FEATURES.slice(2, 8).map((g) => { const I = ICONS[g.id]; return <div key={g.id} className={`grid aspect-square place-items-center rounded-xl ${TONE[g.tone]}`}><I size={20} /></div>; })}</div>
          <p className="mt-2 text-xs text-muted">{L(DEMO.ipadOn)}</p>
        </div>;
    case "ai":
      return <div className={card}>
        {s === 0 ? <><ul className="flex flex-wrap gap-2">{DEMO.providers.map((p, k) => <li key={k} className={`chip ${k === 3 ? "chip-teal" : ""}`}>{k === 3 ? <Cpu size={13} /> : <Cloud size={13} />}{L(p)}</li>)}</ul><p className="mt-3 flex items-center gap-2 text-sm font-semibold text-ok"><Lock size={15} />{L(DEMO.noPaid)}</p></>
          : s === 1 ? <label className="flex items-start gap-3 text-sm"><input type="checkbox" defaultChecked className="mt-1 size-4" /><span>{L(DEMO.consent)}</span></label>
          : <p className="flex items-start gap-2 text-sm"><Cpu size={18} className="shrink-0 text-teal" />{L(DEMO.local)}</p>}
      </div>;
  }
}

/** Preview frame with state tabs, dark-mode toggle and auto-play through every state. */
function Pane({ f, mode, auto, signedIn, dark, setDark, autoNext }: { f: Feature; mode: "browse" | "steps"; auto: boolean; signedIn?: boolean; dark: boolean; setDark: (d: boolean) => void; autoNext?: () => void }) {
  const { L } = useBi();
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const [s, setS] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);
  const playing = auto && !touched && !reduced;
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => (s + 1 < f.states.length ? setS(s + 1) : autoNext ? autoNext() : setS(0)), STATE_MS);
    return () => clearTimeout(id);
  }, [playing, s, f.states.length, autoNext]);
  const go = (n: number) => { setTouched(true); setS(n); };
  return <div className="overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_24px_60px_-34px_rgba(20,34,49,.5)]">
    <div className="flex flex-wrap items-center gap-1 border-b border-line px-2.5 py-2" role="group" aria-label={L(UI.states)}>
      {f.states.map((st, k) => <button type="button" key={k} onClick={() => { setPick(null); go(k); }} aria-pressed={k === s} className={`min-h-[32px] rounded-full px-3 text-xs font-semibold transition ${k === s ? "bg-ink text-paper" : "text-muted hover:bg-sunken"}`}>{L(st)}</button>)}
      <button type="button" onClick={() => setDark(!dark)} aria-pressed={dark} className="ms-auto inline-flex min-h-[32px] items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-muted hover:bg-sunken">{dark ? <Sun size={13} /> : <Moon size={13} />}{L(UI.dark)}</button>
    </div>
    <div data-theme={dark ? "dark" : undefined} className="relative min-h-[300px] bg-paper p-3 text-ink sm:p-5" onClickCapture={() => setTouched(true)}>
      <div key={s} className="mn-rise"><Preview f={f} s={s} go={go} pick={pick} setPick={setPick} signedIn={signedIn} /></div>
      {playing && <div className="absolute inset-x-0 bottom-0 h-0.5 bg-line" aria-hidden><div key={s} className="mn-bar h-full bg-teal" style={{ animationDuration: `${STATE_MS}ms` }} /></div>}
    </div>
    {mode === "browse" && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
      <p className="min-w-0 flex-1 text-sm text-muted">{L(f.blurb)}</p>
      <Link href={openFeature(f)} className="btn btn-ghost btn-sm">{L(UI.open)}<ArrowRight size={15} className="rtl:rotate-180" /></Link>
    </div>}
  </div>;
}

function Steps({ signedIn, onDone }: { signedIn?: boolean; onDone?: () => void }) {
  const { L } = useBi();
  const [i, setI] = useState(-1); // -1 = welcome, FEATURES.length = finished
  const [dark, setDark] = useState(false);
  const total = FEATURES.length;
  const f = FEATURES[i];
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const rtl = document.documentElement.dir === "rtl";
      if (e.key === (rtl ? "ArrowLeft" : "ArrowRight")) setI((x) => Math.min(total, x + 1));
      if (e.key === (rtl ? "ArrowRight" : "ArrowLeft")) setI((x) => Math.max(-1, x - 1));
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [total]);
  const Icon = f ? ICONS[f.id] : Sparkles;
  return <div className="flex flex-1 flex-col gap-4" data-testid="feature-tour-steps">
    <div className="flex items-center gap-3">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full bg-teal transition-[width] duration-500" style={{ width: `${((i + 1) / (total + 1)) * 100}%` }} /></div>
      {i < total && <button type="button" className="text-sm font-semibold text-muted hover:text-ink" onClick={onDone}>{L(UI.skip)}</button>}
    </div>
    {i === -1 ? <div className="py-4 text-center">
      <div className="mx-auto grid w-fit grid-cols-5 gap-2">{FEATURES.map((g, k) => { const I = ICONS[g.id]; return <span key={g.id} className={`mn-rise grid size-11 place-items-center rounded-2xl ${TONE[g.tone]}`} style={{ animationDelay: `${k * 45}ms` }}><I size={20} /></span>; })}</div>
      <h2 className="mt-6 font-display text-3xl font-extrabold">{L(UI.welcome)}</h2>
      <p className="mx-auto mt-2 max-w-md text-muted">{L(UI.welcomeSub)}</p>
    </div>
      : i === total ? <div className="py-6 text-center">
        <CheckCircle2 size={56} className="mn-rise mx-auto text-ok" />
        <h2 className="mt-4 font-display text-3xl font-extrabold">{L(UI.done)}</h2>
        <p className="mx-auto mt-2 max-w-md text-muted">{L(UI.doneSub)}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2"><Link href="/try/" onClick={onDone} className="btn btn-primary"><Upload size={17} />{L(UI.upload)}</Link><Link href="/demo/" onClick={onDone} className="btn btn-ghost"><PlayCircle size={17} />{L(UI.demo)}</Link></div>
      </div>
      : <>
        <div className="flex items-center gap-3">
          <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ${TONE[f.tone]}`}><Icon size={22} /></span>
          <div className="min-w-0"><p className="text-xs font-semibold text-muted">{L(UI.step)} {i + 1} {L(UI.of)} {total}</p><h2 className="text-xl font-extrabold leading-tight">{L(f.title)}</h2></div>
        </div>
        <p className="text-muted">{L(f.blurb)}</p>
        <Pane key={f.id} f={f} mode="steps" auto signedIn={signedIn} dark={dark} setDark={setDark} />
        <Link href={openFeature(f)} onClick={onDone} className="w-fit text-sm font-semibold text-teal underline-offset-4 hover:underline">{L(UI.open)}</Link>
      </>}
    <div className="sticky bottom-0 z-10 -mx-4 mt-auto flex items-center justify-between gap-2 border-t border-line bg-paper px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:-mx-6 sm:px-6 sm:pb-0">
      <button type="button" className="btn btn-ghost" disabled={i === -1} onClick={() => setI(i - 1)}><ArrowLeft size={17} className="rtl:rotate-180" />{L(UI.back)}</button>
      {i < total ? <button type="button" className="btn btn-primary" onClick={() => setI(i + 1)} data-testid="tour-next">{L(UI.next)}<ArrowRight size={17} className="rtl:rotate-180" /></button>
        : <button type="button" className="btn btn-primary" onClick={onDone}>{L(UI.finish)}</button>}
    </div>
  </div>;
}

export function FeatureTour({ mode = "browse", signedIn, onDone }: { mode?: "browse" | "steps"; signedIn?: boolean; onDone?: () => void }) {
  const { L } = useBi();
  const wide = useMedia("(min-width: 1024px)");
  const [i, setI] = useState(0);
  const [open, setOpen] = useState(true);
  const [picked, setPicked] = useState(false);
  const [inView, setInView] = useState(false);
  const [dark, setDark] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, [mode]);
  const next = useCallback(() => setI((x) => (x + 1) % FEATURES.length), []);
  if (mode === "steps") return <Steps signedIn={signedIn} onDone={onDone} />;
  const f = FEATURES[i];
  return <div ref={ref} className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:gap-6" data-testid="feature-tour">
    <ol className="space-y-1.5">{FEATURES.map((g, k) => {
      const I = ICONS[g.id];
      const on = k === i && (wide || open);
      return <li key={g.id}>
        <button type="button" aria-expanded={on} onClick={() => { setPicked(true); if (k === i) setOpen(!open); else { setI(k); setOpen(true); } }}
          className={`flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-start transition ${on ? "border-line bg-surface shadow-sm" : "border-transparent hover:bg-surface/70"}`}>
          <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${TONE[g.tone]}`}><I size={19} /></span>
          <span className="min-w-0 flex-1"><span className="block font-bold leading-tight">{L(g.title)}</span>{!wide && <span className="mt-0.5 line-clamp-1 text-sm text-muted">{L(g.blurb)}</span>}</span>
          {wide ? on && <span className="size-2 shrink-0 rounded-full bg-teal" /> : <ChevronDown size={18} className={`shrink-0 text-muted transition ${on ? "rotate-180" : ""}`} />}
        </button>
        {!wide && on && <div className="mn-rise mt-2"><Pane key={g.id} f={g} mode="browse" auto={false} signedIn={signedIn} dark={dark} setDark={setDark} /></div>}
      </li>;
    })}</ol>
    {wide && <div className="self-start lg:sticky lg:top-24">
      <Pane key={f.id} f={f} mode="browse" auto={inView} signedIn={signedIn} dark={dark} setDark={setDark} autoNext={picked ? undefined : next} />
      <p className="mt-3 text-center text-xs font-semibold text-muted" dir="ltr">{i + 1} / {FEATURES.length}</p>
    </div>}
  </div>;
}
