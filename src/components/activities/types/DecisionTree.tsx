"use client";
/**
 * #12 Interactive decision tree — walk down the branches one decision at a time. The path you took grows as
 * a breadcrumb trail and a vertical trunk. Wrong branches are dead ends: you get feedback and must back up
 * (or tap an earlier breadcrumb to rewind). Reaching a correct conclusion completes the tree.
 * Each decision scores once, on the first try.
 *
 * TEST CONTRACT: after Start, the current node's branches are [data-testid="dt-opt-<i>"] with
 * data-correct="true" (good branch) or data-correct="false" (dead end). Correct action: click a
 * data-correct="true" branch. Incorrect action: click a data-correct="false" branch (then
 * [data-testid="dt-back"] backs up).
 */
import { useMemo, useState } from "react";
import { CornerUpLeft, Flag, GitBranch, MapPin, OctagonX } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { useActivityApi } from "../engine";
import { KitStyles } from "../part1-kit";

type A = ActivityOf<"decisionTree">;
type Node = A["nodes"][number];
type Opt = Node["options"][number];

const good = (o: Opt) => o.correct !== false;

function nodeMap(a: A) {
  return new Map(a.nodes.map((n) => [n.id, n] as const));
}
function isTerminal(o: Opt, map: Map<string, Node>) {
  return !!o.result || !o.next || !map.has(o.next);
}

/** number of correct decisions on the shortest correct route from start to a correct conclusion */
function bestDepth(a: A) {
  const map = nodeMap(a);
  const start = map.get(a.start) ?? a.nodes[0];
  if (!start) return 1;
  const seen = new Set([start.id]);
  const queue: { n: Node; d: number }[] = [{ n: start, d: 0 }];
  while (queue.length) {
    const { n, d } = queue.shift()!;
    for (const o of n.options) {
      if (!good(o)) continue;
      if (isTerminal(o, map)) return d + 1;
      if (!seen.has(o.next!)) {
        seen.add(o.next!);
        queue.push({ n: map.get(o.next!)!, d: d + 1 });
      }
    }
  }
  return 1;
}

export const total = (a: A) => Math.max(1, bestDepth(a));

export default function DecisionTree({ a }: { a: A }) {
  const api = useActivityApi();
  const map = useMemo(() => nodeMap(a), [a]);
  const max = useMemo(() => total(a), [a]);
  const startNode = map.get(a.start) ?? a.nodes[0];
  const [path, setPath] = useState<{ node: string; choice: number }[]>([]);
  const [dead, setDead] = useState<number | null>(null);
  const [missed, setMissed] = useState<Set<string>>(new Set());
  const [scored, setScored] = useState<Set<string>>(new Set());
  const [points, setPoints] = useState(0);
  const [result, setResult] = useState<{ text: string; via: string } | null>(null);

  const nodeAt = (k: number): Node => {
    if (k === 0) return startNode;
    const step = path[k - 1];
    const n = map.get(step.node)!;
    return map.get(n.options[step.choice].next!) ?? startNode;
  };
  const current = nodeAt(path.length);

  const choose = (i: number) => {
    if (result || dead !== null) return;
    const o = current.options[i];
    if (!good(o)) {
      setMissed((m) => new Set(m).add(current.id));
      setDead(i);
      api.wrong(`“${o.label}” is a wrong turn${o.result ? ` — it leads to: ${o.result.trim().replace(/[.\s]+$/, "")}` : ""}. Back up and reconsider: ${current.prompt}`);
      api.step(Math.min(max, path.length));
      return;
    }
    const terminal = isTerminal(o, map);
    const nextNode = terminal ? null : map.get(o.next!)!;
    const msg = terminal ? `Correct conclusion: ${o.result ?? o.label}` : `Good call — “${o.label}”. Next: ${nextNode!.prompt}`;
    const award = !scored.has(current.id) && !missed.has(current.id) && points < max;
    if (award) {
      api.correct(msg);
      setPoints((p) => p + 1);
      setScored((s) => new Set(s).add(current.id));
    } else api.info(`${msg}${missed.has(current.id) ? " (no point for this step — it needed a retry)" : ""}`);
    if (terminal) {
      setResult({ text: o.result ?? o.label, via: o.label });
      api.step(max);
      api.complete();
    } else {
      setPath([...path, { node: current.id, choice: i }]);
      api.step(Math.min(max, path.length + 1));
    }
  };

  const rewind = (k: number) => {
    if (result) return;
    setPath(path.slice(0, k));
    setDead(null);
  };

  return (
    <div className="space-y-3" data-phase={result ? "done" : dead !== null ? "dead-end" : "deciding"}>
      <KitStyles />
      {/* breadcrumb trail */}
      <nav aria-label="Decision path" className="flex flex-wrap items-center gap-1" data-testid="dt-trail">
        <button
          type="button"
          onClick={() => rewind(0)}
          disabled={!!result || path.length === 0}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-line bg-surface px-2.5 text-xs font-bold disabled:cursor-default"
          aria-label="Rewind to the start"
        >
          <MapPin size={13} className="text-saffron" aria-hidden /> Start
        </button>
        {path.map((s, k) => {
          const n = map.get(s.node)!;
          return (
            <span key={k} className="inline-flex max-w-full items-center gap-1">
              <span className="text-muted" aria-hidden>
                ›
              </span>
              <button
                type="button"
                onClick={() => rewind(k + 1)}
                disabled={!!result || k + 1 === path.length}
                className="inline-flex min-h-[44px] max-w-full items-center rounded-xl border border-saffron/50 bg-saffron-soft px-2.5 text-left text-xs font-bold [overflow-wrap:anywhere] disabled:cursor-default"
                aria-label={`Rewind to after: ${n.options[s.choice].label}`}
              >
                {n.options[s.choice].label}
              </button>
            </span>
          );
        })}
        {dead !== null && (
          <span className="inline-flex items-center gap-1">
            <span className="text-muted" aria-hidden>
              ›
            </span>
            <span className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-bad bg-coral-soft px-2.5 text-xs font-bold text-bad [overflow-wrap:anywhere]">
              <OctagonX size={13} aria-hidden /> {current.options[dead].label}
            </span>
          </span>
        )}
        {result && (
          <span className="inline-flex items-center gap-1">
            <span className="text-muted" aria-hidden>
              ›
            </span>
            <span className="inline-flex min-h-[32px] items-center gap-1 rounded-xl bg-ok px-2.5 text-xs font-bold text-white [overflow-wrap:anywhere]">
              <Flag size={13} aria-hidden /> {result.via}
            </span>
          </span>
        )}
      </nav>

      {/* trunk of decisions already made */}
      {path.length > 0 && (
        <ol className="relative space-y-2 border-l-2 border-saffron/60 pl-4" aria-label="Decisions so far">
          {path.map((s, k) => {
            const n = map.get(s.node)!;
            return (
              <li key={k} className="relative text-sm">
                <span className="absolute -left-[23px] top-1 size-3 rounded-full border-2 border-surface bg-saffron" aria-hidden />
                <span className="block text-muted [overflow-wrap:anywhere]">{n.prompt}</span>
                <span className="font-bold [overflow-wrap:anywhere]">→ {n.options[s.choice].label}</span>
              </li>
            );
          })}
        </ol>
      )}

      {!result && (
        <div key={`${current.id}-${path.length}`} className="anim-rise space-y-3 rounded-2xl border-2 border-saffron/50 bg-surface p-3 sm:p-4" data-testid="dt-node" data-missed={missed.has(current.id) ? "true" : "false"}>
          <div className="font-mono text-[12.5px] uppercase tracking-wider text-saffron">Decision {path.length + 1}</div>
          <p className="font-display text-lg font-bold [overflow-wrap:anywhere]">{current.prompt}</p>
          <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Branches">
            {current.options.map((o, i) => {
              const st = dead === null ? undefined : i === dead ? "wrong" : "dim";
              return (
                <button
                  key={i}
                  type="button"
                  className="option !items-center"
                  data-state={st}
                  disabled={dead !== null}
                  onClick={() => choose(i)}
                  data-testid={`dt-opt-${i}`}
                  data-correct={good(o) ? "true" : "false"}
                  data-terminal={isTerminal(o, map) ? "true" : "false"}
                >
                  <GitBranch size={16} className="shrink-0 text-saffron" aria-hidden />
                  <span className="[overflow-wrap:anywhere]">{o.label}</span>
                </button>
              );
            })}
          </div>
          {dead !== null && (
            <div className="anim-pop flex flex-wrap items-start gap-2 rounded-xl border border-bad/50 bg-coral-soft/60 p-3" data-testid="dt-deadend">
              <OctagonX size={18} className="mt-0.5 shrink-0 text-bad" aria-hidden />
              <p className="min-w-0 flex-[1_1_12rem] text-sm [overflow-wrap:anywhere]">
                <strong>Dead end.</strong> {current.options[dead].result ? `This branch leads to: ${current.options[dead].result}` : "This branch does not fit the findings."}
              </p>
              <button type="button" className="btn btn-primary" onClick={() => setDead(null)} data-testid="dt-back" autoFocus>
                <CornerUpLeft size={16} aria-hidden /> Back up
              </button>
            </div>
          )}
        </div>
      )}

      {result && (
        <div className="anim-rise flex items-start gap-3 rounded-2xl border-2 border-ok bg-[color-mix(in_oklab,var(--ok)_10%,var(--surface))] p-3 sm:p-4" data-testid="dt-result">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ok text-white">
            <Flag size={20} aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="font-mono text-[12.5px] uppercase tracking-wider text-ok">Conclusion reached</div>
            <p className="font-display text-lg font-bold [overflow-wrap:anywhere]">{result.text}</p>
            <p className="mt-1 text-sm text-muted">
              {path.length + 1} decision{path.length ? "s" : ""} · {missed.size ? `${missed.size} dead end${missed.size > 1 ? "s" : ""} along the way` : "no dead ends — clean run"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
