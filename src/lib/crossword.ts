/**
 * Deterministic crossword generator.
 *
 * Builds a VALID crossword from answer/clue pairs:
 *  - words only cross on identical letters, and a crossing cell always joins one
 *    across word with one down word;
 *  - no two words overlap along the same direction;
 *  - no letter of a new word touches a neighbouring letter side-on (so no accidental
 *    2+ letter sequences appear that are not real words), and the cells just before
 *    and just after every word stay empty.
 *
 * Strategy: longest words first, every intersection with the grid so far is tried and
 * scored (more crossings, smaller/squarer grid). Words that cannot be attached are
 * retried after the others; whatever still does not fit is returned in `unplaced`.
 * Several seeded attempts are made and the best layout is kept, so the same seed
 * always produces the same puzzle.
 */

export type CrosswordDir = "across" | "down";
export type CrosswordEntryInput = { answer: string; clue: string };
export type PlacedWord = {
  answer: string;
  clue: string;
  row: number;
  col: number;
  dir: CrosswordDir;
  number: number;
  /** index of the source entry in the input array */
  entry: number;
};
export type CrosswordResult = {
  width: number;
  height: number;
  placed: PlacedWord[];
  /** normalised answers (A-Z) that could not be placed, in input order */
  unplaced: string[];
  /** input indexes of the unplaced answers (parallel to `unplaced`) */
  unplacedEntries: number[];
};

/** Upper-case and strip everything except A-Z. */
export function normalizeAnswer(s: string): string {
  return s.toUpperCase().replace(/[^A-Z]/g, "");
}

function mulberry32(seed: number) {
  let t = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

type Cell = { ch: string; across: boolean; down: boolean };
type Item = { answer: string; clue: string; entry: number; tie: number };
type Placement = { row: number; col: number; dir: CrosswordDir };
type Layout = { placed: (Item & Placement)[]; unplaced: Item[]; area: number; aspect: number; crossings: number };

const key = (r: number, c: number) => `${r},${c}`;

class Grid {
  cells = new Map<string, Cell>();
  minR = 0;
  maxR = -1;
  minC = 0;
  maxC = -1;
  get(r: number, c: number) {
    return this.cells.get(key(r, c));
  }
  /** returns number of crossings, or -1 if the placement is illegal */
  check(word: string, row: number, col: number, dir: CrosswordDir, first: boolean): number {
    const dr = dir === "down" ? 1 : 0;
    const dc = dir === "across" ? 1 : 0;
    const n = word.length;
    if (this.get(row - dr, col - dc) || this.get(row + dr * n, col + dc * n)) return -1;
    let crossings = 0;
    for (let i = 0; i < n; i++) {
      const r = row + dr * i;
      const c = col + dc * i;
      const cell = this.get(r, c);
      if (cell) {
        if (cell.ch !== word[i]) return -1;
        if (dir === "across" ? cell.across : cell.down) return -1;
        crossings++;
      } else if (dir === "across") {
        if (this.get(r - 1, c) || this.get(r + 1, c)) return -1;
      } else if (this.get(r, c - 1) || this.get(r, c + 1)) return -1;
    }
    if (!first && crossings === 0) return -1;
    if (crossings === n) return -1;
    return crossings;
  }
  place(word: string, row: number, col: number, dir: CrosswordDir) {
    const dr = dir === "down" ? 1 : 0;
    const dc = dir === "across" ? 1 : 0;
    for (let i = 0; i < word.length; i++) {
      const r = row + dr * i;
      const c = col + dc * i;
      const k = key(r, c);
      const cell = this.cells.get(k) ?? { ch: word[i], across: false, down: false };
      if (dir === "across") cell.across = true;
      else cell.down = true;
      this.cells.set(k, cell);
      this.minR = Math.min(this.minR, r);
      this.maxR = Math.max(this.maxR, r);
      this.minC = Math.min(this.minC, c);
      this.maxC = Math.max(this.maxC, c);
    }
  }
}

function bestPlacement(grid: Grid, word: string, rand: () => number): (Placement & { crossings: number }) | null {
  let best: (Placement & { crossings: number; score: number }) | null = null;
  const seen = new Set<string>();
  for (const [k, cell] of grid.cells) {
    const [r, c] = k.split(",").map(Number);
    for (let i = 0; i < word.length; i++) {
      if (word[i] !== cell.ch) continue;
      const dirs: CrosswordDir[] = [];
      if (!cell.across) dirs.push("across");
      if (!cell.down) dirs.push("down");
      for (const dir of dirs) {
        const row = dir === "down" ? r - i : r;
        const col = dir === "across" ? c - i : c;
        const id = `${row},${col},${dir}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const crossings = grid.check(word, row, col, dir, false);
        if (crossings < 0) continue;
        const endR = dir === "down" ? row + word.length - 1 : row;
        const endC = dir === "across" ? col + word.length - 1 : col;
        const h = Math.max(grid.maxR, endR) - Math.min(grid.minR, row) + 1;
        const w = Math.max(grid.maxC, endC) - Math.min(grid.minC, col) + 1;
        const score = crossings * 12 - h * w * 0.35 - Math.abs(h - w) * 1.5 + rand() * 2;
        if (!best || score > best.score) best = { row, col, dir, crossings, score };
      }
    }
  }
  return best;
}

function attempt(items: Item[], rand: () => number, firstDir: CrosswordDir): Layout {
  const grid = new Grid();
  const placed: (Item & Placement)[] = [];
  let crossings = 0;
  const [first, ...rest] = items;
  grid.place(first.answer, 0, 0, firstDir);
  placed.push({ ...first, row: 0, col: 0, dir: firstDir });
  let pending = rest;
  let progress = true;
  while (pending.length && progress) {
    progress = false;
    const next: Item[] = [];
    for (const it of pending) {
      const p = bestPlacement(grid, it.answer, rand);
      if (p) {
        grid.place(it.answer, p.row, p.col, p.dir);
        placed.push({ ...it, row: p.row, col: p.col, dir: p.dir });
        crossings += p.crossings;
        progress = true;
      } else next.push(it);
    }
    pending = next;
  }
  const h = grid.maxR - grid.minR + 1;
  const w = grid.maxC - grid.minC + 1;
  return {
    placed: placed.map((p) => ({ ...p, row: p.row - grid.minR, col: p.col - grid.minC })),
    unplaced: pending,
    area: h * w,
    aspect: Math.abs(h - w),
    crossings,
  };
}

export function generateCrossword(entries: CrosswordEntryInput[], seed = 1): CrosswordResult {
  const rand = mulberry32(seed * 7919 + entries.length);
  const all: Item[] = entries.map((e, i) => ({ answer: normalizeAnswer(e.answer), clue: e.clue, entry: i, tie: rand() }));
  const usable = all.filter((x) => x.answer.length >= 2);
  const tooShort = all.filter((x) => x.answer.length < 2);
  if (!usable.length) {
    return { width: 0, height: 0, placed: [], unplaced: all.map((x) => x.answer), unplacedEntries: all.map((x) => x.entry) };
  }

  let best: Layout | null = null;
  const ATTEMPTS = 10;
  for (let t = 0; t < ATTEMPTS; t++) {
    // longest first; ties broken differently on each attempt
    const order = usable.map((x) => ({ ...x, tie: rand() })).sort((p, q) => q.answer.length - p.answer.length || p.tie - q.tie);
    const lay = attempt(order, rand, t % 2 === 0 ? "across" : "down");
    if (
      !best ||
      lay.unplaced.length < best.unplaced.length ||
      (lay.unplaced.length === best.unplaced.length &&
        lay.crossings * 6 - lay.area * 0.25 - lay.aspect > best.crossings * 6 - best.area * 0.25 - best.aspect)
    )
      best = lay;
  }
  const lay = best!;

  // standard numbering: scan row-major; a start cell of any word gets the next number
  const starts = new Map<string, number>();
  const startCells = [...new Set(lay.placed.map((p) => key(p.row, p.col)))]
    .map((k) => k.split(",").map(Number) as [number, number])
    .sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  startCells.forEach(([r, c], i) => starts.set(key(r, c), i + 1));

  const placed: PlacedWord[] = lay.placed
    .map((p) => ({ answer: p.answer, clue: p.clue, row: p.row, col: p.col, dir: p.dir, number: starts.get(key(p.row, p.col))!, entry: p.entry }))
    .sort((p, q) => p.number - q.number || (p.dir === q.dir ? 0 : p.dir === "across" ? -1 : 1));

  let width = 0;
  let height = 0;
  for (const p of placed) {
    width = Math.max(width, p.dir === "across" ? p.col + p.answer.length : p.col + 1);
    height = Math.max(height, p.dir === "down" ? p.row + p.answer.length : p.row + 1);
  }
  const unplacedItems = [...lay.unplaced, ...tooShort].sort((p, q) => p.entry - q.entry);
  return { width, height, placed, unplaced: unplacedItems.map((x) => x.answer), unplacedEntries: unplacedItems.map((x) => x.entry) };
}

/** Solution grid: rows of letters, "" for blocked cells. */
export function crosswordGrid(cw: Pick<CrosswordResult, "width" | "height" | "placed">): string[][] {
  const g: string[][] = Array.from({ length: cw.height }, () => Array.from({ length: cw.width }, () => ""));
  for (const p of cw.placed) {
    for (let i = 0; i < p.answer.length; i++) {
      const r = p.dir === "down" ? p.row + i : p.row;
      const c = p.dir === "across" ? p.col + i : p.col;
      g[r][c] = p.answer[i];
    }
  }
  return g;
}
