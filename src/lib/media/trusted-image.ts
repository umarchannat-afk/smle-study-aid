import { imageSearchPlan, type ImageSearchPlan } from "./image-topic";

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
  /** Set when no exact image matched and this is a licensed image for the slide topic. */
  related?: string;
};

type Meta = { value?: string };
type CommonsPage = {
  title?: string;
  imageinfo?: Array<{ thumburl?: string; descriptionurl?: string; mime?: string; width?: number; height?: number; extmetadata?: Record<string, Meta> }>;
};

const FREE_LICENSE = /^(CC0|Public domain|CC BY(?:-SA)?(?:\s|$))/i;
const DATA_NOISE = /\b(?:chart|charts|graph|graphs|graphique|statistic|statistics|statistique|census|atlas|infographic|table|timeline|cases? by|by month|by year|prevalence|incidence|distribution|outbreak map|world map|rate|rates|memorial|cemetery|grave|monument|protest|news|survey|questionnaire|photo album|next \d+ photos|fossil|paleontolog|dinosaur|nodosaur|panoramio|veterinar|vet check|common knowledge|facebook|twitter|reddit|blogspot|wordpress|pinterest|instagram|tiktok|youtube)\b/i;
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
const sameWord = (a: string, b: string) => a === b || a + "s" === b || b + "s" === a || (a.length >= 4 && b.length >= 4 && stem(a) === stem(b)) || (a.length >= 5 && b.length >= 5 && (b.startsWith(a) || a.startsWith(b)));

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

async function lookup(query: string, plan: ImageSearchPlan, limit: number): Promise<Scored[]> {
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
    // Do not illustrate an infection with a cancer specimen unless the slide is about that cancer.
    if (/adenocarcinoma|carcinoma|lymphoma|melanoma|metastasis/i.test(hay) && !/adenocarcinoma|carcinoma|lymphoma|melanoma|metastasis/i.test(plan.display)) continue;

    const requiredHits = plan.required.filter((term) => hasTerm(hay, term)).length;
    if (plan.required.length > 0 && requiredHits < plan.minRequired) continue;
    // The main subject must be visible in the file title, not only buried in a paper abstract.
    if (plan.required.length > 0 && !hasTerm(title, plan.required[0])) continue;

    const hits = plan.preferred.filter((term) => hasTerm(hay, term));
    if (plan.required.length === 0 && hits.length < Math.min(2, plan.preferred.length)) continue;

    const titleHits = plan.preferred.filter((term) => hasTerm(title, term)).length;
    const queryHits = tokens(query).filter((term) => hasTerm(hay, term)).length;
    const diagramBonus = /diagram|schematic|pathway|illustration|classification|drawing/i.test(title + " " + description) ? 3 : 0;
    const microBonus = /histolog|micrograph|microscop|h&e|haematoxylin|eosin|stain|biopsy|endoscop/i.test(title + " " + description) ? 2 : 0;
    const clinicalBonus = /acute|lobar|bacterial|secondary|bronchopneumonia|electron micrograph|tem\b/i.test(title + " " + description) ? 5 : 0;
    const structureBonus = /structure|virion|capsid|envelope|genome|replication|electron micrograph|transmission electron/i.test(title + " " + description) ? 8 : 0;
    const mismatchPenalty = /lipid|obstructive pneumonia|adenocarcinoma|survey|fossil/i.test(title + " " + description) ? 10 : 0;
    const score = requiredHits * 14 + hits.length * 2 + titleHits * 2 + queryHits + diagramBonus + microBonus + clinicalBonus + structureBonus - mismatchPenalty;
    const source = plain(sourceRaw).slice(0, 240) || "Wikimedia Commons";

    candidates.push({ score, image: {
      url: info.thumburl, pageUrl: info.descriptionurl, title, source, creator, license,
      licenseUrl: /^https:\/\//i.test(meta.LicenseUrl?.value ?? "") ? meta.LicenseUrl!.value! : "https://commons.wikimedia.org/wiki/Commons:Licensing",
      keyword: plan.display,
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
async function lookupOpenverse(query: string, plan: ImageSearchPlan, limit: number): Promise<TrustedImage[]> {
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
    const requiredHits = plan.required.filter((term) => hasTerm(hay, term)).length;
    if (requiredHits < plan.required.length) continue;
    if (plan.required.length > 0 && !hasTerm(item.title!, plan.required[0])) continue;
    const hits = plan.preferred.filter((term) => hasTerm(hay, term));
    if (!hits.length) continue;
    const titleHits = plan.preferred.filter((term) => hasTerm(item.title!, term)).length;
    const score = requiredHits * 14 + hits.length * 2 + titleHits * 2 + (/histolog|micrograph|microscop|biopsy|x-ray|radiograph|ct scan|mri|gross|specimen/i.test(hay) ? 2 : 0);
    const licenseLabel = license === "cc0" ? "CC0" : license === "pdm" ? "Public domain" : `CC ${license.toUpperCase()}${item.license_version ? ` ${item.license_version}` : ""}`;
    out.push({ score, image: {
      url: item.thumbnail && /^https:\/\//i.test(item.thumbnail) ? item.thumbnail : item.url,
      pageUrl: item.foreign_landing_url,
      title: plain(item.title),
      source: `Openverse · ${item.provider || "open collection"}`,
      creator: plain(item.creator) || "Creator not listed",
      license: licenseLabel,
      licenseUrl: /^https:\/\//i.test(item.license_url ?? "") ? item.license_url! : "https://creativecommons.org/licenses/",
      keyword: plan.display,
    } });
  }

  return out.sort((a, b) => b.score - a.score).slice(0, limit).map((item) => item.image);
}

export function findTrustedMedicalImages(topic: string, emphasized: string[] = [], limit = 8, context = ""): Promise<TrustedImage[]> {
  const sentence = topic.match(/^“(.+?)”/s)?.[1] ?? topic;
  const plan = imageSearchPlan(sentence, emphasized, context);
  if (!plan.display && !context) return Promise.resolve([]);

  const key = JSON.stringify([plan.display, plan.queries, plan.required, plan.blocked, limit, context]);
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.result;

  const curated: TrustedImage[] = /\bkoplik spots?\b/i.test(plan.display) ? [{
    url: "/medical-images/koplik-cdc-6111.jpg", pageUrl: "https://phil.cdc.gov/Details.aspx?pid=6111",
    title: "Koplik spots on the inner cheek", creator: "CDC / Heinz F. Eichenwald, MD",
    source: "CDC Public Health Image Library, image 6111", license: "Public domain",
    licenseUrl: "https://phil.cdc.gov/Details.aspx?pid=6111", keyword: plan.display,
  }] : [];

  const result = (async () => {
    const structuralPoint = /structure|genome|replication/.test(plan.display) || /structur|genome|polymerase|icosahedral|capsid|envelope|tegument/i.test(topic);
    const diagnosticPoint = /cytopathic|diagnosis|serolog|antibody titer|titer|polymerase chain reaction|\bpcr\b|tzanck|smear|multinucleated giant cells/i.test(plan.display + " " + topic);
    const searchQueries = (plan.queries.length ? plan.queries : [plan.display])
      .filter(Boolean)
      .slice(0, structuralPoint || diagnosticPoint ? 1 : 2);
    const lists = await Promise.all(searchQueries.map((query) => lookup(query, plan, 30).catch(() => [] as Scored[])));
    const merged = new Map<string, Scored>();
    for (const candidate of lists.flat()) {
      const previous = merged.get(candidate.image.pageUrl);
      if (!previous || candidate.score > previous.score) merged.set(candidate.image.pageUrl, candidate);
    }

    let ranked = [...merged.values()].sort((a, b) => b.score - a.score);
    if (ranked.length < limit && plan.display) {
      // A two-word title can be too strict for Commons search; one strong word still finds the right image.
      const relaxed = { ...plan, minRequired: Math.min(1, plan.required.length) };
      const extra = await lookup(plan.display, relaxed, 30).catch(() => [] as Scored[]);
      for (const candidate of extra) {
        const previous = merged.get(candidate.image.pageUrl);
        if (!previous || candidate.score > previous.score) merged.set(candidate.image.pageUrl, candidate);
      }
      ranked = [...merged.values()].sort((a, b) => b.score - a.score);
    }

    // Trust the Commons API thumbnails. A HEAD probe gets rate-limited by
    // upload.wikimedia.org even when the same image loads fine in the browser.
    const images = [...new Map([...curated, ...ranked.slice(0, limit + 6).map(({ image }) => image)].map((image) => [image.pageUrl, image])).values()].slice(0, limit);
    // Commons is higher quality; use the broader free collection to fill any
    // remaining slots, never to pad a good set with unrelated noise.
    if (images.length < limit && plan.display) {
      const seen = new Set(images.map((image) => image.pageUrl));
      const fallback = await lookupOpenverse(plan.display, plan, limit - images.length).catch(() => [] as TrustedImage[]);
      for (const image of fallback) if (!seen.has(image.pageUrl)) { seen.add(image.pageUrl); images.push(image); }
    }
    // A summary sentence naming several viruses deserves one picture per virus,
    // not eight portraits of whichever name the fallback found first.
    if (images.length === 0 && /viral exanthem/i.test(topic)) {
      for (const disease of ["measles virus", "varicella zoster virus", "coxsackie virus"]) {
        const diseasePlan = imageSearchPlan(disease, [], "");
        const found = await lookup(diseasePlan.queries[0] ?? disease, { ...diseasePlan, minRequired: 1 }, 4).catch(() => [] as Scored[]);
        for (const { image } of found) images.push({ ...image, related: disease });
        if (images.length >= limit) break;
      }
    }
    // Last resort: a licensed image for the slide topic is better than an empty
    // panel, as long as it is labelled as related rather than exact.
    if (images.length === 0 && diagnosticPoint) {
      const smear = plan.display.includes("tzanck") || plan.display.includes("multinucleated");
      const first = smear ? "multinucleated giant cells" : plan.display.includes("titer") ? "antibody titer" : plan.display.includes("pcr") ? "polymerase chain reaction" : "serology";
      const queries = smear ? [first, "herpes simplex virus cytology", "tzanck smear"] : [first, "serology", "polymerase chain reaction", "virus isolation"];
      for (const query of queries) {
        const queryPlan = imageSearchPlan(query, [], "");
        const found = await lookup(query, { ...queryPlan, minRequired: 1 }, limit).catch(() => [] as Scored[]);
        for (const { image } of found) images.push({ ...image, related: query });
        if (images.length) break;
      }
    }
    if (images.length === 0 && structuralPoint && context) {
      const related = plan.display.startsWith("herpesvirus")
        ? "herpesvirus structure"
        : plan.display.startsWith("measles virus")
          ? "measles virus structure"
          : plan.display.startsWith("coxsackie") ? "coxsackie virus" : plan.display.startsWith("enterovirus") ? "enterovirus" : "";
      if (related) {
        const relatedPlan = imageSearchPlan(related, [], context);
        const found = await lookup(related, { ...relatedPlan, minRequired: 1 }, limit).catch(() => [] as Scored[]);
        for (const { image } of found) images.push({ ...image, related });
      }
    }
    if (images.length === 0 && diagnosticPoint && context) {
      const contextPlan = imageSearchPlan(context, [], context);
      if (contextPlan.display) {
        const found = await lookup(contextPlan.queries[0] ?? contextPlan.display, { ...contextPlan, minRequired: 1 }, limit).catch(() => [] as Scored[]);
        for (const { image } of found) images.push({ ...image, related: contextPlan.display });
      }
    }
    if (images.length === 0 && context && !structuralPoint && !diagnosticPoint) {
      const contextPlan = imageSearchPlan(context, [], context);
      if (contextPlan.display) {
        const relatedRanked = await lookup(contextPlan.display, contextPlan, limit).catch(() => [] as Scored[]);
        for (const { image } of relatedRanked.slice(0, limit)) images.push({ ...image, related: contextPlan.display });
      }
    }
    // A structure/genome point often has only one diagram on Commons. Add
    // clearly-labelled TEMs/micrographs of the same virus instead of stopping at one.
    if (images.length < 4 && /^(herpesvirus|measles virus)/.test(plan.display)) {
      const aliases = plan.display.startsWith("herpesvirus")
        ? ["herpes simplex virus electron micrograph", "herpesviridae virion", "herpes simplex virus genome", "herpes simplex virus", "herpesvirus capsid"]
        : ["measles virus electron micrograph", "measles virus"];
      const aliasPattern = plan.display.startsWith("measles virus")
        ? /measles virus|virus particle|virion|structure|diagram|electron|micrograph|tem\b/i
        : plan.display.includes("genome")
          ? /genome|dna|structure|diagram|virion|electron|micrograph|tem\b/i
          : plan.display.includes("replication")
            ? /replication|cycle|diagram|structure|virion|electron|micrograph|tem\b/i
            : /structure|virion|capsid|envelope|tegument|electron|micrograph|tem\b|diagram/i;
      for (const alias of aliases) {
        if (images.length >= 6) break;
        const aliasPlan = imageSearchPlan(alias, [], "");
        const query = alias.includes("electron") || alias.includes("virion") ? alias : aliasPlan.queries[0] ?? alias;
        const found = await lookup(query, { ...aliasPlan, minRequired: 1 }, limit - images.length).catch(() => [] as Scored[]);
        for (const { image } of found) if (aliasPattern.test(image.title)) images.push({ ...image, related: alias });
      }
    }
    // Clinical syndromes named in the same sentence are legitimate, useful
    // pictures (e.g. Coxsackie -> hand-foot-mouth disease), clearly labelled.
    if (images.length < 6) {
      const aliases = plan.display === "coxsackie virus"
        ? ["hand foot mouth disease", "herpangina"]
        : plan.display === "varicella zoster virus" ? ["chickenpox", "varicella zoster"] : [];
      for (const alias of aliases) {
        if (images.length >= 6) break;
        const aliasPlan = imageSearchPlan(alias, [], "");
        const found = await lookup(aliasPlan.queries[0] ?? alias, { ...aliasPlan, minRequired: 1 }, limit - images.length).catch(() => [] as Scored[]);
        for (const { image } of found) images.push({ ...image, related: alias });
      }
    }
    // Still empty: try the slide's own short key terms (page terms, then the
    // strongest words in the sentence) so a narrow phrase cannot leave a gap.
    if (images.length === 0 && !structuralPoint && !diagnosticPoint) {
      const diagnostic = /cytopathic|diagnosis|serolog|pcr|polymerase/i.test(plan.display + " " + topic)
        ? ["virus isolation", "serology", "polymerase chain reaction"]
        : [];
      const candidates = [...new Set([...diagnostic, ...plan.preferred, ...emphasized])]
        .map((term) => term.replace(/[^\p{L}\p{N}]+/gu, " ").trim())
        .filter((term) => term.length >= 4 && term.split(" ").length <= 4)
        .slice(0, 8);
      for (const term of candidates) {
        const termPlan = imageSearchPlan(term, [], "");
        if (!termPlan.display) continue;
        const found = await lookup(termPlan.display, { ...termPlan, minRequired: 1 }, limit).catch(() => [] as Scored[]);
        for (const { image } of found.slice(0, limit)) images.push({ ...image, related: termPlan.display });
        if (images.length) break;
      }
    }
    return [...new Map(images.map((image) => [image.pageUrl, image])).values()].slice(0, limit);
  })().catch((error) => { cache.delete(key); throw error; });

  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  cache.set(key, { until: Date.now() + 3600000, result });
  return result;
}
