import { imageQueries, imageTopic } from "./image-topic";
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
};

type Meta = { value?: string };
type CommonsPage = {
  title?: string;
  imageinfo?: Array<{ thumburl?: string; descriptionurl?: string; mime?: string; width?: number; height?: number; extmetadata?: Record<string, Meta> }>;
};

const FREE_LICENSE = /^(CC0|Public domain|CC BY(?:-SA)?(?:\s|$))/i;
const STOP = new Set("about after again against also among and any are because been being between both but can could disease does during each from have here how into like many more most other over patient should some such than that the their them there these they this those through under very what when where which while with would your explain happens happen why does did show shows cause caused causes affect affects make makes patient patients in on of to a is it as by or be an if its our".split(" "));

function plain(value?: string): string {
  return (value ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/\s+/g, " ").trim();
}

const cache = new Map<string, { until: number; result: Promise<TrustedImage[]> }>();
const tokens = (text: string) => [...new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
  .filter(word => word.length >= 3 && !STOP.has(word)))];

export function findTrustedMedicalImages(topic: string, emphasized: string[] = [], limit = 8): Promise<TrustedImage[]> {
  const sentence = topic.match(/^“(.+?)”/s)?.[1] ?? topic;
  const query = imageTopic(sentence, emphasized);
  const core = tokens(query);
  const curated: TrustedImage[] = /\bkoplik spots?\b/i.test(query) ? [{
    url: "/medical-images/koplik-cdc-6111.jpg", pageUrl: "https://phil.cdc.gov/Details.aspx?pid=6111",
    title: "Koplik spots on the inner cheek", creator: "CDC / Heinz F. Eichenwald, MD",
    source: "CDC Public Health Image Library, image 6111", license: "Public domain",
    licenseUrl: "https://phil.cdc.gov/Details.aspx?pid=6111", keyword: query,
  }] : [];
  if (!core.length) return Promise.resolve([]);
  const key = JSON.stringify([core, limit]);
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.result;
  const result = (async () => {
    // one search per specific term in the sentence, merged in turn, so every image matches something the slide says
    const sentenceQueries = imageQueries(sentence, emphasized);
    const lists = await Promise.all(sentenceQueries.map((q) => lookup(tokens(q), Math.ceil(limit / sentenceQueries.length) + 2, q).catch(() => [] as TrustedImage[])));
    const merged: TrustedImage[] = [];
    for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) for (const l of lists) if (l[i]) merged.push(l[i]);
    const results = merged.length ? merged : await lookup(core, limit, query).catch(error => { if (!curated.length) throw error; return []; });
    const images = [...new Map([...curated, ...results.filter(image => !curated.length || !/6111/i.test(image.title))].map(image => [image.pageUrl, image])).values()].slice(0, limit);
    if (images.length >= limit || core.length < 3) return images;
    const extra = await lookup(core, limit, [core[0], core[2]].join(" ")).catch(() => []);
    return [...new Map([...images, ...extra].map(image => [image.pageUrl, image])).values()].slice(0, limit);
  })().catch(error => { cache.delete(key); throw error; });
  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  cache.set(key, { until: Date.now() + 3600000, result });
  return result;
}

async function lookup(core: string[], limit: number, query = core.slice(0, 3).join(" ")): Promise<TrustedImage[]> {
    const url = new URL("https://commons.wikimedia.org/w/api.php");
    url.search = new URLSearchParams({
      action: "query", generator: "search", gsrsearch: query, gsrnamespace: "6", gsrinterwiki: "1", gsrlimit: "24",
      prop: "imageinfo", origin: "*", iiprop: "url|mime|size|extmetadata", iiurlwidth: "960", format: "json", formatversion: "2",
    }).toString();
    const response = await fetch(url, { headers: { accept: "application/json", "user-agent": "MedNexusStudyAid/1.0" }, signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error(`Commons image search returned ${response.status}`);
    const body = await response.json() as { query?: { pages?: CommonsPage[] } };
    const candidates: { score: number; image: TrustedImage }[] = [];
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
      if (!sourceRaw && creator === "Creator not listed") continue;
      const title = plain(page.title).replace(/^File:\s*/i, "");
      const source = plain(sourceRaw).slice(0, 240) || creator;
      const description = plain(meta.ImageDescription?.value);
      const labels = new Set(tokens(title + " " + description));
      const hits = core.filter(word => labels.has(word));
      if (!hits.length || (!labels.has(core[0]) && hits.length < Math.min(2, core.length))) continue;
      if (/watermark|stock photo|shutterstock|getty images|portrait of/i.test(title + " " + description + " " + source)) continue;
      const diagramBonus = /diagram|schematic|pathway|illustration/i.test(title) ? 2 : 0;
      const score = diagramBonus + hits.length + core.filter(word => tokens(title).includes(word)).length * 2;
      candidates.push({ score, image: {
        url: info.thumburl, pageUrl: info.descriptionurl, title, source, creator, license,
        licenseUrl: /^https:\/\//i.test(meta.LicenseUrl?.value ?? "") ? meta.LicenseUrl!.value! : "https://commons.wikimedia.org/wiki/Commons:Licensing",
        keyword: query,
      } });
    }
    const ranked = [...new Map(candidates.sort((a,b) => b.score - a.score).map(c => [c.image.url, c.image])).values()].slice(0, limit + 3);
    const verified = await Promise.all(ranked.map(async image => {
      const response = await fetch(image.url, { method: "HEAD", redirect: "error", signal: AbortSignal.timeout(3000) }).catch(() => null);
      return response?.ok && response.headers.get("content-type")?.startsWith("image/") ? image : null;
    }));
    return verified.filter((image): image is TrustedImage => image !== null).slice(0, limit);
}
