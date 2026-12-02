/* CLI: npx tsx scripts/validate-content.ts [lecture-id ...]  (no args = all lectures) */
import fs from "node:fs";
import path from "node:path";
import { validateLecture } from "../src/lib/content/validate";

const root = path.join(__dirname, "..", "content");
const lecDir = path.join(root, "lectures");
const ids = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const all = fs.existsSync(lecDir) ? fs.readdirSync(lecDir).filter((d) => !d.startsWith(".") && fs.statSync(path.join(lecDir, d)).isDirectory()) : [];
const targets = ids.length ? ids : all;

const read = (p: string) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : undefined);
let failed = 0;
for (const id of targets) {
  const d = path.join(lecDir, id);
  let parts;
  try {
    parts = {
      meta: read(path.join(d, "meta.json")),
      studyPages: read(path.join(d, "study-pages.json")),
      studyCore: read(path.join(d, "study-core.json")),
      activities: read(path.join(d, "activities.json")),
      flashcards: read(path.join(d, "flashcards.json")),
      questions: read(path.join(d, "questions.json")),
      extraction: read(path.join(root, "extracted", `${id}.json`)),
    };
  } catch (e) {
    console.log(`✗ ${id}: JSON parse error — ${(e as Error).message}`);
    failed++;
    continue;
  }
  const r = validateLecture(parts);
  console.log(`\n${r.complete ? "✓ COMPLETE" : "✗ INCOMPLETE"}  ${id}`);
  for (const c of r.checks) console.log(`  ${c.ok ? "✓" : "✗"} ${c.label}${c.detail ? `  — ${c.detail}` : ""}`);
  for (const w of r.warnings) console.log(`  ⚠ ${w}`);
  if (!r.complete) failed++;
}
if (!targets.length) console.log("No lectures found in content/lectures");
process.exit(failed ? 1 : 0);
