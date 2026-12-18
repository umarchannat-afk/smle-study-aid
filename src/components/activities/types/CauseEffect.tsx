"use client";
/**
 * #3 Cause-and-effect simulator — flip a cause "switch", tick every effect you predict from a shared pool of
 * real effects and decoys, then run the simulation: one arrow per playback step draws from the cause to a true
 * effect (Play/Pause, Step, Speed; no auto-play under reduced motion), missed
 * effects are flagged, false alarms are crossed out. One point per cause when the prediction is exactly right.
 *
 * TEST CONTRACT: after Start, click a cause [data-testid="ce-cause-<i>"] (data-done="false" = not yet run).
 * Effect chips are [data-testid="ce-eff-<k>"]; chips that are true effects of the selected cause carry
 * data-correct="true". Correct action: tick every data-correct chip (and nothing else), click
 * [data-testid="ce-submit"]. Incorrect action: tick a chip without data-correct, click ce-submit.
 */
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, CircleX, Play, RotateCcw, Zap } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi } from "../engine";
import { KitStyles, PlaybackBar, norm, prefersReducedMotion, usePlayback } from "../part1-kit";

type A = ActivityOf<"causeEffect">;

export const total = (a: A) => a.causes.length;

type Result = { ok: boolean; selected: number[] };

export default function CauseEffect({ a }: { a: A }) {
  const api = useActivityApi();
  const pool = useMemo(() => {
    const seen = new Set<string>();
    const all: string[] = [];
    [...a.causes.flatMap((c) => c.effects), ...a.decoys].forEach((e) => {
      const k = norm(e);
      if (k && !seen.has(k)) {
        seen.add(k);
        all.push(e.trim());
      }
    });
    return shuffle(all, api.round + 23);
  }, [a.causes, a.decoys, api.round]);

  const [current, setCurrent] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [results, setResults] = useState<Record<number, Result>>({});
  const doneCount = Object.keys(results).length;
  const finished = doneCount === a.causes.length;

  const truth = useMemo(() => {
    if (current === null) return new Set<number>();
    const eff = new Set(a.causes[current].effects.map(norm));
    return new Set(pool.map((p, k) => (eff.has(norm(p)) ? k : -1)).filter((k) => k >= 0));
  }, [current, a.causes, pool]);

  const submitted = current !== null && !!results[current];

  const pickCause = (i: number) => {
    if (results[i] || finished) return;
    setCurrent(i);
    setSelected(new Set());
  };
  const toggle = (k: number) => {
    if (current === null || submitted) return;
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  };

  const run = () => {
    if (current === null || submitted || selected.size === 0) return;
    const c = a.causes[current];
    const missed = [...truth].filter((k) => !selected.has(k)).map((k) => pool[k]);
    const falseAlarm = [...selected].filter((k) => !truth.has(k)).map((k) => pool[k]);
    const ok = missed.length === 0 && falseAlarm.length === 0;
    if (ok) api.correct(`Spot on — “${c.cause}” leads to: ${c.effects.join("; ")}. ${c.explanation}`);
    else {
      const bits = [missed.length ? `you missed ${missed.map((m) => `“${m}”`).join(", ")}` : "", falseAlarm.length ? `“${c.cause}” does not cause ${falseAlarm.map((m) => `“${m}”`).join(", ")}` : ""].filter(Boolean);
      api.wrong(`Not quite — ${bits.join("; ")}. ${c.explanation}`);
    }
    const res = { ...results, [current]: { ok, selected: [...selected] } };
    setResults(res);
    api.step(Object.keys(res).length);
    if (Object.keys(res).length === a.causes.length) api.complete();
  };

  const chipState = (k: number) => {
    if (current === null) return "off";
    if (!submitted) return selected.has(k) ? "picked" : "idle";
    const t = truth.has(k);
    const s = results[current].selected.includes(k);
    return t && s ? "hit" : t ? "missed" : s ? "false" : "dim";
  };
  const chipCls: Record<string, string> = {
    off: "border-line bg-surface opacity-60",
    idle: "border-line bg-surface hover:border-coral",
    picked: "border-coral bg-coral-soft",
    hit: "border-ok bg-[color-mix(in_oklab,var(--ok)_14%,var(--surface))]",
    missed: "border-ok border-dashed bg-surface",
    false: "border-bad bg-[color-mix(in_oklab,var(--bad)_10%,var(--surface))] line-through decoration-bad/70",
    dim: "border-line bg-surface opacity-45",
  };

  const sim = current !== null && submitted ? a.causes[current] : null;
  const simEffects = sim ? pool.map((p, k) => ({ p, k })).filter(({ k }) => truth.has(k)) : [];

  return (
    <div className="space-y-3" data-phase={finished ? "done" : current === null ? "choose" : submitted ? "simulated" : "predict"}>
      <KitStyles />
      <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {/* causes = switches */}
        <section aria-label="Causes" className="space-y-2">
          <h4 className="font-mono text-[12.5px] uppercase tracking-wider text-muted">1 · Flip a cause</h4>
          {a.causes.map((c, i) => {
            const r = results[i];
            const on = current === i;
            return (
              <button
                key={i}
                type="button"
                onClick={() => pickCause(i)}
                disabled={!!r || finished}
                aria-pressed={on}
                data-testid={`ce-cause-${i}`}
                data-done={r ? "true" : "false"}
                className={`flex min-h-[52px] w-full items-center gap-3 rounded-2xl border-2 px-3 py-2 text-left transition-colors disabled:cursor-default ${
                  r ? (r.ok ? "border-ok/60 bg-surface" : "border-bad/50 bg-surface") : on ? "border-coral bg-coral-soft" : "border-line bg-surface hover:border-coral/60"
                }`}
              >
                {/* toggle switch */}
                <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${on || r ? "bg-coral" : "bg-sunken"}`} aria-hidden>
                  <span className={`absolute top-0.5 size-5 rounded-full bg-surface shadow transition-all duration-300 ${on || r ? "left-[18px]" : "left-0.5"}`} />
                </span>
                <span className="min-w-0 flex-1 text-sm font-bold [overflow-wrap:anywhere]">{c.cause}</span>
                {r && (r.ok ? <CheckCircle2 size={18} className="shrink-0 text-ok" aria-label="predicted correctly" /> : <CircleX size={18} className="shrink-0 text-bad" aria-label="prediction missed" />)}
              </button>
            );
          })}
        </section>

        {/* effects pool */}
        <section aria-label="Predicted effects" className="space-y-2">
          <h4 className="font-mono text-[12.5px] uppercase tracking-wider text-muted">2 · Tick every effect it produces</h4>
          <div className="flex flex-wrap gap-2">
            {pool.map((p, k) => {
              const st = chipState(k);
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => toggle(k)}
                  disabled={current === null || submitted}
                  aria-pressed={current !== null && !submitted ? selected.has(k) : undefined}
                  data-testid={`ce-eff-${k}`}
                  data-correct={current !== null && !submitted && truth.has(k) ? "true" : undefined}
                  data-state={st}
                  className={`inline-flex min-h-[44px] max-w-full items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-left text-sm font-semibold transition-all disabled:cursor-default ${chipCls[st]}`}
                >
                  <span
                    className={`grid size-4 shrink-0 place-items-center rounded border text-[12px] ${st === "picked" ? "border-coral bg-coral text-white" : st === "hit" ? "border-ok bg-ok text-white" : "border-line"}`}
                    aria-hidden
                  >
                    {st === "picked" || st === "hit" ? "✓" : st === "false" ? "✗" : ""}
                  </span>
                  <span className="min-w-0 [overflow-wrap:anywhere]">{p}</span>
                  {st === "missed" && <span className="ml-1 shrink-0 rounded bg-ok/15 px-1 text-[12px] font-bold uppercase text-ok">missed</span>}
                </button>
              );
            })}
          </div>
          {current === null && !finished && <p className="text-sm text-muted">Choose a cause first — then predict its effects.</p>}
          {current !== null && !submitted && (
            <button type="button" className="btn btn-primary" onClick={run} disabled={selected.size === 0} data-testid="ce-submit">
              <Play size={16} aria-hidden /> Run simulation ({selected.size} predicted)
            </button>
          )}
        </section>
      </div>

      {/* simulation (stepwise arrow reveal with playback controls) */}
      {sim && current !== null && (
        <Simulation
          key={current}
          cause={sim.cause}
          explanation={sim.explanation}
          effects={simEffects.map(({ p, k }) => ({ text: p, hit: results[current].selected.includes(k) }))}
          falseAlarms={results[current].selected.filter((k) => !truth.has(k)).map((k) => pool[k])}
          left={finished ? 0 : a.causes.length - doneCount}
        />
      )}

      {finished && (
        <div className="anim-rise rounded-2xl border border-line p-3 text-sm" data-testid="ce-summary">
          <strong>All causes simulated.</strong> Exact predictions: {Object.values(results).filter((r) => r.ok).length}/{a.causes.length}.
        </div>
      )}
    </div>
  );
}

/**
 * The simulation: the cause switch powers a wire; one arrow per true effect is drawn at each playback step
 * (Play/Pause, Step back/forward, Speed). Reduced motion: no auto-play, the final state is shown at once.
 */
function Simulation({
  cause,
  explanation,
  effects,
  falseAlarms,
  left,
}: {
  cause: string;
  explanation: string;
  effects: { text: string; hit: boolean }[];
  falseAlarms: string[];
  left: number;
}) {
  const m = effects.length;
  const pb = usePlayback({ count: m + 1, baseMs: 1150, autoPlay: true });
  const { goTo } = pb;
  useEffect(() => {
    if (prefersReducedMotion()) goTo(m);
  }, [goTo, m]);
  const shown = pb.index; // number of effects whose arrows have fired

  return (
    <section className="anim-rise space-y-2 rounded-2xl border border-line bg-sunken/50 p-3" aria-label="Simulation result" data-testid="ce-sim" data-shown={shown}>
      <div className="flex items-start gap-2">
        <span className={`grid size-9 shrink-0 place-items-center rounded-xl bg-coral text-white`}>
          <Zap size={18} aria-hidden />
        </span>
        <div className="min-w-0">
          <div className="font-mono text-[12.5px] uppercase tracking-wider text-muted">Cause switched on</div>
          <p className="font-bold [overflow-wrap:anywhere]">{cause}</p>
        </div>
      </div>
      <div className="relative ml-[17px]">
        {/* the wire grows with each step */}
        <span className="absolute left-0 top-0 w-[2px] bg-line" style={{ height: "100%" }} aria-hidden />
        <span
          className="absolute left-0 top-0 w-[2px] bg-coral transition-[height] duration-500"
          style={{ height: m ? `${(shown / m) * 100}%` : "0%" }}
          aria-hidden
        />
        <ul aria-label={`Effects revealed: ${shown} of ${m}`}>
          {effects.map((e, j) => {
            const on = j < shown;
            return (
              <li key={e.text} className="relative flex items-center gap-1 py-1.5" data-testid={`ce-sim-eff-${j}`} data-on={on ? "true" : "false"}>
                <svg width="40" height="24" viewBox="0 0 40 24" className="shrink-0 overflow-visible" aria-hidden>
                  {on ? (
                    <>
                      <path d="M0,0 C0,14 12,12 34,12" pathLength={1} fill="none" stroke="var(--coral)" strokeWidth="2.4" className="kit-draw" />
                      <path d="M28,6 L36,12 L28,18" fill="none" stroke="var(--coral)" strokeWidth="2.4" className="anim-pop" />
                    </>
                  ) : (
                    <path d="M0,0 C0,14 12,12 34,12" fill="none" stroke="var(--line)" strokeWidth="2" strokeDasharray="3 4" />
                  )}
                </svg>
                {on ? (
                  <span
                    className={`anim-pop min-w-0 flex-1 rounded-xl border-2 px-2.5 py-1.5 text-sm font-semibold [overflow-wrap:anywhere] ${e.hit ? "border-ok bg-surface" : "border-dashed border-saffron bg-saffron-soft/40"}`}
                  >
                    {e.text}
                    <span className={`ml-1.5 text-[12.5px] font-bold uppercase ${e.hit ? "text-ok" : "text-saffron"}`}>{e.hit ? "✓ predicted" : "• you missed this"}</span>
                  </span>
                ) : (
                  <span className="min-w-0 flex-1 rounded-xl border-2 border-dashed border-line px-2.5 py-1.5 text-sm text-muted">Effect {j + 1} — waiting for the signal…</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <PlaybackBar pb={pb} prefix="ce" label="Simulation playback" />
      {pb.atEnd && (
        <div className="anim-rise space-y-2">
          {falseAlarms.length > 0 && (
            <p className="text-sm text-bad [overflow-wrap:anywhere]">
              <strong>No arrow (false alarm):</strong> {falseAlarms.join("; ")}
            </p>
          )}
          <p className="rounded-xl bg-surface px-3 py-2 text-[15px] [overflow-wrap:anywhere]">
            <strong>Why: </strong>
            {explanation}
          </p>
        </div>
      )}
      {left > 0 && (
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <RotateCcw size={14} aria-hidden /> Flip another cause to run the next simulation ({left} left).
        </p>
      )}
    </section>
  );
}
