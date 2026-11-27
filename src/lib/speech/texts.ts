/** Readable text of study items in reading order, for narration (ids, page numbers, enums are skipped). */
import type { PageExplanation } from "@/lib/schema/lecture";

const SKIP = new Set(["id", "type", "n", "page", "pages", "answer", "diagramId", "nodeId", "from", "to", "template", "format", "priority", "provenance", "kind", "kinds", "emphasis", "highlighted", "isTrue", "differs", "useful", "cyclic", "seconds", "direction", "lectureId", "code", "paraphrases"]);
export function textsOf(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") { if (/[A-Za-z؀-ۿ]/.test(value)) out.push(value); }
  else if (Array.isArray(value)) value.forEach((v) => textsOf(v, out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value as Record<string, unknown>)) if (!SKIP.has(k)) textsOf(v, out);
  return out;
}
/** A slide's explanation: title, key points, each lecture sentence with its first simple explanation, extras. */
export function slideTexts(p: PageExplanation): string[] {
  return [p.title, ...p.essentials, ...p.sentences.flatMap((s) => [s.source, s.paraphrases[0], s.why]), p.mechanism, p.memoryTip, p.examTrap].filter((x): x is string => !!x);
}
