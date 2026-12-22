/**
 * Deterministic medical accuracy checks (no AI calls). They catch high-confidence factual slips — an organism
 * labelled with the wrong class (e.g. "other viruses ... such as Shigella or E. coli") — and structural MCQ problems.
 * Generated items that fail are rejected and re-requested; tutor answers get a visible correction.
 */
type Kind = "bacterium" | "virus" | "parasite" | "fungus";
const ORGANISMS: Record<Kind, string[]> = {
  bacterium: ["Shigella", "Escherichia coli", "E\\. coli", "EHEC", "ETEC", "EPEC", "EIEC", "Salmonella", "Campylobacter", "Vibrio cholerae", "Vibrio", "Clostridioides difficile", "Clostridium difficile", "C\\. difficile", "Clostridium perfringens", "Clostridium botulinum", "Clostridium tetani", "Helicobacter pylori", "H\\. pylori", "Staphylococcus aureus", "Staphylococcus", "Streptococcus", "Yersinia", "Listeria", "Bacillus cereus", "Bacillus anthracis", "Mycobacterium tuberculosis", "Mycobacterium", "Neisseria", "Haemophilus", "Pseudomonas", "Klebsiella", "Treponema pallidum", "Chlamydia", "Legionella", "Bordetella", "Enterococcus", "Corynebacterium", "Proteus", "Brucella", "Rickettsia", "Tropheryma whipplei", "Aeromonas", "Plesiomonas"],
  virus: ["rotavirus", "norovirus", "adenovirus", "astrovirus", "sapovirus", "calicivirus", "hepatitis [A-E] virus", "HAV", "HBV", "HCV", "HIV", "herpes simplex", "varicella[- ]zoster", "cytomegalovirus", "CMV", "Epstein[- ]Barr", "EBV", "influenza", "measles", "mumps", "rubella", "poliovirus", "coxsackie(?:virus)?", "enterovirus", "HPV", "dengue", "rabies", "SARS-CoV-2"],
  parasite: ["Giardia", "Entamoeba histolytica", "Entamoeba", "Cryptosporidium", "Cyclospora", "Plasmodium", "Ascaris", "Toxoplasma", "Schistosoma", "Taenia", "Enterobius", "Strongyloides", "Ancylostoma", "Necator", "Leishmania", "Trypanosoma", "Trichomonas", "Trichuris", "Isospora"],
  fungus: ["Candida", "Aspergillus", "Cryptococcus", "Histoplasma", "Pneumocystis", "Mucor", "Coccidioides", "Blastomyces"],
};
const CLASS_WORDS: Record<Kind, string> = {
  bacterium: "bacteri(?:um|a|al)",
  virus: "vir(?:us|uses|al)",
  parasite: "(?:parasit(?:e|es|ic)|protozo(?:a|an|ans)|helminths?)",
  fungus: "(?:fung(?:us|i|al)|yeasts?)",
};
const LABEL: Record<Kind, string> = { bacterium: "a bacterium", virus: "a virus", parasite: "a parasite", fungus: "a fungus" };
export type MedicalIssue = { organism: string; actual: Kind; said: Kind; excerpt: string; message: string };

// Quick look first: a contradiction needs an organism and a class word in the same sentence, and most sentences have neither.
const ANY_ORGANISM = new RegExp(`\\b(?:${Object.values(ORGANISMS).flat().join("|")})\\b`, "i");
const ANY_CLASS = new RegExp(`\\b(?:${Object.values(CLASS_WORDS).join("|")})\\b`, "i");
/** Organism-class contradictions within one sentence. */
export function organismIssues(text: string): MedicalIssue[] {
  const out: MedicalIssue[] = [];
  const sentences = text.split(/(?<=[.!?;])\s+|\n+/);
  for (const sentence of sentences) {
    if (!ANY_CLASS.test(sentence) || !ANY_ORGANISM.test(sentence)) continue;
    for (const actual of Object.keys(ORGANISMS) as Kind[]) {
      for (const name of ORGANISMS[actual]) {
        const org = `\\b(${name})\\b`;
        for (const said of Object.keys(CLASS_WORDS) as Kind[]) {
          if (said === actual) continue;
          const w = CLASS_WORDS[said];
          // "other viruses ... such as Shigella", "viruses like E. coli", "Shigella is a virus", "Shigella, a viral pathogen"
          const patterns = [
            new RegExp(`\\b(?:other|these|those|the)\\s+${w}\\b[^.;]{0,90}?(?:such as|like|including|e\\.g\\.,?|namely|for example)\\s+[^.;]{0,60}?${org}`, "i"),
            new RegExp(`\\b${w}\\s+(?:such as|like|including|e\\.g\\.,?|namely)\\s+[^.;]{0,60}?${org}`, "i"),
            new RegExp(`${org}[^.;,]{0,25}?\\b(?:is|are|was|being)\\s+(?:an?\\s+|the\\s+)?(?:\\w+\\s+){0,2}${w}\\b`, "i"),
            new RegExp(`${org}\\s*,\\s*(?:an?|the)\\s+(?:\\w+\\s+){0,2}${w}\\b`, "i"),
          ];
          for (const re of patterns) {
            const m = re.exec(sentence);
            if (!m) continue;
            const hit = m.slice(1).find(Boolean) ?? name;
            // ignore negations such as "is not a virus" / "Unlike viruses such as rotavirus, ..." (also just before the match)
            const around = sentence.slice(Math.max(0, m.index - 30), m.index + m[0].length);
            if (/\b(?:not|never|unlike|rather than|instead of|isn't|aren't|whereas|while)\b/i.test(around)) continue;
            const organism = hit.replace(/\\/g, "");
            if (!out.some((x) => x.organism.toLowerCase() === organism.toLowerCase() && x.said === said)) {
              out.push({ organism, actual, said, excerpt: sentence.trim().slice(0, 200), message: `${organism} is ${LABEL[actual]}, not ${LABEL[said]}` });
            }
            break;
          }
        }
      }
    }
  }
  return out;
}

/** Text fields of a generated item, for checking. */
function texts(x: unknown, acc: string[] = []): string[] {
  if (typeof x === "string") acc.push(x);
  else if (Array.isArray(x)) x.forEach((v) => texts(v, acc));
  else if (x && typeof x === "object") Object.values(x).forEach((v) => texts(v, acc));
  return acc;
}

/** Problems that make a generated item unsafe to keep (it is rejected and re-requested). */
export function itemMedicalProblems(item: unknown): string[] {
  const problems = organismIssues(texts(item).join("\n")).map((i) => `medical check: ${i.message}`);
  const o = item as { options?: unknown; answer?: unknown; whenCorrect?: unknown; whyWrong?: unknown };
  if (Array.isArray(o?.whenCorrect) && Array.isArray(o?.whyWrong) && typeof o.answer === "number") {
    const bad = (o.whenCorrect as string[]).some((w, j) => j !== o.answer && !!w?.trim() && !informativeWhenCorrect(w, (o.whyWrong as string[])[j]));
    if (bad) problems.push("whenCorrect must describe a different situation where that option is right, not repeat why it is wrong");
  }
  if (Array.isArray(o?.options) && o.options.every((v) => typeof v === "string")) {
    const norm = (o.options as string[]).map((v) => v.trim().toLowerCase().replace(/\s+/g, " "));
    if (new Set(norm).size !== norm.length) problems.push("duplicate answer options");
    if (typeof o.answer === "number" && (o.answer < 0 || o.answer >= norm.length)) problems.push("answer key points outside the options");
  }
  return problems;
}

const NEG = /\b(not|no role|unrelated|does not|doesn't|isn't|is never|never|cannot|irrelevant|incorrect)\b/i;
const words = (s: string) => new Set(s.toLowerCase().match(/[a-z\u0600-\u06ff0-9]{3,}/g) ?? []);
/** A "when this option would be correct" text that actually teaches something (not a negated "why not"). */
export function informativeWhenCorrect(when: string | undefined, whyWrong: string | undefined): boolean {
  if (!when || when.trim().length < 12) return false;
  if (NEG.test(when) && !/\b(if|when|would|in a|instead)\b/i.test(when)) return false;
  if (whyWrong) {
    const a = words(when), b = words(whyWrong);
    const shared = [...a].filter((w) => b.has(w)).length;
    if (a.size && shared / a.size > 0.6) return false;
  }
  return true;
}
