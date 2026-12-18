"use client";
/**
 * #1 Animated mechanism explorer — an SVG stage where the actors of each step light up, arrows flow between
 * them and a signal token travels from step to step. Auto-starts (exploratory). After the walk-through the
 * student predicts "what happens next?" at 2–3 checkpoints (the scored part).
 *
 * TEST CONTRACT: no Start button (autoStart). Click [data-testid="mech-quiz-start"] to enter the prediction
 * phase. Options are [data-testid="mech-opt-<i>"]; the right one carries data-correct="true".
 * Correct action: click the data-correct="true" option. Incorrect action: click any other option.
 * After an answer, [data-testid="mech-continue"] shows the next checkpoint; the last answer completes.
 */
import { useId, useMemo, useState } from "react";
import { ArrowRight, BrainCircuit, CheckCircle2, ChevronRight, CircleX, Eye } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi } from "../engine";
import { KitStyles, PlaybackBar, clip, cssId, norm, usePlayback } from "../part1-kit";

type A = ActivityOf<"mechanism">;

export const autoStart = true;

function checkpointCount(n: number) {
  return n >= 3 ? Math.max(2, Math.min(3, n - 1)) : Math.max(1, n - 1);
}
/** step indices (>=1) whose arrival the student must predict, spread across the mechanism */
function checkpointIndices(n: number) {
  const c = checkpointCount(n);
  if (c <= 1) return [Math.min(1, n - 1)];
  const out: number[] = [];
  for (let j = 0; j < c; j++) out.push(1 + Math.round((j * (n - 2)) / (c - 1)));
  return [...new Set(out)];
}

export const total = (a: A) => checkpointIndices(a.steps.length).length;

const W = 360;
const H = 232;

type StageNode = { key: string; label: string; x: number; y: number; w: number };

/** unique actors across all steps (or the steps themselves when no actors are given) */
function buildStage(a: A) {
  const keys: string[] = [];
  const labels: string[] = [];
  a.steps.forEach((s) =>
    s.actors.forEach((ac) => {
      const k = norm(ac);
      if (k && !keys.includes(k)) {
        keys.push(k);
        labels.push(ac.trim());
      }
    }),
  );
  const fallback = keys.length === 0;
  const names = fallback ? a.steps.map((s) => s.title) : labels;
  const N = names.length;
  const nodes: StageNode[] = names.map((label, i) => {
    const text = clip(label, 16);
    const w = Math.min(112, 22 + text.length * 6.1);
    let x: number;
    let y: number;
    if (N === 1) {
      x = W / 2;
      y = H / 2;
    } else if (N <= 6) {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / N;
      x = W / 2 + 132 * Math.cos(ang);
      y = H / 2 + 78 * Math.sin(ang);
    } else {
      const cols = 3;
      const rows = Math.ceil(N / cols);
      const r = Math.floor(i / cols);
      const c = r % 2 === 0 ? i % cols : cols - 1 - (i % cols);
      x = 62 + c * 118;
      y = rows === 1 ? H / 2 : 30 + (r * (H - 60)) / (rows - 1);
    }
    x = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, x));
    return { key: fallback ? `step-${i}` : keys[i], label, x, y, w };
  });
  const active = a.steps.map((s, i) => (fallback ? [i] : s.actors.map((ac) => keys.indexOf(norm(ac))).filter((k) => k >= 0)));
  return { nodes, active, fallback };
}

/** point where the segment centre→toward leaves a w×h box centred on `c` */
function edge(c: { x: number; y: number }, w: number, h: number, toward: { x: number; y: number }) {
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (!dx && !dy) return { x: c.x, y: c.y };
  const s = Math.min(dx ? w / 2 / Math.abs(dx) : Infinity, dy ? h / 2 / Math.abs(dy) : Infinity);
  return { x: c.x + dx * s, y: c.y + dy * s };
}

function arrowPath(from: StageNode, to: StageNode) {
  const p = edge(from, from.w + 6, 34, to);
  const q = edge(to, to.w + 10, 38, from);
  const mx = (p.x + q.x) / 2;
  const my = (p.y + q.y) / 2;
  // bow the curve slightly so arrows in both directions do not overlap
  const nx = -(q.y - p.y) * 0.18;
  const ny = (q.x - p.x) * 0.18;
  return `M${p.x.toFixed(1)},${p.y.toFixed(1)} Q${(mx + nx).toFixed(1)},${(my + ny).toFixed(1)} ${q.x.toFixed(1)},${q.y.toFixed(1)}`;
}

function Stage({ a, step, uid }: { a: A; step: number; uid: string }) {
  const { nodes, active } = useMemo(() => buildStage(a), [a]);
  const cur = active[step] ?? [];
  const prev = step > 0 ? active[step - 1] ?? [] : [];
  const lead = nodes[cur[0] ?? prev[prev.length - 1] ?? 0];
  const arrows: { d: string; key: string; handoff?: boolean }[] = [];
  for (let k = 0; k + 1 < cur.length; k++) arrows.push({ d: arrowPath(nodes[cur[k]], nodes[cur[k + 1]]), key: `${step}-${k}` });
  const handFrom = prev[prev.length - 1];
  if (handFrom !== undefined && cur[0] !== undefined && handFrom !== cur[0]) arrows.push({ d: arrowPath(nodes[handFrom], nodes[cur[0]]), key: `${step}-h`, handoff: true });
  const marker = `mech-arrow-${uid}`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`Mechanism stage, step ${step + 1}: ${a.steps[step]?.title ?? ""}`} data-testid="mech-stage">
      <defs>
        <marker id={marker} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="var(--teal)" />
        </marker>
        <radialGradient id={`${marker}-glow`}>
          <stop offset="0%" stopColor="var(--saffron)" stopOpacity="0.9" />
          <stop offset="100%" stopColor="var(--saffron)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="1" y="1" width={W - 2} height={H - 2} rx="16" fill="var(--sunken)" opacity="0.55" />
      {/* faint scaffold so the stage reads as one system */}
      {nodes.map((n, i) =>
        i + 1 < nodes.length ? (
          <line key={`s${i}`} x1={n.x} y1={n.y} x2={nodes[i + 1].x} y2={nodes[i + 1].y} stroke="var(--line)" strokeWidth="1" strokeDasharray="2 5" />
        ) : null,
      )}
      {arrows.map((ar) => (
        <path
          key={ar.key}
          d={ar.d}
          fill="none"
          stroke={ar.handoff ? "var(--plum)" : "var(--teal)"}
          strokeWidth={ar.handoff ? 2 : 2.6}
          className="flow-dash"
          markerEnd={`url(#${marker})`}
          opacity={ar.handoff ? 0.7 : 1}
        />
      ))}
      {nodes.map((n, i) => {
        const on = cur.includes(i);
        const was = !on && prev.includes(i);
        return (
          <g key={n.key} style={{ transition: "opacity .45s ease", opacity: on ? 1 : was ? 0.7 : 0.38 }}>
            {on && <rect x={n.x - n.w / 2} y={n.y - 15} width={n.w} height={30} rx="15" fill="var(--teal)" className="kit-pulse" opacity="0.35" />}
            <rect
              x={n.x - n.w / 2}
              y={n.y - 15}
              width={n.w}
              height={30}
              rx="15"
              fill={on ? "var(--teal-soft)" : "var(--surface)"}
              stroke={on ? "var(--teal)" : was ? "var(--plum)" : "var(--line)"}
              strokeWidth={on ? 2 : 1.3}
              style={{ transition: "fill .4s, stroke .4s" }}
            />
            <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="11" fontWeight={on ? 700 : 600} fill="var(--ink)">
              {clip(n.label, 16)}
            </text>
            <title>{n.label}</title>
          </g>
        );
      })}
      {/* travelling signal token */}
      {lead && (
        <g style={{ transform: `translate(${lead.x}px, ${lead.y - 23}px)`, transition: "transform .8s cubic-bezier(.45,.05,.3,1)" }} aria-hidden>
          <circle r="13" fill={`url(#${marker}-glow)`} />
          <circle r="6" fill="var(--saffron)" stroke="var(--surface)" strokeWidth="2" />
        </g>
      )}
      <text x={14} y={H - 12} fontSize="10" fontFamily="var(--font-mono)" fill="var(--muted)">
        STEP {step + 1}/{a.steps.length}
      </text>
    </svg>
  );
}

function StepCard({ a, i, reveal = true }: { a: A; i: number; reveal?: boolean }) {
  const s = a.steps[i];
  if (!s) return null;
  return (
    <div key={i} className="anim-rise rounded-2xl border border-line bg-surface p-3 sm:p-4" aria-live="polite">
      <div className="font-mono text-[12.5px] uppercase tracking-wider text-muted">
        Step {i + 1} of {a.steps.length}
      </div>
      <h4 className="mt-0.5 text-base font-bold [overflow-wrap:anywhere]">{s.title}</h4>
      {reveal && <p className="mt-1 text-[15px] [overflow-wrap:anywhere]">{s.detail}</p>}
      {s.actors.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {s.actors.map((ac) => (
            <span key={ac} className="rounded-full bg-teal-soft px-2 py-0.5 text-xs font-bold text-teal [overflow-wrap:anywhere]">
              {ac}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Mechanism({ a }: { a: A }) {
  const api = useActivityApi();
  const uid = cssId(useId());
  const n = a.steps.length;
  const cps = useMemo(() => checkpointIndices(n), [n]);
  const [phase, setPhase] = useState<"explore" | "predict" | "done">("explore");
  const [cp, setCp] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [results, setResults] = useState<boolean[]>([]);
  const pb = usePlayback({ count: n, baseMs: 2800, autoPlay: true, enabled: phase === "explore" });

  const target = cps[cp] ?? 1;
  const options = useMemo(() => {
    const others = shuffle(
      a.steps.map((_, i) => i).filter((i) => i !== target && i !== target - 1 && norm(a.steps[i].title) !== norm(a.steps[target]?.title ?? "")),
      api.round * 31 + cp + 5,
    ).slice(0, 3);
    return shuffle([target, ...others], api.round * 7 + cp + 1);
  }, [a.steps, target, cp, api.round]);

  const stageStep = phase === "explore" ? pb.index : phase === "predict" ? (choice === null ? target - 1 : target) : n - 1;

  const startPredict = () => {
    pb.pause();
    setPhase("predict");
    setCp(0);
    setChoice(null);
  };

  const answer = (opt: number) => {
    if (choice !== null) return;
    setChoice(opt);
    const ok = opt === target;
    const before = a.steps[target - 1];
    const next = a.steps[target];
    if (ok) api.correct(`Right — after “${before.title}” comes “${next.title}”. ${next.detail}`);
    else
      api.wrong(
        `Not quite — “${a.steps[opt].title}” ${opt < target ? "happens earlier in the mechanism" : "comes later"}. After “${before.title}” the next step is “${next.title}”: ${next.detail}`,
      );
    const res = [...results, ok];
    setResults(res);
    api.step(res.length);
    if (cp === cps.length - 1) {
      setPhase("done");
      api.complete();
    }
  };

  const nextCheckpoint = () => {
    setCp((c) => c + 1);
    setChoice(null);
  };

  return (
    <div className="space-y-3" data-phase={phase}>
      <KitStyles />
      <div className="overflow-hidden rounded-2xl border border-line">
        <Stage a={a} step={stageStep} uid={uid} />
      </div>

      {phase === "explore" && (
        <>
          <PlaybackBar pb={pb} prefix="mech" label="Mechanism playback" />
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Jump to step">
            {a.steps.map((s, i) => (
              <button
                key={i}
                type="button"
                onClick={() => pb.goTo(i)}
                aria-label={`Go to step ${i + 1}: ${s.title}`}
                aria-current={pb.index === i ? "step" : undefined}
                data-testid={`mech-step-${i}`}
                className={`grid min-h-[44px] min-w-[44px] place-items-center rounded-xl border font-mono text-sm font-bold transition-colors ${
                  pb.index === i ? "border-teal bg-teal text-white" : i < pb.index ? "border-teal bg-teal-soft text-teal" : "border-line bg-surface text-muted"
                }`}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <StepCard a={a} i={pb.index} />
          <div className={`flex flex-wrap items-center gap-2 rounded-2xl border p-3 ${pb.atEnd ? "border-teal bg-teal-soft/60" : "border-dashed border-line"}`}>
            <BrainCircuit size={18} className="text-teal" aria-hidden />
            <p className="min-w-0 flex-[1_1_12rem] text-sm">
              {pb.atEnd ? "You have seen the whole mechanism. Can you predict it without the animation?" : `Watch the steps, then test yourself on ${cps.length} “what happens next?” predictions.`}
            </p>
            <button type="button" className={`btn ${pb.atEnd ? "btn-primary" : "btn-ghost"}`} onClick={startPredict} data-testid="mech-quiz-start">
              Predict next steps <ArrowRight size={16} aria-hidden />
            </button>
          </div>
        </>
      )}

      {phase !== "explore" && (
        <div className="flex flex-wrap gap-1.5" aria-label="Prediction checkpoints">
          {cps.map((_, j) => (
            <span
              key={j}
              className={`inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 text-xs font-bold ${
                results[j] === true ? "border-ok text-ok" : results[j] === false ? "border-bad text-bad" : j === cp ? "border-teal bg-teal-soft text-teal" : "border-line text-muted"
              }`}
            >
              {results[j] === true ? <CheckCircle2 size={13} /> : results[j] === false ? <CircleX size={13} /> : null}
              Prediction {j + 1}
            </span>
          ))}
        </div>
      )}

      {phase === "predict" && (
        <div className="space-y-3" key={cp}>
          <div className="anim-rise rounded-2xl border border-line bg-sunken/60 p-3">
            <div className="font-mono text-[12.5px] uppercase tracking-wider text-muted">So far — step {target} of {n}</div>
            <p className="font-bold [overflow-wrap:anywhere]">{a.steps[target - 1].title}</p>
            <p className="mt-0.5 text-sm text-muted [overflow-wrap:anywhere]">{a.steps[target - 1].detail}</p>
          </div>
          <p className="font-display text-lg font-bold">What happens next?</p>
          <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Prediction options">
            {options.map((o, i) => {
              const st = choice === null ? undefined : o === target ? "correct" : o === choice ? "wrong" : "dim";
              return (
                <button
                  key={o}
                  type="button"
                  className="option"
                  data-state={st}
                  data-testid={`mech-opt-${i}`}
                  data-correct={o === target ? "true" : undefined}
                  disabled={choice !== null}
                  onClick={() => answer(o)}
                >
                  <span className="font-mono text-xs font-bold text-muted">{String.fromCharCode(65 + i)}</span>
                  <span className="[overflow-wrap:anywhere]">{a.steps[o].title}</span>
                </button>
              );
            })}
          </div>
          {choice !== null && (
            <>
              <StepCard a={a} i={target} />
              <button type="button" className="btn btn-primary" onClick={nextCheckpoint} data-testid="mech-continue" autoFocus>
                Next prediction <ChevronRight size={16} aria-hidden />
              </button>
            </>
          )}
        </div>
      )}

      {phase === "done" && (
        <div className="anim-rise space-y-2 rounded-2xl border border-line p-3" data-testid="mech-summary">
          <div className="flex items-center gap-2 font-bold">
            <Eye size={18} className="text-teal" aria-hidden /> The full mechanism
          </div>
          <ol className="space-y-1.5">
            {a.steps.map((s, i) => {
              const j = cps.indexOf(i);
              return (
                <li key={i} className="flex gap-2 text-sm">
                  <span className="grid size-6 shrink-0 place-items-center rounded-md bg-sunken font-mono text-[12.5px] font-bold">{i + 1}</span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <strong>{s.title}</strong> — {s.detail}
                    {j >= 0 && (
                      <span className={`ml-1 font-bold ${results[j] ? "text-ok" : "text-bad"}`}>{results[j] ? "✓ predicted" : "✗ missed"}</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
