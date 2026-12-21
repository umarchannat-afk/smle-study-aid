/**
 * Puts each "Why not" / "When this answer would be correct" note back under the option it is about.
 * AI-written MCQs sometimes list these per-option notes in the wrong order, so a note about
 * Hirschsprung ended up under the "hypertrophy" option. No AI: the notes are re-matched to the
 * options by the words they share (best one-to-one assignment), and only when that is clearly better
 * than the stored order. A "when correct" note that describes the right answer instead of its own
 * option is hidden rather than shown under the wrong option.
 */
const STOP = new Set("with that this from into which when where what there their than then also only such have been were will would could should about after before because between during most more less very each other these those them they your does other its it's".split(" "));
const stems = (s = "") => new Set((s.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !STOP.has(w)).map((w) => w.slice(0, 5)));
const overlap = (a: Set<string>, b: Set<string>) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n; };

function permutations(n: number): number[][] {
  if (n <= 1) return [[0]];
  const out: number[][] = [];
  for (const p of permutations(n - 1)) for (let i = 0; i <= p.length; i++) out.push([...p.slice(0, i), n - 1, ...p.slice(i)]);
  return out;
}
const PERMS = permutations(4);

/** Best order of `notes` for `options` (notes[perm[j]] goes under option j). Identity unless clearly better. */
function align(options: string[], notes: string[]): string[] {
  if (options.length !== 4 || notes.length !== 4) return notes;
  const o = options.map(stems), n = notes.map(stems);
  const score = (p: number[]) => p.reduce((s, k, j) => s + overlap(o[j], n[k]), 0);
  const base = score([0, 1, 2, 3]);
  let best = [0, 1, 2, 3], bestScore = base;
  for (const p of PERMS) { const s = score(p); if (s > bestScore) { best = p; bestScore = s; } }
  return bestScore >= base + 2 ? best.map((k) => notes[k]) : notes;
}

export function alignMcqNotes<Q extends { options: string[]; answer: number; whyWrong: string[]; whenCorrect?: string[]; explanation?: string }>(q: Q): Q {
  const whyWrong = align(q.options, q.whyWrong);
  let whenCorrect = q.whenCorrect ? align(q.options, q.whenCorrect) : undefined;
  if (whenCorrect) {
    const right = stems(`${q.options[q.answer]} ${q.explanation ?? ""}`);
    whenCorrect = whenCorrect.map((w, j) => {
      if (j === q.answer || !w) return w;
      const own = overlap(stems(q.options[j]), stems(w));
      const toRight = overlap(right, stems(w));
      return toRight >= 2 && toRight > own ? "" : w; // describes the correct answer more than this option
    });
  }
  return { ...q, whyWrong, whenCorrect };
}
