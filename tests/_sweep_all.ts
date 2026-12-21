import { readFileSync, readdirSync, existsSync } from "node:fs";
import { findTrustedMedicalImages } from "../src/lib/media/trusted-image";
import { imageSearchPlan } from "../src/lib/media/image-topic";

type Sentence = { source: string; paraphrases?: string[]; why?: string };
type Page = { n: number; title: string; sentences: Sentence[]; terms?: { term: string }[] };
type Lecture = { pages: Page[] };

const roots = ["content/lectures", ".data/user-lectures"];
const lectures: { id: string; title: string; pages: Page[] }[] = [];

for (const root of roots) {
  if (!existsSync(root)) continue;
  for (const owner of readdirSync(root)) {
    const ownerDir = `${root}/${owner}`;
    if (!existsSync(ownerDir) || !ownerDir.includes("user-lectures")) {
      // content/lectures/<id>/study-pages.json
      const file = `${ownerDir}/study-pages.json`;
      if (!existsSync(file)) continue;
      const data = JSON.parse(readFileSync(file, "utf8")) as Lecture;
      lectures.push({ id: owner, title: owner, pages: data.pages });
      continue;
    }
    for (const id of readdirSync(ownerDir)) {
      const file = `${ownerDir}/${id}/study-pages.json`;
      if (!existsSync(file)) continue;
      const data = JSON.parse(readFileSync(file, "utf8")) as Lecture;
      const metaFile = `${ownerDir}/${id}/meta.json`;
      const title = existsSync(metaFile) ? (JSON.parse(readFileSync(metaFile, "utf8")).title ?? id) : id;
      lectures.push({ id: `${owner}/${id}`, title, pages: data.pages });
    }
  }
}

async function main() {
const only = process.argv[2];
const selected = only ? lectures.filter((l) => l.id.includes(only) || l.title.includes(only)) : lectures;
let total = 0;
let empty = 0;
let low = 0;
const empties: string[] = [];

for (const lecture of selected) {
  for (const page of lecture.pages) {
    for (const sentence of page.sentences) {
      total++;
      const terms = (page.terms ?? []).map((t) => t.term);
      const plan = imageSearchPlan(sentence.source, terms, page.title);
      const images = await findTrustedMedicalImages(sentence.source, terms, 8, sentence.why ?? "", page.title);
      if (!images.length) {
        empty++;
        empties.push(`${lecture.title} | p${page.n} | ${page.title} | topic="${plan.display}" | ${sentence.source.slice(0, 80)}`);
      } else if (images.length < 5) low++;
      process.stdout.write(".");
    }
  }
}

console.log(`\nchecked ${total} points across ${selected.length} lectures: empty=${empty} under5=${low}`);
for (const line of empties) console.log("  EMPTY", line);
}
void main();
