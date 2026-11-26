"use client";
/** #10 Sequence builder — reference implementation of the activity pattern. */
import { useState } from "react";
import { ArrowDown, ArrowUp, Check } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi } from "../engine";

export const total = (a: ActivityOf<"sequence">) => a.steps.length;

export default function Sequence({ a }: { a: ActivityOf<"sequence"> }) {
  const api = useActivityApi();
  // ensure the starting order is never already correct
  const [order, setOrder] = useState(() => {
    let s = shuffle(a.steps.map((_, i) => i), api.round + 3);
    if (s.every((v, i) => v === i)) s = [...s.slice(1), s[0]];
    return s;
  });
  const [checked, setChecked] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || checked) return;
    const next = [...order];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    setOrder(next);
  };

  const check = () => {
    setChecked(true);
    let ok = 0;
    order.forEach((v, i) => v === i && ok++);
    // score = number of steps in the correct position
    for (let i = 0; i < ok; i++) api.correct(`${ok}/${order.length} steps in the right place.`);
    if (ok < order.length) api.wrong(`${order.length - ok} step(s) out of place — green rows are correct. The correct order is shown below.`);
    api.step(order.length);
    api.complete();
  };

  return (
    <div className="space-y-3">
      <ol className="space-y-2" aria-label="Steps to order">
        {order.map((stepIdx, pos) => {
          const ok = checked ? stepIdx === pos : undefined;
          return (
            <li key={stepIdx} className="flex items-stretch gap-2">
              <button
                className="tile flex flex-1 items-center gap-3 text-left"
                data-testid={`seq-item-${stepIdx}`}
                data-picked={picked === pos}
                data-ok={ok === undefined ? undefined : String(ok)}
                onClick={() => {
                  if (checked) return;
                  if (picked === null) setPicked(pos);
                  else {
                    move(picked, pos);
                    setPicked(null);
                  }
                }}
                aria-label={`Position ${pos + 1}: ${a.steps[stepIdx]}. Tap to pick, tap another to swap position.`}
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-sunken font-mono text-xs">{pos + 1}</span>
                <span className="flex-1">{a.steps[stepIdx]}</span>
              </button>
              <div className="flex flex-col gap-1">
                <button className="btn btn-ghost btn-sm !min-h-[30px] !px-2" aria-label="Move up" disabled={checked || pos === 0} onClick={() => move(pos, pos - 1)} data-testid={`seq-up-${pos}`}>
                  <ArrowUp size={14} />
                </button>
                <button className="btn btn-ghost btn-sm !min-h-[30px] !px-2" aria-label="Move down" disabled={checked || pos === order.length - 1} onClick={() => move(pos, pos + 1)} data-testid={`seq-down-${pos}`}>
                  <ArrowDown size={14} />
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      {!checked ? (
        <button className="btn btn-primary" onClick={check} data-testid="seq-check">
          <Check size={16} /> Check order
        </button>
      ) : (
        <div className="rounded-xl bg-sunken p-3 text-sm">
          <strong>Correct order:</strong>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5">
            {a.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
