import type { PageExplanation, Summaries } from "../schema/lecture";

export function memoryHooks(summary: Summaries | undefined, pages: PageExplanation[]) {
  const hooks = [...(summary?.mnemonics ?? [])];
  const seen = new Set(hooks.map(h => h.mnemonic.trim().toLowerCase()));
  function add(title: string, mnemonic: string, expansion: string[], refs: number[]) {
    const key = mnemonic.trim().toLowerCase();
    if (!key || !refs.length || hooks.length >= 30 || seen.has(key)) return;
    seen.add(key);
    hooks.push({ title, mnemonic, expansion, pages: refs, provenance: "simplified" });
  }
  for (const page of pages) {
    if (page.memoryTip) add(page.title, page.memoryTip, page.essentials.slice(0, 1), [page.n]);
  }
  for (const cue of summary?.triggers ?? []) add(cue.keyword, cue.keyword + " → " + cue.answer, [], cue.pages);
  for (const group of summary?.slideKeywords ?? []) {
    const terms = [...new Set(group.keywords.map(k => k.trim()).filter(Boolean))];
    if (terms.length < 2 || terms.length > 8) continue;
    const initials = terms.map(term => Array.from(term)[0].toLocaleUpperCase());
    add(terms.join(" · "), initials.join(" – "), terms.map((term, i) => initials[i] + " → " + term), [group.page]);
  }
  // A short or interrupted summary may still have useful, slide-cited terminology.
  for (const page of pages) {
    for (const term of page.terms ?? []) {
      add(term.term, term.term + " → " + term.meaning, [], [page.n]);
    }
  }
  return hooks;
}
