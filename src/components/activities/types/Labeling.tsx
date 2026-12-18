"use client";
/**
 * #7 Drag-and-drop labeling — a schematic board: the structure sits in the middle with numbered pins, each
 * pin has a slot showing its clue. Drag a label tile onto a slot, or tap a tile then tap the slot.
 * A label placed correctly on its first try scores; wrong drops bounce back and that label can no longer score.
 *
 * TEST CONTRACT: after Start, tiles are [data-testid="lb-tile-<i>"] and slots [data-testid="lb-slot-<j>"]
 * (both indexed by target; slot data-filled="true|false", tile data-missed="true|false").
 * Correct action: click lb-tile-<j> then lb-slot-<j>. Incorrect action: click lb-tile-<i> then a slot whose
 * target label differs (e.g. lb-slot-<j≠i>).
 */
import { useMemo, useState } from "react";
import { Hand, MousePointerClick, Tags } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi, usePickPlace } from "../engine";
import { KitStyles, norm, useSafeTimeout } from "../part1-kit";

type A = ActivityOf<"labeling">;

export const total = (a: A) => a.targets.length;

function wrapWords(s: string, max: number, lines: number) {
  const out: string[] = [];
  let cur = "";
  for (const w of s.trim().split(/\s+/)) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= max) cur += " " + w;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  if (out.length > lines) {
    const kept = out.slice(0, lines);
    kept[lines - 1] = `${kept[lines - 1].slice(0, max - 1)}…`;
    return kept;
  }
  return out.map((l) => (l.length > max ? `${l.slice(0, max - 1)}…` : l));
}

function Schematic({ a, placed, flash }: { a: A; placed: Record<number, number>; flash: number | null }) {
  const n = a.targets.length;
  const lines = wrapWords(a.structure, 13, 4);
  return (
    <svg viewBox="0 0 200 200" className="mx-auto block h-auto w-full max-w-[230px]" role="img" aria-label={`Schematic of ${a.structure} with ${n} numbered positions`}>
      <defs>
        <pattern id="lb-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--coral)" strokeOpacity="0.12" strokeWidth="3" />
        </pattern>
      </defs>
      <path
        d="M100,34 C146,30 170,66 166,104 C162,146 130,168 98,166 C60,164 32,140 34,100 C36,62 58,38 100,34 Z"
        fill="var(--coral-soft)"
        stroke="var(--coral)"
        strokeWidth="2"
      />
      <path d="M100,34 C146,30 170,66 166,104 C162,146 130,168 98,166 C60,164 32,140 34,100 C36,62 58,38 100,34 Z" fill="url(#lb-hatch)" />
      {lines.map((l, i) => (
        <text key={i} x="100" y={100 - ((lines.length - 1) * 13) / 2 + i * 13 + 4} textAnchor="middle" fontSize="11.5" fontWeight="800" fill="var(--ink)">
          {l}
        </text>
      ))}
      {a.targets.map((_, i) => {
        const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        const bx = 100 + 62 * Math.cos(ang);
        const by = 100 + 62 * Math.sin(ang);
        const px = 100 + 86 * Math.cos(ang);
        const py = 100 + 86 * Math.sin(ang);
        const ok = placed[i] !== undefined;
        return (
          <g key={i}>
            <line x1={bx} y1={by} x2={px} y2={py} stroke={ok ? "var(--ok)" : "var(--muted)"} strokeWidth="1.4" strokeDasharray={ok ? undefined : "3 2"} />
            <circle cx={bx} cy={by} r="2.8" fill={ok ? "var(--ok)" : "var(--coral)"} />
            {flash === i && <circle cx={px} cy={py} r="10" fill="var(--bad)" opacity="0.35" className="kit-pulse" />}
            <circle cx={px} cy={py} r="10" fill={ok ? "var(--ok)" : "var(--surface)"} stroke={ok ? "var(--ok)" : "var(--coral)"} strokeWidth="1.6" style={{ transition: "fill .3s" }} />
            <text x={px} y={py + 3.8} textAnchor="middle" fontSize="10" fontWeight="800" fill={ok ? "#fff" : "var(--ink)"} fontFamily="var(--font-mono)">
              {i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function Labeling({ a }: { a: A }) {
  const api = useActivityApi();
  const n = a.targets.length;
  const tiles = useMemo(() => shuffle(a.targets.map((_, i) => i), api.round + 11), [a.targets, api.round]);
  const { picked, setPicked, dragProps, dropProps } = usePickPlace<string>();
  // slot index -> tile index (locked, correct)
  const [placed, setPlaced] = useState<Record<number, number>>({});
  const [missed, setMissed] = useState<Set<number>>(new Set());
  const [flash, setFlash] = useState<number | null>(null);
  const later = useSafeTimeout();
  const placedTiles = new Set(Object.values(placed));
  const count = Object.keys(placed).length;
  const done = count === n;

  const place = (tile: number, slot: number) => {
    if (done || placed[slot] !== undefined || placedTiles.has(tile)) return;
    setPicked(null);
    const t = a.targets[tile];
    const s = a.targets[slot];
    if (norm(t.label) === norm(s.label)) {
      const next = { ...placed, [slot]: tile };
      setPlaced(next);
      if (missed.has(tile)) api.info(`Placed: “${t.label}” at position ${slot + 1} — ${s.clue} (no point: it took more than one try).`);
      else api.correct(`Correct — “${t.label}” is position ${slot + 1}: ${s.clue}`);
      const c = Object.keys(next).length;
      api.step(c);
      if (c === n) api.complete();
    } else {
      setMissed((m) => new Set(m).add(tile));
      setFlash(slot);
      later(() => setFlash((f) => (f === slot ? null : f)), 600);
      api.wrong(`“${t.label}” doesn't belong at position ${slot + 1}. That slot describes: ${s.clue.trim().replace(/[.\s]+$/, "")}. The label bounced back to the tray — try another.`);
      api.step(count);
    }
  };

  const tapSlot = (slot: number) => {
    if (placed[slot] !== undefined || done) return;
    if (picked === null) {
      api.info("Pick a label tile first, then tap the slot where it belongs.");
      return;
    }
    place(Number(picked), slot);
  };

  const half = Math.ceil(n / 2);
  const slotEl = (j: number) => {
    const filled = placed[j];
    const isFlash = flash === j;
    return (
      <button
        key={j}
        type="button"
        onClick={() => tapSlot(j)}
        {...dropProps((id) => place(Number(id), j))}
        data-testid={`lb-slot-${j}`}
        data-filled={filled !== undefined ? "true" : "false"}
        aria-label={`Position ${j + 1}: ${a.targets[j].clue}. ${filled !== undefined ? `Labelled ${a.targets[filled].label}` : picked !== null ? `Place ${a.targets[Number(picked)].label} here` : "Empty"}`}
        className={`tile flex w-full flex-col !items-stretch !gap-1 !p-2 !text-left ${filled !== undefined ? "" : "border-dashed"} ${picked !== null && filled === undefined ? "!border-coral" : ""}`}
        data-ok={filled !== undefined ? "true" : isFlash ? "false" : undefined}
        disabled={done && filled === undefined}
      >
        <span className="flex items-start gap-2">
          <span className={`grid size-6 shrink-0 place-items-center rounded-full font-mono text-[12.5px] font-bold ${filled !== undefined ? "bg-ok text-white" : "bg-coral-soft text-coral"}`}>{j + 1}</span>
          <span className="min-w-0 flex-1 text-[13px] font-normal leading-snug text-muted [overflow-wrap:anywhere]">{a.targets[j].clue}</span>
        </span>
        <span
          className={`flex min-h-[30px] items-center rounded-lg px-2 text-sm [overflow-wrap:anywhere] ${
            filled !== undefined ? "anim-pop bg-surface font-bold text-ok" : picked !== null ? "bg-coral-soft/60 font-semibold text-coral" : "bg-sunken/70 font-semibold text-muted"
          }`}
        >
          {filled !== undefined ? a.targets[filled].label : picked !== null ? "Tap to place here" : "Drop label here"}
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-3" data-phase={done ? "done" : "labeling"}>
      <KitStyles />
      {/* tray */}
      <section aria-label="Label tiles" className="rounded-2xl border border-line bg-sunken/50 p-3">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted">
          <Tags size={14} className="text-coral" aria-hidden />
          <span className="font-mono uppercase tracking-wider">Labels</span>
          <span className="ml-auto inline-flex items-center gap-1">
            <Hand size={13} aria-hidden /> drag, or <MousePointerClick size={13} aria-hidden /> tap then tap a slot
          </span>
        </div>
        <div className="flex min-h-[44px] flex-wrap gap-2">
          {tiles
            .filter((i) => !placedTiles.has(i))
            .map((i) => (
              <button
                key={i}
                type="button"
                {...dragProps(String(i))}
                onClick={() => setPicked(picked === String(i) ? null : String(i))}
                className="tile max-w-full [overflow-wrap:anywhere]"
                data-picked={picked === String(i)}
                data-testid={`lb-tile-${i}`}
                data-missed={missed.has(i) ? "true" : "false"}
                aria-pressed={picked === String(i)}
                aria-label={`Label ${a.targets[i].label}${picked === String(i) ? " (picked — now tap a slot)" : ""}`}
              >
                {a.targets[i].label}
                {missed.has(i) && <span className="ml-1 text-[12px] font-bold text-bad" aria-hidden>↺</span>}
              </button>
            ))}
          {done && <p className="text-sm font-semibold text-ok">All labels placed.</p>}
        </div>
      </section>

      {picked !== null && !done && (
        <p className="anim-pop rounded-xl bg-coral-soft px-3 py-2 text-sm font-semibold text-coral" aria-live="polite">
          Placing “{a.targets[Number(picked)].label}” — tap the matching slot.
        </p>
      )}

      {/* board */}
      <div className="grid items-start gap-3 rounded-2xl border border-line p-3 sm:grid-cols-[minmax(0,1fr)_minmax(140px,210px)_minmax(0,1fr)]" data-testid="lb-board">
        <div className="space-y-2">{a.targets.map((_, j) => (j < half ? slotEl(j) : null))}</div>
        <div className="order-first self-center sm:order-none">
          <Schematic a={a} placed={placed} flash={flash} />
          <p className="mt-1 text-center text-xs font-bold [overflow-wrap:anywhere]">{a.structure}</p>
          <p className="text-center font-mono text-[12.5px] uppercase tracking-wider text-muted">
            {count}/{n} labelled
          </p>
        </div>
        <div className="space-y-2">{a.targets.map((_, j) => (j >= half ? slotEl(j) : null))}</div>
      </div>
    </div>
  );
}
