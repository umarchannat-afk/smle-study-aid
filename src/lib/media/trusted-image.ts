import { imageSearchPlan, queryVariants, type ImageConcept, type ImageSearchPlan } from "./image-topic";

/** Free, attributed, openly licensed reference images from Wikimedia Commons. */
export type TrustedImage = {
  url: string;
  fallbackUrl?: string;
  pageUrl: string;
  title: string;
  source: string;
  creator: string;
  license: string;
  licenseUrl: string;
  keyword: string;
  /** Set when the picture illustrates a related concept rather than the exact point. */
  related?: string;
};

type Meta = { value?: string };
type CommonsPage = {
  title?: string;
  imageinfo?: Array<{ url?: string; thumburl?: string; descriptionurl?: string; mime?: string; size?: number; width?: number; height?: number; extmetadata?: Record<string, Meta> }>;
};

const FREE_LICENSE = /^(CC0|Public domain|CC BY(?:-SA)?(?:\s|$))/i;

/** Commons noise: everyday pictures that share a word with a medical topic. */
const DATA_NOISE = /\b(?:chart|charts|graph|graphs|graphique|statistic|statistics|statistique|census|atlas|infographic|table|timeline|cases? by|by month|by year|prevalence|incidence|distribution|outbreak map|world map|rate|rates|memorial|cemetery|grave|monument|protest|news|survey|questionnaire|photo album|next \d+ photos|fossil|paleontolog|dinosaur|panoramio|veterinar|vet check|common knowledge|facebook|twitter|reddit|blogspot|wordpress|pinterest|instagram|tiktok|youtube|screenshot|screen shot|step[ -]by[ -]step|\bsoftware\b|tutorial|wedding|recipe|cooking|fashion|poster|album cover|movie poster|cartoon|meme|gas giant|planet|nebula|galaxy|comet|asteroid|astronom|spacecraft|telescope|nasa|masticophis|coachwhip|snake\b)\b/i;

/** Files that share a word with medicine but are not medical (spider "Ariadna propria", "manu propria" signatures, laws, heraldry). */
const NOT_MEDICAL = /\b(?:spiders?|araneae|arachnid\w*|insects?|beetles?|moths?|butterfl\w*|taxonom\w*|zootaxa|holotype|paratype|genus|fauna|flora|botan\w*|signatures?|autograph|manu propria|coat of arms|heraldry|flags?|charter|ministr\w*|constitution\w*|laws?|regulations?|decree|stamps?|coins?|logo|emblem|seal|calligraph\w*|church|castle|village|football|sports?)\b/i;
/** Every picture must show something medical: tissue, cells, an organ, a disease, a scan or a clinical sign. */
const MEDICAL = /(?:histolog|patholog|micrograph|microscop|stain|biops|tissue|\bcells?\b|disease|syndrome|infect|patient|clinical|medic|anatom|lesion|tumou?r|bacteri|bacill|virus|viral|endoscop|radiograph|x-ray|\bct\b|mri|ultrasound|\bh&e\b|\bpas\b|mucos|intestin|bowel|colon|duoden|jejun|ileum|stomach|liver|lung|kidney|blood|lymph|macrophag|neutrophil|epitheli|gland|organ|surgery|surgical|specimen|itis\b|osis\b|oma\b)/i;
const HISTO_IMAGE = /histolog|micrograph|microscop|\bh&e\b|haematoxylin|hematoxylin|eosin|\bpas\b|periodic acid|stain|biopsy|high mag|low mag|intermed mag|\bhpf\b|\blpf\b/i;
/** Findings where a picture of a patient (or of a named clinician) is itself the teaching image. */
const VISUAL_SIGN = /\b(?:rash|erythema|erythematous|lesions? on (?:the )?skin|jaundice|cyanosis|clubbing|edema|oedema|swelling|ulcers?|nodules?|plaques?|vesicles?|bullae|pustules?|petechiae|purpura|ecchymosis|pallor|facies|facial features|appearance|phenotype|deformity|dysmorph|skin|tongue|retina|fundus|nail|wound|abscess|cellulitis|goiter|nystagmus|strabismus|ptosis|xanthoma|xanthelasma|arcus senilis|hemangioma|nevus|mole|scar|dentition|gait)\b/i;

/** Documentary or human-interest pictures that teach nothing about a mechanism, site, or pathology. */
const HUMAN_INTEREST = /\b(?:navy|military|sailor|airman|soldier|portrait|photograph of|photo of|eats?|eating|first meal|meal|breakfast|lunch|dinner|smil(?:e|es|ing)|posing|plays? with|playing with|corpsman|hospital room|bedside|recovery|ceremony|award|reunion|visits?|greets?|handshake|autograph|book signing|title signing|memoir|book cover|author)\b/i;

const cache = new Map<string, { until: number; result: Promise<TrustedImage[]> }>();
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Every Commons request goes through one queue.
 *
 * Anonymous clients get rate limited, and parallel bursts are what trigger it, so requests are
 * issued one after another with a gap between them. One queue, one request at a time.
 */
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

const REQUEST_GAP = 260;

/** Commons throttles anonymous clients; stay polite and retry once on a soft block. */
async function commonsJson(url: URL): Promise<{ query?: { pages?: CommonsPage[] } }> {
  return enqueue(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch(url, { headers: { accept: "application/json", "user-agent": "MedNexusStudyAid/1.0 (educational)" }, signal: AbortSignal.timeout(9000) });
        if (response.status === 429 || response.status === 503) { await sleep(1200 + attempt * 1800); lastError = new Error("Commons rate limited"); continue; }
        if (!response.ok) throw new Error("Commons image search returned " + response.status);
        const raw = await response.text();
        if (!raw.trim().startsWith("{")) { await sleep(1200); lastError = new Error("Commons rate limited"); continue; }
        const parsed = JSON.parse(raw) as { query?: { pages?: CommonsPage[] } };
        await sleep(REQUEST_GAP);
        return parsed;
      } catch (error) {
        lastError = error;
        if (attempt < 2) await sleep(600 + attempt * 900);
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Commons image search failed");
  });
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
  bacteria: "bacterium", bacillus: "bacilli", bacilli: "bacillus", hemorrhage: "haemorrhage",
};
const sameWord = (a: string, b: string) =>
  a === b || a + "s" === b || b + "s" === a ||
  SYNONYMS[a] === b || SYNONYMS[b] === a ||
  (a.length >= 4 && b.length >= 4 && stem(a) === stem(b)) ||
  (a.length >= 6 && b.length >= 6 && Math.abs(a.length - b.length) <= 3 && (b.startsWith(a) || a.startsWith(b)));

/** Match a word or phrase with light plural and spelling tolerance. */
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
 *
 * A picture counts as about the concept when enough of the concept's anchor words appear in the
 * file's own metadata, and at least one of them appears in the title. That is what keeps
 * "Cow giving birth (step by step).jpg" out of a heme-synthesis slide.
 */
function conceptScore(concept: ImageConcept, title: string, hay: string, plan: ImageSearchPlan): number {
  const hits = concept.anchors.filter((anchor) => hasTerm(hay, anchor)).length;
  if (hits < Math.min(plan.minRequired, concept.anchors.length)) return 0;
  const titleHits = concept.anchors.filter((anchor) => hasTerm(title, anchor)).length;
  if (!titleHits) return 0;
  return 100 * titleHits + 10 * hits;
}

    if (NOT_MEDICAL.test(hay) || !MEDICAL.test(hay)) continue;
    // A stain/microscope point needs a micrograph, not a drawing or a scan.
    if (plan.histo && !concept.related && !HISTO_IMAGE.test(hay)) continue;
/**
 * A looser gate for the related concepts of a slide.
 *
 * The concept's own word has to be in the file's metadata, and at least one anchor has to be in
 * the title, but not every anchor has to be there. This keeps a point illustrated without letting
 * an unrelated file in, because the anchor is still the point's own medical word.
 */
function looseScore(concept: ImageConcept, title: string, hay: string): number {
  const hits = concept.anchors.filter((anchor) => hasTerm(hay, anchor)).length;
  if (!hits) return 0;
  const titleHits = concept.anchors.filter((anchor) => hasTerm(title, anchor)).length;
  if (!titleHits) return 0;
  return 40 * hits + 20 * titleHits;
}

/**
 * Score a plain query against a file title, for callers that only have a phrase.
 * Kept for the unit tests and for any caller that has no plan.
 */export function referenceMatchScore(query: string, title: string, description: string): number {
  const hay = `${title} ${description}`;
  if (DATA_NOISE.test(`${title} ${description}`)) return 0;
  const concept: ImageConcept = {
    phrase: query,
    anchors: tokens(query).filter((word) => word.length >= 4 && !/^(?:step|steps|stage|stages|phase|phases|first|second|third|fourth|fifth|structure|structures|pathway|process|mechanism|synthesis|formation|site|location|important|transmission|diagnosis|properties)$/.test(word)),
    queries: [query],
    related: false,
    kind: "point",
  };
  if (!concept.anchors.length) return 0;
  const hits = concept.anchors.filter((anchor) => hasTerm(hay, anchor)).length;
  if (hits < concept.anchors.length) return 0;
  const titleHits = concept.anchors.filter((anchor) => hasTerm(title, anchor)).length;
  if (!titleHits) return 0;
  return 8 + titleHits + (/diagram|schematic|pathway|illustration/i.test(title) ? 2 : 0);
}

/** Look up one query and keep only pictures that are demonstrably about this concept. */
async function lookup(query: string, concept: ImageConcept, plan: ImageSearchPlan, limit: number, loose = false): Promise<Scored[]> {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  // Commons search mixes in videos and PDFs; asking for images only keeps the results useful.
  const search = `${query} -filemime:application/ogg -filemime:application/pdf -filemime:application/x-tar`;
  url.search = new URLSearchParams({
    action: "query", generator: "search", gsrsearch: search, gsrnamespace: "6", gsrlimit: "30",
    prop: "imageinfo", origin: "*", iiprop: "url|mime|size|extmetadata",
    iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Credit|Source|ImageDescription",
    iiurlwidth: "640", format: "json", formatversion: "2",
  }).toString();
  const body = await commonsJson(url);
  const candidates: Scored[] = [];

  for (const page of body.query?.pages ?? []) {
    const info = page.imageinfo?.[0];
    const meta = info?.extmetadata;
    if (!info?.thumburl || !info.descriptionurl || !meta) continue;
    try { if (new URL(info.descriptionurl).hostname !== "commons.wikimedia.org") continue; } catch { continue; }
    if (!/^image\/(jpeg|png|webp|svg\+xml)$/i.test(info.mime ?? "") || (info.width ?? 0) < 400 || (info.height ?? 0) < 240) continue;

    const license = plain(meta.LicenseShortName?.value);
    if (!FREE_LICENSE.test(license)) continue;
    const sourceRaw = [meta.Source?.value, meta.Credit?.value].filter(Boolean).join(" ");
    const creator = plain(meta.Artist?.value).slice(0, 180) || "Creator not listed";

    const title = plain(page.title).replace(/^File:\s*/i, "");
    const description = plain(meta.ImageDescription?.value);
    const hay = `${title} ${description} ${plain(sourceRaw)}`;

    // Wikimedia search is lexical: reject obvious noise and organisms this slide never mentions.
    if (plan.blocked.some((term) => hasTerm(hay, term))) continue;
    if (DATA_NOISE.test(`${title} ${description}`)) continue;
    // A mechanism, anatomy or pathology point needs a picture of that structure, not a
    // portrait or a patient's hospital snapshot. Sign topics still allow patient photos.
    if (!VISUAL_SIGN.test(`${plan.display} ${plan.evidence ?? ""}`) && HUMAN_INTEREST.test(hay)) continue;

    const relevance = loose ? looseScore(concept, title, hay) : conceptScore(concept, title, hay, plan);
    if (!relevance) continue;

    const hits = plan.preferred.filter((term) => hasTerm(hay, term)).length;
    const titleHits = plan.preferred.filter((term) => hasTerm(title, term)).length;
    const queryHits = tokens(query).filter((term) => hasTerm(hay, term)).length;    const diagramBonus = /diagram|schematic|pathway|illustration|classification|drawing/i.test(`${title} ${description}`) ? 4 : 0;
    const microBonus = /histolog|micrograph|microscop|h&e|haematoxylin|eosin|stain|biopsy|endoscop/i.test(`${title} ${description}`) ? 3 : 0;
    const clinicalBonus = /acute|lobar|bacterial|secondary|bronchopneumonia|electron micrograph|tem\b/i.test(`${title} ${description}`) ? 4 : 0;
    const structureBonus = /structure|virion|capsid|envelope|genome|replication|electron micrograph|transmission electron/i.test(`${title} ${description}`) ? 6 : 0;
    const mismatchPenalty = /lipid|obstructive pneumonia|adenocarcinoma|survey|fossil/i.test(`${title} ${description}`) ? 8 : 0;
    const histoFit = plan.histo ? (HISTO_IMAGE.test(title) ? 40 : HISTO_IMAGE.test(hay) ? 20 : -30) : 0;
    const score = relevance + hits * 2 + titleHits * 2 + queryHits + (plan.histo ? 0 : diagramBonus) + microBonus + clinicalBonus + structureBonus - mismatchPenalty + histoFit;
    const source = plain(sourceRaw).slice(0, 240) || "Wikimedia Commons";

    candidates.push({ score, image: {
      url: info.thumburl,
      fallbackUrl: info.url && (info.size ?? Infinity) < 1_500_000 && /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//i.test(info.url) ? info.url : undefined,
      pageUrl: info.descriptionurl, title, source, creator, license,
      licenseUrl: /^https:\/\//i.test(meta.LicenseUrl?.value ?? "") ? meta.LicenseUrl!.value! : "https://commons.wikimedia.org/wiki/Commons:Licensing",
      keyword: concept.phrase,
      related: concept.related ? concept.phrase : undefined,
    } });
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * The same figure often arrives as an SVG, its raster thumb, and a translation of it
 * ("H pylori ulcer diagram", "H pylori ulcer diagram en", "H pylori ulcer diagram ja").
 * Strip the language marker so only one copy reaches the grid.
 */
const LANGUAGE_MARKER = /\s(?:en|ja|de|fr|es|it|nl|pl|ru|uk|zh|cs|sv|fi|tr|ko|vi|id|ar|he|fa|hi|bn|pt|el|hu|ro|bg|sk|sl|hr|et|lv|lt|ca|eu|gl|af|sw|ms|th|km|my|ne|si|ta|te|kn|ml|gu|pa|ur|bn|zh-hans|zh-hant)\b/gi;
const baseTitle = (title: string) => title.toLowerCase().replace(/^file:/, "")
  .replace(/\.(?:jpe?g|png|gif|svg|webp|tiff?)$/, "")
  .replace(LANGUAGE_MARKER, "")
  .replace(/[^a-z0-9]+/g, " ").trim();

export function findTrustedMedicalImages(topic: string, emphasized: string[] = [], limit = 8, mechanism = "", context = "", siblings: string[] = []): Promise<TrustedImage[]> {
  const sentence = topic.match(/^“(.+?)”/s)?.[1] ?? topic;
  const plan = imageSearchPlan(sentence, emphasized, context, mechanism, siblings);
  if (!plan.concepts.length) return Promise.resolve([]);

  const key = JSON.stringify([plan.concepts.map((c) => c.phrase), plan.blocked, limit, context, plan.evidence, siblings]);
  const cached = cache.get(key);
  if (cached && cached.until > Date.now()) return cached.result;

  const curated: TrustedImage[] = /\bkoplik spots?\b/i.test(plan.display) ? [{
    url: "/medical-images/koplik-cdc-6111.jpg", pageUrl: "https://phil.cdc.gov/Details.aspx?pid=6111",
    title: "Koplik spots on the inner cheek", creator: "CDC / Heinz F. Eichenwald, MD",
    source: "CDC Public Health Image Library, image 6111", license: "Public domain",
    licenseUrl: "https://phil.cdc.gov/Details.aspx?pid=6111", keyword: plan.display,
  }] : [];

  const result = (async () => {
    const merged = new Map<string, Scored>();
    const remember = (candidate: Scored) => {
      const previous = merged.get(candidate.image.pageUrl);
    if (NOT_MEDICAL.test(hay) || !MEDICAL.test(hay)) continue;
    if (plan.histo && !HISTO_IMAGE.test(hay)) continue;
      if (!previous || candidate.score > previous.score) merged.set(candidate.image.pageUrl, candidate);
    };
    // Commons is a shared, rate limited service; every point gets a small, fixed request budget.
    let budget = 8;
    const run = async (query: string, concept: ImageConcept, loose = false) => {
      if (budget <= 0 || merged.size >= limit) return;
      budget -= 1;
      for (const candidate of await lookup(query, concept, plan, 30, loose).catch(() => [] as Scored[])) remember(candidate);
    };

    // 1. The concept of the point, then the related concepts of the same slide, widening as needed.
    //    Every picture must carry the concept's anchors, so nothing unrelated slips in.
    for (const concept of plan.concepts) {
      if (merged.size >= limit || budget <= 0) break;
      for (const query of concept.queries) {
        if (budget <= 0 || merged.size >= limit) break;
        budget -= 1;
        for (const candidate of await lookup(query, concept, plan, 30).catch(() => [] as Scored[])) remember(candidate);
      }
    }

    // 2. A single-anchor concept is the broadest safe search: it still names the subject.
    const first = plan.concepts[0];
    if (merged.size < limit && budget > 0 && first && first.anchors.length > 1) {
      const wide: ImageConcept = { ...first, phrase: first.anchors[0], anchors: [first.anchors[0]], queries: [first.anchors[0]], related: true };
      await run(wide.phrase, wide);
    }

    // 3. The point's own cell, organ or molecule, matched on the file's description. This is the
    //    net that catches points whose own word has no picture of its own ("anergy", "FOXP3").
    for (const concept of plan.concepts.slice().reverse()) {
      if (merged.size >= limit || budget <= 0) break;
      const loose: ImageConcept = { ...concept, related: true };
      await run(concept.phrase, loose, true);
    }

    let images = [...merged.values()]
      .sort((a, b) => (Number(Boolean(b.image.related)) - Number(Boolean(a.image.related))) || b.score - a.score)
      .map((scored) => scored.image);

    // The same figure often arrives twice; keep one copy so the grid does not repeat it.
    const seenTitle = new Set<string>();
    images = [...new Map(images.map((image) => [image.pageUrl, image])).values()]
      .filter((image) => { const key = baseTitle(image.title); if (seenTitle.has(key)) return false; seenTitle.add(key); return true; })
      .slice(0, limit);

    return curated.length ? [...curated, ...images].slice(0, limit) : images;
  })().catch((error) => { cache.delete(key); throw error; });

  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  const entry = { until: Date.now() + 3600000, result };
  cache.set(key, entry);
  void result.then((images) => { if (!images.length) entry.until = Date.now() + 60_000; }, () => {});
  return result;
}
