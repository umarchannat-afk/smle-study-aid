import fs from "node:fs";
import { findTrustedMedicalImages } from "../src/lib/media/trusted-image";
type Any = Record<string, any>;
async function main() {
  const dir = process.argv[2];
  const pages = JSON.parse(fs.readFileSync(dir + "/study-pages.json", "utf8")) as Any;
  const meta = JSON.parse(fs.readFileSync(dir + "/meta.json", "utf8")) as Any;
  const list: Any[] = pages.pages ?? pages;
  for (const p of list) {
    const sentences: Any[] = p.sentences ?? [];
    const terms: string[] = (p.terms ?? []).map((t: Any) => t.term ?? t);
    for (const s of sentences) {
      const siblings = sentences.filter((x) => x.id !== s.id).map((x) => x.source);
      const ctx = p.title + " " + (meta.title ?? "");
      const imgs = await findTrustedMedicalImages(s.source, terms, 8, s.why ?? "", ctx, siblings).catch(() => [] as any[]);
      console.log(`p${p.n} "${s.source.slice(0, 52)}" -> ${imgs.length}`);
      for (const i of imgs.slice(0, 3)) console.log(`     ${i.related ? "[rel " + i.related + "] " : ""}${i.title.slice(0, 62)}`);
    }
  }
}
void main();
