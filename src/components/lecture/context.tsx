"use client";
import { createContext, useContext } from "react";
import type { Diagram, Keyword } from "@/lib/schema/lecture";

export type LectureCtx = {
  lectureId: string;
  title: string;
  pageCount: number;
  diagrams: Diagram[];
  keywords: Keyword[];
  /** open the persistent source-slide viewer at page n */
  openPage: (n: number) => void;
  translateSection: (section: string, itemId?: string) => Promise<{ translated: unknown; status: "cached" | "generated" }>;
};

const Ctx = createContext<LectureCtx | null>(null);
export const LectureProvider = Ctx.Provider;
export function useLecture(): LectureCtx {
  const c = useContext(Ctx);
  if (!c) return { lectureId: "unknown", title: "", pageCount: 0, diagrams: [], keywords: [], openPage: () => {}, translateSection: async () => { throw new Error("Translation is unavailable."); } };
  return c;
}
