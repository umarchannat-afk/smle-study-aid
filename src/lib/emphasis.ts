import type { Keyword } from "@/lib/schema/lecture";

/** Words that name many different things: on their own they say nothing about which keyword is meant. */
const GENERIC = new Set("protein enzyme cell virus bacteria toxin antigen antibody receptor membrane acid factor disease infection syndrome disorder clinical feature treatment diagnosis cause type test blood tissue liver skin gene immunity immune response activation stimulation inhibition synthesis metabolism pathway body patient drug therapy".split(" "));
const SMALL = new Set(["the", "a", "an", "of", "in", "and", "or", "by", "to", "is", "are", "with", "for", "on"]);
const words = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean)
  .map((w) => (w.length > 4 && !/(ss|us|is)$/.test(w) ? w.replace(/s$/, "") : w));
const specific = (list: string[]) => list.some((w) => w.length > 1 && !GENERIC.has(w) && !SMALL.has(w) && !/^\d+$/.test(w));
const inside = (part: string[], whole: string[]) => ` ${whole.join(" ")} `.includes(` ${part.join(" ")} `);

/** A term, and what it is called outside and inside its brackets: "Epstein-Barr virus (EBV)". */
const names = (term: string) => [term, term.replace(/\([^)]*\)?/g, " "), ...[...term.matchAll(/\(([^)]*)\)?/g)].map((m) => m[1])]
  .map(words).filter((n) => n.length);

/**
 * The keyword a phrase from the slide is about: the phrase contains the keyword's whole name, or is a specific part of that name.
 * One shared word is not enough ("Gs protein" is not "Protein A"): no meaning is better than a wrong one.
 */
export function findEmphasisKeyword(phrase: string, keywords: Keyword[]): Keyword | undefined {
  const source = names(phrase);
  let best: { keyword: Keyword; score: number } | undefined;
  for (const keyword of keywords) for (const [n, name] of names(keyword.term).entries()) for (const [m, said] of source.entries()) {
    const same = name.join(" ") === said.join(" ");
    const fits = same || (inside(name, said) && (specific(name) || (n < 2 && name.length > 1))) || (m < 2 && inside(said, name) && specific(said)); // what a phrase only mentions in brackets must be the keyword itself
    const score = fits ? Math.min(name.length, said.length) / Math.max(name.length, said.length) : 0;
    if (score > (best?.score ?? 0)) best = { keyword, score };
  }
  return best?.keyword;
}
