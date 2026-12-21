import fs from "node:fs";
import path from "node:path";
import { imageSearchPlan } from "../src/lib/media/image-topic";
import { findTrustedMedicalImages } from "../src/lib/media/trusted-image";

type Any = Record<string, any>;
const dirs: string[] = [];
const roots = process.argv.slice(2);
for (const base of ["content/lectures", ".data/user-lectures"]) {
  if (!fs.existsSync(base)) continue;
  for (const d of fs.readdirSync(base)) {
    const p = path.join(base, d);
    if (!fs.statSync(p).isDirectory()) continue;
    if (base === ".data/user-lectures") {
      for (const owner of fs.readdirSync(p)) {
        const op = path.join(p, owner);
        if (!fs.statSync(op).isDirectory()) continue;
        for (const lec of fs.readdirSync(op)) {
          const lp = path.join(op, lec);
          if (fs.statSync(lp).isDirectory() && fs.existsSync(path.join(lp, "study-pages.json"))) dirs.push(lp);
        }
      }
    } else if (fs.existsSync(path.join(p, "study-pages.json"))) dirs.push(p);
  }
}
const targets = roots.length ? dirs.filter((d) => roots.some((r) => d.includes(r))) : dirs;
async function main() {
  let total = 0, empty = 0;
  const empties: string[] = [];
  for (const dir of targets) {
    const pages = JSON.parse(fs.readFileSync(path.join(dir, "study-pages.json"), "utf8")) as Any;
    const meta = fs.existsSync(path.join(dir, "meta.json")) ? JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8")) as Any : {};
    const lectureTitle = meta.title ?? path.basename(dir);
    const list: Any[] = pages.pages ?? pages;
    for (const p of list) {
      const sentences: Any[] = p.sentences ?? [];
      const terms: string[] = (p.terms ?? []).map((t: Any) => t.text ?? t.term ?? String(t));
      for (const s of sentences) {
        total++;
        const siblings = sentences.filter((x) => x.id !== s.id).map((x) => x.source);
        const ctx = p.title + " " + lectureTitle;
        const plan = imageSearchPlan(s.source, terms, ctx, s.why ?? "", siblings);
        const imgs = await findTrustedMedicalImages(s.source, terms, 8, s.why ?? "", ctx, siblings).catch(() => [] as any[]);
        if (!imgs.length) {
          empty++;
          empties.push(`${path.basename(dir)} | p${p.n} ${p.title} | "${s.source.slice(0, 60)}" | topic="${plan.display}" concepts=${plan.concepts.map((c) => c.phrase).join("/")}`);
          console.log("EMPTY", empties[empties.length - 1]);
        }
      }
    }
  }
  console.log(`\n== total ${total} empty ${empty} (${((empty / total) * 100).toFixed(1)}%) ==`);
  fs.writeFileSync("/tmp/sweep_v2_new.jsonl", empties.join("\n"));
}
void main();
