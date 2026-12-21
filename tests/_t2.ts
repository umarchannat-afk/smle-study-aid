import fs from "node:fs";
import { findTrustedMedicalImages } from "../src/lib/media/trusted-image";
import { imageSearchPlan } from "../src/lib/media/image-topic";
type Any = Record<string, any>;
async function main() {
  const dir = process.argv[2];
  const pages = JSON.parse(fs.readFileSync(dir + "/study-pages.json", "utf8")) as Any;
  const meta = JSON.parse(fs.readFileSync(dir + "/meta.json", "utf8")) as Any;
  const list: Any[] = pages.pages ?? pages;
  let total = 0, empty = 0;
  const t0 = Date.now();
  for (const p of list) {
    const sentences: Any[] = p.sentences ?? [];
    const terms: string[] = (p.terms ?? []).map((t: Any) => t.term ?? t);
    for (const s of sentences) {
      total++;
      const siblings = sentences.filter((x) => x.id !== s.id).map((x) => x.source);
      const ctx = p.title + " " + (meta.title ?? "");
      const plan = imageSearchPlan(s.source, terms, ctx, s.why ?? "", siblings);
      const imgs = await findTrustedMedicalImages(s.source, terms, 8, s.why ?? "", ctx, siblings).catch(() => [] as any[]);
      if (!imgs.length) { empty++; console.log("EMPTY p" + p.n, "|", s.source.slice(0, 60), "| topic:", plan.display, "|", plan.concepts.map(c=>c.phrase).join("/")); }
    }
  }
  console.log(`${dir}: total ${total} empty ${empty} in ${((Date.now()-t0)/1000).toFixed(0)}s`);
}
void main();
