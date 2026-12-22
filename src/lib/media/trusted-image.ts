import { asset } from "../edition";
import { imageSearchPlan, isSpecificWord, type ImageConcept, type ImageSearchPlan } from "./image-topic";

/** Free, attributed, openly licensed reference images from Wikimedia Commons. */
export type TrustedImage = {
  url: string;
  pageUrl: string;
  title: string;
  source: string;
  creator: string;
  license: string;
  licenseUrl: string;
  keyword: string;
  /** Set when the picture is about a related concept rather than the exact point. */
  related?: string;
};

type Meta = { value?: string };
type CommonsPage = {
  title?: string;
  imageinfo?: Array<{ thumburl?: string; descriptionurl?: string; mime?: string; width?: number; height?: number; extmetadata?: Record<string, Meta> }>;
};

const FREE_LICENSE = /^(CC0|Public domain|CC BY(?:-SA)?(?:\s|$))/i;
const DATA_NOISE = /\b(?:chart|charts|graph|graphs|graphique|statistic|statistics|statistique|census|atlas|infographic|table|timeline|cases? by|by month|by year|prevalence|incidence|distribution|outbreak map|world map|rate|rates|memorial|cemetery|grave|monument|protest|news|survey|questionnaire|photo album|next \d+ photos|fossil|paleontolog|dinosaur|nodosaur|panoramio|veterinar|vet check|common knowledge|facebook|twitter|reddit|blogspot|wordpress|pinterest|instagram|tiktok|youtube|screenshot|screen shot|step by step|step-by-step|software|tutorial|wedding|recipe|cooking|fashion|poster|album cover|movie poster|cartoon|meme)\b/i;
/** Findings where a picture of a patient (or of a named clinician) is itself the teaching image. */
const VISUAL_SIGN = /\b(?:rash|erythema|erythematous|lesions? on (?:the )?skin|jaundice|cyanosis|clubbing|edema|oedema|swelling|ulcers?|nodules?|plaques?|vesicles?|bullae|pustules?|petechiae|purpura|ecchymosis|pallor|facies|facial features|appearance|phenotype|deformity|dysmorph|skin|tongue|retina|fundus|nail|wound|abscess|cellulitis|goiter|nystagmus|strabismus|ptosis|xanthoma|xanthelasma|arcus senilis|hemangioma|nevus|mole|scar|dentition|gait)\b/i;
/** Documentary or human-interest pictures that teach nothing about a mechanism, site, or pathology. */
const HUMAN_INTEREST = /\b(?:navy|military|sailor|airman|soldier|portrait|photograph of|photo of|eats?|eating|first meal|meal|breakfast|lunch|dinner|smil(?:e|es|ing)|posing|plays? with|playing with|corpsman|hospital room|bedside|recovery|ceremony|award|reunion|visits?|greets?|handshake|for whom .{1,70}? (?:is|was) named|named after)\b/i;
/** Files that share a word with medicine but are not medical (spider "Ariadna propria", "manu propria" signatures, laws, heraldry). */
const NOT_MEDICAL = /\b(?:spiders?|araneae|arachnid\w*|insects?|beetles?|moths?|butterfl\w*|taxonom\w*|zootaxa|holotype|paratype|genus|fauna|flora|botan\w*|signatures?|autograph|manu propria|coat of arms|heraldry|flags?|charter|ministr\w*|constitution\w*|laws?|regulations?|decree|stamps?|coins?|logo|emblem|seal|calligraph\w*|church|castle|village|football|sports?)\b/i;
/** Every picture must show something medical: tissue, cells, an organ, a disease, a scan or a clinical sign. */
const MEDICAL = /(?:histolog|patholog|micrograph|microscop|stain|biops|tissue|\bcells?\b|disease|syndrome|infect|patient|clinical|medic|anatom|lesion|tumou?r|bacteri|bacill|virus|viral|endoscop|radiograph|x-ray|\bct\b|mri|ultrasound|\bh&e\b|\bpas\b|mucos|intestin|bowel|colon|duoden|jejun|ileum|stomach|liver|lung|kidney|blood|lymph|macrophag|neutrophil|epitheli|gland|organ|surgery|surgical|specimen|itis\b|osis\b|oma\b)/i;
const HISTO_IMAGE = /histolog|micrograph|microscop|\bh&e\b|haematoxylin|hematoxylin|eosin|\bpas\b|periodic acid|stain|biopsy|high mag|low mag|intermed mag|\bhpf\b|\blpf\b/i;
const cache = new Map<string, { until: number; result: Promise<TrustedImage[]> }>();
let lastCommons = 0;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Commons throttles anonymous clients; stay polite and retry once on a soft block. */
async function commonsJson(url: URL): Promise<{ query?: { pages?: CommonsPage[] } }> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const wait = Math.max(0, 1000 - (Date.now() - lastCommons));
    if (wait) await sleep(wait);
    lastCommons = Date.now();
    try {
      const response = await fetch(url, { headers: { accept: "application/json", "user-agent": "MedNexusStudyAid/1.0 (educational)" }, signal: AbortSignal.timeout(8000) });
      if (response.status === 429 || response.status === 503) { await sleep(2500); lastError = new Error("Commons rate limited"); continue; }
      if (!response.ok) throw new Error("Commons image search returned " + response.status);
      const raw = await response.text();
      if (!raw.trim().startsWith("{")) { await sleep(2500); lastError = new Error("Commons rate limited"); continue; }
      return JSON.parse(raw);
    } catch (error) { lastError = error; await sleep(500); }
  }
  throw lastError instanceof Error ? lastError : new Error("Commons image search failed");
}

function plain(value?: string): string {
  return (value ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/\s+/g, " ").trim();
}

const tokens = (text: string) => [...new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []))];
const stem = (word: string) => (word.length >= 7 ? word.slice(0, 7) : word);
const SYNONYMS: Record<string, string> = {
  synthesis: "biosynthesis", biosynthesis: "synthesis", tumor: "tumour", tumour: "tumor",
  edema: "oedema", oedema: "edema", diarrhea: "diarrhoea", diarrhoea: "diarrhea",
  anemia: "anaemia", anaemia: "anemia", celiac: "coeliac", coeliac: "celiac",
  bacteria: "bacterium", bacillus: "bacilli", bacilli: "bacillus",
};
const sameWord = (a: string, b: string) => a === b || a + "s" === b || b + "s" === a || SYNONYMS[a] === b || SYNONYMS[b] === a || (a.length >= 4 && b.length >= 4 && stem(a) === stem(b)) || (a.length >= 5 && b.length >= 5 && (b.startsWith(a) || a.startsWith(b)));

/** Match a word or phrase with light plural/spelling tolerance. */
function hasTerm(text: string, term: string): boolean {
  const hay = tokens(text);
  const needle = tokens(term);
  if (!needle.length || needle.length > hay.length) return false;
  for (let i = 0; i <= hay.length - needle.length; i++) {
    if (needle.every((word, j) => sameWord(word, hay[i + j]))) return true;
  }
  return false;
}

type Scored = { score: number; image: TrustedImage };

/**
 * How well a file title describes a concept.
 * Every anchor has to appear somewhere in the file's own metadata, and at least one
 * has to be in the title, so "Gram stain 01.jpg" answers "gram stain" but a paper
 * about something else that merely mentions the words does not.
 */
function conceptScore(concept: ImageConcept, title: string, hay: string): number {
  const hits = concept.anchors.filter((anchor) => hasTerm(hay, anchor)).length;
  if (hits < concept.anchors.length) return 0;
  const titleHits = concept.anchors.filter((anchor) => hasTerm(title, anchor)).length;
  if (!titleHits) return 0;
  return 100 * titleHits + 10 * hits;
}

/** Look up one query and keep only pictures that are demonstrably about this concept. */
async function lookup(query: string, concept: ImageConcept, plan: ImageSearchPlan, limit: number): Promise<Scored[]> {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query", generator: "search", gsrsearch: query, gsrnamespace: "6", gsrinterwiki: "1", gsrlimit: "30",
    prop: "imageinfo", origin: "*", iiprop: "url|mime|size|extmetadata", iiurlwidth: "960", format: "json", formatversion: "2",
  }).toString();
  const body = await commonsJson(url);
  const candidates: Scored[] = [];

  for (const page of body.query?.pages ?? []) {
    const info = page.imageinfo?.[0];
    const meta = info?.extmetadata;
    if (!info?.thumburl || !info.descriptionurl || !meta || !/^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//i.test(info.thumburl)) continue;
    try { if (new URL(info.descriptionurl).hostname !== "commons.wikimedia.org") continue; } catch { continue; }
    if (!/^image\/(jpeg|png|webp|svg\+xml)$/i.test(info.mime ?? "") || (info.width ?? 0) < 400 || (info.height ?? 0) < 240) continue;

    const license = plain(meta.LicenseShortName?.value);
    if (!FREE_LICENSE.test(license)) continue;
    const sourceRaw = [meta.Source?.value, meta.Credit?.value].filter(Boolean).join(" ");
    const creator = plain(meta.Artist?.value).slice(0, 180) || "Creator not listed";

    const title = plain(page.title).replace(/^File:\s*/i, "");
    const description = plain(meta.ImageDescription?.value);
    const hay = title + " " + description + " " + plain(sourceRaw);

    // Wikimedia search is lexical: reject obvious noise and organisms this slide never mentions.
    if (plan.blocked.some((term) => hasTerm(hay, term))) continue;
    if (DATA_NOISE.test(title + " " + description)) continue;
    if (NOT_MEDICAL.test(hay) || !MEDICAL.test(hay)) continue;
    // A stain/microscope point needs a micrograph, not a drawing or a scan.
    if (plan.histo && !concept.related && !HISTO_IMAGE.test(hay)) continue;
    // A mechanism/anatomy/pathology point needs an image of that structure, not a
    // portrait or a patient's hospital snapshot. Sign topics still allow patient photos.
    if (!VISUAL_SIGN.test(plan.display + " " + (plan.evidence ?? "")) && HUMAN_INTEREST.test(hay)) continue;
    // Do not illustrate an infection with a cancer specimen unless the slide is about that cancer.
    if (/adenocarcinoma|carcinoma|lymphoma|melanoma|metastasis/i.test(hay) && !/adenocarcinoma|carcinoma|lymphoma|melanoma|metastasis/i.test(plan.display)) continue;

    // The concept itself must be visible in the file, not just share one common word.
    const relevance = conceptScore(concept, title, hay);
    if (!relevance) continue;

    const hits = plan.preferred.filter((term) => hasTerm(hay, term)).length;
    const titleHits = plan.preferred.filter((term) => hasTerm(title, term)).length;
    const queryHits = tokens(query).filter((term) => hasTerm(hay, term)).length;
    const diagramBonus = /diagram|schematic|pathway|illustration|classification|drawing/i.test(title + " " + description) ? 3 : 0;
    const microBonus = /histolog|micrograph|microscop|h&e|haematoxylin|eosin|stain|biopsy|endoscop/i.test(title + " " + description) ? 2 : 0;
    const clinicalBonus = /acute|lobar|bacterial|secondary|bronchopneumonia|electron micrograph|tem\b/i.test(title + " " + description) ? 5 : 0;
    const structureBonus = /structure|virion|capsid|envelope|genome|replication|electron micrograph|transmission electron/i.test(title + " " + description) ? 8 : 0;
    const mismatchPenalty = /lipid|obstructive pneumonia|adenocarcinoma|survey|fossil/i.test(title + " " + description) ? 10 : 0;
    const histoFit = plan.histo ? (HISTO_IMAGE.test(title) ? 40 : HISTO_IMAGE.test(hay) ? 20 : -30) : 0;
    const score = relevance + hits * 2 + titleHits * 2 + queryHits + (plan.histo ? 0 : diagramBonus) + microBonus + clinicalBonus + structureBonus - mismatchPenalty + histoFit;
    const source = plain(sourceRaw).slice(0, 240) || "Wikimedia Commons";

    candidates.push({ score, image: {
      url: info.thumburl, pageUrl: info.descriptionurl, title, source, creator, license,
      licenseUrl: /^https:\/\//i.test(meta.LicenseUrl?.value ?? "") ? meta.LicenseUrl!.value! : "https://commons.wikimedia.org/wiki/Commons:Licensing",
      keyword: concept.phrase,
      related: concept.related ? concept.phrase : undefined,
    } });
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, limit);
}

type OpenverseImage = {
  title?: string;
  url?: string;
  thumbnail?: string;
  foreign_landing_url?: string;
  creator?: string;
  license?: string;
  license_version?: string;
  license_url?: string;
  provider?: string;
  width?: number;
  height?: number;
  mature?: boolean;
  tags?: { name?: string }[];
};

/** Free, openly licensed images beyond Wikimedia Commons. Anonymous API, no key. */
async function lookupOpenverse(query: string, concept: ImageConcept, plan: ImageSearchPlan, limit: number): Promise<TrustedImage[]> {
  const url = new URL("https://api.openverse.org/v1/images/");
  url.search = new URLSearchParams({ q: query, page_size: "20", license: "cc0,pdm,by,by-sa", mature: "false" }).toString();
  const response = await fetch(url, { headers: { accept: "application/json", "user-agent": "MedNexusStudyAid/1.0" }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Openverse returned " + response.status);
  const body = await response.json() as { results?: OpenverseImage[] };
  const out: { score: number; image: TrustedImage }[] = [];

  for (const item of body.results ?? []) {
    if (item.mature || !item.title || !item.url || !item.foreign_landing_url) continue;
    if (!/^https:\/\//i.test(item.url) || !/^https:\/\//i.test(item.foreign_landing_url)) continue;
    if ((item.width ?? 0) < 400 || (item.height ?? 0) < 240) continue;
    const license = (item.license ?? "").toLowerCase();
    if (!["cc0", "pdm", "by", "by-sa"].includes(license)) continue;
    const hay = [item.title, ...(item.tags ?? []).map((tag) => tag.name ?? ""), item.provider ?? ""].join(" ");
    if (plan.blocked.some((term) => hasTerm(hay, term)) || DATA_NOISE.test(item.title)) continue;
    if (NOT_MEDICAL.test(hay) || !MEDICAL.test(hay)) continue;
    if (plan.histo && !HISTO_IMAGE.test(hay)) continue;
    if (!VISUAL_SIGN.test(plan.display + " " + (plan.evidence ?? "")) && HUMAN_INTEREST.test(hay)) continue;
    const relevance = conceptScore(concept, item.title, hay);
    if (!relevance) continue;
    const hits = plan.preferred.filter((term) => hasTerm(hay, term)).length;
    const titleHits = plan.preferred.filter((term) => hasTerm(item.title!, term)).length;
    const score = relevance + hits * 2 + titleHits * 2 + (/histolog|micrograph|microscop|biopsy|x-ray|radiograph|ct scan|mri|gross|specimen/i.test(hay) ? 2 : 0);
    const licenseLabel = license === "cc0" ? "CC0" : license === "pdm" ? "Public domain" : `CC ${license.toUpperCase()}${item.license_version ? ` ${item.license_version}` : ""}`;
    out.push({ score, image: {
      url: item.thumbnail && /^https:\/\//i.test(item.thumbnail) ? item.thumbnail : item.url,
      pageUrl: item.foreign_landing_url,
      title: plain(item.title),
      source: `Openverse · ${item.provider || "open collection"}`,
      creator: plain(item.creator) || "Creator not listed",
      license: licenseLabel,
      licenseUrl: /^https:\/\//i.test(item.license_url ?? "") ? item.license_url! : "https://creativecommons.org/licenses/",
      keyword: concept.phrase,
      related: concept.related ? concept.phrase : undefined,
    } });
  }

  return out.sort((a, b) => b.score - a.score).slice(0, limit).map((item) => item.image);
}

/** The same figure often arrives as an SVG and its raster thumb; keep one copy so the grid does not repeat it. */
const baseTitle = (title: string) => title.toLowerCase().replace(/^file:/, "").replace(/\.(?:jpe?g|png|gif|svg|webp|tiff?)$/, "").replace(/[^a-z0-9]+/g, " ").trim();

export function findTrustedMedicalImages(topic: string, emphasized: string[] = [], limit = 8, context = ""): Promise<TrustedImage[]> {
  const sentence = topic.match(/^“(.+?)”/s)?.[1] ?? topic;
  const plan = imageSearchPlan(sentence, emphasized, context);
  if (!plan.concepts.length) return Promise.resolve([]);

  const key = JSON.stringify([plan.concepts.map((c) => c.phrase), plan.blocked, limit, context, plan.evidence]);
  const cached = cache.get(key);
  if (cached && cached.until > Date.now()) return cached.result;

  const curated: TrustedImage[] = /\bkoplik spots?\b/i.test(plan.display) ? [{
    url: asset("/medical-images/koplik-cdc-6111.jpg"), pageUrl: "https://phil.cdc.gov/Details.aspx?pid=6111",
    title: "Koplik spots on the inner cheek", creator: "CDC / Heinz F. Eichenwald, MD",
    source: "CDC Public Health Image Library, image 6111", license: "Public domain",
    licenseUrl: "https://phil.cdc.gov/Details.aspx?pid=6111", keyword: plan.display,
  }] : [];

  const result = (async () => {
    const merged = new Map<string, Scored>();
    const remember = (candidate: Scored) => {
      const previous = merged.get(candidate.image.pageUrl);
      if (!previous || candidate.score > previous.score) merged.set(candidate.image.pageUrl, candidate);
    };

    // 1. The exact concept of the point, then its widenings, then the slide's other concepts.
    //    Every picture must carry the concept's anchors, so nothing unrelated slips in.
    for (const concept of plan.concepts) {
      if (merged.size >= limit) break;
      const queries = (concept.queries ?? [concept.phrase, `${concept.phrase} histology`, `${concept.phrase} diagram`]).filter((q) => q.length >= 4);
      const lists = await Promise.all(queries.map((query) => lookup(query, concept, plan, 30).catch(() => [] as Scored[])));
      for (const candidate of lists.flat()) remember(candidate);
    }

    // 2. A single-anchor concept is the broadest safe search: it still has to name the subject.
    const first = plan.concepts[0];
    if (merged.size < limit && first && first.anchors.length > 1 && isSpecificWord(first.anchors[0])) {
      const wide: ImageConcept = { phrase: first.anchors[0], anchors: [first.anchors[0]], related: true };
      const lists = await Promise.all([wide.phrase, `${wide.phrase} diagram`].map((query) => lookup(query, wide, plan, 30).catch(() => [] as Scored[])));
      for (const candidate of lists.flat()) remember(candidate);
    }

    let images = [...merged.values()]
      .sort((a, b) => (Number(Boolean(b.image.related)) - Number(Boolean(a.image.related))) || b.score - a.score)
      .map((scored) => scored.image);

    // 3. Commons is higher quality; use the broader free collection to fill any remaining slots.
    if (images.length < limit) {
      const seen = new Set(images.map((image) => image.pageUrl));
      const fallback = await lookupOpenverse(first?.phrase ?? plan.display, first ?? { phrase: plan.display, anchors: plan.required, related: false }, plan, limit - images.length).catch(() => [] as TrustedImage[]);
      for (const image of fallback) if (!seen.has(image.pageUrl)) { seen.add(image.pageUrl); images.push(image); }
    }

    // The same figure often arrives twice; keep one copy so the grid does not repeat it.
    const seenTitle = new Set<string>();
    return [...new Map(images.map((image) => [image.pageUrl, image])).values()]
      .filter((image) => { const key = baseTitle(image.title); if (seenTitle.has(key)) return false; seenTitle.add(key); return true; })
      .slice(0, limit);
  })().catch((error) => { cache.delete(key); throw error; });

  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  const entry = { until: Date.now() + 3600000, result };
  cache.set(key, entry);
  void result.then((images) => { if (!images.length) entry.until = Date.now() + 60_000; }, () => {});
  return result;
}
