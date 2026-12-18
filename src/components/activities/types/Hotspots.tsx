"use client";
/**
 * #2 Interactive hotspots — a radial map: the concept sits in the centre and hotspots orbit it. Explore by
 * tapping spots (reveals what each is and why it matters), then play "Find it": a clue describes one spot
 * (its own name is masked) and the student taps the matching hotspot on the map.
 *
 * TEST CONTRACT: after Start, click [data-testid="hs-quiz-start"] to begin "Find it". Spots are
 * [data-testid="hs-spot-<i>"]; during the quiz the spot that matches the clue has data-correct="true".
 * Correct action: click the data-correct="true" spot. Incorrect action: click any other spot.
 * After each answer click [data-testid="hs-next"]; answering the last clue completes the activity.
 */
import { useMemo, useState } from "react";
import { ArrowRight, Check, Crosshair, Eye, Search } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi } from "../engine";
import { KitStyles, clip } from "../part1-kit";

type A = ActivityOf<"hotspots">;

export const total = (a: A) => a.spots.length;

/** radial layout in % of a square stage; alternating radii for many spots so pills never collide */
function layout(n: number) {
  const stagger = n > 6;
  const maxW = n <= 6 ? 31 : n <= 8 ? 29 : 25;
  return Array.from({ length: n }, (_, i) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const r = stagger ? (i % 2 === 0 ? 41 : 28.5) : 38;
    return { x: 50 + r * Math.cos(ang), y: 50 + r * Math.sin(ang), maxW };
  });
}
/** centre disc (% of the stage) shrinks when the inner ring of a staggered layout needs the room */
const hubR = (n: number) => (n > 6 ? 15 : 17);

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
/** hide the spot's own name inside its clue so the quiz is not a giveaway */
function maskClue(info: string, label: string) {
  const parts = [label.trim(), label.split(/\s*[(—–-]\s*/)[0].trim()].filter((p) => p.length >= 3);
  let out = info;
  for (const p of parts) out = out.replace(new RegExp(escapeRe(p), "gi"), "▢▢▢");
  return out;
}

export default function Hotspots({ a }: { a: A }) {
  const api = useActivityApi();
  const pos = useMemo(() => layout(a.spots.length), [a.spots.length]);
  const [phase, setPhase] = useState<"explore" | "quiz" | "done">("explore");
  const [active, setActive] = useState<number | null>(null);
  const [visited, setVisited] = useState<Set<number>>(new Set());
  const order = useMemo(() => shuffle(a.spots.map((_, i) => i), api.round + 5), [a.spots, api.round]);
  const [q, setQ] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [results, setResults] = useState<Record<number, boolean>>({});

  const target = order[q];
  const answered = picked !== null;

  const tapSpot = (i: number) => {
    if (phase === "explore") {
      setActive(i);
      setVisited((v) => new Set(v).add(i));
      return;
    }
    if (phase !== "quiz" || answered) return;
    setPicked(i);
    const ok = i === target;
    const t = a.spots[target];
    if (ok) api.correct(`Found it — that's ${t.label}. ${t.info}`);
    else api.wrong(`That's ${a.spots[i].label}, not the one described. The clue was about ${t.label}: ${t.info}`);
    const res = { ...results, [target]: ok };
    setResults(res);
    api.step(q + 1);
    if (q === order.length - 1) {
      setPhase("done");
      api.complete();
    }
  };

  const startQuiz = () => {
    setPhase("quiz");
    setActive(null);
    setQ(0);
    setPicked(null);
  };
  const nextClue = () => {
    setQ((x) => x + 1);
    setPicked(null);
  };

  const spotState = (i: number): "idle" | "active" | "seen" | "right" | "wrong" | "found" | "missed" => {
    if (phase === "explore") return active === i ? "active" : visited.has(i) ? "seen" : "idle";
    if (phase === "quiz" && answered) {
      if (i === target) return "right";
      if (i === picked) return "wrong";
    }
    if (results[i] === true) return "found";
    if (results[i] === false) return "missed";
    return "idle";
  };
  const styles: Record<string, string> = {
    idle: "border-line bg-surface",
    active: "border-plum bg-plum-soft shadow-[0_0_0_4px_var(--plum-soft)]",
    seen: "border-plum/60 bg-surface",
    right: "border-ok bg-[color-mix(in_oklab,var(--ok)_16%,var(--surface))] shadow-[0_0_0_4px_color-mix(in_oklab,var(--ok)_20%,transparent)]",
    wrong: "border-bad bg-[color-mix(in_oklab,var(--bad)_14%,var(--surface))]",
    found: "border-ok/70 bg-surface",
    missed: "border-bad/60 bg-surface",
  };

  const remaining = a.spots.length - visited.size;

  return (
    <div className="space-y-3" data-phase={phase}>
      <KitStyles />
      <div className="relative mx-auto aspect-square w-full max-w-[460px] select-none" data-testid="hs-map">
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden>
          <circle cx="50" cy="50" r="44" fill="none" stroke="var(--line)" strokeWidth="0.4" strokeDasharray="1 1.6" />
          {pos.map((p, i) => {
            const st = spotState(i);
            const hot = st === "active" || st === "right";
            return (
              <line
                key={i}
                x1="50"
                y1="50"
                x2={p.x}
                y2={p.y}
                stroke={st === "right" ? "var(--ok)" : st === "wrong" ? "var(--bad)" : hot ? "var(--plum)" : "var(--line)"}
                strokeWidth={hot ? 0.9 : 0.5}
                className={hot ? "flow-dash" : undefined}
                style={{ strokeDasharray: hot ? "2 2" : undefined, transition: "stroke .3s" }}
              />
            );
          })}
          <circle cx="50" cy="50" r={hubR(a.spots.length)} fill="var(--plum-soft)" stroke="var(--plum)" strokeWidth="0.6" />
          {phase === "quiz" && !answered && <circle cx="50" cy="50" r={hubR(a.spots.length)} fill="none" stroke="var(--plum)" strokeWidth="0.6" className="kit-pulse" />}
        </svg>
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center"
          style={{ width: `${hubR(a.spots.length) * 1.8}%` }}
        >
          <Crosshair size={16} className="text-plum" aria-hidden />
          <span className="line-clamp-4 text-[13.5px] font-bold leading-tight text-ink [overflow-wrap:anywhere] sm:text-sm">{a.centerLabel}</span>
        </div>
        {a.spots.map((s, i) => {
          const p = pos[i];
          const st = spotState(i);
          const isTarget = phase === "quiz" && !answered && i === target;
          return (
            <button
              key={i}
              type="button"
              onClick={() => tapSpot(i)}
              disabled={phase === "done" || (phase === "quiz" && answered)}
              data-testid={`hs-spot-${i}`}
              data-correct={isTarget ? "true" : undefined}
              data-state={st}
              aria-pressed={phase === "explore" ? active === i : undefined}
              aria-label={`Hotspot ${i + 1}: ${s.label}${phase === "quiz" ? ". Tap if it matches the clue" : ". Tap to reveal"}`}
              style={{ left: `${p.x}%`, top: `${p.y}%`, width: "max-content", maxWidth: `${p.maxW}%` }}
              className={`absolute flex min-h-[44px] min-w-[44px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-2xl border-2 px-1.5 py-1 text-center shadow-sm sm:px-2 transition-[background-color,border-color,box-shadow,transform] duration-200 active:scale-95 disabled:cursor-default ${styles[st]}`}
            >
              <span
                className={`absolute -left-2 -top-2 grid size-[18px] place-items-center rounded-full font-mono text-[11px] font-bold ring-2 ring-surface ${
                  st === "right" || st === "found" ? "bg-ok text-white" : st === "wrong" || st === "missed" ? "bg-bad text-white" : st === "active" || st === "seen" ? "bg-plum text-white" : "bg-sunken text-muted"
                }`}
              >
                {st === "seen" || st === "found" ? <Check size={11} /> : i + 1}
              </span>
              <span className="line-clamp-3 min-w-0 text-[12px] font-bold leading-tight [hyphens:auto] [overflow-wrap:break-word] sm:text-xs">{s.label}</span>
            </button>
          );
        })}
      </div>

      {phase === "explore" && (
        <>
          <div className="min-h-[88px] rounded-2xl border border-line bg-surface p-3" aria-live="polite" data-testid="hs-info">
            {active === null ? (
              <p className="flex items-center gap-2 text-sm text-muted">
                <Eye size={16} aria-hidden /> Tap a hotspot on the map to reveal what it is.
              </p>
            ) : (
              <div key={active} className="anim-rise">
                <div className="font-mono text-[12.5px] uppercase tracking-wider text-plum">Hotspot {active + 1}</div>
                <h4 className="font-bold [overflow-wrap:anywhere]">{a.spots[active].label}</h4>
                <p className="mt-0.5 text-[15px] [overflow-wrap:anywhere]">{a.spots[active].info}</p>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-muted">
              Explored {visited.size}/{a.spots.length}
            </span>
            <div className="h-2 min-w-[80px] flex-1 overflow-hidden rounded-full bg-sunken">
              <div className="h-full rounded-full bg-plum transition-all duration-500" style={{ width: `${(visited.size / a.spots.length) * 100}%` }} />
            </div>
            <button type="button" className={`btn ${remaining === 0 ? "btn-primary" : "btn-ghost"}`} onClick={startQuiz} data-testid="hs-quiz-start">
              <Search size={16} aria-hidden /> {remaining === 0 ? "Play “Find it”" : `Skip to “Find it” (${remaining} unexplored)`}
            </button>
          </div>
        </>
      )}

      {phase === "quiz" && (
        <div key={q} className="anim-rise space-y-2 rounded-2xl border border-plum/40 bg-plum-soft/50 p-3" data-testid="hs-clue">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[12.5px] uppercase tracking-wider text-plum">
              Find it · clue {q + 1}/{order.length}
            </span>
            <span className="text-xs text-muted">Tap the hotspot this describes</span>
          </div>
          <p className="text-[15px] font-semibold [overflow-wrap:anywhere]">{maskClue(a.spots[target].info, a.spots[target].label)}</p>
          {answered && (
            <button type="button" className="btn btn-primary" onClick={nextClue} data-testid="hs-next" autoFocus>
              Next clue <ArrowRight size={16} aria-hidden />
            </button>
          )}
        </div>
      )}

      {phase === "done" && (
        <div className="anim-rise rounded-2xl border border-line p-3" data-testid="hs-summary">
          <p className="font-bold">
            Found {Object.values(results).filter(Boolean).length} of {a.spots.length} on the first tap.
          </p>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {a.spots.map((s, i) => (
              <li key={i} className="flex gap-2 text-sm">
                <span className={`font-bold ${results[i] ? "text-ok" : "text-bad"}`}>{results[i] ? "✓" : "✗"}</span>
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <strong>{s.label}</strong> — {clip(s.info, 140)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
