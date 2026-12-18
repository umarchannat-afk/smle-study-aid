/**
 * The one lecture shown on the public /demo page.
 * Chosen because it is the only bundled lecture that passes every content check
 * (30 slides, 104 explained sentences, 35 + 8 MCQs, 40 flashcards, 25 games, 16 animations).
 * Its content was generated in advance and is served as static JSON: opening the demo never calls an AI provider.
 */
export const DEMO_LECTURE_ID = "micro-gastritis-viral-ge";
export const DEMO_DATA = {
  lecture: "/demo-data/lecture.json",
  practice: "/demo-data/practice.json",
} as const;
export const DEMO_STATS = { slides: 30, sentences: 104, mcqs: 35, clinical: 8, flashcards: 40, games: 25, animations: 16, diagrams: 10, keywords: 89 } as const;
export const demoSlideUrl = (n: number) => `/lecture-assets/${DEMO_LECTURE_ID}/p-${String(n).padStart(2, "0")}.jpg`;

/** Study-guide tabs the demo can open directly (`?tab=`), plus the section names the feature tour links with (`?section=`). */
export const DEMO_TABS = ["overview", "radar", "slides", "numbers", "summaries", "concepts", "atlas", "games", "keywords", "flashcards", "mcq", "clinical", "cases", "sim", "osce", "saudi", "bluff", "twin", "weakness", "final", "coverage"] as const;
export type DemoTab = (typeof DEMO_TABS)[number];
const TOUR_SECTIONS: Record<string, DemoTab | "tutor"> = {
  "Case & slides": "slides", "Revision sheets": "summaries", "Animated atlas": "atlas", "25 games": "games", Flashcards: "flashcards",
  "Question bank": "mcq", "Clinical mock exam": "clinical", "Tutor preview": "tutor", "Coverage & progress": "coverage",
};

/** Reads `?tab=` (kept up to date by the study guide, so a refresh returns to the same section) or a legacy `?section=`. */
export function demoStart(search: string): { tab: DemoTab; tutor: boolean } {
  const q = new URLSearchParams(search);
  const tab = q.get("tab");
  if (tab && (DEMO_TABS as readonly string[]).includes(tab)) return { tab: tab as DemoTab, tutor: false };
  const legacy = TOUR_SECTIONS[q.get("section") ?? ""];
  if (legacy === "tutor") return { tab: "overview", tutor: true };
  return { tab: legacy ?? "overview", tutor: false };
}
