/**
 * Decides what a slide sentence is *visually about* before any image search runs.
 *
 * Root cause of irrelevant reference images: the old search used one emphasised word as the whole
 * query (slide "5- Culture: H. pylori requires complex media" became the query "culture", which
 * Wikimedia answers with "Hallstatt culture" archaeology) and accepted any file whose title held that
 * word. Here every search is anchored on a specific medical subject (organism, disease, anatomy, drug)
 * taken from the sentence or its slide title, and results must name that subject to be shown.
 * No subject, no search: the UI says so instead of showing guesses.
 */
export type ImageContext = {
  /** this slide's title, e.g. "H. pylori Diagnosis: Invasive — Culture media" */
  title?: string;
  /** lecture keyword terms that are medical entities (organisms, diseases, anatomy, drugs) */
  entities?: string[];
};
export type ImageSubject = {
  /** the medical subject every result must name, in full: "Helicobacter pylori" */
  anchor: string;
  /** words a result must contain to count as being about the anchor (all of them) */
  must: string[];
  /** what about the subject this sentence shows: "culture", "media" */
  aspects: string[];
  /** search queries, most specific first; never broader than the anchor itself */
  queries: string[];
  /** human-readable search used for the Google Images link */
  label: string;
};

/** keyword categories that name a concrete medical entity worth searching images for */
export const ENTITY_CATEGORY = /organism|pathogen|bacteri|virus|parasite|fung|disease|anatomy|organ|drug|treatment|lesion|tumou?r/i;
export const entityTerms = (keywords: { term: string; category?: string }[]) => keywords.filter((k) => ENTITY_CATEGORY.test(k.category ?? "")).map((k) => k.term);

const STOP = new Set("about after again against also among and any are because been being between both but can could does during each from have here how into like many more most other over should some such than that the their them there these they this those through under very what when where which while with would your which with without within per via its our".split(" "));
// words that say nothing visual on their own; they may refine a query but never define one
const GENERIC = new Set("important properties property feature features finding findings clinical diagnosis diagnostic diagnose invasive noninvasive objectives objective summary topic topics lecture introduction overview case problem references reference thank title laboratory method methods type types general level levels increased decreased performed patient patients requires required require growth days small large used uses use role main common usually often may cause causes caused leading leads result results show shows seen enhance enhances infection features following include includes including number numbers rate high low discuss commonly limited attaches single years highly sensitive specific initial methods method nonsegmented segmented positive negative polarity".split(" "));
// aspects that usually have pictures; preferred when choosing what to add to the anchor
const VISUAL = /^(cultures?|colon(y|ies)|agar|media|medium|stain|staining|gram|biopsy|histology|histolog\w*|microscop\w*|micrograph|electron|smear|urease|breath|endoscop\w*|ulcers?|mucosa|mucosal|virions?|capsid|structure|morphology|flagell\w*|lymphoma|gastritis|lesions?|rash|diarrh\w*|vomiting|villi|villus|epithelium|epithelial|antigen|elisa|pcr|immunohisto\w*|silver|giemsa|warthin)$/i;

const NOT_ENTITY = /^(diagnosis|prognosis|osmosis|symptoma|diploma|aroma|coma)$/i;
const norm = (s: string) => s.toLowerCase().replace(/[’']s\b/g, "").replace(/[^\p{L}\p{N}.]+/gu, " ").replace(/\s+/g, " ").trim();
const words = (s: string) => norm(s).replace(/\./g, " ").split(" ").filter(Boolean);
const clean = (term: string) => term.replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim();

/** Medical entities named in free text: binomials, abbreviated species and -virus/-itis/-oma style names. */
function textEntities(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\b([A-Z][a-z]{2,})\s([a-z]{3,}(?:i|ae|is|us|um))\b/g)) if (!GENERIC.has(m[1].toLowerCase()) && !STOP.has(m[1].toLowerCase())) out.push(`${m[1]} ${m[2]}`);
  for (const m of text.matchAll(/\b([A-Z])\.\s?([a-z]{3,})\b/g)) out.push(`${m[1]}. ${m[2]}`);
  for (const m of text.matchAll(/\b[A-Za-z]{3,}(?:virus|viruses|itis|oma|omas|osis|iasis|bacter|bacteria|coccus|cocci|bacillus|bacilli)\b/g)) if (!NOT_ENTITY.test(m[0])) out.push(m[0]);
  return out;
}

/** "H. pylori" → "Helicobacter pylori" when the lecture names the full species. */
function expand(name: string, entities: string[]): string {
  const abbr = name.match(/^([A-Z])\.\s?([a-z]+)$/);
  if (!abbr) return name;
  return entities.map(clean).find((e) => new RegExp(`^${abbr[1]}[a-z]+ ${abbr[2]}$`).test(e)) ?? name;
}

/** Find the first entity mentioned in `text`, preferring the lecture's own entity names. */
function anchorIn(text: string, entities: string[]): string | null {
  if (!text.trim()) return null;
  const hay = ` ${norm(text)} `;
  type Hit = { name: string; at: number };
  const hits: Hit[] = [];
  for (const e of entities.map(clean).filter((x) => x.length > 3)) {
    const forms = [e];
    const bin = e.match(/^([A-Z])[a-z]+ ([a-z]+)$/);
    if (bin) forms.push(`${bin[1]}. ${bin[2]}`, `${bin[1]}.${bin[2]}`);
    for (const f of forms) {
      const at = hay.indexOf(` ${norm(f)} `);
      if (at >= 0) hits.push({ name: e, at });
    }
  }
  for (const t of textEntities(text)) {
    const at = hay.indexOf(` ${norm(t)} `);
    hits.push({ name: expand(t, entities), at: at < 0 ? 9999 : at });
  }
  if (!hits.length) return null;
  // earliest mention wins; on a tie, the longer (more specific) name
  hits.sort((a, b) => a.at - b.at || b.name.length - a.name.length);
  return hits[0].name;
}

/** Work out the subject of a slide sentence, or null when it names no medical subject (then nothing is searched). */
export function imageSubject(sentence: string, emphasized: string[] = [], ctx: ImageContext = {}): ImageSubject | null {
  // lecture entity names, plus entities named inside emphasised phrases (never a whole phrase such as "Initial diagnosis in patients")
  const entities = [...new Set([...(ctx.entities ?? []).flatMap((e) => clean(e).split(/\s+(?:and|&)\s+/i)), ...emphasized.flatMap(textEntities)])];
  const title = (ctx.title ?? "").replace(/^(title|slide \d+)\s*:\s*/i, "");
  const anchor = anchorIn(sentence, entities) ?? anchorIn(title, entities);
  if (!anchor) return null;
  const anchorWords = new Set(words(anchor));
  const bin = anchor.match(/^([A-Z])\.?[a-z]*\s([a-z]+)$/);
  // a result must name the subject: the species epithet for organisms, every significant word otherwise
  const must = bin ? [bin[2]] : [...anchorWords].filter((w) => w.length > 3 && !GENERIC.has(w) && !STOP.has(w));
  if (!must.length) return null;
  const subtitle = title.split(/[:—–-]\s+/).slice(1).join(" ");
  const pool = [...words(sentence), ...words(subtitle)].filter((w, i, all) => all.indexOf(w) === i && w.length >= 4 && !/^\d/.test(w) && !STOP.has(w) && !GENERIC.has(w) && !anchorWords.has(w) && !w.includes("."));
  // prefer aspects that have pictures; otherwise at most one other word
  const visual = pool.filter((w) => VISUAL.test(w));
  const aspects = visual.length ? visual.slice(0, 2) : pool.slice(0, 1);
  const quoted = anchor.includes(" ") ? `"${anchor}"` : anchor;
  const queries = [...new Set([aspects.length > 1 ? `${quoted} ${aspects.join(" ")}` : "", aspects.length ? `${quoted} ${aspects[0]}` : "", quoted].filter(Boolean))];
  return { anchor, must, aspects, queries, label: [anchor, ...aspects].join(" ") };
}

/** Non-medical subjects that keyword search drags in (archaeology, maps, art, places); never shown. */
export const OFF_TOPIC = /archaeolog|museum|\bmaps?\b|grave|burial|landscape|coat of arms|\bflags?\b|festival|church|cathedral|monument|painting|postage stamp|\blogo\b|portrait|tourism|village|castle|sculpture|costume|dance|celebration|ceremony/i;

/** Is this image (title + description + Commons categories) about the subject? */
export function isRelevant(subject: ImageSubject, text: string): { ok: boolean; aspectHits: number } {
  if (OFF_TOPIC.test(text)) return { ok: false, aspectHits: 0 };
  const have = new Set(words(text));
  const ok = subject.must.every((w) => have.has(w) || have.has(w.replace(/es$|s$/, "")) || have.has(`${w}s`));
  return { ok, aspectHits: subject.aspects.filter((a) => have.has(a) || have.has(a.replace(/s$/, "")) || have.has(`${a}s`)).length };
}
