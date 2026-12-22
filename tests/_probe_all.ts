import { findTrustedMedicalImages } from "../src/lib/media/trusted-image";
import { imageTopic } from "../src/lib/media/image-topic";
import { readFileSync, readdirSync } from "node:fs";
const dir = "content/lectures";
async function main() {
  const out: any[] = [];
  for (const d of readdirSync(dir)) {
    if (d.startsWith(".")) continue;
    const data = JSON.parse(readFileSync(`${dir}/${d}/study-pages.json`, "utf8"));
    for (const p of data.pages) {
      for (const s of p.sentences) {
        const terms = (p.terms ?? []).map((t: any) => t.term ?? t);
        const topic = imageTopic(s.source, terms, p.title);
        let n = 0; let titles: string[] = [];
        try {
          const imgs = await findTrustedMedicalImages(s.source, [topic, ...terms].slice(0, 8), 8, p.title);
          n = imgs.length; titles = imgs.map((i) => i.title.slice(0, 50));
        } catch (e) { titles = ["ERR " + String(e).slice(0, 60)]; }
        out.push({ l: d, p: p.n, t: p.title, topic, n, titles, src: s.source.slice(0, 55) });
        console.log(JSON.stringify(out[out.length - 1]));
      }
    }
  }
}
void main();
