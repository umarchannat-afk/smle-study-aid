"use client";
/**
 * #11 Medical sorting game — items wait on a conveyor; drag one into a category bin, or tap it and then tap
 * the bin. Every item is one decision: a right bin scores, a wrong bin sends it (marked red) to the bin it
 * really belongs in, so the bins always end up correct for revision.
 *
 * TEST CONTRACT: after Start, items are [data-testid="so-item-<i>"] (i = index in a.items,
 * data-sorted="true|false") and bins are [data-testid="so-bin-<c>"] (c = index in a.categories).
 * Correct action: click so-item-<i> then so-bin-<categories.indexOf(items[i].category)>.
 * Incorrect action: click so-item-<i> then any other bin.
 */
import { useMemo, useState } from "react";
import { Inbox, PackageOpen } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi, usePickPlace } from "../engine";
import { ACCENTS, KitStyles, norm } from "../part1-kit";

type A = ActivityOf<"sorting">;

export const total = (a: A) => a.items.length;

type Sorted = { bin: number; chosen: number; ok: boolean };

export default function Sorting({ a }: { a: A }) {
  const api = useActivityApi();
  const order = useMemo(() => shuffle(a.items.map((_, i) => i), api.round + 19), [a.items, api.round]);
  const { picked, setPicked, dragProps, dropProps } = usePickPlace<string>();
  const [sorted, setSorted] = useState<Record<number, Sorted>>({});
  const [overBin, setOverBin] = useState<number | null>(null);
  const count = Object.keys(sorted).length;
  const done = count === a.items.length;
  const binOf = (i: number) => a.categories.findIndex((c) => norm(c) === norm(a.items[i].category));

  const drop = (item: number, bin: number) => {
    if (done || sorted[item]) return;
    setPicked(null);
    setOverBin(null);
    const right = binOf(item);
    const ok = bin === right;
    const it = a.items[item];
    if (ok) api.correct(`✓ “${it.text}” → ${a.categories[bin]}.`);
    else api.wrong(`✗ “${it.text}” isn't ${a.categories[bin]} — it belongs in ${right >= 0 ? a.categories[right] : it.category}. It has been moved there.`);
    const next = { ...sorted, [item]: { bin: right >= 0 ? right : bin, chosen: bin, ok } };
    setSorted(next);
    const c = Object.keys(next).length;
    api.step(c);
    if (c === a.items.length) api.complete();
  };

  const tapBin = (bin: number) => {
    if (done) return;
    if (picked === null) {
      api.info("Pick an item from the conveyor first, then tap the bin it belongs in.");
      return;
    }
    drop(Number(picked), bin);
  };

  const pending = order.filter((i) => !sorted[i]);
  const cols = a.categories.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2";

  return (
    <div className="space-y-3" data-phase={done ? "done" : "sorting"}>
      <KitStyles />
      <section aria-label="Items to sort" className="relative overflow-hidden rounded-2xl border border-line bg-sunken/60 p-3">
        {/* conveyor stripes */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2 bg-[repeating-linear-gradient(90deg,var(--line)_0_10px,transparent_10px_20px)] opacity-70" aria-hidden />
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="font-mono text-[12.5px] uppercase tracking-wider text-muted">Conveyor · {pending.length} left</span>
          {picked !== null && <span className="anim-pop text-xs font-bold text-coral">Now tap a bin ↓</span>}
        </div>
        <div className="flex min-h-[48px] flex-wrap gap-2 pb-2">
          {pending.map((i) => (
            <button
              key={i}
              type="button"
              {...dragProps(String(i))}
              onClick={() => setPicked(picked === String(i) ? null : String(i))}
              className="tile anim-pop max-w-full [overflow-wrap:anywhere]"
              data-picked={picked === String(i)}
              data-testid={`so-item-${i}`}
              data-sorted="false"
              aria-pressed={picked === String(i)}
              aria-label={`${a.items[i].text}${picked === String(i) ? " (picked — now choose a bin)" : ""}`}
            >
              {a.items[i].text}
            </button>
          ))}
          {done && (
            <p className="flex items-center gap-1.5 text-sm font-semibold text-ok">
              <PackageOpen size={16} aria-hidden /> Conveyor empty — everything sorted.
            </p>
          )}
        </div>
      </section>

      <div className={`grid grid-cols-2 gap-2 ${cols}`} role="group" aria-label="Category bins">
        {a.categories.map((c, b) => {
          const inBin = Object.entries(sorted)
            .filter(([, s]) => s.bin === b)
            .map(([i, s]) => ({ i: Number(i), s }));
          const color = ACCENTS[b % ACCENTS.length];
          const hot = picked !== null || overBin === b;
          return (
            <button
              key={b}
              type="button"
              onClick={() => tapBin(b)}
              {...dropProps((id) => drop(Number(id), b))}
              onDragEnter={() => setOverBin(b)}
              onDragLeave={() => setOverBin((o) => (o === b ? null : o))}
              data-testid={`so-bin-${b}`}
              aria-label={`Bin: ${c}. ${inBin.length} item(s).${picked !== null ? ` Drop ${a.items[Number(picked)].text} here.` : ""}`}
              disabled={done}
              className={`flex min-h-[120px] flex-col gap-2 rounded-2xl border-2 p-2.5 text-left transition-all disabled:cursor-default ${hot ? "border-solid shadow-[0_0_0_3px_var(--sunken)]" : "border-dashed"}`}
              style={{ borderColor: color, background: `color-mix(in oklab, ${color} ${overBin === b ? 18 : 7}%, var(--surface))` }}
            >
              <span className="flex items-center gap-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg text-white" style={{ background: color }}>
                  <Inbox size={16} aria-hidden />
                </span>
                <span className="min-w-0 flex-1 text-sm font-bold [overflow-wrap:anywhere]">{c}</span>
                <span className="font-mono text-xs font-bold text-muted">{inBin.length}</span>
              </span>
              <span className="flex flex-wrap gap-1">
                {inBin.map(({ i, s }) => (
                  <span
                    key={i}
                    data-testid={`so-placed-${i}`}
                    data-ok={s.ok ? "true" : "false"}
                    className={`anim-pop max-w-full rounded-lg border px-2 py-0.5 text-xs font-semibold [overflow-wrap:anywhere] ${s.ok ? "border-ok/50 bg-surface" : "border-bad bg-[color-mix(in_oklab,var(--bad)_10%,var(--surface))]"}`}
                    title={s.ok ? "Sorted correctly" : `You chose ${a.categories[s.chosen]}`}
                  >
                    {s.ok ? "✓ " : "↪ "}
                    {a.items[i].text}
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>

      {done && (
        <p className="anim-rise rounded-xl bg-sunken px-3 py-2 text-sm" data-testid="so-summary">
          Sorted right first time: {Object.values(sorted).filter((s) => s.ok).length}/{a.items.length}. Items marked ↪ were moved to their correct bin.
        </p>
      )}
    </div>
  );
}
