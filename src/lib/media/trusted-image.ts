import { imageSubject, isRelevant, type ImageContext, type ImageSubject } from "./medical-image-query";
/** Free, attributed, openly licensed reference images from Wikimedia Commons, checked against the slide's subject. */
export type TrustedImage = {
  url: string;
  pageUrl: string;
  title: string;
  source: string;
  creator: string;
  license: string;
  licenseUrl: string;
  keyword: string;
};
export type { ImageContext } from "./medical-image-query";

type Meta = { value?: string };
type CommonsPage = {
  title?: string;
  imageinfo?: Array<{ thumburl?: string; descriptionurl?: string; mime?: string; width?: number; height?: number; extmetadata?: Record<string, Meta> }>;
};

const FREE_LICENSE = /^(CC0|Public domain|CC BY(?:-SA)?(?:\s|$))/i;

function plain(value?: string): string {
  return (value ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/\s+/g, " ").trim();
}

// keyed by the exact subject and queries, so two slides only share results when they ask for the same thing
const cache = new Map<string, { until: number; result: Promise<TrustedImage[]> }>();

/**
 * Reference images for one slide sentence. Returns [] (never loosely related filler) when the sentence
 * names no medical subject or nothing found is clearly about that subject.
 */
export function findTrustedMedicalImages(sentence: string, emphasized: string[] = [], limit = 4, context: ImageContext = {}): Promise<TrustedImage[]> {
  const text = sentence.match(/^“(.+?)”/s)?.[1] ?? sentence;
  const subject = imageSubject(text, emphasized, context);
  const curated: TrustedImage[] = /\bkoplik['’]?s? spots?\b/i.test(text) ? [{
    url: "/medical-images/koplik-cdc-6111.jpg", pageUrl: "https://phil.cdc.gov/Details.aspx?pid=6111",
    title: "Koplik spots on the inner cheek", creator: "CDC / Heinz F. Eichenwald, MD",
    source: "CDC Public Health Image Library, image 6111", license: "Public domain",
    licenseUrl: "https://phil.cdc.gov/Details.aspx?pid=6111", keyword: "Koplik spots",
  }] : [];
  if (!subject) return Promise.resolve(curated);
  const key = JSON.stringify([subject.queries, subject.must, limit]);
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.result;
  const result = (async () => {
    // the specific queries run together; their results are merged and ranked, the anchor-only query only fills gaps
    // at most two requests: the most specific query and the subject alone (never anything broader)
    const queries = [...new Set([subject.queries[subject.queries.length > 2 ? 1 : 0], subject.queries[subject.queries.length - 1]])];
    const pages = await Promise.all(queries.map((q, rank) => search(q).then((p) => p.map((page) => ({ page, rank }))).catch(() => null)));
    if (pages.every((p) => p === null)) throw new Error("Commons image search is unavailable");
    const found = rankAndFilter(subject, pages.flatMap((p) => p ?? []));
    const verified = await verify(found.slice(0, limit + 3));
    return [...curated, ...verified].slice(0, limit);
  })().catch((error) => { cache.delete(key); throw error; });
  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  cache.set(key, { until: Date.now() + 3600000, result });
  return result;
}

// one request per distinct query per hour, shared by every slide with the same subject
const searches = new Map<string, { until: number; result: Promise<CommonsPage[]> }>();
function search(query: string): Promise<CommonsPage[]> {
  const hit = searches.get(query);
  if (hit && hit.until > Date.now()) return hit.result;
  const result = searchCommons(query).catch((e) => { searches.delete(query); throw e; });
  if (searches.size >= 64) searches.delete(searches.keys().next().value!);
  searches.set(query, { until: Date.now() + 3600000, result });
  return result;
}

async function searchCommons(query: string): Promise<CommonsPage[]> {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query", generator: "search", gsrsearch: query, gsrnamespace: "6", gsrlimit: "20",
    prop: "imageinfo", origin: "*", iiprop: "url|mime|size|extmetadata", iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Credit|ImageDescription|Categories|ObjectName",
    iiurlwidth: "960", format: "json", formatversion: "2",
  }).toString();
  const response = await fetch(url, { headers: { accept: "application/json", "user-agent": "MedNexusStudyAid/1.0" }, signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error(`Commons image search returned ${response.status}`);
  const body = await response.json() as { query?: { pages?: CommonsPage[] } };
  return body.query?.pages ?? [];
}

/** Licence and attribution checks, then the relevance check against the subject. Exported for tests. */
export function rankAndFilter(subject: ImageSubject, pages: { page: CommonsPage; rank: number }[]): TrustedImage[] {
  const candidates: { score: number; image: TrustedImage }[] = [];
  for (const { page, rank } of pages) {
    const info = page.imageinfo?.[0];
    const meta = info?.extmetadata;
    if (!info?.thumburl || !info.descriptionurl || !meta || !/^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//i.test(info.thumburl)) continue;
    try { if (new URL(info.descriptionurl).hostname !== "commons.wikimedia.org") continue; } catch { continue; }
    if (!/^image\/(jpeg|png|webp|svg\+xml)$/i.test(info.mime ?? "") || (info.width ?? 0) < 400 || (info.height ?? 0) < 300) continue;
    const license = plain(meta.LicenseShortName?.value);
    if (!FREE_LICENSE.test(license)) continue;
    const sourceRaw = [meta.Credit?.value].filter(Boolean).join(" ");
    const creator = plain(meta.Artist?.value).slice(0, 180) || "Creator not listed";
    if (!sourceRaw && creator === "Creator not listed") continue;
    const title = plain(page.title).replace(/^File:\s*/i, "").replace(/\.[a-z0-9]{3,4}$/i, "");
    const description = plain(meta.ImageDescription?.value);
    const categories = plain(meta.Categories?.value).replace(/\|/g, " ");
    const source = plain(sourceRaw).slice(0, 240) || creator;
    // the file itself (title, description, categories) must name the subject; the search engine's match is not enough
    const { ok, aspectHits } = isRelevant(subject, `${title} ${description} ${categories} ${plain(meta.ObjectName?.value)}`);
    if (!ok) continue;
    if (/watermark|stock photo|shutterstock|getty images/i.test(`${title} ${description} ${source}`)) continue;
    const titleHits = isRelevant(subject, title).aspectHits;
    const kind = /micrograph|microscop|electron|histolog|stain|culture|colon(y|ies)|agar|diagram|schematic|illustration|structure/i.test(`${title} ${categories}`) ? 1 : 0;
    const score = aspectHits * 2 + titleHits * 2 + kind - rank;
    candidates.push({ score, image: {
      url: info.thumburl, pageUrl: info.descriptionurl, title, source, creator, license,
      licenseUrl: /^https:\/\//i.test(meta.LicenseUrl?.value ?? "") ? meta.LicenseUrl!.value! : "https://commons.wikimedia.org/wiki/Commons:Licensing",
      keyword: subject.label,
    } });
  }
  return [...new Map(candidates.sort((a, b) => b.score - a.score).map((c) => [c.image.pageUrl, c.image])).values()];
}

async function verify(images: TrustedImage[]): Promise<TrustedImage[]> {
  const checked = await Promise.all(images.map(async (image) => {
    const response = await fetch(image.url, { method: "HEAD", redirect: "error", signal: AbortSignal.timeout(3000) }).catch(() => null);
    return response?.ok && response.headers.get("content-type")?.startsWith("image/") ? image : null;
  }));
  return checked.filter((image): image is TrustedImage => image !== null);
}
