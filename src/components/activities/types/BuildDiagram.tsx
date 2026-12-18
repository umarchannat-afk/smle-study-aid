"use client";
/**
 * #15 Build-the-diagram puzzle — assemble a concept map from a shuffled tray of pieces.
 * Main-branch labels go into the empty branch slots around the centre; detail (leaf)
 * pieces go into the leaf slots under a placed branch, and are only accepted under the
 * branch they truly belong to. Pieces placed right first time score; a piece that was
 * misplaced still has to be placed but no longer scores.
 *
 * TEST CONTRACT:
 *  - tray pieces: [data-testid="bd-piece-<id>"] with data-kind="branch"|"leaf", data-branch="<true branch index>" and
 *    data-missed="true" once misplaced (a misplaced piece no longer scores). ids: "b<i>" branch i, "l<i>-<j>" leaf j of branch i.
 *  - branch slots: [data-testid="bd-branch-slot-<col>"] (data-empty="true" while empty, data-branch=<placed branch>).
 *  - leaf slots:   [data-testid="bd-leaf-slot-<col>-<k>"] (only rendered once column <col> has a branch).
 *  - correct: tap a data-kind="branch" piece, then tap any empty branch slot (score +1).
 *  - wrong:   tap a data-kind="leaf" piece, then tap an empty branch slot -> feedback kind "wrong".
 *  - [data-testid="bd-reveal"] fills in the rest (no score) and completes.
 */
import { useMemo, useState } from "react";
import { Eye, Hand, Lock, Puzzle } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi, usePickPlace } from "../engine";

type A = ActivityOf<"buildDiagram">;
type Piece = { id: string; text: string; kind: "branch" | "leaf"; branch: number };
type Target = { kind: "branch" | "leaf"; col: number };

export const total = (a: A) => a.branches.length + a.branches.reduce((n, b) => n + b.leaves.length, 0);

const norm = (s: string) => s.trim().toLowerCase();

export default function BuildDiagram({ a }: { a: A }) {
  const api = useActivityApi();
  const pieces = useMemo<Piece[]>(
    () =>
      shuffle(
        [
          ...a.branches.map((b, i) => ({ id: `b${i}`, text: b.label, kind: "branch" as const, branch: i })),
          ...a.branches.flatMap((b, i) => b.leaves.map((l, j) => ({ id: `l${i}-${j}`, text: l, kind: "leaf" as const, branch: i }))),
        ],
        api.round + 11,
      ),
    [a.branches, api.round],
  );
  const byId = useMemo(() => new Map(pieces.map((p) => [p.id, p])), [pieces]);
  const { picked, setPicked, dragProps, dropProps } = usePickPlace<string>();

  /** column -> index of the branch placed there */
  const [colBranch, setColBranch] = useState<(number | null)[]>(() => a.branches.map(() => null));
  /** column -> leaf piece ids placed under it */
  const [colLeaves, setColLeaves] = useState<string[][]>(() => a.branches.map(() => []));
  const [placed, setPlaced] = useState<Set<string>>(() => new Set());
  const [missed, setMissed] = useState<Set<string>>(() => new Set());
  const [shake, setShake] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const finished = placed.size === pieces.length;

  const capacity = (col: number) => {
    const b = colBranch[col];
    return b === null ? 0 : a.branches[b].leaves.length;
  };

  const tryPlace = (pieceId: string, t: Target) => {
    const p = byId.get(pieceId);
    if (!p || placed.has(p.id) || finished) return;
    setPicked(null);
    const firstTry = !missed.has(p.id);

    const fail = (msg: string) => {
      setMissed((m) => new Set(m).add(p.id));
      setShake(p.id);
      setTimeout(() => setShake((s) => (s === p.id ? null : s)), 450);
      api.wrong(msg);
      api.step(placed.size);
    };
    const succeed = (msg: string, nextCols: (number | null)[], nextLeaves: string[][]) => {
      const next = new Set(placed).add(p.id);
      setPlaced(next);
      setColBranch(nextCols);
      setColLeaves(nextLeaves);
      if (firstTry) api.correct(msg);
      else api.info(`${msg} (No point this time — it took more than one try.)`);
      api.step(next.size);
      if (next.size === pieces.length) api.complete();
    };

    if (t.kind === "branch") {
      if (colBranch[t.col] !== null) return api.info("That branch slot is already filled — choose an empty one.");
      if (p.kind === "leaf")
        return fail(`"${p.text}" is a detail, not a main branch of ${a.center}. It belongs under "${a.branches[p.branch].label}".`);
      const cols = [...colBranch];
      cols[t.col] = p.branch;
      const n = a.branches[p.branch].leaves.length;
      return succeed(`"${p.text}" is a main branch of ${a.center}. Now find its ${n} detail${n > 1 ? "s" : ""}.`, cols, colLeaves);
    }

    const cb = colBranch[t.col];
    if (cb === null) return api.info("Place a main-branch label in this column first, then add its details.");
    if (colLeaves[t.col].length >= capacity(t.col)) return api.info(`"${a.branches[cb].label}" already has all its details.`);
    if (p.kind === "branch") return fail(`"${p.text}" is a main branch itself — it needs its own branch slot, not a spot under "${a.branches[cb].label}".`);
    const fits = p.branch === cb || a.branches[cb].leaves.some((l) => norm(l) === norm(p.text));
    if (!fits) return fail(`"${p.text}" does not belong to "${a.branches[cb].label}" — it is part of "${a.branches[p.branch].label}".`);
    const leaves = colLeaves.map((l, i) => (i === t.col ? [...l, p.id] : l));
    succeed(`Yes — "${p.text}" belongs to "${a.branches[cb].label}".`, colBranch, leaves);
  };

  const onSlot = (t: Target) => {
    if (finished) return;
    if (picked) tryPlace(picked, t);
    else api.info("First tap a piece in the tray, then tap the slot where it belongs.");
  };

  const revealRest = () => {
    const cols = [...colBranch];
    const leaves = colLeaves.map((l) => [...l]);
    for (let b = 0; b < a.branches.length; b++) {
      if (cols.includes(b)) continue;
      const empty = cols.indexOf(null);
      if (empty >= 0) cols[empty] = b;
    }
    const all = new Set(placed);
    for (const p of pieces) {
      if (all.has(p.id)) continue;
      all.add(p.id);
      if (p.kind !== "leaf") continue;
      let col = cols.indexOf(p.branch);
      if (col < 0 || leaves[col].length >= a.branches[p.branch].leaves.length) {
        const alt = cols.findIndex((cb, i) => cb !== null && leaves[i].length < a.branches[cb].leaves.length && a.branches[cb].leaves.some((l) => norm(l) === norm(p.text)));
        if (alt >= 0) col = alt;
      }
      if (col >= 0) leaves[col].push(p.id);
    }
    setColBranch(cols);
    setColLeaves(leaves);
    setPlaced(all);
    setPicked(null);
    setRevealed(true);
    api.info(`Here is the full map of ${a.center}. Revealed pieces don't score — study how each detail hangs off its branch.`);
    api.step(pieces.length);
    api.complete();
  };

  const tray = pieces.filter((p) => !placed.has(p.id));
  const pickedPiece = picked ? byId.get(picked) : undefined;

  return (
    <div className="space-y-4">
      <MapPreview a={a} colBranch={colBranch} colLeaves={colLeaves} />

      {/* the concept map */}
      <div className="flex flex-col items-center">
        <div
          className="max-w-full rounded-2xl border-2 border-coral bg-coral-soft px-4 py-3 text-center font-display text-lg font-bold break-words"
          data-testid="bd-center"
        >
          {a.center}
        </div>
        <div className="h-4 w-0.5 bg-line" aria-hidden />
      </div>
      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))" }} role="list" aria-label={`Concept map of ${a.center}`}>
        {a.branches.map((_, col) => {
          const b = colBranch[col];
          const slotsLeft = capacity(col) - colLeaves[col].length;
          const isTargetable = !!pickedPiece && !finished;
          return (
            <div key={col} role="listitem" className="flex min-w-0 flex-col items-stretch rounded-2xl border border-line bg-sunken/40 p-2">
              <button
                type="button"
                className={`tile w-full break-words ${b === null ? "!border-dashed text-muted" : "!border-coral !bg-coral-soft text-ink"} ${
                  isTargetable && b === null ? "ring-2 ring-teal/40" : ""
                }`}
                data-testid={`bd-branch-slot-${col}`}
                data-empty={b === null ? "true" : "false"}
                data-branch={b ?? undefined}
                disabled={b !== null || finished}
                onClick={() => onSlot({ kind: "branch", col })}
                {...dropProps((id) => tryPlace(id, { kind: "branch", col }))}
                aria-label={b === null ? `Empty main-branch slot ${col + 1}${pickedPiece ? `. Place "${pickedPiece.text}" here` : ""}` : `Branch ${col + 1}: ${a.branches[b].label}`}
              >
                {b === null ? `Main branch ${col + 1}` : a.branches[b].label}
              </button>
              <div className="mx-auto h-3 w-0.5 bg-line" aria-hidden />
              {b === null ? (
                <p className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-dashed border-line px-2 text-center text-xs text-muted">
                  <Lock size={13} aria-hidden /> Details unlock once a branch is placed
                </p>
              ) : (
                <ul className="space-y-1.5 border-l-2 border-coral/40 pl-2" aria-label={`Details of ${a.branches[b].label}`}>
                  {colLeaves[col].map((id) => (
                    <li key={id} className="tile anim-pop break-words !text-left !text-sm" data-ok="true" data-testid={`bd-placed-${id}`}>
                      {byId.get(id)?.text}
                    </li>
                  ))}
                  {Array.from({ length: slotsLeft }, (_, k) => (
                    <li key={`empty-${k}`}>
                      <button
                        type="button"
                        className={`tile w-full !border-dashed !text-sm text-muted ${isTargetable ? "ring-2 ring-teal/40" : ""}`}
                        data-testid={`bd-leaf-slot-${col}-${k}`}
                        data-col={col}
                        disabled={finished}
                        onClick={() => onSlot({ kind: "leaf", col })}
                        {...dropProps((id) => tryPlace(id, { kind: "leaf", col }))}
                        aria-label={`Empty detail slot under ${a.branches[b].label}${pickedPiece ? `. Place "${pickedPiece.text}" here` : ""}`}
                      >
                        + detail
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {/* tray */}
      {!finished && (
        <div className="rounded-2xl border border-line bg-surface p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-sm font-bold">
              <Puzzle size={16} aria-hidden /> Pieces ({tray.length} left)
            </h4>
            <p className="flex items-center gap-1 text-xs text-muted" aria-live="off">
              <Hand size={13} aria-hidden />
              {pickedPiece ? <>Holding “{pickedPiece.text}” — tap a slot (or tap it again to put it back)</> : "Tap a piece, then tap its slot. You can also drag."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Pieces to place">
            {tray.map((p) => (
              <button
                key={p.id}
                type="button"
                className="tile max-w-full break-words"
                data-testid={`bd-piece-${p.id}`}
                data-kind={p.kind}
                data-branch={p.branch}
                data-missed={missed.has(p.id) ? "true" : "false"}
                data-picked={picked === p.id}
                data-ok={shake === p.id ? "false" : undefined}
                aria-pressed={picked === p.id}
                aria-label={`Piece: ${p.text}. ${picked === p.id ? "Picked up — now tap a slot." : "Tap to pick up."}`}
                onClick={() => setPicked(picked === p.id ? null : p.id)}
                {...dragProps(p.id)}
              >
                {p.text}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-ghost mt-3" onClick={revealRest} data-testid="bd-reveal">
            <Eye size={16} aria-hidden /> Reveal the rest
          </button>
        </div>
      )}
      {finished && (
        <p className="anim-rise rounded-xl bg-sunken px-3 py-2 text-sm" data-testid="bd-done">
          {revealed ? "Map revealed." : "Map complete!"} {missed.size > 0 ? `${missed.size} piece${missed.size > 1 ? "s" : ""} needed a second try.` : "Every piece placed first time."}
        </p>
      )}
    </div>
  );
}

/** Small radial SVG overview that fills in as the map is built. */
function MapPreview({ a, colBranch, colLeaves }: { a: A; colBranch: (number | null)[]; colLeaves: string[][] }) {
  const n = a.branches.length;
  const cx = 160;
  const cy = 80;
  return (
    <svg viewBox="0 0 320 160" className="mx-auto block h-auto w-full max-w-[360px]" aria-hidden>
      {a.branches.map((_, col) => {
        const ang = (-90 + (360 / n) * col) * (Math.PI / 180);
        const bx = cx + Math.cos(ang) * 58;
        const by = cy + Math.sin(ang) * 52;
        const b = colBranch[col];
        const leaves = b === null ? 0 : a.branches[b].leaves.length;
        return (
          <g key={col}>
            <line
              x1={cx}
              y1={cy}
              x2={bx}
              y2={by}
              stroke={b === null ? "var(--line)" : "var(--coral)"}
              strokeWidth={b === null ? 2 : 3}
              strokeDasharray={b === null ? "4 4" : undefined}
              style={{ transition: "stroke .4s" }}
            />
            {Array.from({ length: leaves }, (_, k) => {
              const la = ang + ((k - (leaves - 1) / 2) * 0.5);
              const lx = bx + Math.cos(la) * 26;
              const ly = by + Math.sin(la) * 22;
              const filled = k < colLeaves[col].length;
              return (
                <g key={k}>
                  <line x1={bx} y1={by} x2={lx} y2={ly} stroke={filled ? "var(--teal)" : "var(--line)"} strokeWidth={1.5} />
                  <circle cx={lx} cy={ly} r={5} fill={filled ? "var(--teal)" : "var(--surface)"} stroke={filled ? "var(--teal)" : "var(--line)"} strokeWidth={1.5} style={{ transition: "fill .3s" }} />
                </g>
              );
            })}
            <circle cx={bx} cy={by} r={9} fill={b === null ? "var(--surface)" : "var(--coral)"} stroke={b === null ? "var(--line)" : "var(--coral)"} strokeWidth={2} style={{ transition: "fill .3s" }} />
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r={16} fill="var(--coral-soft)" stroke="var(--coral)" strokeWidth={2.5} />
    </svg>
  );
}
