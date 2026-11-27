import type { Keyword } from "@/lib/schema/lecture";

/** Match extracted emphasis to a keyword title, never to incidental words in its definition. */
export function findEmphasisKeyword(phrase: string, keywords: Keyword[]): Keyword | undefined {
  const words = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").split(/\s+/).filter((word) => word.length > 2);
  const sourceWords = words(phrase);
  return keywords
    .map((keyword) => {
      const candidate = words(keyword.term);
      const overlap = sourceWords.filter((word) => candidate.includes(word)).length;
      return { keyword, score: overlap / Math.max(sourceWords.length, candidate.length) };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)[0]?.keyword;
}
