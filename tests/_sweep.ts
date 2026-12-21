/** Sweep every point of every lecture through the real image pipeline, with a disk cache for Commons. */
import { findTrustedMedicalImages } from "../src/lib/media/trusted-image";
import { imageTopic } from "../src/lib/media/image-topic";
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync, readFileSync as rf } from "node:fs";

const CACHE_DIR = "/tmp/commons-cache";
if (!existsSync(CACHE_DIR)) mkdirSync(CACHE_DIR, { recursive: true });
const cacheKey = (url: string) => CACHE_DIR + "/" + encodeURIComponent(url).replace(/%/g, "_") + ".json";
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input?.url ?? String(input);
  if (url.includes("commons.wikimedia.org")) {
    const key = cacheKey(url);
    if (existsSync(key)) return new Response(rf(key, "utf8"), { status: 200, headers: { "content-type": "application/json" } });
    const res = await realFetch(input, init);
    if (res.ok) { try { writeFileSync(key, await res.clone().text()); } catch { /* ignore */ } }
    return res;
  }
  return realFetch(input, init);
}) as typeof fetch;

const dir = "content/lectures";
async function main() {
  for (const d of readdirSync(dir)) {
    if (d.startsWith(".")) continue;
    const data = JSON.parse(readFileSync(`${dir}/${d}/study-pages.json`, "utf8"));
    for (const p of data.pages) {
      for (const s of p.sentences) {
        const terms = (p.terms ?? []).map((t: any) => t.term ?? t);
        const topic = imageTopic(s.source, terms, p.title);
        let n = 0; let titles: string[] = []; let err = "";
        try {
          const imgs = await findTrustedMedicalImages(s.source, [topic, ...terms].slice(0, 8), 8, p.title);
          n = imgs.length; titles = imgs.map((i) => i.title.slice(0, 45));
        } catch (e) { err = String(e).slice(0, 60); }
        console.log(JSON.stringify({ l: d, p: p.n, t: p.title, topic, n, titles, err, src: s.source.slice(0, 60) }));
      }
    }
  }
}
void main();
