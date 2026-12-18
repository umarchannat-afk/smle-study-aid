import type { Keyword } from "@/lib/schema/lecture";

const FILLER = new Set(["the", "and", "for", "with", "into", "from", "within", "that", "this", "are", "was", "not", "its", "per", "via"]);

/**
 * Match extracted emphasis to a keyword title, never to incidental words in its definition.
 * A weak match (under half the words shared) only counts when the keyword is taught on the same slide,
 * so a generic bold heading such as "Clinical Findings" is not given an unrelated keyword's meaning.
 */
export function findEmphasisKeyword(phrase: string, keywords: Keyword[], page?: number): Keyword | undefined {
  const words = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").split(/\s+/).filter((word) => word.length > 2 && !FILLER.has(word));
  const sourceWords = words(phrase);
  return keywords
    .map((keyword) => {
      const candidate = words(keyword.term);
      const overlap = sourceWords.filter((word) => candidate.includes(word)).length;
      const local = page !== undefined && keyword.pages.includes(page);
      return { keyword, overlap, local, score: overlap / Math.max(sourceWords.length, candidate.length, 1) };
    })
    .filter(({ overlap, local, score }) => overlap > 0 && (local || score >= 0.5))
    .sort((a, b) => b.score + (b.local ? 0.25 : 0) - (a.score + (a.local ? 0.25 : 0)))[0]?.keyword;
}
