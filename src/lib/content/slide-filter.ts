/** Distinguish teaching slides from cover, course-admin, objective, and closing matter. */
export type SlideText = { n: number; text: string; emphasis?: (string | { text: string })[]; needsReview?: boolean };

const tidy = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
const words = (s: string) => tidy(s).split(" ").filter(Boolean);
const OBJECTIVES = /\b(learning objectives?|learning outcomes?|objectives of (this|the) lecture|by the end of (this|the) (lecture|session)|on completion (of|students)|course objectives?)\b/i;
const ADMIN = /\b(department of|faculty of|school of medicine|university|college|presented by|prepared by|course coordinator|course code|lecturer|instructor|professor|academic year|semester)\b/i;
const CLOSING = /\b(thank you|thanks for listening|any questions|questions\s*\??|end of (the )?(lecture|presentation)|references|bibliography|further reading)\b/i;

/** True when a source phrase is lecture housekeeping rather than a medical fact. */
export function isAdministrativeStudyTerm(value: string): boolean {
  return OBJECTIVES.test(value) || ADMIN.test(value) || /^(thank you|questions?|references|bibliography|learning objectives?|learning outcomes?)$/i.test(value.trim());
}

/** Keep a substantive last slide; drop the opening cover and pages that only organize or close the lecture. */
export function isStudySlide(page: SlideText, totalPages: number): boolean {
  if (totalPages > 1 && page.n === 1) return false;
  const text = page.text ?? "";
  const count = words(text).length;
  if (!count) return page.needsReview === true;
  if (OBJECTIVES.test(text)) return false;
  const emphasis = page.emphasis?.map((item) => typeof item === "string" ? item : item.text).join(" ") ?? "";
  const joined = `${text}\n${emphasis}`;
  if (CLOSING.test(text) && (count < 130 || /\breferences|bibliography\b/i.test(text))) return false;
  if (ADMIN.test(joined) && count < 45 && !/\b(case|patient|diagnos|treat|mechanism|pathophysi|symptom|sign|test|organism|disease|syndrome|infection|therapy)\b/i.test(text)) return false;
  return true;
}

/** Hide stale generated entries tied only to non-study slides, without editing saved lecture files. */
export function stripExcludedStudyMaterial<T>(value: T, includedPages: ReadonlySet<number>): T {
  const drop = Symbol("drop");
  const visit = (item: unknown): unknown | typeof drop => {
    if (typeof item === "string") return item;
    if (Array.isArray(item)) return item.map(visit).filter((x) => x !== drop);
    if (!item || typeof item !== "object") return item;
    const row = item as Record<string, unknown>;
    if (typeof row.n === "number" && typeof row.title === "string" && !includedPages.has(row.n)) return drop;
    if (typeof row.page === "number" && !includedPages.has(row.page)) return drop;
    if ([row.term, row.title, row.heading, row.name, row.text].some((x) => typeof x === "string" && isAdministrativeStudyTerm(x))) return drop;
    const result: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(row)) {
      if (key === "pages" && Array.isArray(child) && child.every((x) => typeof x === "number")) {
        const kept = child.filter((x) => includedPages.has(x as number));
        if (child.length && !kept.length) return drop;
        result[key] = kept;
        continue;
      }
      const cleaned = visit(child);
      if (cleaned !== drop) result[key] = cleaned;
    }
    return result;
  };
  const cleaned = visit(value);
  return (cleaned === drop ? value : cleaned) as T;
}
