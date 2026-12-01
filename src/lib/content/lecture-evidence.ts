export type Passage = { page: number; text: string };
export type Related = { current: Passage; other: Passage; terms: string[]; id: string; title: string };

export function passages(pages: { n: number; text: string }[]): Passage[] {
  return pages.flatMap(({ n, text }) => {
    if (/^\s*(?:learning outcomes|objectives|references|bibliography|thank you)\b/i.test(text)) return [];
    const clean = text.replace(/^\s*(?:slide|page)\s+\d+(?:\s*\/\s*\d+)?\s*$/gim, "")
      .replace(/^\s*\d+\s*$/gm, "").replace(/^\s*\d+[.)]\s+/gm, "");
    const chunks = clean.split(/[▪•●]|\n\s*[-–]\s+|(?<=[.!?])\s+(?=[A-Z])/u)
      .map(s => s.replace(/\s+/g, " ").trim()).filter(s => s.length >= 8);
    return [...new Set(chunks)].map(text => ({ page: n, text }));
  });
}

const common = new Set("these those their there which where through during about other important normal different include includes including called result results present found process usually cells cell function increased decreased level levels slide lecture patient patients clinical causes cause disease diseases associated following occurs occur between after before known most some they from with that this into also have more than such both each when under type types".split(" "));
const aliases: Record<string,string> = { erythrocytes:"erythrocyte", haemoglobin:"hemoglobin", renal:"kidney", hepatic:"liver", intestinal:"intestine", intestines:"intestine" };
function concepts(text: string) {
  return new Set((text.toLowerCase().match(/[\p{L}][\p{L}\d-]{3,}/gu) ?? [])
    .filter(w => !common.has(w)).map(w => aliases[w] ?? w.replace(/(?<=[a-z]{4})s$/, "")));
}

export function related(current: Passage[], others: { id: string; title: string; passages: Passage[] }[]): Related[] {
  const indexed = current.map(p => ({ p, terms: concepts(p.text) }));
  const index = new Map<string, number[]>();
  indexed.forEach(({terms}, i) => terms.forEach(t => index.set(t, [...(index.get(t) ?? []), i])));
  const result: Related[] = [];
  for (const lecture of others) for (const other of lecture.passages) {
    const matches = new Map<number,string[]>();
    for (const term of concepts(other.text)) for (const i of index.get(term) ?? []) matches.set(i, [...(matches.get(i) ?? []), term]);
    const best = [...matches].filter(([,terms]) => terms.length >= 2 || /(?:peptidase|itis|globin|cobalamin|pancreatin|glycogen)$/.test(terms[0]))
      .sort((a,b) => b[1].length - a[1].length)[0];
    if (best) result.push({current:indexed[best[0]].p, other, terms:best[1], id:lecture.id, title:lecture.title});
  }
  return result.sort((a,b) => b.terms.length-a.terms.length);
}
