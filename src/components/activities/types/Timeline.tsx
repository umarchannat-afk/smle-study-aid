"use client";
/**
 * #4 Animated process timeline — a scrubber track with a moving playhead (Play/Pause/Step/Speed and a
 * draggable range input), a progressively revealed vertical trail, then a "which comes next?" build-up quiz
 * where the student rebuilds the timeline card by card from a shrinking deck.
 *
 * TEST CONTRACT: after Start, click [data-testid="tl-quiz-start"]. Each question shows option cards
 * [data-testid="tl-opt-<i>"]; the event that really comes next has data-correct="true".
 * Correct action: click the data-correct="true" option. Incorrect action: click any other option.
 * The next question appears immediately; answering the last one completes the activity.
 */
import { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, CircleX, Clock3, Lock } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi } from "../engine";
import { KitStyles, PlaybackBar, usePlayback } from "../part1-kit";

type A = ActivityOf<"timeline">;

export const total = (a: A) => Math.max(1, a.events.length - 1);

const TW = 360;
const X0 = 18;
const X1 = TW - 18;

function Track({ n, index, results, mode }: { n: number; index: number; results?: Record<number, boolean>; mode: "watch" | "build" }) {
  const xs = Array.from({ length: n }, (_, i) => X0 + (n === 1 ? 0 : (i * (X1 - X0)) / (n - 1)));
  const frac = n <= 1 ? 1 : index / (n - 1);
  return (
    <svg viewBox={`0 0 ${TW} 48`} className="block h-auto w-full" aria-hidden>
      <rect x={X0} y={22} width={X1 - X0} height={4} rx={2} fill="var(--sunken)" />
      <rect
        x={X0}
        y={22}
        width={X1 - X0}
        height={4}
        rx={2}
        fill="var(--saffron)"
        style={{ transform: `scaleX(${frac})`, transformBox: "fill-box", transformOrigin: "left center", transition: "transform .7s cubic-bezier(.45,.05,.3,1)" }}
      />
      {xs.map((x, i) => {
        const r = results?.[i];
        const reached = i <= index;
        const fill = r === true ? "var(--ok)" : r === false ? "var(--bad)" : reached ? "var(--saffron)" : "var(--surface)";
        return (
          <g key={i}>
            <circle cx={x} cy={24} r={i === index ? 8 : 6} fill={fill} stroke={reached ? "var(--saffron)" : "var(--line)"} strokeWidth={2} style={{ transition: "r .3s, fill .3s" }} />
            {n <= 12 && (
              <text x={x} y={44} textAnchor="middle" fontSize="9" fontFamily="var(--font-mono)" fill="var(--muted)">
                {i + 1}
              </text>
            )}
          </g>
        );
      })}
      {mode === "watch" && (
        <g style={{ transform: `translateX(${xs[index] ?? X0}px)`, transition: "transform .7s cubic-bezier(.45,.05,.3,1)" }}>
          <path d="M-6,4 L6,4 L0,12 z" fill="var(--ink)" />
        </g>
      )}
    </svg>
  );
}

export default function Timeline({ a }: { a: A }) {
  const api = useActivityApi();
  const n = a.events.length;
  const [phase, setPhase] = useState<"watch" | "build" | "done">("watch");
  const pb = usePlayback({ count: n, baseMs: 2600, autoPlay: true, enabled: phase === "watch" });
  // build quiz: events 0..k-1 are on the rebuilt timeline; question asks for event k
  const [k, setK] = useState(1);
  const [results, setResults] = useState<Record<number, boolean>>({});

  const options = useMemo(() => {
    if (k >= n) return [];
    const unplaced = shuffle(
      a.events.map((_, i) => i).filter((i) => i > k),
      api.round * 13 + k,
    ).slice(0, 3);
    const opts = [k, ...unplaced];
    if (opts.length < 3) {
      const earlier = shuffle(
        a.events.map((_, i) => i).filter((i) => i < k - 1),
        api.round + k,
      );
      opts.push(...earlier.slice(0, 3 - opts.length));
    }
    return shuffle(opts, api.round * 5 + k * 3 + 1);
  }, [a.events, k, n, api.round]);

  const answer = (i: number) => {
    if (phase !== "build") return;
    const ev = a.events[k];
    const ok = i === k;
    if (ok) api.correct(`Yes — “${ev.label}” comes next. ${ev.detail}`);
    else
      api.wrong(
        `${i < k ? `“${a.events[i].label}” already happened earlier.` : `“${a.events[i].label}” happens later (event ${i + 1}).`} After “${a.events[k - 1].label}” comes “${ev.label}”: ${ev.detail}`,
      );
    setResults((r) => ({ ...r, [k]: ok }));
    api.step(k);
    if (k >= n - 1) {
      setPhase("done");
      setK(n);
      api.complete();
    } else setK(k + 1);
  };

  const startBuild = () => {
    pb.pause();
    setPhase("build");
    setK(1);
  };

  const ev = a.events[pb.index];

  return (
    <div className="space-y-3" data-phase={phase}>
      <KitStyles />
      {phase === "watch" && (
        <>
          <div className="rounded-2xl border border-line bg-surface p-2 sm:p-3">
            <Track n={n} index={pb.index} mode="watch" />
            <label className="mt-1 block">
              <span className="sr-only">Scrub through the timeline</span>
              <input
                type="range"
                min={0}
                max={n - 1}
                step={1}
                value={pb.index}
                onChange={(e) => pb.goTo(Number(e.target.value))}
                aria-valuetext={`Event ${pb.index + 1} of ${n}: ${ev.label}`}
                data-testid="tl-scrub"
                className="h-11 w-full cursor-pointer accent-[var(--saffron)]"
              />
            </label>
          </div>
          <PlaybackBar pb={pb} prefix="tl" label="Timeline playback" />
          <div key={pb.index} className="anim-rise rounded-2xl border-2 border-saffron/60 bg-saffron-soft/50 p-3 sm:p-4" aria-live="polite" data-testid="tl-now">
            <div className="flex items-center gap-1.5 font-mono text-[12.5px] uppercase tracking-wider text-saffron">
              <Clock3 size={13} aria-hidden /> Event {pb.index + 1} of {n}
            </div>
            <h4 className="mt-0.5 text-lg font-bold [overflow-wrap:anywhere]">{ev.label}</h4>
            <p className="mt-1 text-[15px] [overflow-wrap:anywhere]">{ev.detail}</p>
          </div>
          {/* progressively revealed vertical trail */}
          <ol className="relative space-y-1 pl-6" aria-label="Timeline so far">
            <span className="absolute bottom-2 left-[9px] top-2 w-0.5 bg-line" aria-hidden />
            <span
              className="absolute left-[9px] top-2 w-0.5 bg-saffron transition-all duration-700"
              style={{ height: `calc(${n <= 1 ? 100 : (pb.index / (n - 1)) * 100}% - 16px)` }}
              aria-hidden
            />
            {a.events.map((e, i) => {
              const seen = i <= pb.index;
              return (
                <li key={i} className="relative">
                  <span
                    className={`absolute -left-6 top-3 grid size-5 place-items-center rounded-full border-2 text-[11px] font-bold transition-colors duration-500 ${
                      i === pb.index ? "border-saffron bg-saffron text-white" : seen ? "border-saffron bg-saffron-soft text-saffron" : "border-line bg-surface text-muted"
                    }`}
                    aria-hidden
                  >
                    {i + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => pb.goTo(i)}
                    disabled={!seen}
                    className={`flex min-h-[44px] w-full items-center gap-2 rounded-xl px-2 text-left text-sm transition-opacity disabled:cursor-default ${
                      i === pb.index ? "font-bold" : seen ? "hover:bg-sunken" : "opacity-50"
                    }`}
                    aria-label={seen ? `Jump to event ${i + 1}: ${e.label}` : `Event ${i + 1} not reached yet`}
                    data-testid={`tl-trail-${i}`}
                  >
                    {seen ? <span className="[overflow-wrap:anywhere]">{e.label}</span> : (
                      <span className="flex items-center gap-1 text-muted">
                        <Lock size={13} aria-hidden /> not reached yet
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
          <div className={`flex flex-wrap items-center gap-2 rounded-2xl border p-3 ${pb.atEnd ? "border-saffron bg-saffron-soft/50" : "border-dashed border-line"}`}>
            <p className="min-w-0 flex-[1_1_12rem] text-sm">
              {pb.atEnd ? "End of the timeline. Now rebuild it from memory." : "When you are ready, rebuild the timeline: pick which event comes next."}
            </p>
            <button type="button" className={`btn ${pb.atEnd ? "btn-primary" : "btn-ghost"}`} onClick={startBuild} data-testid="tl-quiz-start">
              Rebuild timeline <ArrowRight size={16} aria-hidden />
            </button>
          </div>
        </>
      )}

      {phase !== "watch" && (
        <>
          <div className="rounded-2xl border border-line bg-surface p-2 sm:p-3">
            <Track n={n} index={Math.min(k, n) - 1} results={results} mode="build" />
          </div>
          {/* rebuilt vertical timeline */}
          <ol className="space-y-1.5" aria-label="Your rebuilt timeline" data-testid="tl-built">
            {a.events.map((e, i) => {
              const placed = i < k;
              const r = results[i];
              return (
                <li
                  key={i}
                  className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-sm ${
                    !placed ? "border-dashed border-line text-muted" : r === false ? "anim-pop border-bad/60 bg-surface" : "anim-pop border-ok/50 bg-surface"
                  }`}
                >
                  <span className="grid size-6 shrink-0 place-items-center rounded-md bg-sunken font-mono text-[12.5px] font-bold">{i + 1}</span>
                  {placed ? (
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <strong>{e.label}</strong>
                      {phase === "done" && <span className="block text-muted">{e.detail}</span>}
                    </span>
                  ) : (
                    <span className="flex-1">?</span>
                  )}
                  {r === true && <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-ok" aria-label="correct" />}
                  {r === false && <CircleX size={16} className="mt-0.5 shrink-0 text-bad" aria-label="was wrong" />}
                </li>
              );
            })}
          </ol>
          {phase === "build" && (
            <div key={k} className="anim-rise space-y-2">
              <p className="font-display text-lg font-bold [overflow-wrap:anywhere]">
                After “{a.events[k - 1].label}”, which comes next?
              </p>
              <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Candidate events">
                {options.map((o, i) => (
                  <button
                    key={o}
                    type="button"
                    className="option !items-center"
                    onClick={() => answer(o)}
                    data-testid={`tl-opt-${i}`}
                    data-correct={o === k ? "true" : undefined}
                  >
                    <Clock3 size={16} className="shrink-0 text-saffron" aria-hidden />
                    <span className="[overflow-wrap:anywhere]">{a.events[o].label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
