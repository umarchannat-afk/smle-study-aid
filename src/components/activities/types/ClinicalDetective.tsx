"use client";
/**
 * #16 Clinical detective — clues are unsealed one at a time; the student may name the
 * diagnosis at any moment. Solving with fewer clues earns more stars. A wrong guess
 * costs a clue (the next one is unsealed as a penalty); with no clues left to pay, the
 * case goes cold. One point per case solved.
 *
 * TEST CONTRACT:
 *  - options: [data-testid="cd-opt-<i>"], the right one has data-correct="true".
 *  - correct: click the enabled [data-correct="true"] option -> score +1 (then [data-testid="cd-next"] for the next case).
 *  - wrong:   click an enabled cd-opt-* without data-correct -> feedback kind "wrong" (case stays open while clues remain).
 *  - [data-testid="cd-reveal"] unseals the next clue (not scored).
 */
import { useEffect, useRef, useState } from "react";
import { ArrowRight, FileSearch, Lock, Search, Star } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { useActivityApi } from "../engine";

type A = ActivityOf<"clinicalDetective">;
export const total = (a: A) => a.cases.length;

type Status = "open" | "solved" | "cold";

export default function ClinicalDetective({ a }: { a: A }) {
  const api = useActivityApi();
  const [ci, setCi] = useState(0);
  const [revealed, setRevealed] = useState(1);
  const [eliminated, setEliminated] = useState<Set<number>>(() => new Set());
  const [status, setStatus] = useState<Status>("open");
  const [stars, setStars] = useState<number[]>([]);
  const c = a.cases[ci];
  const maxStars = c.clues.length;
  const potential = maxStars - revealed + 1;
  const closed = ci + (status === "open" ? 0 : 1);
  const last = ci === a.cases.length - 1;
  const nextRef = useRef<HTMLButtonElement>(null);
  const boardRef = useRef<HTMLOListElement>(null);

  // keep keyboard focus useful: Next after a verdict, the clue board when a new case opens
  useEffect(() => {
    if (status !== "open") nextRef.current?.focus({ preventScroll: true });
  }, [status]);
  useEffect(() => {
    if (ci > 0) boardRef.current?.focus({ preventScroll: true });
  }, [ci]);

  const reveal = () => {
    if (status !== "open" || revealed >= c.clues.length) return;
    setRevealed(revealed + 1);
  };

  const guess = (i: number) => {
    if (status !== "open" || eliminated.has(i)) return;
    if (i === c.answer) {
      setStatus("solved");
      setStars((s) => [...s, potential]);
      api.correct(
        `Case solved with ${revealed} clue${revealed > 1 ? "s" : ""} — ${potential}★. ${c.options[c.answer]}: ${c.explanation}`,
      );
      api.step(ci + 1);
      if (last) api.complete();
      return;
    }
    const elim = new Set(eliminated).add(i);
    setEliminated(elim);
    if (revealed < c.clues.length) {
      setRevealed(revealed + 1);
      api.wrong(`Not "${c.options[i]}" — it doesn't explain all the clues. That guess cost you a clue: clue ${revealed + 1} is now unsealed (−1★).`);
      api.step(ci);
    } else {
      setStatus("cold");
      setStars((s) => [...s, 0]);
      api.wrong(`The case went cold — no clues left to pay for that guess. The diagnosis was "${c.options[c.answer]}". ${c.explanation}`);
      api.step(ci + 1);
      if (last) api.complete();
    }
  };

  const next = () => {
    if (last) return;
    setCi(ci + 1);
    setRevealed(1);
    setEliminated(new Set());
    setStatus("open");
  };

  return (
    <div className="space-y-4" data-testid="cd-case" data-case={ci}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="chip chip-saffron">
          <FileSearch size={13} aria-hidden /> Case {ci + 1} of {a.cases.length}
        </span>
        <div className="flex items-center gap-1" aria-label={status === "open" ? `Solve now for ${potential} of ${maxStars} stars` : `Earned ${stars[ci] ?? 0} stars`}>
          {Array.from({ length: maxStars }, (_, k) => {
            const lit = status === "open" ? k < potential : k < (stars[ci] ?? 0);
            return <Star key={k} size={18} aria-hidden className={`transition-all ${lit ? "fill-saffron text-saffron" : "text-line"}`} />;
          })}
          <span className="ml-1 text-xs text-muted">{status === "open" ? "solve now" : "earned"}</span>
        </div>
      </div>

      {/* clue board */}
      <ol ref={boardRef} tabIndex={-1} className="grid gap-2 outline-none sm:grid-cols-2" aria-label={`Clues for case ${ci + 1}`}>
        {c.clues.map((clue, k) => {
          const open = k < revealed;
          return (
            <li key={k}>
              {open ? (
                <div className="anim-rise flex h-full min-h-[52px] items-start gap-2 rounded-xl border-l-4 border-saffron bg-saffron-soft/60 px-3 py-2 text-[15px]" data-testid={`cd-clue-${k}`}>
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-saffron font-mono text-xs font-bold text-white">{k + 1}</span>
                  <span className="min-w-0 break-words">{clue}</span>
                </div>
              ) : (
                <button
                  type="button"
                  className="flex h-full min-h-[52px] w-full items-center gap-2 rounded-xl border border-dashed border-line bg-sunken/60 px-3 py-2 text-left text-sm text-muted disabled:cursor-not-allowed"
                  onClick={reveal}
                  disabled={status !== "open"}
                  aria-label={`Clue ${k + 1} sealed. Tap to unseal the next clue.`}
                >
                  <Lock size={15} aria-hidden /> Clue {k + 1} — sealed
                </button>
              )}
            </li>
          );
        })}
      </ol>

      {status === "open" && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-ghost" onClick={reveal} disabled={revealed >= c.clues.length} data-testid="cd-reveal">
            <Search size={16} aria-hidden /> Reveal next clue
          </button>
          <span className="text-xs text-muted">
            {revealed}/{c.clues.length} clues · guessing wrong unseals a clue for you
          </span>
        </div>
      )}

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-bold">What is your diagnosis?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {c.options.map((o, i) => {
            const st = status === "open" ? (eliminated.has(i) ? "wrong" : undefined) : i === c.answer ? "correct" : eliminated.has(i) ? "wrong" : "dim";
            return (
              <button
                key={i}
                type="button"
                className="option"
                data-state={st}
                data-testid={`cd-opt-${i}`}
                data-correct={i === c.answer ? "true" : undefined}
                disabled={status !== "open" || eliminated.has(i)}
                onClick={() => guess(i)}
              >
                <span className="font-mono text-xs font-bold text-muted">{String.fromCharCode(65 + i)}</span>
                <span className={`min-w-0 break-words ${eliminated.has(i) ? "line-through" : ""}`}>{o}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {status !== "open" && (
        <div className="anim-rise space-y-3 rounded-xl bg-sunken p-3 text-[15px]" data-testid="cd-verdict" data-status={status}>
          <p>
            <strong>{status === "solved" ? "Solved: " : "Case closed — answer: "}</strong>
            {c.options[c.answer]}
          </p>
          <p>{c.explanation}</p>
          {!last ? (
            <button ref={nextRef} type="button" className="btn btn-primary" onClick={next} data-testid="cd-next">
              Next case <ArrowRight size={16} aria-hidden />
            </button>
          ) : (
            <p className="font-semibold" data-testid="cd-summary">
              Detective rating: {stars.reduce((s, x) => s + x, 0)}★ across {a.cases.length} cases · solved {stars.filter((x) => x > 0).length}/{a.cases.length}
            </p>
          )}
        </div>
      )}
      <span className="sr-only" aria-live="off">
        {closed} of {a.cases.length} cases closed
      </span>
    </div>
  );
}
