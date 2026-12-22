"use client";
import { createContext, useContext } from "react";
import type { ClinicalMCQ, Diagram, Flashcard, Keyword, MCQ, PageExplanation } from "@/lib/schema/lecture";

export type ArabicBundle = { slides?: PageExplanation[]; flashcards?: Flashcard[]; mcqs?: MCQ[]; clinical?: ClinicalMCQ[] };

export type LectureCtx = {
  lectureId: string;
  title: string;
  pageCount: number;
  diagrams: Diagram[];
  keywords: Keyword[];
  /** open the persistent source-slide viewer at page n */
  openPage: (n: number) => void;
  translateSection: (section: string, itemId?: string) => Promise<{ translated: unknown; status: "cached" | "generated"; complete?: boolean; note?: string }>;
  /** study-content language chosen by the student, and the assembled Arabic copies (same shape as English) */
  contentLang?: "en" | "ar" | "both";
  arabic?: ArabicBundle | null;
  slides?: (string | null)[];
};

/** False while a section is kept in the background: its timers and keys must rest. */
export const SectionActive = createContext(true);
const Ctx = createContext<LectureCtx | null>(null);
export const LectureProvider = Ctx.Provider;
export function useLecture(): LectureCtx {
  const c = useContext(Ctx);
  if (!c) return { lectureId: "unknown", title: "", pageCount: 0, diagrams: [], keywords: [], openPage: () => {}, translateSection: async () => { throw new Error("Translation is unavailable."); } };
  return c;
}
