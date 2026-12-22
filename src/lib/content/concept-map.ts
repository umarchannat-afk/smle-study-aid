/**
 * Turns a lecture's concepts and links into a map that reads from left to right. No AI call.
 * Links often name a concept by a code ("c3", "vzv_latency"); every code is changed back to the concept's name.
 */
type Concept = { id: string; concept: string; simple: string; pages: number[] };
type Link = { id: string; from: string; to: string; relation: string; explanation: string; pages: number[] };
export type Tone = "cause" | "contrast" | "test" | "treat" | "part";
export type MapEdge = { id: string; a: number; b: number; relation: string; tone: Tone; guessed?: boolean };
export type MapNode = { label: string; lines: string[]; concept?: Concept; x: number; y: number };
export const BOX = { w: 208, h: 58, gapX: 92, gapY: 26 };

const STOP = new Set("the and for with from into that this are was how why what its their concept activation".split(" "));
const words = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 2 && !STOP.has(w));
/** Same start = same word; long enough to keep "glycogen" and "glycolysis" apart. */
const key = (w: string) => w.slice(0, 7).replace(/s$/, "");
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** "c3", "concept_3", "vzv_latency": a code, not something to show a student. */
const isCode = (s: string) => /^(?:c|concept)[\s_-]*\d+$/i.test(s.trim()) || (/_/.test(s) && !/\s/.test(s.trim()));

function find(name: string, concepts: Concept[]): number {
  const exact = concepts.findIndex((c) => c.id === name || norm(c.concept) === norm(name));
  if (exact >= 0) return exact;
  const n = /^(?:c|concept)[\s_-]*(\d+)$/i.exec(name.trim());
  if (n) return concepts[Number(n[1]) - 1] ? Number(n[1]) - 1 : -1;
  const want = [...new Set(words(name.replace(/_/g, " ")).map(key))];
  if (!want.length) return -1;
  let best = -1, top = 0, second = 0;
  concepts.forEach((c, i) => {
    const title = new Set(words(c.concept).map(key)), text = new Set(words(c.simple).map(key));
    const score = want.reduce((a, w) => a + (title.has(w) ? 1 : text.has(w) ? 0.4 : 0), 0) / want.length;
    if (score > top) { second = top; top = score; best = i; } else second = Math.max(second, score);
  });
  // a code that could mean two concepts is left out: a missing link is better than a wrong one
  return top >= (isCode(name) ? 0.5 : 0.75) && top - second >= 0.1 ? best : -1;
}

/** The same links with readable names. A link whose code fits no concept is left out. */
export function nameLinks<L extends Link>(concepts: Concept[], links: L[]): L[] {
  return links.flatMap((l) => {
    const name = (x: string) => { const i = find(x, concepts); return i >= 0 ? concepts[i].concept : isCode(x) ? "" : x; };
    const from = name(l.from), to = name(l.to);
    return from && to && from !== to ? [{ ...l, from, to, relation: l.relation.replace(/_/g, " ") }] : [];
  });
}

export function toneOf(relation: string): Tone {
  const r = relation.toLowerCase();
  if (/contrast|differ|versus|\bvs\b|unlike|opposite|distinguish|compar/.test(r)) return "contrast";
  if (/diagnos|detect|test|evaluat|confirm|measur|identif|cytolog/.test(r)) return "test";
  if (/treat|prevent|inhibit|block|manag|therap|relie|reduc/.test(r)) return "treat";
  if (/caus|lead|result|trigger|produc|induc|progress|enabl|predispos|manifest|stimulat|activat|pathogen|complicat|damag|mechanism/.test(r)) return "cause";
  return "part";
}

/** At most two short lines; the full name is in the tooltip and in the card below the map. */
function wrap(s: string, max = 25): string[] {
  const out = [""];
  for (const w of s.split(/\s+/)) {
    const last = out[out.length - 1];
    if (!last || last.length + w.length + 1 <= max) out[out.length - 1] = last ? `${last} ${w}` : w;
    else if (out.length < 2) out.push(w);
    else { out[1] = `${last}…`; break; }
  }
  return out.map((l) => (l.length > max + 2 ? `${l.slice(0, max)}…` : l));
}

export function conceptMap(concepts: Concept[], interlinks: Link[]): { nodes: MapNode[]; edges: MapEdge[]; width: number; height: number } {
  const names = concepts.map((c) => c.concept);
  const at = (n: string) => { let i = names.indexOf(n); if (i < 0) i = names.push(n) - 1; return i; };
  const edges: MapEdge[] = [];
  for (const l of nameLinks(concepts, interlinks)) {
    const a = at(l.from), b = at(l.to);
    if (!edges.some((e) => e.a === a && e.b === b)) edges.push({ id: l.id, a, b, relation: l.relation, tone: toneOf(l.relation) });
  }
  // a concept without a link is joined to the one it shares most slides and key words with, shown as a dashed line
  const sets = concepts.map((c) => new Set(words(`${c.concept} ${c.simple}`).map(key)));
  concepts.forEach((c, i) => {
    if (edges.some((e) => e.a === i || e.b === i)) return;
    let best = -1, top = 0;
    concepts.forEach((d, j) => {
      if (i === j) return;
      const score = c.pages.filter((p) => d.pages.includes(p)).length * 2 + [...sets[i]].filter((w) => sets[j].has(w)).length * 0.5;
      if (score > top) { top = score; best = j; }
    });
    if (best >= 0 && top >= 1) edges.push({ id: `near-${i}`, a: Math.min(i, best), b: Math.max(i, best), relation: "same topic", tone: "part", guessed: true });
  });

  // columns: a concept stands to the right of what leads to it (links that would close a circle are ignored here)
  const n = names.length, col = Array<number>(n).fill(0);
  const reach = (from: number, to: number, kept: MapEdge[]): boolean => from === to || kept.some((e) => e.a === from && reach(e.b, to, kept));
  const kept: MapEdge[] = [];
  for (const e of edges) if (!reach(e.b, e.a, kept)) kept.push(e);
  for (let r = 0; r < n; r++) for (const e of kept) col[e.b] = Math.max(col[e.b], Math.min(3, col[e.a] + 1));
  const used = [...new Set(col)].sort((a, b) => a - b);
  const columns = used.map((c) => names.map((_, i) => i).filter((i) => col[i] === c));
  // a few passes put linked concepts at the same height, so fewer lines cross
  const row = Array<number>(n).fill(0);
  const place = () => columns.forEach((ids) => ids.forEach((i, k) => { row[i] = k - (ids.length - 1) / 2; }));
  place();
  for (let r = 0; r < 6; r++) {
    for (const ids of columns) {
      const mid = new Map(ids.map((i) => { const near = edges.flatMap((e) => (e.a === i ? [row[e.b]] : e.b === i ? [row[e.a]] : [])); return [i, near.length ? near.reduce((a, b) => a + b, 0) / near.length : row[i]]; }));
      ids.sort((a, b) => mid.get(a)! - mid.get(b)!);
      place();
    }
  }
  const tallest = Math.max(1, ...columns.map((c) => c.length));
  const height = tallest * (BOX.h + BOX.gapY) + 14;
  const nodes = names.map((label, i) => ({ label, lines: wrap(label), concept: concepts[i], x: 10 + used.indexOf(col[i]) * (BOX.w + BOX.gapX), y: height / 2 + row[i] * (BOX.h + BOX.gapY) - BOX.h / 2 }));
  return { nodes, edges, width: 20 + used.length * BOX.w + (used.length - 1) * BOX.gapX, height };
}
