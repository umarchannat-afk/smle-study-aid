/** Explanations added later for points that the first guide skipped, per slide. Kept apart from the guide itself. */
import type { PageExplanation } from "../schema/lecture";

export type SlideExtra = { sentences: PageExplanation["sentences"]; recall: PageExplanation["recall"]; skipped: string[] };
export type MorePoints = Record<string, SlideExtra>;

const key = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export function joinPoints(a: MorePoints, b: MorePoints): MorePoints {
  const out: MorePoints = { ...a };
  for (const [n, x] of Object.entries(b)) {
    const had = out[n] ?? { sentences: [], recall: [], skipped: [] };
    const seen = new Set(had.sentences.map((s) => key(s.source)));
    const fresh = x.sentences.filter((s) => !seen.has(key(s.source))).map((s, i) => ({ ...s, id: `p${n}-x${had.sentences.length + i + 1}` }));
    const asked = new Set(had.recall.map((c) => key(c.q)));
    out[n] = { sentences: [...had.sentences, ...fresh], recall: [...had.recall, ...x.recall.filter((c) => !asked.has(key(c.q)))], skipped: [...new Set([...had.skipped, ...x.skipped])] };
  }
  return out;
}

/** The guide's slides with the added explanations in place, each at the position it has on the slide. */
export function withPoints<P extends PageExplanation>(pages: P[], more: MorePoints, textOf?: (n: number) => string): P[] {
  return pages.map((p) => {
    const x = more[p.n];
    if (!x) return p;
    const have = new Set(p.sentences.map((s) => key(s.source)));
    const sentences = [...p.sentences, ...x.sentences.filter((s) => !have.has(key(s.source)))];
    const text = textOf ? key(textOf(p.n)) : "";
    const at = (s: string) => { const i = text.indexOf(key(s).slice(0, 24)); return i < 0 ? Number.MAX_SAFE_INTEGER : i; };
    const asked = new Set(p.recall.map((c) => key(c.q)));
    return { ...p, aside: [...new Set([...(p.aside ?? []), ...x.skipped])], sentences: text ? sentences.map((s, i) => ({ s, i, k: at(s.source) })).sort((a, b) => a.k - b.k || a.i - b.i).map((r) => r.s) : sentences, recall: [...x.recall.filter((c) => !asked.has(key(c.q))), ...p.recall] };
  });
}
