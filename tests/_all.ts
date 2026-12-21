import { imageTopic, imageQueries } from "../src/lib/media/image-topic";
import { readFileSync, readdirSync } from "node:fs";
const dir = "content/lectures";
for (const d of readdirSync(dir)) {
  if (d.startsWith(".")) continue;
  const data = JSON.parse(readFileSync(`${dir}/${d}/study-pages.json`, "utf8"));
  for (const p of data.pages) {
    for (const s of p.sentences) {
      const terms = (p.terms ?? []).map((t:any) => t.term ?? t);
      const t = imageTopic(s.source, terms, p.title);
      console.log(JSON.stringify({ l: d.slice(0,6), p: p.n, disp: t, q: imageQueries(s.source, terms, "", p.title).slice(0,3), src: s.source.slice(0,60) }));
    }
  }
}
