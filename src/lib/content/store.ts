/**
 * Server-side lecture content access.
 * - Demo lectures: /content/lectures/<id> (pre-generated; private ones need sign-in, synthetic ones are public)
 * - Uploaded lectures: .data/user-lectures/<ownerId>/<id> (owner-only; never cross-user)
 * Premium parts (flashcards/questions) are only returned to callers that already checked entitlements.
 */
import "server-only";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../paths";
import {
  ActivitiesContent, Activity as ActivityItem, Flashcard as FlashcardItem, MCQ as MCQItem, ClinicalMCQ as ClinicalItem, Extraction, FlashcardsContent, LectureMeta, QuestionsContent, StudyContent,
  type Activity, type ClinicalMCQ, type Flashcard, type MCQ, type StudyContent as Study, type Extraction as Ex,
} from "../schema/lecture";
import { validateLecture, type ValidationReport } from "./validate";
import { isStudySlide, stripExcludedStudyMaterial } from "./slide-filter";
import type { Viewer } from "../auth/session";

const ROOT = path.join(process.cwd(), "content");
const DEMO = path.join(ROOT, "lectures");
const USER = path.join(DATA_DIR, "user-lectures");
const ID = /^[a-z0-9-]{3,80}$/;

function hideNonStudySlides<T>(id: string, viewer: Viewer | null, value: T): T {
  const source = getExtraction(id, viewer);
  if (!source) return value;
  const included = new Set(source.pages.filter((page) => isStudySlide(page, source.pageCount)).map((page) => page.n));
  return stripExcludedStudyMaterial(value, included);
}

const memo = new Map<string, { mtime: number; value: unknown }>();
export function readJson(file: string): unknown | undefined {
  if (!fs.existsSync(file)) return undefined;
  const mtime = fs.statSync(file).mtimeMs;
  const hit = memo.get(file);
  if (hit && hit.mtime === mtime) return hit.value;
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  memo.set(file, { mtime, value });
  return value;
}
export function writeJson(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
}

export const userDir = (uid: string) => path.join(USER, uid.replace(/[^a-z0-9-]/gi, ""));

/** Resolve a lecture folder the viewer is allowed to read, or null. */
export function lectureDir(id: string, v: Viewer | null): string | null {
  if (!ID.test(id)) return null;
  const demo = path.join(DEMO, id);
  if (fs.existsSync(path.join(demo, "meta.json"))) {
    const m = LectureMeta.safeParse(readJson(path.join(demo, "meta.json")));
    if (!m.success) return null;
    return m.data.public || v ? demo : null;
  }
  if (!v) return null;
  const own = path.join(userDir(v.user.id), id);
  return fs.existsSync(path.join(own, "meta.json")) ? own : null;
}

export function isUserLecture(id: string) {
  return !fs.existsSync(path.join(DEMO, id, "meta.json"));
}

export function getMeta(id: string, v: Viewer | null): LectureMeta | null {
  const d = lectureDir(id, v);
  if (!d) return null;
  const r = LectureMeta.safeParse(readJson(path.join(d, "meta.json")));
  return r.success ? hideNonStudySlides(id, v, r.data) : null;
}

export function listLectures(v: Viewer | null): LectureMeta[] {
  const out: LectureMeta[] = [];
  if (fs.existsSync(DEMO)) for (const id of fs.readdirSync(DEMO)) {
    const m = getMeta(id, v);
    if (m) out.push(m);
  }
  if (v && fs.existsSync(userDir(v.user.id))) for (const id of fs.readdirSync(userDir(v.user.id))) {
    const m = getMeta(id, v);
    if (m) out.push(m);
  }
  return out;
}

export function getStudy(id: string, v: Viewer | null): Study | null {
  const d = lectureDir(id, v);
  if (!d) return null;
  const pages = readJson(path.join(d, "study-pages.json"));
  const core = readJson(path.join(d, "study-core.json"));
  if (!pages || !core) return null;
  const r = StudyContent.safeParse({ ...(pages as object), ...(core as object) });
  return r.success ? r.data : null;
}

export function getActivities(id: string, v: Viewer | null): Activity[] {
  const d = lectureDir(id, v);
  if (!d) return [];
  const raw = readJson(path.join(d, "activities.json")) as { activities?: unknown[] } | undefined;
  const r = ActivitiesContent.safeParse(raw);
  if (r.success) return hideNonStudySlides(id, v, r.data.activities);
  // partially generated lecture: keep every individually valid activity
  return hideNonStudySlides(id, v, (raw?.activities ?? []).flatMap((a) => { const x = ActivityItem.safeParse(a); return x.success ? [x.data] : []; }));
}

const EMPTY_STUDY = {
  overview: { summary: "", objectives: [], topics: [] }, pages: [], concepts: [], interlinks: [],
  summaries: { master: [], fiveMinute: [], sixtySecond: [], slideKeywords: [], comparisonTables: [], flowcharts: [], mindMap: { center: "", branches: [] }, mnemonics: [], traps: [], triggers: [] },
  diagrams: [], loops: [], keywords: [], finalRevision: { mustKnow: [], lastMinute: [] },
};
/** Study content while generation is still running: validated sections plus empty placeholders. */
export function getStudyPartial(id: string, v: Viewer | null): Study | null {
  const d = lectureDir(id, v);
  if (!d) return null;
  const pages = (readJson(path.join(d, "study-pages.json")) ?? {}) as Record<string, unknown>;
  const core = (readJson(path.join(d, "study-core.json")) ?? {}) as Record<string, unknown>;
  if (!Object.keys(pages).length && !Object.keys(core).length) return null;
  const merged = { ...EMPTY_STUDY, ...pages, ...core, summaries: { ...EMPTY_STUDY.summaries, ...((core.summaries as object) ?? {}) } };
  return hideNonStudySlides(id, v, merged as unknown as Study);
}
export function getProgress(id: string, v: Viewer | null) {
  const d = lectureDir(id, v);
  return d ? ((readJson(path.join(d, "progress.json")) as { mode: string; sections: Record<string, string>; failures: string[]; targets?: Record<string, number> } | undefined) ?? null) : null;
}

/** PREMIUM — callers must check can(v,'flashcards.review') first. */
export function getFlashcards(id: string, v: Viewer | null): Flashcard[] {
  const d = lectureDir(id, v);
  if (!d) return [];
  const raw = readJson(path.join(d, "flashcards.json")) as { flashcards?: unknown[] } | undefined;
  const r = FlashcardsContent.safeParse(raw);
  if (r.success) return hideNonStudySlides(id, v, r.data.flashcards);
  return hideNonStudySlides(id, v, (raw?.flashcards ?? []).flatMap((c) => { const x = FlashcardItem.safeParse(c); return x.success ? [x.data] : []; }));
}

/** PREMIUM — callers must check can(v,'qbank.access') first. */
export function getQuestions(id: string, v: Viewer | null): { mcqs: MCQ[]; clinical: ClinicalMCQ[] } {
  const d = lectureDir(id, v);
  if (!d) return { mcqs: [], clinical: [] };
  const raw = readJson(path.join(d, "questions.json")) as { mcqs?: unknown[]; clinical?: unknown[] } | undefined;
  const r = QuestionsContent.safeParse(raw);
  if (r.success) return hideNonStudySlides(id, v, r.data);
  // partially generated: keep each individually valid question
  return hideNonStudySlides(id, v, {
    mcqs: (raw?.mcqs ?? []).flatMap((q) => { const x = MCQItem.safeParse(q); return x.success ? [x.data] : []; }),
    clinical: (raw?.clinical ?? []).flatMap((q) => { const x = ClinicalItem.safeParse(q); return x.success ? [x.data] : []; }),
  });
}

export function getExtraction(id: string, v: Viewer | null): Ex | null {
  const d = lectureDir(id, v);
  if (!d) return null;
  const file = isUserLecture(id) ? path.join(d, "extraction.json") : path.join(ROOT, "extracted", `${id}.json`);
  const r = Extraction.safeParse(readJson(file));
  return r.success ? r.data : null;
}

export function getReport(id: string, v: Viewer | null, opts: { requirePremium?: boolean } = {}): ValidationReport | null {
  const d = lectureDir(id, v);
  if (!d) return null;
  return validateLecture(
    {
      meta: readJson(path.join(d, "meta.json")),
      studyPages: readJson(path.join(d, "study-pages.json")),
      studyCore: readJson(path.join(d, "study-core.json")),
      activities: readJson(path.join(d, "activities.json")),
      flashcards: readJson(path.join(d, "flashcards.json")),
      questions: readJson(path.join(d, "questions.json")),
      extraction: isUserLecture(id) ? readJson(path.join(d, "extraction.json")) : readJson(path.join(ROOT, "extracted", `${id}.json`)),
    },
    opts,
  );
}

export function slideImage(id: string, n: number) {
  const rel = `/lecture-assets/${id}/p-${String(n).padStart(2, "0")}.jpg`;
  return fs.existsSync(path.join(process.cwd(), "public", rel)) ? rel : null;
}

const SOURCE_FORMATS = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;

/** Resolve only fixed source filenames in the signed-in owner's lecture directory. */
export function getLectureSource(id: string, viewer: Viewer | null) {
  if (!viewer || !ID.test(id) || !isUserLecture(id)) return null;
  const dir = lectureDir(id, viewer);
  if (!dir) return null;
  for (const [ext, mime] of Object.entries(SOURCE_FORMATS)) {
    const file = path.join(dir, `source.${ext}`);
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile() || !stat.size) continue;
    const kind = ext === "pdf" ? "pdf" as const : mime.startsWith("image/") ? "image" as const : "document" as const;
    return { file, size: stat.size, ext, mime, kind };
  }
  return null;
}
