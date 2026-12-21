import { findTrustedMedicalImages } from "../src/lib/media/trusted-image";
import { readFileSync, readdirSync } from "node:fs";
const dir = "content/lectures";
async function main() {
  const seen = new Map<string, string>();
  for (const d of readdirSync(dir)) {
    if (d.startsWith(".")) continue;
    const data = JSON.parse(readFileSync(`${dir}/${d}/study-pages.json`, "utf8"));
    for (const p of data.pages) {
      for (const s of p.sentences) {
        const terms = (p.terms ?? []).map((t: any) => t.term ?? t);
        const key = p.title;
        if (seen.has(key)) continue;
        seen.set(key, s.source);
      }
    }
  }
  const entries = [...seen.entries()];
  for (const [title, source] of entries) {
    let n = 0; let titles: string[] = [];
    try {
      const imgs = await findTrustedMedicalImages(source, [], 8, "", title);
      n = imgs.length; titles = imgs.slice(0,3).map((i) => i.title.slice(0, 45));
    } catch (e) { titles = ["ERR " + String(e).slice(0, 50)]; }
    console.log(JSON.stringify({ title: title.slice(0, 50), n, titles, src: source.slice(0, 50) }));
  }
}
void main();
