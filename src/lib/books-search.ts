/** Finds the book page that explains a slide's topic best. Plain word search over the page texts: no AI, no cost. */
import { isAspect } from "./content/slide-subject";

export type Book = { id: string; name: string; file: string; pages: string[]; problem?: string };
export type BookHit = { bookId: string; book: string; page: number; diagram: boolean; words: string[]; preview: string };

const STOP = new Set("a an the of to in on at by for and or is are was were be been as with from that this these those it its their there which what when where how why can may will not also than then into during due such other each more most some have has had do does no between within about after before both they them his her patient patients include includes including called causes cause usually lecture slide".split(" "));
const norm = (s: string) => s.normalize("NFKC").toLowerCase();
/** Same word in singular and plural. */
const stem = (w: string) => (w.length > 4 ? w.replace(/(?:ies|es|s)$/, "").replace(/ae$/, "a") : w); // cholerae = cholera
export const tokens = (s: string) => (norm(s).match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)).map(stem);
const FIGURE = /\b(?:fig(?:ure)?s?\.?|plate)\s*\d+/i;

type Prepared = { tf: Map<string, number>; len: number; flat: string; list: boolean; captions: string };
const cache = new WeakMap<Book, Prepared[]>();
function prepare(book: Book): Prepared[] {
  let p = cache.get(book);
  if (!p) {
    p = book.pages.map((text) => {
      const words = tokens(text);
      const tf = new Map<string, number>();
      for (const w of words) tf.set(w, (tf.get(w) ?? 0) + 1);
      const all = text.match(/\S+/g) ?? [];
      // contents, index and reference pages name every topic but explain none
      const numbers = all.filter((w) => /^[\d.,;:–-]*\d[\d.,;:–\-ftb]*$/.test(w)).length;
      const list = numbers > all.length * 0.16 || /^\W*(?:\S+\s+){0,3}(?:table of contents|contents|index|references|bibliography|further reading)\b/i.test(text) || (text.match(/et al|doi/gi)?.length ?? 0) > 6;
      const captions = [...text.matchAll(/\b(?:fig(?:ure)?\.?|plate)\s*\d+[\s\S]{0,260}/gi)].map((m) => m[0]).join(" ");
      return { tf, len: words.length, flat: ` ${words.join(" ")} `, list, captions: ` ${tokens(captions).join(" ")} ` };
    });
    cache.set(book, p);
  }
  return p;
}

export function searchBooks(books: Book[], topic: string, sentence = "", limit = 8, subject = ""): BookHit[] {
  const weights = new Map<string, number>();
  for (const w of tokens(sentence)) weights.set(w, 1);
  // "laboratory diagnosis" is on hundreds of pages: such words only help to choose between pages about the subject
  const aspects = new Set(tokens((topic.match(/[\p{L}\p{N}]+/gu) ?? []).filter(isAspect).join(" ")));
  const about = [...new Set(tokens(subject))];
  const asked = [...new Set([...about, ...tokens(topic)])];
  const specific = asked.filter((w) => !aspects.has(w));
  const main = specific.length ? specific : asked;
  for (const w of asked) weights.set(w, about.includes(w) ? 4 : aspects.has(w) && specific.length ? 0.6 : 2.5);
  if (!weights.size) return [];
  const pages = books.flatMap((b) => prepare(b).map((p, i) => ({ b, p, n: i + 1 })));
  const total = pages.length || 1;
  const idf = new Map([...weights.keys()].map((w) => { const df = pages.filter((x) => x.p.tf.has(w)).length; return [w, df ? Math.log(1 + (total - df + 0.5) / (df + 0.5)) : 0]; }));
  const avg = pages.reduce((a, x) => a + x.p.len, 0) / total || 1;
  const pairs = tokens(topic).slice(1).map((w, i) => ` ${tokens(topic)[i]} ${w} `);
  // Pages must be about the slide's subject. When no page has all of its words, those with the most of them count.
  // A short name (EBV) counts as a mention but is not required, since a page may only use the full name.
  const full = [...new Set(tokens(subject.replace(/\b[A-Z]{2,5}\b/g, " ")))];
  const must = full.length ? full : about;
  const cover = (p: Prepared) => must.filter((w) => p.tf.has(w)).length;
  const need = must.length ? Math.max(0, ...pages.filter((x) => !x.p.list).map((x) => cover(x.p))) : 0;
  const hits = pages.map(({ b, p, n }) => {
    if (need && cover(p) < need) return null;
    let score = 0, found = 0;
    for (const [w, weight] of weights) {
      const f = p.tf.get(w) ?? 0;
      if (!f) continue;
      if (main.includes(w)) found++;
      score += weight * idf.get(w)! * ((f * 2.2) / (f + 1.2 * (0.35 + 0.65 * (p.len / avg))));
    }
    if (!score || (main.length && !found)) return null;
    score *= 0.4 + 0.6 * (main.length ? found / main.length : 1); // a page about all of the topic beats one that repeats a single word
    if (about.length) score *= 1 + Math.min(3, (50 * about.reduce((a, w) => a + (p.tf.get(w) ?? 0), 0)) / Math.max(120, p.len)); // mostly about the subject, not a passing mention
    score *= 1 + 0.25 * pairs.filter((x) => p.flat.includes(x)).length;
    if (main.some((w) => p.flat.slice(0, 260).includes(` ${w} `))) score *= 1.12; // named at the top of the page
    const shown = main.some((w) => p.captions.includes(` ${w} `));
    if (shown) score *= 1.25; // a diagram of the topic
    if (p.list) score *= 0.1;
    if (p.len < 40) score *= 0.5;
    return { b, n, score, diagram: shown || FIGURE.test(b.pages[n - 1]) };
  }).filter((x): x is NonNullable<typeof x> => !!x).sort((a, z) => z.score - a.score);
  const best = hits[0]?.score ?? 0;
  return hits.filter((h) => h.score >= best * 0.25).slice(0, limit).map((h) => {
    const text = h.b.pages[h.n - 1];
    const low = norm(text);
    const at = Math.max(0, Math.min(...main.map((w) => low.indexOf(w)).filter((i) => i >= 0), text.length) - 50);
    return { bookId: h.b.id, book: h.b.name, page: h.n, diagram: h.diagram, words: main, preview: text.slice(at === text.length - 50 ? 0 : at, at + 170) };
  });
}
