"use client";
/**
 * #5 Life-cycle / pathway explorer — a token travels around the cycle (or along the snake-shaped pathway).
 * It stops at checkpoint stages: the checkpoint question must be answered before the token can move on.
 * If the data has no checkpoints, the walk-through is followed by a "what is the next stage?" round where
 * every answer moves the token one stage further.
 *
 * TEST CONTRACT: after Start, step the token with [data-testid="pw-next"] until a question appears
 * (or click [data-testid="pw-quiz-start"] when the pathway has no checkpoints). Answer buttons are
 * [data-testid="pw-opt-<i>"]; the right one has data-correct="true".
 * Correct action: click the data-correct="true" option. Incorrect action: click any other option.
 */
import { useId, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, CircleX, Flag, RefreshCcw } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi } from "../engine";
import { KitStyles, PlaybackBar, clip, cssId, usePlayback } from "../part1-kit";

type A = ActivityOf<"pathway">;

export const total = (a: A) => {
  const cps = a.nodes.filter((n) => n.checkpoint).length;
  return cps || a.nodes.length;
};

const W = 360;
type Anchor = "start" | "middle" | "end";

function geometry(a: A) {
  const N = a.nodes.length;
  if (a.cyclic) {
    const H = 300;
    const cx = 180;
    const cy = 146;
    const r = 108;
    const pts = a.nodes.map((_, i) => {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / N;
      return { x: cx + r * Math.cos(ang), y: cy + r * Math.sin(ang), anchor: "middle" as Anchor };
    });
    return { H, pts, cx, cy, r };
  }
  const cols = Math.min(N, 3);
  const rows = Math.ceil(N / cols);
  const H = 40 + (rows - 1) * 92 + 56;
  const pts = a.nodes.map((_, i) => {
    const row = Math.floor(i / cols);
    const c = row % 2 === 0 ? i % cols : cols - 1 - (i % cols);
    // outer columns anchor their labels inwards so they never clip at the stage edge
    const anchor: Anchor = cols < 3 ? "middle" : c === 0 ? "start" : c === cols - 1 ? "end" : "middle";
    return { x: cols === 1 ? W / 2 : 52 + (c * (W - 104)) / (cols - 1), y: 40 + row * 92, anchor };
  });
  return { H, pts, cx: 0, cy: 0, r: 0 };
}

type QState = { choice: number | null };

export default function Pathway({ a }: { a: A }) {
  const api = useActivityApi();
  const uid = cssId(useId());
  const N = a.nodes.length;
  const cps = useMemo(() => a.nodes.map((n, i) => (n.checkpoint ? i : -1)).filter((i) => i >= 0), [a.nodes]);
  const mode: "checkpoint" | "next" = cps.length ? "checkpoint" : "next";
  const geo = useMemo(() => geometry(a), [a]);

  // checkpoint answers: node index -> chosen option
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [phase, setPhase] = useState<"explore" | "quiz" | "done">("explore");
  // "next stage" quiz
  const [q, setQ] = useState(0);
  const [qResults, setQResults] = useState<boolean[]>([]);
  const [last, setLast] = useState<QState>({ choice: null });

  const blockedAt = (i: number) => mode === "checkpoint" && cps.includes(i) && answers[i] === undefined;
  const pb = usePlayback({ count: N, baseMs: 2400, autoPlay: true, loop: a.cyclic, enabled: phase !== "quiz", blockedAt });
  const showPlayer = phase === "explore" || (phase === "done" && mode === "checkpoint");

  // quiz geometry: which node the token sits on
  const quizAnswerNode = (j: number) => (a.cyclic ? (j + 1) % N : j);
  const quizFromNode = (j: number) => (a.cyclic ? j : j - 1); // -1 = before the start (linear)
  const tokenPos =
    phase === "explore" || (phase === "done" && mode === "checkpoint")
      ? pb.pos
      : phase === "quiz"
        ? last.choice === null
          ? quizFromNode(q)
          : a.cyclic
            ? q + 1
            : q
        : a.cyclic
          ? N
          : N - 1;
  const tokenNode = ((tokenPos % N) + N) % N;
  const tokenHidden = phase === "quiz" && tokenPos < 0;

  const quizOptions = useMemo(() => {
    if (mode !== "next" || q >= N) return [];
    const ans = quizAnswerNode(q);
    const from = quizFromNode(q);
    const others = shuffle(
      a.nodes.map((_, i) => i).filter((i) => i !== ans && i !== from),
      api.round * 17 + q,
    ).slice(0, 3);
    return shuffle([ans, ...others], api.round * 3 + q + 2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, q, N, a.nodes, api.round, a.cyclic]);

  const answerCheckpoint = (node: number, opt: number) => {
    const cp = a.nodes[node].checkpoint;
    if (!cp || answers[node] !== undefined) return;
    const ok = opt === cp.answer;
    if (ok) api.correct(`Checkpoint cleared — ${cp.explanation}`);
    else api.wrong(`Not quite — the answer is “${cp.options[cp.answer]}”. ${cp.explanation}`);
    const next = { ...answers, [node]: opt };
    setAnswers(next);
    const n = Object.keys(next).length;
    api.step(n);
    if (n === cps.length) {
      api.complete();
      setPhase("done");
    }
  };

  const answerQuiz = (opt: number) => {
    if (last.choice !== null || phase !== "quiz") return;
    const ans = quizAnswerNode(q);
    const ok = opt === ans;
    const from = quizFromNode(q);
    const target = a.nodes[ans];
    const lead = from < 0 ? "The pathway begins with" : `After “${a.nodes[from].label}” comes`;
    if (ok) api.correct(`Yes — ${lead.charAt(0).toLowerCase() + lead.slice(1)} “${target.label}”. ${target.detail}`);
    else api.wrong(`Not quite — “${a.nodes[opt].label}” is not next. ${lead} “${target.label}”: ${target.detail}`);
    const res = [...qResults, ok];
    setQResults(res);
    setLast({ choice: opt });
    api.step(res.length);
    if (res.length === N) {
      api.complete();
      setPhase("done");
    }
  };

  const nextQuestion = () => {
    setQ((x) => x + 1);
    setLast({ choice: null });
  };

  const startQuiz = () => {
    pb.pause();
    setPhase("quiz");
    setQ(0);
    setLast({ choice: null });
  };

  const node = a.nodes[tokenNode];
  const cp = phase !== "quiz" && node?.checkpoint;
  const marker = `pw-arrow-${uid}`;

  // token transform: rotate around the ring for cycles (follows the arc), translate for linear paths
  const p = geo.pts[tokenNode];
  const tokenStyle: React.CSSProperties = a.cyclic
    ? { transform: `rotate(${(tokenPos * 360) / N}deg)`, transformOrigin: `${geo.cx}px ${geo.cy}px`, transition: "transform .9s cubic-bezier(.45,.05,.3,1)" }
    : { transform: `translate(${p.x}px, ${p.y}px)`, transition: "transform .9s cubic-bezier(.45,.05,.3,1)" };

  const answeredCount = Object.keys(answers).length;
  const nodeDone = (i: number) => (mode === "checkpoint" ? answers[i] !== undefined : phase === "done" || qResults[a.cyclic ? (i - 1 + N) % N : i] !== undefined);

  return (
    <div className="space-y-3" data-phase={phase} data-mode={mode}>
      <KitStyles />
      <div className="overflow-hidden rounded-2xl border border-line bg-sunken/40">
        <svg viewBox={`0 0 ${W} ${geo.H}`} className="block h-auto w-full" role="img" aria-label={`${a.cyclic ? "Cycle" : "Pathway"} with ${N} stages; token at stage ${tokenNode + 1}: ${node?.label ?? ""}`} data-testid="pw-stage">
          <defs>
            <marker id={marker} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--muted)" />
            </marker>
          </defs>
          {a.cyclic && <circle cx={geo.cx} cy={geo.cy} r={geo.r} fill="none" stroke="var(--line)" strokeWidth="6" />}
          {a.cyclic && (
            <g aria-hidden>
              <RefreshCcw x={geo.cx - 14} y={geo.cy - 26} width={28} height={28} color="var(--teal)" />
              <text x={geo.cx} y={geo.cy + 18} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--muted)">
                {clip(a.concept || a.title, 22)}
              </text>
            </g>
          )}
          {geo.pts.map((pt, i) => {
            const j = i + 1 < N ? i + 1 : a.cyclic ? 0 : -1;
            if (j < 0) return null;
            const q2 = geo.pts[j];
            const dx = q2.x - pt.x;
            const dy = q2.y - pt.y;
            const len = Math.hypot(dx, dy) || 1;
            const sx = pt.x + (dx / len) * 20;
            const sy = pt.y + (dy / len) * 20;
            const ex = q2.x - (dx / len) * 22;
            const ey = q2.y - (dy / len) * 22;
            const live = tokenNode === i && !tokenHidden;
            return (
              <line
                key={i}
                x1={sx}
                y1={sy}
                x2={ex}
                y2={ey}
                stroke={live ? "var(--teal)" : "var(--muted)"}
                strokeOpacity={live ? 1 : 0.45}
                strokeWidth={live ? 2.5 : 1.6}
                className={live ? "flow-dash" : undefined}
                markerEnd={`url(#${marker})`}
              />
            );
          })}
          {geo.pts.map((pt, i) => {
            const here = i === tokenNode && !tokenHidden;
            const hasCp = !!a.nodes[i].checkpoint;
            const ans = answers[i];
            const cpOk = hasCp && ans !== undefined ? ans === a.nodes[i].checkpoint!.answer : undefined;
            const done = nodeDone(i);
            return (
              <g key={i}>
                {here && <circle cx={pt.x} cy={pt.y} r={17} fill="var(--teal)" opacity="0.3" className="kit-pulse" />}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={17}
                  fill={here ? "var(--teal)" : done ? "var(--teal-soft)" : "var(--surface)"}
                  stroke={here || done ? "var(--teal)" : "var(--line)"}
                  strokeWidth={2}
                  style={{ transition: "fill .4s, stroke .4s" }}
                />
                <text x={pt.x} y={pt.y + 4} textAnchor="middle" fontSize="12" fontWeight="800" fill={here ? "#fff" : "var(--ink)"} fontFamily="var(--font-mono)">
                  {i + 1}
                </text>
                {hasCp && (
                  <g transform={`translate(${pt.x + 12}, ${pt.y - 20})`}>
                    <circle r={8} fill={cpOk === undefined ? "var(--saffron)" : cpOk ? "var(--ok)" : "var(--bad)"} />
                    <text y={3.5} textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff">
                      {cpOk === undefined ? "?" : cpOk ? "✓" : "✗"}
                    </text>
                  </g>
                )}
                <text
                  x={pt.x + (pt.anchor === "start" ? -17 : pt.anchor === "end" ? 17 : 0)}
                  y={pt.y + 32}
                  textAnchor={pt.anchor}
                  fontSize="10.5"
                  fontWeight={here ? 800 : 600}
                  fill="var(--ink)"
                >
                  {clip(a.nodes[i].label, a.cyclic ? 15 : 17)}
                </text>
                <title>{a.nodes[i].label}</title>
              </g>
            );
          })}
          {!tokenHidden && (
            <g style={tokenStyle} aria-hidden>
              {a.cyclic ? (
                <g transform={`translate(${geo.cx}, ${geo.cy - geo.r})`}>
                  <circle r={8} cy={-24} fill="var(--saffron)" stroke="var(--surface)" strokeWidth="2.5" />
                  <path d="M-4,-14 L4,-14 L0,-8 z" fill="var(--saffron)" />
                </g>
              ) : (
                <g>
                  <circle r={8} cy={-26} fill="var(--saffron)" stroke="var(--surface)" strokeWidth="2.5" />
                  <path d="M-4,-16 L4,-16 L0,-10 z" fill="var(--saffron)" />
                </g>
              )}
            </g>
          )}
        </svg>
      </div>

      {showPlayer && <PlaybackBar pb={pb} prefix="pw" label="Pathway playback" />}

      {phase !== "quiz" && node && (
        <div key={tokenNode} className="anim-rise space-y-2 rounded-2xl border border-line bg-surface p-3 sm:p-4" data-testid="pw-card">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[12.5px] uppercase tracking-wider text-muted">
              Stage {tokenNode + 1} of {N}
            </span>
            {node.checkpoint && (
              <span className="inline-flex items-center gap-1 rounded-full bg-saffron-soft px-2 py-0.5 text-[12.5px] font-bold text-saffron">
                <Flag size={12} aria-hidden /> Checkpoint
              </span>
            )}
          </div>
          <h4 className="text-base font-bold [overflow-wrap:anywhere]">{node.label}</h4>
          <p className="text-[15px] [overflow-wrap:anywhere]">{node.detail}</p>
          {cp && (
            <div className="space-y-2 rounded-xl border border-saffron/50 bg-saffron-soft/40 p-3" data-testid="pw-checkpoint">
              <p className="font-bold [overflow-wrap:anywhere]">{cp.q}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {cp.options.map((o, i) => {
                  const chosen = answers[tokenNode];
                  const st = chosen === undefined ? undefined : i === cp.answer ? "correct" : i === chosen ? "wrong" : "dim";
                  return (
                    <button
                      key={i}
                      type="button"
                      className="option"
                      data-state={st}
                      disabled={chosen !== undefined}
                      data-testid={`pw-opt-${i}`}
                      data-correct={i === cp.answer ? "true" : undefined}
                      onClick={() => answerCheckpoint(tokenNode, i)}
                    >
                      <span className="font-mono text-xs font-bold text-muted">{String.fromCharCode(65 + i)}</span>
                      <span className="[overflow-wrap:anywhere]">{o}</span>
                    </button>
                  );
                })}
              </div>
              {answers[tokenNode] === undefined ? (
                <p className="text-xs font-semibold text-saffron">The token waits here until you answer.</p>
              ) : (
                <p className="anim-rise rounded-lg bg-surface px-3 py-2 text-sm">{cp.explanation}</p>
              )}
            </div>
          )}
        </div>
      )}

      {phase === "explore" && mode === "checkpoint" && (
        <p className="text-sm text-muted">
          Checkpoints cleared: {answeredCount}/{cps.length} — use Play or Step forward to move the token.
        </p>
      )}
      {phase === "explore" && mode === "next" && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-line p-3">
          <p className="min-w-0 flex-[1_1_12rem] text-sm">Follow the token, then predict each next stage yourself.</p>
          <button type="button" className="btn btn-primary" onClick={startQuiz} data-testid="pw-quiz-start">
            Predict the stages <ArrowRight size={16} aria-hidden />
          </button>
        </div>
      )}

      {phase === "quiz" && (
        <div key={q} className="anim-rise space-y-2 rounded-2xl border border-teal/40 bg-teal-soft/40 p-3" data-testid="pw-quiz">
          <div className="font-mono text-[12.5px] uppercase tracking-wider text-teal">
            Stage {q + 1} of {N}
          </div>
          <p className="font-display text-lg font-bold [overflow-wrap:anywhere]">
            {quizFromNode(q) < 0 ? "Where does this pathway start?" : `From “${a.nodes[quizFromNode(q)].label}”, what is the next stage?`}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {quizOptions.map((o, i) => {
              const ans = quizAnswerNode(q);
              const st = last.choice === null ? undefined : o === ans ? "correct" : o === last.choice ? "wrong" : "dim";
              return (
                <button
                  key={o}
                  type="button"
                  className="option"
                  data-state={st}
                  disabled={last.choice !== null}
                  data-testid={`pw-opt-${i}`}
                  data-correct={o === ans ? "true" : undefined}
                  onClick={() => answerQuiz(o)}
                >
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-sunken font-mono text-[12.5px] font-bold">{o + 1}</span>
                  <span className="[overflow-wrap:anywhere]">{a.nodes[o].label}</span>
                </button>
              );
            })}
          </div>
          {last.choice !== null && q + 1 < N && (
            <button type="button" className="btn btn-primary" onClick={nextQuestion} data-testid="pw-continue" autoFocus>
              Move on <ArrowRight size={16} aria-hidden />
            </button>
          )}
        </div>
      )}

      {phase === "done" && (
        <div className="anim-rise flex items-start gap-2 rounded-2xl border border-line p-3 text-sm" data-testid="pw-summary">
          {(mode === "checkpoint" ? cps.every((i) => answers[i] === a.nodes[i].checkpoint!.answer) : qResults.every(Boolean)) ? (
            <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-ok" aria-hidden />
          ) : (
            <CircleX size={18} className="mt-0.5 shrink-0 text-saffron" aria-hidden />
          )}
          <span>
            {a.cyclic ? "Cycle" : "Pathway"} complete — {mode === "checkpoint" ? `${cps.filter((i) => answers[i] === a.nodes[i].checkpoint!.answer).length}/${cps.length} checkpoints right first time.` : `${qResults.filter(Boolean).length}/${N} stages predicted.`} You can keep stepping through it above.
          </span>
        </div>
      )}
    </div>
  );
}
