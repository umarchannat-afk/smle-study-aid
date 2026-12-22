/**
 * Two progressive, indirect hints for a slide's active-recall question. No AI call.
 * Hint 1: a related idea from the same slide that never contains any answer word.
 * Hint 2: the shape of the answer (how many words, first letter) — closer, still not the answer.
 */
type Slide = { n: number; title: string; essentials: string[]; mechanism?: string; terms: { term: string; meaning: string }[]; sentences: { source: string; paraphrases: string[]; why?: string }[] };

const STOP = new Set("the and for with that this from what which when where does into their there these those about after before between cause causes slide lecture shown list listed immediately".split(" "));
const words = (s: string) => s.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const stems = (s: string) => [...new Set(words(s).filter((w) => w.length >= 4 && !STOP.has(w)).map((w) => w.slice(0, 5)))];

export function recallHints(q: string, a: string, p: Slide): [string, string] {
  const answerStems = stems(a);
  const leaks = (s: string) => { const w = words(s).map((x) => x.slice(0, 5)); return answerStems.some((st) => w.includes(st)) || words(s).join(" ").includes(words(a).join(" ")); };
  const qWords = new Set(words(q).filter((w) => w.length >= 4 && !STOP.has(w)));
  const pool = [
    ...p.sentences.flatMap((s) => [s.why, s.paraphrases[0], s.paraphrases[2], s.source]),
    ...p.terms.map((t) => t.meaning), p.mechanism, ...p.essentials,
  ].filter((x): x is string => !!x)
    .flatMap((x) => x.replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[A-Z])/))
    .map((x) => x.trim().replace(/[.!?]+$/, ""))
    .filter((x) => x.length >= 25 && x.length <= 170 && !leaks(x) && !/_{2,}/.test(x));
  const qNorm = words(q).join(" ");
  const scored = pool
    .filter((x) => !qNorm.includes(words(x).join(" ")))
    .map((x) => ({ x, score: words(x).filter((w) => qWords.has(w)).length }))
    .sort((m, n) => n.score - m.score);
  const context = scored[0]?.x;
  const first = context
    ? `Clue from slide ${p.n}: “${context}.” Follow that thought one step further.`
    : !leaks(p.title)
      ? `Picture slide ${p.n}, “${p.title}”. What was the main thing it pointed to?`
      : `Picture slide ${p.n} in your head. What was the first big idea on it?`;

  const parts = words(a).filter((w) => !/^(the|a|an)$/.test(w));
  const lead = a.trim().replace(/^(the|a|an)\s+/i, "").charAt(0).toUpperCase();
  const second = parts.length === 0
    ? "Say your answer out loud in one short phrase before you check."
    : parts.length === 1
      ? `It is one word, starting with “${lead}” (${parts[0].length} letters).`
      : parts.length <= 6
        ? `It is ${parts.length} words; the first one starts with “${lead}”.`
        : (() => { const items = a.split(/,|;|\band\b/).filter((x) => x.trim()).length; return items >= 3 ? `Your answer has ${items} parts; the first one starts with “${lead}”.` : `It is a full phrase of about ${parts.length} words, beginning with “${lead}”.`; })();
  return [first, second];
}
