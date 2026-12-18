"use client";
/**
 * #6 Before-and-after comparison — a comparison slider: the two states share the stage and the handle sets how
 * much of each is revealed (drag anywhere on the stage, use the keyboard on the focused slider, or tap the
 * quick-jump buttons). Then: assign 3–4 features to the side they belong to (the slider glides to reveal the
 * answer), and answer the final check question.
 *
 * TEST CONTRACT: after Start, click [data-testid="ba-quiz-start"]. Feature questions show
 * [data-testid="ba-side-left"] / [data-testid="ba-side-right"]; the final question shows
 * [data-testid="ba-q-<i>"]. The right button always has data-correct="true".
 * Correct action: click the data-correct="true" button. Incorrect action: click the other / any other.
 */
import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Columns2, GripVertical, SplitSquareHorizontal } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { Choices, shuffle, useActivityApi } from "../engine";
import { KitStyles, norm } from "../part1-kit";

type A = ActivityOf<"beforeAfter">;
type Side = "left" | "right";

/** deterministic 3–4 feature items, balanced across both sides; features present on both sides are skipped */
function featureItems(a: A): { text: string; side: Side }[] {
  const ls = new Set(a.left.features.map(norm));
  const rs = new Set(a.right.features.map(norm));
  const lu = a.left.features.filter((f) => !rs.has(norm(f)));
  const ru = a.right.features.filter((f) => !ls.has(norm(f)));
  let nl = Math.min(2, lu.length);
  let nr = Math.min(2, ru.length);
  while (nl + nr < 4 && (nl < lu.length || nr < ru.length)) {
    if (nl < lu.length) nl++;
    else nr++;
  }
  return [...lu.slice(0, nl).map((text) => ({ text, side: "left" as const })), ...ru.slice(0, nr).map((text) => ({ text, side: "right" as const }))];
}

export const total = (a: A) => 1 + featureItems(a).length;

const EASE = ".7s cubic-bezier(.45,.05,.3,1)";

function Panel({ a, side, hl, hidden }: { a: A; side: Side; hl: string | null; hidden: boolean }) {
  const p = side === "left" ? a.left : a.right;
  const tone = side === "left" ? "plum" : "teal";
  return (
    <div
      className="flex h-full min-h-[220px] flex-col gap-2 p-3 sm:p-5"
      style={{ background: `linear-gradient(160deg, var(--${tone}-soft), var(--surface) 85%)` }}
      aria-label={`${side === "left" ? "Before" : "After"}: ${p.title}`}
      aria-hidden={hidden || undefined}
      role="group"
    >
      <div className={`flex items-center gap-2 ${side === "right" ? "justify-end text-right" : ""}`}>
        <span className="rounded-md px-2 py-0.5 font-mono text-[12px] font-bold uppercase tracking-wider text-white" style={{ background: `var(--${tone})` }}>
          {side === "left" ? "Before" : "After"}
        </span>
      </div>
      <h4 className={`font-display text-base font-bold leading-snug [overflow-wrap:anywhere] sm:text-lg ${side === "right" ? "text-right" : ""}`} style={{ color: `var(--${tone})` }}>
        {p.title}
      </h4>
      <ul className={`space-y-1.5 ${side === "right" ? "text-right" : ""}`}>
        {p.features.map((f) => (
          <li
            key={f}
            className={`rounded-lg px-2 py-1 text-sm font-semibold transition-colors [overflow-wrap:anywhere] ${hl && norm(hl) === norm(f) ? "bg-saffron-soft ring-2 ring-saffron" : ""}`}
          >
            {side === "left" ? "◂\u00a0" : ""}
            {f}
            {side === "right" ? "\u00a0▸" : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function BeforeAfter({ a }: { a: A }) {
  const api = useActivityApi();
  const items = useMemo(() => shuffle(featureItems(a), api.round + 29), [a, api.round]);
  const [pos, setPos] = useState(50);
  const [glide, setGlide] = useState(false);
  const [seen, setSeen] = useState<{ left: boolean; right: boolean }>({ left: false, right: false });
  const [phase, setPhase] = useState<"compare" | "features" | "question" | "done">("compare");
  const [fi, setFi] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);
  const [hl, setHl] = useState<string | null>(null);

  const move = (v: number, smooth: boolean) => {
    const c = Math.max(0, Math.min(100, v));
    setGlide(smooth);
    setPos(c);
    setSeen((s) => ({ left: s.left || c >= 85, right: s.right || c <= 15 }));
  };

  const assign = (side: Side) => {
    const it = items[fi];
    if (!it || phase !== "features") return;
    const ok = it.side === side;
    const title = (s: Side) => (s === "left" ? a.left.title : a.right.title);
    if (ok) api.correct(`Yes — “${it.text}” belongs to ${title(it.side)}.`);
    else api.wrong(`No — “${it.text}” is a feature of ${title(it.side)}, not ${title(side)}. Compare the two panels again.`);
    // wipe the slider to reveal the side the feature really lives on
    move(it.side === "left" ? 100 : 0, true);
    setHl(it.text);
    const res = [...results, ok];
    setResults(res);
    api.step(res.length);
    if (fi + 1 >= items.length) setPhase("question");
    else setFi(fi + 1);
  };

  const sideLabel = pos >= 85 ? `Showing ${a.left.title}` : pos <= 15 ? `Showing ${a.right.title}` : "Split view";

  return (
    <div className="space-y-3" data-phase={phase}>
      <KitStyles />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
        <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-plum-soft px-2.5 py-1 text-plum [overflow-wrap:anywhere]">
          <ArrowLeft size={12} aria-hidden /> {a.left.title} {seen.left && "✓"}
        </span>
        <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-teal-soft px-2.5 py-1 text-teal [overflow-wrap:anywhere]">
          {seen.right && "✓"} {a.right.title} <ArrowRight size={12} aria-hidden />
        </span>
      </div>

      {/* comparison stage: two panes share the width at the handle; each pane keeps a readable minimum
          width and is clipped from its outer edge, so text never collides in split view */}
      <div className="relative select-none overflow-hidden rounded-2xl border border-line" data-testid="ba-stage">
        <div className="flex min-h-[220px]">
          <div className="shrink-0 overflow-hidden" style={{ width: `${pos}%`, transition: glide ? `width ${EASE}` : "none" }}>
            <div className="h-full min-w-[150px]">
              <Panel a={a} side="left" hl={hl} hidden={pos < 8} />
            </div>
          </div>
          <div className="flex min-w-0 flex-1 justify-end overflow-hidden">
            <div className="h-full w-full min-w-[150px] shrink-0">
              <Panel a={a} side="right" hl={hl} hidden={pos > 92} />
            </div>
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={pos}
          onChange={(e) => move(Number(e.target.value), false)}
          className="peer absolute inset-0 z-10 h-full w-full cursor-ew-resize opacity-0"
          aria-label={`Comparison slider: right reveals ${a.left.title}, left reveals ${a.right.title}`}
          aria-valuetext={`${sideLabel} (${pos}% ${a.left.title})`}
          data-testid="ba-slider"
        />
        <div
          className="pointer-events-none absolute inset-y-0 z-0 w-0.5 bg-ink/80 peer-focus-visible:bg-teal"
          style={{ left: `${pos}%`, transition: glide ? `left ${EASE}` : "none" }}
          aria-hidden
        >
          <span className="absolute left-1/2 top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-surface bg-ink text-paper shadow-lg">
            <GripVertical size={18} />
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Quick compare">
        <button type="button" className="btn btn-ghost" onClick={() => move(100, true)} data-testid="ba-show-left">
          <ArrowLeft size={15} aria-hidden /> {pos >= 85 ? "Showing" : "Show"} before
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => move(50, true)} data-testid="ba-show-split">
          <Columns2 size={15} aria-hidden /> Split
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => move(0, true)} data-testid="ba-show-right">
          {pos <= 15 ? "Showing" : "Show"} after <ArrowRight size={15} aria-hidden />
        </button>
      </div>

      {phase === "compare" && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-line p-3">
          <SplitSquareHorizontal size={18} className="text-plum" aria-hidden />
          <p className="min-w-0 flex-[1_1_12rem] text-sm">
            {seen.left && seen.right ? "You have viewed both states fully." : "Drag the handle all the way to each side to read both states."}
          </p>
          <button type="button" className={`btn ${seen.left && seen.right ? "btn-primary" : "btn-ghost"}`} onClick={() => setPhase(items.length ? "features" : "question")} data-testid="ba-quiz-start">
            Test the difference <ArrowRight size={16} aria-hidden />
          </button>
        </div>
      )}

      {phase === "features" && items[fi] && (
        <div key={fi} className="anim-rise space-y-2 rounded-2xl border border-line bg-sunken/50 p-3" data-testid="ba-feature">
          <div className="font-mono text-[12.5px] uppercase tracking-wider text-muted">
            Feature {fi + 1} of {items.length}
          </div>
          <p className="text-base font-bold [overflow-wrap:anywhere]">Which state shows: “{items[fi].text}”?</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["left", "right"] as const).map((s) => (
              <button
                key={s}
                type="button"
                className="option !items-center"
                onClick={() => assign(s)}
                data-testid={`ba-side-${s}`}
                data-correct={items[fi].side === s ? "true" : undefined}
              >
                {s === "left" ? <ArrowLeft size={16} className="shrink-0 text-plum" aria-hidden /> : <ArrowRight size={16} className="shrink-0 text-teal" aria-hidden />}
                <span className="[overflow-wrap:anywhere]">
                  <span className="block font-mono text-[12px] uppercase text-muted">{s === "left" ? "Before" : "After"}</span>
                  {s === "left" ? a.left.title : a.right.title}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {(phase === "question" || phase === "done") && (
        <div className="anim-rise space-y-2 rounded-2xl border border-line p-3" data-testid="ba-question">
          <div className="font-mono text-[12.5px] uppercase tracking-wider text-muted">Check question</div>
          <p className="text-base font-bold [overflow-wrap:anywhere]">{a.question.q}</p>
          <Choices
            options={a.question.options}
            answer={a.question.answer}
            testid="ba-q"
            explanation={a.question.explanation}
            disabled={phase === "done"}
            onResult={(ok) => {
              if (ok) api.correct(`Correct — ${a.question.explanation}`);
              else api.wrong(`The answer is “${a.question.options[a.question.answer]}”. ${a.question.explanation}`);
              api.step(results.length + 1);
              setPhase("done");
              api.complete();
            }}
          />
        </div>
      )}

      {results.length > 0 && (
        <p className="text-sm text-muted" data-testid="ba-tally">
          Features placed correctly: {results.filter(Boolean).length}/{results.length}
          {phase === "features" ? ` (of ${items.length})` : ""}
        </p>
      )}
    </div>
  );
}
