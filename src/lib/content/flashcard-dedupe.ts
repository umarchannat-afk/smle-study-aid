/**
 * Near-duplicate flashcards: the AI often writes the same fact twice with slightly different wording
 * ("What is the optimum pH for pepsin?" / "...pepsin activity in the stomach?"). No AI: cards are compared
 * by their meaningful words. Hints and every other field of the kept card are left untouched.
 */
const STOP = new Set("the and for with which what that this from are is was were does into its their than then there these those how why when where who most main primary type kind called known".split(" "));
const words = (s = "") => new Set((s.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter((w) => !STOP.has(w)).map((w) => w.slice(0, 6)));
const jaccard = (a: Set<string>, b: Set<string>) => { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n); };
const same = (a: Set<string>, b: Set<string>) => a.size > 0 && a.size === b.size && [...a].every((x) => b.has(x));

type Card = { front: string; back: string; lectureId?: string };

/** True when `c` repeats one of `have` (same lecture). */
export function isDuplicateCard(c: Card, have: Card[]): boolean {
  const f = words(c.front), b = words(c.back), all = words(`${c.front} ${c.back}`);
  return have.some((h) => {
    if (h.lectureId && c.lectureId && h.lectureId !== c.lectureId) return false;
    const hf = words(h.front), hb = words(h.back);
    // same answer and nearly the same question (a one-word answer like "Cimetidine" can belong to different facts, so ask more)
    if (same(b, hb) && jaccard(f, hf) >= (b.size <= 3 ? 0.7 : 0.5)) return true;
    if (jaccard(f, hf) >= 0.8) return true;                        // the same question reworded
    return jaccard(all, words(`${h.front} ${h.back}`)) >= 0.65;    // the same fact overall
  });
}

/** Keeps the first card of every group of near-duplicates, in the original order. */
export function dedupeCards<C extends Card>(cards: C[]): C[] {
  const out: C[] = [];
  for (const c of cards) if (!isDuplicateCard(c, out)) out.push(c);
  return out;
}
