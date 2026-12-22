/**
 * Exam Radar: reads the signals a professor leaves in the slides (colour, underline, repetition, "gold standard"-type words,
 * summary and case slides) and ranks what is worth studying first. Plain arithmetic on the lecture itself: no AI call.
 * It is a study priority, not a leak and not a probability.
 */
export type RadarKeyword = { id: string; term: string; definition: string; sentence: string; emphasis: string[]; pages: number[] };
export type RadarInput = { keywords: RadarKeyword[]; pages: { n: number; title: string }[]; pageText: { n: number; text: string }[] };
export type Signal = { kind: "style" | "repeat" | "word" | "summary" | "title" | "number"; text?: string; n?: number };
export type RadarPoint = { id: string; term: string; definition: string; pages: number[]; score: number; signals: Signal[] };
export type RadarSlide = { n: number; title: string; heat: number };
export type Radar = { points: RadarPoint[]; slides: RadarSlide[]; total: number };
export const MINUTES_PER_SLIDE = 5;

const ADMIN = /^(title\b|thank|references?\b|bibliography|outline|agenda|contents|topics of)/i;
const RECAP = /\b(summary|objectives?|outcomes?|take.?home|key points|recap|case)\b/i;
const EXAM_WORD = /\b(gold standard|most common(?:ly)?|most important|first.line|drug of choice|treatment of choice|hallmark|pathognomonic|characteristic(?:ally)?|contraindicated|confirm(?:s|ed|ation)?|diagnostic|leading cause|rate.limiting|never|best)\b/i;
const STYLE: Record<string, number> = { highlight: 2.4, color: 2, underline: 1.6, bold: 0.8 };

const norm = (s: string) => s.toLowerCase().replace(/[‐-―]/g, "-").replace(/[^\p{L}\p{N}<>%-]+/gu, " ").trim();
const core = (term: string) => norm(term.replace(/\([^)]*\)/g, " ")) || norm(term);
/** Is the term on this page? Short terms must appear as written, long phrases need most of their main words. */
const mentions = (c: string, text: string) => {
  if (` ${text} `.includes(` ${c} `)) return true;
  const words = c.split(" ").filter((w) => w.length > 3);
  return words.length >= 3 && words.filter((w) => text.includes(w)).length / words.length >= 0.8;
};

export function buildRadar({ keywords, pages, pageText }: RadarInput): Radar {
  const titles = new Map(pages.map((p) => [p.n, p.title]));
  const texts = new Map(pageText.map((p) => [p.n, norm(p.text)]));
  const all = [...new Set([...titles.keys(), ...texts.keys()])].sort((a, b) => a - b);
  const study = all.filter((n) => !ADMIN.test((titles.get(n) ?? "").trim()));
  const share = (k: string) => keywords.filter((x) => x.emphasis.includes(k)).length / Math.max(1, keywords.length);
  const points: (RadarPoint & { c: string })[] = [];
  for (const k of keywords) {
    const on = k.pages.filter((n) => study.includes(n));
    const c = core(k.term);
    if (!on.length || c.length < 2) continue;
    const signals: Signal[] = [];
    // the rarer a style is in this lecture, the more it says: if everything is red, red means little
    const styles = k.emphasis.filter((e) => STYLE[e]);
    let score = styles.reduce((s, e) => s + STYLE[e] * (1.1 - share(e)), 0);
    if (styles.some((e) => e !== "bold")) signals.push({ kind: "style", text: styles.join(" + ") });
    const seen = study.filter((n) => mentions(c, texts.get(n) ?? ""));
    const repeats = new Set([...on, ...seen]).size;
    if (repeats > 1) {
      // a word on nearly every slide is the topic of the lecture, not an exam point
      score += repeats > study.length * 0.22 ? 0.3 : Math.min(3, Math.log2(repeats) * 1.2);
      signals.push({ kind: "repeat", n: repeats });
    }
    const word = `${k.term}. ${k.sentence}`.match(EXAM_WORD)?.[0];
    if (word) { score += 1.8; signals.push({ kind: "word", text: word.toLowerCase() }); }
    if ([...new Set([...on, ...seen])].some((n) => RECAP.test(titles.get(n) ?? ""))) { score += 1.5; signals.push({ kind: "summary" }); }
    if (study.some((n) => mentions(c, norm(titles.get(n) ?? "")))) { score += 0.8; signals.push({ kind: "title" }); }
    if (/\d/.test(k.term)) { score += 0.6; signals.push({ kind: "number" }); }
    points.push({ id: k.id, term: k.term, definition: k.definition, pages: on, score, signals, c });
  }
  points.sort((a, b) => b.score - a.score || a.pages[0] - b.pages[0]);
  const heat = new Map<number, number>();
  for (const p of points) for (const n of p.pages) heat.set(n, (heat.get(n) ?? 0) + p.score / p.pages.length);
  const unique: RadarPoint[] = [];
  const kept: string[] = [];
  for (const { c, ...p } of points) if (!kept.some((k) => k === c || ` ${k} `.includes(` ${c} `) || ` ${c} `.includes(` ${k} `))) { kept.push(c); unique.push(p); }
  const slides = all.map((n) => ({ n, title: titles.get(n) ?? "", heat: heat.get(n) ?? 0 }));
  return { points: unique, slides, total: slides.reduce((s, x) => s + x.heat, 0) };
}

/** The best slides for the time left, in lecture order, and the share of all signals they carry. */
export function planFor(slides: { n: number; heat: number }[], minutes: number) {
  const total = slides.reduce((s, x) => s + x.heat, 0);
  const pick = slides.filter((x) => x.heat > 0).sort((a, b) => b.heat - a.heat || a.n - b.n).slice(0, Math.max(1, Math.floor(minutes / MINUTES_PER_SLIDE)));
  return { slides: pick.map((x) => x.n).sort((a, b) => a - b), share: total ? Math.round((100 * pick.reduce((s, x) => s + x.heat, 0)) / total) : 0 };
}

type Q = { id: string; stem: string; options: string[]; answer: number; explanation: string; takeaway: string; pages: number[] };
/** Practice questions that really test a point: the term is in the question, its right answer or its lesson. */
export const questionsFor = <T extends Q>(p: Pick<RadarPoint, "term" | "pages">, qs: T[]): T[] => {
  const c = core(p.term);
  return qs.filter((q) => q.pages.some((n) => p.pages.includes(n)) && mentions(c, norm([q.stem, q.options[q.answer], q.explanation, q.takeaway].join(" "))));
};
