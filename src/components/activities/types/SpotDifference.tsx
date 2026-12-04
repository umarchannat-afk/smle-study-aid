"use client";
/**
 * #22 Spot-the-difference — two profiles (A vs B) side by side, feature by feature.
 * Tap ("circle") every row where the two differ, then Check: each real difference you
 * circled scores; circling a shared feature is a false alarm, and missed differences
 * are pointed out.
 *
 * TEST CONTRACT:
 *  - rows: [data-testid="sd-row-<i>"] toggle buttons (aria-pressed); rows that really differ have data-correct="true".
 *  - correct: tap one [data-correct="true"] row, click [data-testid="sd-check"] -> score +1.
 *  - wrong:   tap a row without data-correct, click sd-check -> feedback kind "wrong".
 *  - Check ends the round (complete); drivers restart before a second action.
 */
import { useState } from "react";
import { Check, Circle, CircleCheck, CircleX, ScanSearch } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { useActivityApi } from "../engine";

type A = ActivityOf<"spotDifference">;
export const total = (a: A) => a.features.filter((f) => f.differs).length;

type Result = "found" | "missed" | "false-alarm" | "same";

export default function SpotDifference({ a }: { a: A }) {
  const api = useActivityApi();
  const [flagged, setFlagged] = useState<Set<number>>(() => new Set());
  const [checked, setChecked] = useState(false);
  const n = a.features.filter((f) => f.differs).length;

  const toggle = (i: number) => {
    if (checked) return;
    const next = new Set(flagged);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setFlagged(next);
  };

  const resultOf = (i: number): Result => {
    const f = a.features[i];
    if (f.differs) return flagged.has(i) ? "found" : "missed";
    return flagged.has(i) ? "false-alarm" : "same";
  };

  const check = () => {
    if (checked) return;
    if (!flagged.size) {
      api.info("Circle at least one row where A and B differ, then check again.");
      return;
    }
    setChecked(true);
    const idx = a.features.map((_, i) => i);
    const found = idx.filter((i) => a.features[i].differs && flagged.has(i));
    const missed = idx.filter((i) => a.features[i].differs && !flagged.has(i));
    const alarms = idx.filter((i) => !a.features[i].differs && flagged.has(i));
    const net = Math.max(0, found.length - alarms.length);
    const parts = [`You found ${found.length} of ${n} difference${n === 1 ? "" : "s"}.`];
    if (missed.length) parts.push(`Missed: ${missed.map((i) => `${a.features[i].feature} (${a.a}: ${a.features[i].a}; ${a.b}: ${a.features[i].b})`).join(" · ")}.`);
    if (alarms.length) parts.push(`Not a difference: ${alarms.map((i) => `${a.features[i].feature} — both ${a.features[i].a}`).join(" · ")}.`);
    if (!missed.length && !alarms.length) parts.push(`These are exactly the features that separate ${a.a} from ${a.b}.`);
    if (alarms.length) parts.push(`Score: ${net} of ${n} after ${alarms.length} false alarm${alarms.length === 1 ? "" : "s"}.`);
    const msg = parts.join(" ");
    for (let i = 0; i < net; i++) api.correct(msg);
    if (alarms.length || missed.length) api.wrong(msg);
    if (!found.length && !alarms.length && !missed.length) api.info(msg);
    api.step(n);
    api.complete();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="chip chip-plum">
          <ScanSearch size={13} aria-hidden /> Find {n} difference{n === 1 ? "" : "s"}
        </span>
        <span className="chip" data-testid="sd-count">
          Circled {flagged.size}
        </span>
      </div>

      <p className="text-xs text-muted" data-testid="sd-hint">
        {checked
          ? "Review the result, then play again to retry."
          : "Tap each row where A and B differ. Then press Check differences."}
      </p>

      <div className="grid grid-cols-2 gap-2 text-center" aria-hidden>
        <div className="rounded-xl bg-teal-soft px-2 py-2 font-display font-bold text-teal break-words">A · {a.a}</div>
        <div className="rounded-xl bg-plum-soft px-2 py-2 font-display font-bold text-plum break-words">B · {a.b}</div>
      </div>

      <ul className="space-y-2" aria-label={`Features of ${a.a} and ${a.b}`}>
        {a.features.map((f, i) => {
          const on = flagged.has(i);
          const r = checked ? resultOf(i) : undefined;
          const tone =
            r === "found"
              ? "border-ok bg-[color-mix(in_oklab,var(--ok)_10%,var(--surface))]"
              : r === "missed"
                ? "border-saffron bg-saffron-soft/60"
                : r === "false-alarm"
                  ? "border-bad bg-coral-soft"
                  : r === "same"
                    ? "border-line opacity-70"
                    : on
                      ? "border-coral bg-coral-soft/40"
                      : "border-line hover:border-coral/50";
          return (
            <li key={i}>
              <button
                type="button"
                className={`relative w-full rounded-2xl border-2 p-2.5 text-left transition-colors ${tone}`}
                aria-pressed={on}
                disabled={checked}
                onClick={() => toggle(i)}
                data-testid={`sd-row-${i}`}
                data-correct={f.differs ? "true" : undefined}
                data-flagged={on ? "true" : "false"}
                data-result={r}
                aria-label={`${f.feature}. ${a.a}: ${f.a}. ${a.b}: ${f.b}. ${on ? "Circled as a difference." : "Tap to circle as a difference."}${
                  r === "found" ? " Correct, this differs." : r === "missed" ? " Missed difference." : r === "false-alarm" ? " Not a difference." : r === "same" ? " Same in both; not a difference." : ""
                }`}
              >
                {/* hand-drawn circle around a flagged row */}
                <svg className="pointer-events-none absolute -inset-1 h-[calc(100%+8px)] w-[calc(100%+8px)]" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                  <ellipse
                    cx="50"
                    cy="50"
                    rx="49"
                    ry="46"
                    fill="none"
                    stroke="var(--coral)"
                    strokeWidth="2.5"
                    vectorEffect="non-scaling-stroke"
                    pathLength={100}
                    strokeDasharray="100"
                    strokeDashoffset={on && !checked ? 0 : 100}
                    style={{ transition: "stroke-dashoffset .4s ease-out" }}
                  />
                </svg>
                <span className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-muted break-words">{f.feature}</span>
                  {!checked && (
                    <span className={`chip shrink-0 ${on ? "chip-coral" : "text-muted"}`} data-testid={`sd-pick-${i}`}>
                      {on ? <CircleCheck size={12} aria-hidden /> : <Circle size={12} aria-hidden />}
                      {on ? "circled" : "tap to circle"}
                    </span>
                  )}
                  {r === "found" && (
                    <span className="chip chip-teal shrink-0">
                      <CircleCheck size={12} aria-hidden /> differs
                    </span>
                  )}
                  {r === "missed" && <span className="chip chip-saffron shrink-0">missed</span>}
                  {r === "false-alarm" && (
                    <span className="chip chip-coral shrink-0">
                      <CircleX size={12} aria-hidden /> same in both
                    </span>
                  )}
                  {r === "same" && <span className="chip shrink-0">same in both</span>}
                </span>
                <span className="grid grid-cols-2 gap-2">
                  <span className="min-w-0 rounded-lg bg-teal-soft/50 px-2 py-1.5 text-sm break-words">{f.a}</span>
                  <span className="min-w-0 rounded-lg bg-plum-soft/50 px-2 py-1.5 text-sm break-words">{f.b}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {!checked && (
        <button type="button" className="btn btn-primary" onClick={check} data-testid="sd-check">
          <Check size={16} aria-hidden /> Check differences
        </button>
      )}
    </div>
  );
}
