/**
 * Static JSON for the public /demo page, written once at build time (`output: "export"`).
 * Reads the pre-generated lecture in content/lectures and the source-text extraction, and adds the
 * coverage table, keyword audit and validation report so the Coverage tab shows real numbers.
 * No database, no AI call, nothing that a visitor can change.
 */
import fs from "node:fs";
import path from "node:path";
import { Activity, ClinicalMCQ, Extraction, Flashcard, LectureMeta, MCQ, StudyContent } from "@/lib/schema/lecture";
import { coverage } from "@/lib/content/coverage";
import { keywordAudit, validateLecture } from "@/lib/content/validate";
import { DEMO_LECTURE_ID } from "@/app/demo/demo-lecture";

export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() {
  return [{ file: "lecture.json" }, { file: "practice.json" }];
}

const root = path.join(process.cwd(), "content");
const read = (...p: string[]) => JSON.parse(fs.readFileSync(path.join(root, ...p), "utf8")) as unknown;

function load() {
  const dir = ["lectures", DEMO_LECTURE_ID];
  const raw = {
    meta: read(...dir, "meta.json"),
    studyPages: read(...dir, "study-pages.json"),
    studyCore: read(...dir, "study-core.json"),
    activities: read(...dir, "activities.json"),
    flashcards: read(...dir, "flashcards.json"),
    questions: read(...dir, "questions.json"),
    extraction: read("extracted", `${DEMO_LECTURE_ID}.json`),
  };
  const report = validateLecture(raw, { requirePremium: true });
  // the demo only ships content that passes every check
  if (!report.complete) throw new Error(`Demo lecture ${DEMO_LECTURE_ID} failed validation: ${report.checks.filter((c) => !c.ok).map((c) => c.label).join("; ")}`);
  const meta = LectureMeta.parse(raw.meta);
  const study = StudyContent.parse({ ...(raw.studyPages as object), ...(raw.studyCore as object) });
  const activities = Activity.array().parse((raw.activities as { activities: unknown }).activities);
  const flashcards = Flashcard.array().parse((raw.flashcards as { flashcards: unknown }).flashcards);
  const q = raw.questions as { mcqs: unknown; clinical: unknown };
  const questions = { mcqs: MCQ.array().parse(q.mcqs), clinical: ClinicalMCQ.array().parse(q.clinical) };
  const ex = Extraction.parse(raw.extraction);
  const a = keywordAudit(ex, study.keywords.map((k) => [k.term, k.answer, k.definition, k.sentence].join(" ")));
  return {
    lecture: {
      meta: { ...meta, public: true },
      study,
      activities,
      pageText: ex.pages.map((p) => ({ n: p.n, text: p.text, needsReview: p.needsReview })),
      coverage: coverage(study, activities, flashcards, questions, ex, meta.pageCount),
      audit: { total: a.total, matched: a.matched, rows: a.rows.map((r) => ({ ...r, kinds: [...r.kinds] })) },
      report,
    },
    practice: { flashcards, ...questions },
  };
}

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const data = load();
  const body = file === "practice.json" ? data.practice : data.lecture;
  return new Response(JSON.stringify(body), { headers: { "content-type": "application/json; charset=utf-8" } });
}
