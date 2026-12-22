/**
 * Which points of a slide are really explained? A slide used to count as done as soon as ONE of its points had an
 * explanation. Here the slide's text is cut into points (wrapped PDF lines are joined again), each point is checked
 * against the explained ones, and the rest are listed with what the guide already says about them. No AI.
 */
import type { PageExplanation, StudyContent } from "../schema/lecture";
import { isAdministrativeStudyTerm, type SlideText } from "./slide-filter";

const BULLET = /^\s*(?:[•●▪◦○‣∙·*➢➤✓❖§]|[–—-](?=\s)|\d{1,2}[.)](?=\s))\s*/u;
const OPEN_END = /(?:\b(?:of|the|and|or|to|with|by|in|for|a|an|as|is|are|was|from|that|which|on|at|into|than|due|may|can|not|no)|[,&/(–—-])$/i;
const STOP = new Set("the and for with that this from into are was were has have had its their they them than then there these those can may not but also only such very most more some any all each other which when where what who how due".split(" "));
const flat = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Meaning-carrying words, cut to a short stem so "nodes" matches "node". */
export const stems = (s: string) => [...new Set(flat(s).split(" ").filter((w) => (w.length > 2 || /\d/.test(w)) && !STOP.has(w)).map((w) => w.slice(0, 5)))];
export const share = (point: string, text: Set<string>) => { const w = stems(point); return w.length ? w.filter((x) => text.has(x)).length / w.length : 1; };

/** Running headers and footers: the same short line on many slides. */
export function repeatedLines(pages: SlideText[]): Set<string> {
  const seen = new Map<string, number>();
  for (const p of pages) for (const l of new Set(p.text.split("\n").map(flat).filter(Boolean))) seen.set(l, (seen.get(l) ?? 0) + 1);
  const limit = Math.min(6, Math.max(4, pages.length * 0.12));
  return new Set([...seen].filter(([, n]) => n >= limit).map(([l]) => l));
}

/** The slide's teaching points, in order, each as one full line. */
export function slidePoints(text: string, title = "", repeated: ReadonlySet<string> = new Set()): string[] {
  const out: { text: string; bullet: boolean }[] = [];
  let joinNext = false;
  for (const raw of text.split("\n")) {
    const alone = !raw.replace(BULLET, "").trim(); // the PDF put the bullet on a line of its own
    if (alone) { joinNext = false; if (raw.trim()) out.push({ text: "", bullet: true }); continue; }
    const line = raw.replace(BULLET, "").replace(/\s+/g, " ").trim();
    if (/^[\d\s./]+$/.test(line) || repeated.has(flat(line)) || flat(line) === flat(title) || isAdministrativeStudyTerm(line)) { joinNext = false; continue; }
    const bullet = BULLET.test(raw);
    const last = out[out.length - 1];
    if (last && !bullet) {
      if (!last.text) { last.text = line; continue; }
      const closed = /[.!?;]$/.test(last.text);
      if (!closed && (joinNext || /^[\p{Ll}(&]/u.test(line) || OPEN_END.test(last.text) || (last.bullet && last.text.length >= 40 && !/:$/.test(last.text)))) {
        last.text += ` ${line}`;
        joinNext = OPEN_END.test(line);
        continue;
      }
      // "Examples: Toxoplasmosis" followed by short lines is one list
      if (!closed && /:/.test(last.text) && line.split(" ").length <= 4 && !/:/.test(line)) { last.text += `${/:$/.test(last.text) ? "" : ","} ${line}`; continue; }
    }
    joinNext = false;
    out.push({ text: line, bullet });
  }
  const seen = new Set<string>();
  return out.map((p) => p.text.trim()).filter((p) => {
    const key = flat(p);
    if (!key || seen.has(key) || /:$/.test(p)) return false;
    seen.add(key);
    return stems(p).length >= 3 || (/:\s*\S/.test(p) && stems(p).length >= 2);
  });
}

/** Points of this slide that no explanation covers yet. */
export function missingPoints(page: Pick<PageExplanation, "title" | "sentences" | "needsReview" | "aside">, source: string, repeated?: ReadonlySet<string>): string[] {
  if (page.needsReview) return [];
  const told = new Set(page.sentences.flatMap((s) => stems(s.source)));
  const aside = new Set((page.aside ?? []).map(flat));
  return slidePoints(source, page.title, repeated).filter((p) => share(p, told) < 0.6 && !aside.has(flat(p)));
}

export type PointCount = { explained: number; total: number; missing: Map<number, string[]> };
export function pointCount(pages: PageExplanation[], sources: SlideText[]): PointCount {
  const repeated = repeatedLines(sources);
  const text = new Map(sources.map((s) => [s.n, s.text]));
  const missing = new Map<number, string[]>();
  let explained = 0, left = 0;
  for (const p of pages) {
    const m = missingPoints(p, text.get(p.n) ?? "", repeated);
    if (m.length) missing.set(p.n, m);
    explained += p.sentences.length;
    left += m.length;
  }
  return { explained, total: explained + left, missing };
}

/** What the saved guide already says about a point that has no explanation of its own. */
export function guideNotes(point: string, page: PageExplanation, study: Pick<StudyContent, "keywords" | "concepts" | "summaries">, max = 3): string[] {
  const mine = new Set(stems(point));
  const line = ` ${flat(point)} `;
  // a one-word name must be in the point itself ("Protein A" is not about every protein)
  const names = (term: string) => { const w = stems(term); return w.length > 1 ? w.every((x) => mine.has(x)) && flat(term).split(" ").length <= 5 : line.includes(` ${flat(term)}`) && flat(term).length > 2; };
  const about = (text: string, need: number) => { const w = stems(text); return w.length > 0 && w.filter((x) => mine.has(x)).length / Math.min(w.length, mine.size) >= need; };
  const found = [
    ...page.essentials.filter((e) => about(e, 0.5)),
    ...page.terms.filter((t) => names(t.term)).map((t) => `${t.term}: ${t.meaning}`),
    ...(study.keywords ?? []).filter((k) => names(k.term)).map((k) => `${k.term}: ${k.definition}`),
    ...(study.concepts ?? []).filter((c) => names(c.concept)).map((c) => `${c.concept}: ${c.simple}${c.analogy ? ` ${c.analogy}` : ""}`),
    ...(study.summaries?.triggers ?? []).filter((t) => t.pages.includes(page.n) && about(`${t.keyword} ${t.answer}`, 0.6)).map((t) => t.answer),
    ...(study.summaries?.master ?? []).flatMap((g) => g.points ?? []).filter((m) => m.pages.includes(page.n) && about(m.text, 0.6)).map((m) => m.text),
    ...[page.mechanism ?? ""].filter((m) => about(m, 0.6)),
  ].map((x) => x.trim()).filter(Boolean);
  const kept: string[] = [];
  for (const note of found) {
    if (flat(note) === flat(point) || kept.some((k) => { const s = new Set(stems(k)); return share(note, s) > 0.8; })) continue;
    kept.push(note);
    if (kept.length === max) break;
  }
  return kept;
}
