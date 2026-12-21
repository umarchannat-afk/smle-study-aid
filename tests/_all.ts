import { imageTopic, imageSearchPlan } from "../src/lib/media/image-topic";
import { readFileSync, readdirSync } from "node:fs";
const dir = "content/lectures";
for (const d of readdirSync(dir)) {
  const data = JSON.parse(readFileSync(`${dir}/${d}/study-pages.json`, "utf8"));
  for (const p of data.pages) {
    for (const s of p.sentences) {
      const plan = imageSearchPlan(s.source, (p.terms ?? []).map((t:any) => t.term ?? t), p.title);
      console.log(JSON.stringify({ l: d.slice(0,6), p: p.n, t: p.title, disp: plan.display, q: plan.queries.slice(0,2), req: plan.required, src: s.source.slice(0,60) }));
    }
  }
}
