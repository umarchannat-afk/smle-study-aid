import { imageTopic } from "../src/lib/media/image-topic";
import { readFileSync, readdirSync } from "node:fs";
const dir = "content/lectures";
const seen = new Set<string>();
for (const d of readdirSync(dir)) {
  if (d.startsWith(".")) continue;
  const data = JSON.parse(readFileSync(`${dir}/${d}/study-pages.json`, "utf8"));
  for (const p of data.pages) {
    for (const s of p.sentences) {
      const terms = (p.terms ?? []).map((t: any) => t.term ?? t);
      seen.add(imageTopic(s.source, terms, p.title + " " + ""));
    }
  }
}
console.log([...seen].join("\n"));
