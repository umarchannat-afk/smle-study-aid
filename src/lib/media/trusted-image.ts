import { imageQueries } from "./image-topic";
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
};

type Meta = { value?: string };
type CommonsPage = {
  title?: string;
  imageinfo?: Array<{ url?: string; thumburl?: string; descriptionurl?: string; mime?: string; size?: number; width?: number; height?: number; extmetadata?: Record<string, Meta> }>;
};

const FREE_LICENSE = /^(CC0|Public domain|CC BY(?:-SA)?(?:\s|$))/i;
const STOP = new Set("about after again against also among and any are because been being between both but can could disease does during each from have here how into like many more most other over patient should some such than that the their them there these they this those through under very what when where which while with would your explain happens happen why does did show shows cause caused causes affect affects make makes patient patients in on of to a is it as by or be an if its our".split(" "));

function plain(value?: string): string {
  return (value ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/\s+/g, " ").trim();
}

const cache = new Map<string, { until: number; result: Promise<TrustedImage[]> }>();
const aliases: Record<string, string> = {
  anal: "perianal", anorectal: "perianal", fistulae: "fistula", fistulas: "fistula", fistulous: "fistula",
  bowel: "intestinal", intestine: "intestinal", intestines: "intestinal", jejunal: "intestinal", ileal: "intestinal",
  colon: "colonic", colorectal: "colonic",
  peritoneal: "abdominal", abdomen: "abdominal", abscesses: "abscess",
  crohns: "crohn", carcinoma: "cancer", adenocarcinoma: "cancer",
};
const words = (text: string) => (text.toLowerCase().replace(/['’]s\b/g, "").match(/[\p{L}][\p{L}\p{N}]+/gu) ?? [])
  .map(word => aliases[word] ?? (word.length > 4 && /[^siu]s$/.test(word) ? word.slice(0, -1) : word));
const otherOrgan = /\b(?:urinary bladder|urothelial|broad ligament|ovarian|ovary|endometri\w*|prostate|prostatic|uterine|uterus|badas|dermatosis)\b/i;
const digestiveQuery = /\b(?:perianal|fistula|intestinal|colonic|colitis|crohn|abdominal|bowel)\b/;
const commonsMedia = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//i;
const verifiedDiagrams: Record<string, TrustedImage> = {
  "anal fistula": {
    title: "Types of anal fistula", keyword: "anal fistula",
    url: "https://upload.wikimedia.org/wikipedia/commons/e/ea/Fistula_diag_01.svg",
    pageUrl: "https://commons.wikimedia.org/wiki/File:Fistula_diag_01.svg",
    creator: "McortNGHH and Jmarchn, adapted from Armin Kübelbeck",
    source: "Wikimedia Commons", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  },
  "Crohn disease colon": {
    title: "Colon in Crohn’s disease", keyword: "Crohn disease colon",
    url: "https://upload.wikimedia.org/wikipedia/commons/9/9c/Digestive_system_-_Colon_%28Crohn%27s_disease%29_--_Smart-Servier.png",
    pageUrl: "https://commons.wikimedia.org/wiki/File:Digestive_system_-_Colon_(Crohn%27s_disease)_--_Smart-Servier.png",
    creator: "Laboratoires Servier", source: "SMART Servier Medical Art", license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
  },
};

/** Require the full target concept within one short window of file metadata. */
export function referenceMatchScore(query: string, title: string, description: string): number {
  const cleanTitle = title.replace(/_/g, " ");
  if (/\b(?:yamai no soshi|historical scroll|book cover|portrait|logo)\b/i.test(cleanTitle)) return 0;
  if (digestiveQuery.test(words(query).join(" ")) && otherOrgan.test(cleanTitle)) return 0;
  const keys = [...new Set(words(query).filter(word => !STOP.has(word)))];
  if (!keys.length || (keys.length === 1 && /^(cancer|potential|malignancy|disease|inflammation|fistula|abscess|perforation|cell|tissue|risk)$/.test(keys[0]))) return 0;
  const matches = (text: string) => {
    const list = words(text);
    return list.some((word, index) => keys.includes(word) && keys.every(key => list.slice(index, index + 10).includes(key)));
  };
  if (matches(title)) return 8 + keys.length + (/diagram|schematic|pathway|illustration/i.test(title) ? 2 : 0);
  // A contextual mention alone is too weak to accept a one-word search.
  return keys.length > 1 && matches(description.slice(0, 750)) ? 3 + keys.length : 0;
}

export function findTrustedMedicalImages(topic: string, emphasized: string[] = [], limit = 4, mechanism = "", context = ""): Promise<TrustedImage[]> {
  const sentence = topic.match(/^“(.+?)”/s)?.[1] ?? topic;
  const queries = imageQueries(sentence, emphasized, mechanism, context);
  const query = queries[0];
  if (!query) return Promise.resolve([]);
  const curated: TrustedImage[] = /\bkoplik spots?\b/i.test(query) ? [{
    url: "/medical-images/koplik-cdc-6111.jpg", pageUrl: "https://phil.cdc.gov/Details.aspx?pid=6111",
    title: "Koplik spots on the inner cheek", creator: "CDC / Heinz F. Eichenwald, MD",
    source: "CDC Public Health Image Library, image 6111", license: "Public domain",
    licenseUrl: "https://phil.cdc.gov/Details.aspx?pid=6111", keyword: query,
  }] : [];
  if (curated.length) return Promise.resolve(curated);
  const known = queries.flatMap(term => verifiedDiagrams[term] ? [verifiedDiagrams[term]] : []);
  const generalBackground = queries.length > 1 && queries.at(-1) === "inflammatory bowel disease";
  const searches = generalBackground && known.length ? queries.slice(0, -1) : queries;
  if (known.length === searches.length) return Promise.resolve(known.slice(0, limit));
  const key = JSON.stringify([searches, limit]);
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.result;
  const result = (async () => {
    const responses = await Promise.allSettled(searches.map(term => verifiedDiagrams[term] ? [verifiedDiagrams[term]] : lookup(term)));
    if (responses.every(response => response.status === "rejected")) throw new Error("Reference image search unavailable");
    const imagesFor = (response: PromiseSettledResult<TrustedImage[]>) => response.status === "fulfilled" ? response.value : [];
    let lists = responses.map(imagesFor);
    if (generalBackground && !known.length) {
      const background = lists.at(-1) ?? [];
      lists = lists.slice(0, -1);
      if (!lists.some(list => list.length)) return background.slice(0, 1);
    }
    const merged: TrustedImage[] = [];
    for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) for (const l of lists) if (l[i]) merged.push(l[i]);
    return [...new Map(merged.map(image => [image.pageUrl, image])).values()].slice(0, limit);
  })().catch(error => { cache.delete(key); throw error; });
  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  const entry = { until: Date.now() + 3600000, result };
  cache.set(key, entry);
  void result.then(images => { if (!images.length) entry.until = Date.now() + 60_000; }, () => {});
  return result;
}

async function lookup(query: string): Promise<TrustedImage[]> {
    const url = new URL("https://commons.wikimedia.org/w/api.php");
    url.search = new URLSearchParams({
      action: "query", generator: "search", gsrsearch: query, gsrnamespace: "6", gsrlimit: "14",
      prop: "imageinfo", origin: "*", iiprop: "url|mime|size|extmetadata",
      iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Credit|Source|ImageDescription",
      iiurlwidth: "480", format: "json", formatversion: "2",
    }).toString();
    const headers = typeof window === "undefined" ? { "User-Agent": "MedNexusStudyAid/1.0" } : undefined;
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(3800), referrerPolicy: "no-referrer" });
    if (!response.ok) throw new Error(`Commons image search returned ${response.status}`);
    const body = await response.json() as { query?: { pages?: CommonsPage[] } };
    const candidates: { score: number; image: TrustedImage }[] = [];
    for (const page of body.query?.pages ?? []) {
      const info = page.imageinfo?.[0];
      const meta = info?.extmetadata;
      if (!info?.thumburl || !info.descriptionurl || !meta || !commonsMedia.test(info.thumburl)) continue;
      try { if (new URL(info.descriptionurl).hostname !== "commons.wikimedia.org") continue; } catch { continue; }
      if (!/^image\/(jpeg|png|webp|svg\+xml)$/i.test(info.mime ?? "") || (info.width ?? 0) < 400 || (info.height ?? 0) < 240) continue;
      const license = plain(meta.LicenseShortName?.value);
      if (!FREE_LICENSE.test(license)) continue;
      const sourceRaw = [meta.Source?.value, meta.Credit?.value].filter(Boolean).join(" ");
      const creator = plain(meta.Artist?.value).slice(0, 180) || "Creator not listed";
      if (!sourceRaw && creator === "Creator not listed") continue;
      const title = plain(page.title).replace(/^File:\s*/i, "");
      const source = plain(sourceRaw).slice(0, 240) || creator;
      const description = plain(meta.ImageDescription?.value);
      const score = referenceMatchScore(query, title, description);
      if (!score) continue;
      if (/watermark|stock photo|shutterstock|getty images|portrait of/i.test(title + " " + description + " " + source)) continue;
      candidates.push({ score, image: {
        url: info.thumburl, pageUrl: info.descriptionurl, title, source, creator, license,
        fallbackUrl: info.url && (info.size ?? Infinity) < 1_500_000 && commonsMedia.test(info.url) ? info.url : undefined,
        licenseUrl: /^https:\/\//i.test(meta.LicenseUrl?.value ?? "") ? meta.LicenseUrl!.value! : "https://commons.wikimedia.org/wiki/Commons:Licensing",
        keyword: query,
      } });
    }
    return candidates.sort((a,b) => b.score - a.score).slice(0, 4).map(candidate => candidate.image);
}
