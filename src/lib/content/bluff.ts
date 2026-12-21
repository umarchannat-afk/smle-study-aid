/**
 * Bluff Test: confident one-line answers, half of them wrong, made from the lecture's own checked questions.
 * No AI call: a bluff is one of the question's wrong options, so the app always knows the truth and the slide behind it.
 */
export type BluffSource = { id: string; stem: string; options: string[]; answer: number; pages: number[] };
export type Claim<Q extends BluffSource = BluffSource> = { q: Q; said: number; bluff: boolean };
export type Verdict = "caught" | "fooled" | "trusted" | "doubted";

const shuffle = <T,>(a: T[], rnd: () => number) => {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
};
// "All of the above"-style options and pictures-only questions do not read as a claim
const speakable = (q: BluffSource) => q.options.length > 2 && !q.options.some((o) => /\b(all|none|both) of (the|these)|^(both|neither) /i.test(o));

/** A round: questions not seen yet come first, and half of the claims (rounded up) are bluffs. */
export function bluffRound<Q extends BluffSource>(pool: Q[], seen: Set<string>, size = 8, rnd: () => number = Math.random): Claim<Q>[] {
  const ok = shuffle(pool.filter(speakable), rnd);
  const picked = [...ok.filter((q) => !seen.has(q.id)), ...ok.filter((q) => seen.has(q.id))].slice(0, size);
  const lies = new Set(shuffle(picked.map((_, i) => i), rnd).slice(0, Math.ceil(picked.length / 2)));
  return picked.map((q, i) => {
    const wrong = q.options.map((_, o) => o).filter((o) => o !== q.answer);
    return { q, bluff: lies.has(i), said: lies.has(i) ? wrong[Math.floor(rnd() * wrong.length)] : q.answer };
  });
}
export const judge = (c: Claim, trust: boolean): Verdict => (c.bluff ? (trust ? "fooled" : "caught") : trust ? "trusted" : "doubted");
