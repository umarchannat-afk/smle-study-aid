"use client";
/**
 * #23 Variable explorer — a dashboard of gauges (one per outcome). For each variable the
 * student first predicts how every affected outcome moves (up / down / no change; the
 * prediction shows as a ghost needle), then switches the variable on: the needles swing
 * to the real directions and each gauge explains why. One point per correct prediction.
 *
 * TEST CONTRACT:
 *  - prediction buttons: [data-testid="ve-pred-<effect>-<up|down|none>"]; the right one has data-correct="true".
 *  - [data-testid="ve-apply"] (enabled once every effect has a prediction), then [data-testid="ve-next"].
 *  - correct: click the data-correct="true" button for every ve-pred-<e>-*, click ve-apply -> score +1 per effect.
 *  - wrong:   click a non-correct button for every effect, click ve-apply -> feedback kind "wrong".
 *  - gauges: [data-testid="ve-gauge-<i>"] with data-angle (needle angle in degrees).
 */
import { useMemo, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp, Check, Minus, Power, X } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { useActivityApi } from "../engine";

type A = ActivityOf<"variableExplorer">;
type Dir = "up" | "down" | "none";
export const total = (a: A) => a.variables.reduce((n, v) => n + v.effects.length, 0);

const ANGLE: Record<Dir, number> = { up: 58, down: -58, none: 0 };
const WORD: Record<Dir, string> = { up: "goes up", down: "goes down", none: "doesn't change" };
const DIRS: { d: Dir; label: string; Icon: typeof ArrowUp }[] = [
  { d: "up", label: "Up", Icon: ArrowUp },
  { d: "down", label: "Down", Icon: ArrowDown },
  { d: "none", label: "No change", Icon: Minus },
];
const norm = (s: string) => s.trim().toLowerCase();

export default function VariableExplorer({ a }: { a: A }) {
  const api = useActivityApi();
  const gauges = useMemo(() => {
    const seen = new Set<string>();
    return [...a.targets, ...a.variables.flatMap((v) => v.effects.map((e) => e.target))].filter((t) => {
      const k = norm(t);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [a.targets, a.variables]);
  const [vi, setVi] = useState(0);
  const [preds, setPreds] = useState<Record<number, Dir>>({});
  const [applied, setApplied] = useState(false);
  const [tally, setTally] = useState({ ok: 0, n: 0 });
  const v = a.variables[vi];
  const last = vi === a.variables.length - 1;
  const allPredicted = v.effects.every((_, e) => preds[e]);
  const doneBefore = a.variables.slice(0, vi).reduce((n, x) => n + x.effects.length, 0);

  const predict = (e: number, d: Dir) => {
    if (applied) return;
    setPreds({ ...preds, [e]: d });
  };

  const apply = () => {
    if (applied || !allPredicted) return;
    setApplied(true);
    const ok = v.effects.map((ef, e) => preds[e] === ef.direction);
    const nOk = ok.filter(Boolean).length;
    const lines = v.effects.map((ef, e) => (ok[e] ? `${ef.target} ${WORD[ef.direction]} ✓` : `${ef.target} ${WORD[ef.direction]} (you said ${WORD[preds[e]].replace("goes ", "")})`));
    const msg = `${v.name}: ${nOk}/${v.effects.length} predictions right — ${lines.join("; ")}. ${v.effects.map((ef) => ef.note).join(" ")}`;
    ok.forEach((good) => good && api.correct(msg));
    ok.forEach((good) => !good && api.wrong(msg));
    setTally((t) => ({ ok: t.ok + nOk, n: t.n + v.effects.length }));
    api.step(doneBefore + v.effects.length);
    if (last) api.complete();
  };

  const next = () => {
    if (!applied || last) return;
    setVi(vi + 1);
    setPreds({});
    setApplied(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="chip chip-coral">
          Variable {vi + 1} of {a.variables.length}
        </span>
        {tally.n > 0 && (
          <span className="chip" data-testid="ve-tally">
            Predictions right {tally.ok}/{tally.n}
          </span>
        )}
      </div>

      {/* the variable "switch" */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-3">
        <span
          className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors duration-300 ${applied ? "bg-coral" : "bg-sunken"}`}
          aria-hidden
        >
          <span className={`absolute size-6 rounded-full bg-white shadow transition-transform duration-300 ${applied ? "translate-x-7" : "translate-x-1"}`} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold uppercase tracking-wide text-muted">{applied ? "Switched on" : "Change this variable"}</div>
          <div className="font-display text-lg font-bold break-words" data-testid="ve-variable">
            {v.name}
          </div>
        </div>
      </div>

      {/* gauges */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Outcome gauges">
        {gauges.map((g, gi) => {
          const e = v.effects.findIndex((ef) => norm(ef.target) === norm(g));
          const ef = e >= 0 ? v.effects[e] : undefined;
          const angle = applied && ef ? ANGLE[ef.direction] : 0;
          const ghost = ef && preds[e] ? ANGLE[preds[e]] : null;
          const right = applied && ef ? preds[e] === ef.direction : undefined;
          return (
            <Gauge
              key={g}
              label={g}
              angle={angle}
              ghost={ghost}
              dim={!ef}
              result={right}
              testid={`ve-gauge-${gi}`}
              caption={applied ? (ef ? `${WORD[ef.direction]}` : "not affected") : ef ? (preds[e] ? `you predict: ${WORD[preds[e]]}` : "predict below") : "not in play"}
            />
          );
        })}
      </div>

      {/* predictions */}
      <ol className="space-y-2" aria-label={`Predict the effects of ${v.name}`}>
        {v.effects.map((ef, e) => {
          const p = preds[e];
          const ok = applied ? p === ef.direction : undefined;
          return (
            <li key={e} className={`rounded-2xl border p-3 ${ok === undefined ? "border-line" : ok ? "border-ok" : "border-bad"}`} data-testid={`ve-effect-${e}`}>
              <div className="mb-2 flex items-start gap-2">
                <span className="min-w-0 flex-1 font-semibold break-words">
                  {v.name} → <span className="text-coral">{ef.target}</span>
                </span>
                {ok !== undefined && (ok ? <Check size={18} className="shrink-0 text-ok" aria-label="correct" /> : <X size={18} className="shrink-0 text-bad" aria-label="wrong" />)}
              </div>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label={`How does ${ef.target} change?`}>
                {DIRS.map(({ d, label, Icon }) => {
                  const state = !applied ? (p === d ? "selected" : undefined) : d === ef.direction ? "correct" : p === d ? "wrong" : "dim";
                  return (
                    <button
                      key={d}
                      type="button"
                      className="option !items-center !justify-center !gap-1.5 !px-2 text-sm font-semibold"
                      data-state={state}
                      aria-pressed={p === d}
                      disabled={applied}
                      onClick={() => predict(e, d)}
                      data-testid={`ve-pred-${e}-${d}`}
                      data-correct={d === ef.direction ? "true" : undefined}
                    >
                      <Icon size={16} aria-hidden /> {label}
                    </button>
                  );
                })}
              </div>
              {applied && <p className="anim-rise mt-2 text-sm text-muted">{ef.note}</p>}
            </li>
          );
        })}
      </ol>

      {!applied ? (
        <button type="button" className="btn btn-teal" onClick={apply} disabled={!allPredicted} data-testid="ve-apply">
          <Power size={16} aria-hidden /> Switch on &amp; watch
        </button>
      ) : !last ? (
        <button type="button" className="btn btn-primary" onClick={next} data-testid="ve-next">
          Next variable <ArrowRight size={16} aria-hidden />
        </button>
      ) : (
        <p className="anim-rise rounded-xl bg-sunken px-3 py-2 font-semibold" data-testid="ve-summary">
          You predicted {tally.ok} of {tally.n} effects correctly.
        </p>
      )}
    </div>
  );
}

const CX = 60;
const CY = 62;
const R = 48;
const pt = (deg: number) => {
  const r = (deg * Math.PI) / 180;
  return `${(CX + R * Math.sin(r)).toFixed(2)} ${(CY - R * Math.cos(r)).toFixed(2)}`;
};
const arc = (from: number, to: number) => `M${pt(from)} A${R} ${R} 0 0 1 ${pt(to)}`;

function Gauge({
  label,
  angle,
  ghost,
  dim,
  result,
  caption,
  testid,
}: {
  label: string;
  angle: number;
  ghost: number | null;
  dim: boolean;
  result?: boolean;
  caption: string;
  testid: string;
}) {
  return (
    <figure
      className={`min-w-0 rounded-2xl border bg-surface p-2 text-center transition-opacity ${dim ? "opacity-50" : ""} ${
        result === undefined ? "border-line" : result ? "border-ok" : "border-bad"
      }`}
      data-testid={testid}
      data-angle={angle}
    >
      <svg viewBox="0 0 120 74" className="mx-auto block h-auto w-full max-w-[170px]" role="img" aria-label={`${label}: ${caption}`}>
        <path d={arc(-90, -24)} fill="none" stroke="var(--plum)" strokeOpacity=".35" strokeWidth="9" strokeLinecap="round" />
        <path d={arc(-22, 22)} fill="none" stroke="var(--line)" strokeWidth="9" />
        <path d={arc(24, 90)} fill="none" stroke="var(--coral)" strokeOpacity=".4" strokeWidth="9" strokeLinecap="round" />
        <text x="8" y="73" fontSize="10" fill="var(--muted)">
          ↓
        </text>
        <text x="106" y="73" fontSize="10" fill="var(--muted)">
          ↑
        </text>
        {ghost !== null && (
          <line
            x1={CX}
            y1={CY}
            x2={CX}
            y2={CY - R + 6}
            stroke="var(--teal)"
            strokeWidth="2"
            strokeDasharray="3 3"
            strokeLinecap="round"
            style={{ transform: `rotate(${ghost}deg)`, transformOrigin: `${CX}px ${CY}px`, transition: "transform .3s" }}
          />
        )}
        <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${CX}px ${CY}px`, transition: "transform .9s cubic-bezier(.3,1.5,.5,1)" }}>
          <line x1={CX} y1={CY} x2={CX} y2={CY - R + 2} stroke="var(--ink)" strokeWidth="3.5" strokeLinecap="round" />
        </g>
        <circle cx={CX} cy={CY} r="5" fill="var(--ink)" />
      </svg>
      <figcaption className="mt-1 text-sm font-bold leading-tight break-words">{label}</figcaption>
      <div className="text-xs text-muted">{caption}</div>
    </figure>
  );
}
