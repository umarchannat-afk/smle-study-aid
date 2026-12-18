import type { Activity, ClinicalMCQ, Flashcard, MCQ, StudyContent, Extraction } from "../schema/lecture";

export type CoverageRow = { n: number; title: string; sentences: number; summary: number; keywords: number; visuals: number; activities: number; flashcards: number; questions: number; status: "covered" | "partial" | "review" | "missing"; textChars: number };

/** Page-by-page coverage report. Counts only — safe to show to every plan. */
export function coverage(s: StudyContent, acts: Activity[], cards: Flashcard[], qs: { mcqs: MCQ[]; clinical: ClinicalMCQ[] }, ex: Extraction | null, pageCount: number): CoverageRow[] {
  const count = (pages: number[][], n: number) => pages.filter((p) => p.includes(n)).length;
  const sumPages = [...s.summaries.master.flatMap((m) => m.points.map((p) => p.pages)), ...s.summaries.fiveMinute.map((f) => f.pages), ...s.summaries.traps.map((t) => t.pages), ...s.summaries.triggers.map((t) => t.pages)];
  const kw = s.keywords.map((k) => k.pages);
  const vis = [...s.diagrams.map((d) => d.pages), ...s.loops.map((l) => l.pages)];
  const ac = acts.map((a) => a.pages);
  const fc = cards.map((c) => c.pages);
  const q = [...qs.mcqs, ...qs.clinical].map((x) => x.pages);
  return Array.from({ length: pageCount }, (_, i) => {
    const n = i + 1;
    const p = s.pages.find((x) => x.n === n);
    const row = { n, title: p?.title ?? "—", sentences: p?.sentences.length ?? 0, summary: count(sumPages, n), keywords: count(kw, n), visuals: count(vis, n), activities: count(ac, n), flashcards: count(fc, n), questions: count(q, n), textChars: ex?.pages.find((x) => x.n === n)?.text.length ?? 0 };
    const practice = row.keywords + row.activities + row.flashcards + row.questions;
    const status: CoverageRow["status"] = p?.needsReview ? "review" : !p ? "missing" : (row.sentences > 0 || p.essentials.length > 0) && (practice > 0 || row.textChars < 120) ? "covered" : "partial";
    return { ...row, status };
  });
}
