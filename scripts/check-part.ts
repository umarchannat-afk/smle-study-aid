/* Validate ONE content file against its partial schema.
   npx tsx scripts/check-part.ts <lecture-id> <study-pages|study-core|activities|flashcards|questions> */
import fs from "node:fs";
import path from "node:path";
import { ActivitiesContent, FlashcardsContent, QuestionsContent, StudyContent, ACTIVITY_TYPES } from "../src/lib/schema/lecture";
const [id, part] = process.argv.slice(2);
const file = path.join(__dirname, "..", "content", "lectures", id, `${part}.json`);
const data = JSON.parse(fs.readFileSync(file, "utf8"));
const schemas: Record<string, any> = {
  "study-pages": StudyContent.pick({ pages: true, concepts: true, interlinks: true }),
  "study-core": StudyContent.omit({ pages: true, concepts: true, interlinks: true }),
  activities: ActivitiesContent, flashcards: FlashcardsContent, questions: QuestionsContent,
};
const r = schemas[part].safeParse(data);
if (!r.success) { console.log("✗ SCHEMA ERRORS:"); r.error.issues.slice(0, 25).forEach((i: any) => console.log("  ", i.path.join("."), "—", i.message)); process.exit(1); }
console.log(`✓ ${part} valid`);
if (part === "activities") { const t = new Set(data.activities.map((a: any) => a.type)); const miss = ACTIVITY_TYPES.filter((x) => !t.has(x)); console.log(miss.length ? `✗ missing types: ${miss}` : "✓ all 25 types"); if (miss.length) process.exit(1); }
if (part === "questions") { const d=[0,0,0,0]; data.mcqs.forEach((q:any)=>d[q.answer]++); console.log("answer distribution A/B/C/D", d.join("/")); }
