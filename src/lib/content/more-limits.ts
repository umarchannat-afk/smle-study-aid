/** How many items the sliders can go up to, and how many one AI request makes. */
export type MoreKind = "flashcards" | "clinical";
export const MORE_MAX = { flashcards: 60, clinical: 20, sims: 10, osce: 15 } as const;
export const MORE_BATCH = { flashcards: 20, clinical: 8, sims: 3, osce: 3 } as const;
/** How many skipped slide points one AI request explains. */
export const POINT_BATCH = 20;
