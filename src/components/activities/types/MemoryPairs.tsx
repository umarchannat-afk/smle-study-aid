"use client";
/** #9 Memory pair game — flip cards to match term ↔ fact. */
import { useEffect, useMemo, useState } from "react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi } from "../engine";

export const total = (a: ActivityOf<"memoryPairs">) => a.pairs.length;

type Card = { key: string; pair: number; text: string; side: "a" | "b" };

export default function MemoryPairs({ a }: { a: ActivityOf<"memoryPairs"> }) {
  const api = useActivityApi();
  const cards = useMemo<Card[]>(
    () => shuffle(a.pairs.flatMap((p, i) => [{ key: `${i}a`, pair: i, text: p.a, side: "a" as const }, { key: `${i}b`, pair: i, text: p.b, side: "b" as const }]), api.round + 7),
    [a.pairs, api.round],
  );
  const [open, setOpen] = useState<number[]>([]);
  const [found, setFound] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open.length !== 2) return;
    const [x, y] = open.map((i) => cards[i]);
    setBusy(true);
    if (x.pair === y.pair && x.side !== y.side) {
      const next = new Set(found).add(x.pair);
      setFound(next);
      api.correct(`Match: ${a.pairs[x.pair].a} ↔ ${a.pairs[x.pair].b}`);
      setOpen([]);
      setBusy(false);
      if (next.size === a.pairs.length) api.complete();
    } else {
      api.wrong("Not a pair — remember where they were.");
      const t = setTimeout(() => {
        setOpen([]);
        setBusy(false);
      }, 900);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // progress = pairs found, but wrong attempts shouldn't inflate the bar
  useEffect(() => api.step(found.size), [found.size]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" role="grid" aria-label="Memory cards">
      {cards.map((c, i) => {
        const isFound = found.has(c.pair);
        const isOpen = isFound || open.includes(i);
        return (
          <button
            key={c.key}
            data-testid={`mem-card-${c.key}`}
            data-pair={c.pair}
            data-open={isOpen}
            disabled={busy || isOpen}
            onClick={() => setOpen((o) => (o.length < 2 ? [...o, i] : o))}
            className="flip-scene h-28 text-left"
            aria-label={isOpen ? c.text : `Hidden card ${i + 1}`}
          >
            <div className="flip-card h-full w-full" data-flipped={isOpen}>
              <div className="flip-face grid place-items-center rounded-xl border-2 border-line bg-[repeating-linear-gradient(45deg,var(--sunken),var(--sunken)_8px,var(--surface)_8px,var(--surface)_16px)] font-display text-2xl text-muted">?</div>
              <div
                className={`flip-face flip-back flex items-center justify-center rounded-xl border-2 p-2 text-center text-[13px] font-semibold leading-snug ${
                  isFound ? "border-ok bg-[color-mix(in_oklab,var(--ok)_12%,var(--surface))]" : c.side === "a" ? "border-teal bg-teal-soft" : "border-plum bg-plum-soft"
                }`}
              >
                {c.text}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
