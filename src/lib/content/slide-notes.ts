import type { StudyContent } from "../schema/lecture";
import { isStudySlide, type SlideText } from "./slide-filter";

// Read-only recovery for interrupted guides. Only reuse notes cited to this exact page.
export function missingSlideNotes(pages: SlideText[], study: StudyContent) {
  const explained = new Set(study.pages.map(page => page.n));
  const notes = new Map<number, Set<string>>();
  const index = (refs: number[], text: string) => {
    if (refs?.length !== 1 || !text?.trim() || explained.has(refs[0])) return;
    const entries = notes.get(refs[0]) ?? new Set<string>();
    entries.add(text);
    notes.set(refs[0], entries);
  };
  for (const group of study.summaries?.master ?? []) for (const point of group.points ?? []) index(point.pages, point.text);
  for (const keyword of study.keywords ?? []) index(keyword.pages, keyword.term + " — " + keyword.definition);
  return pages.filter(page => !explained.has(page.n) && isStudySlide(page, pages.length))
    .map(page => ({ n: page.n, source: page.text.trim(), notes: [...(notes.get(page.n) ?? [])] }));
}
