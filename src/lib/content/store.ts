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
import { ensureDecisionTree, validateLecture, type ValidationReport } from "./validate";
import { isStudySlide, stripExcludedStudyMaterial } from "./slide-filter";
import { flashcardHints } from "./flashcard-hints";
import { withPoints, type MorePoints } from "./more-points";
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

function dirSize(p: string): number {
  if (!fs.existsSync(p)) return 0;
  const st = fs.statSync(p);
  if (st.isFile()) return st.size;
  return fs.readdirSync(p).reduce((a, f) => a + dirSize(path.join(p, f)), 0);
}
/** Space used by one account's lectures, in MB. */
export const storedMb = (uid: string) => dirSize(userDir(uid)) / 1e6;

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
  return r.success ? addedPoints(id, v, r.data) : null;
}

export function getActivities(id: string, v: Viewer | null): Activity[] {
  const d = lectureDir(id, v);
  if (!d) return [];
  const raw = readJson(path.join(d, "activities.json")) as { activities?: unknown[] } | undefined;
  const r = ActivitiesContent.safeParse(raw);
  const activities = r.success ? r.data.activities : (raw?.activities ?? []).flatMap((a) => { const x = ActivityItem.safeParse(a); return x.success ? [x.data] : []; });
  // partially generated lecture: keep every individually valid activity
  const study = activities.length ? getStudy(id, v) : null;
  return hideNonStudySlides(id, v, activities.length ? ensureDecisionTree(activities, study, getMeta(id, v)?.title ?? "this lecture") : activities);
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
  return hideNonStudySlides(id, v, addedPoints(id, v, merged as unknown as Study));
}
/** Slide points explained later (kept in the "more" file) join their slide. */
function addedPoints(id: string, v: Viewer | null, study: Study): Study {
  const { points } = getMore(id, v);
  if (!Object.keys(points).length) return study;
  const text = new Map(getExtraction(id, v)?.pages.map((p) => [p.n, p.text]));
  return { ...study, pages: withPoints(study.pages, points, (n) => text.get(n) ?? "") };
}
export function getProgress(id: string, v: Viewer | null) {
  const d = lectureDir(id, v);
  return d ? ((readJson(path.join(d, "progress.json")) as { mode: string; sections: Record<string, string>; failures: string[]; targets?: Record<string, number> } | undefined) ?? null) : null;
}

/** Flashcards, clinical cases and slide points added later. Kept apart, so making a section again never loses them. */
export type More = { flashcards: Flashcard[]; clinical: ClinicalMCQ[]; points: MorePoints };
const moreFile = (id: string, v: Viewer) => path.join(userDir(v.user.id), "more", `${id.replace(/[^a-z0-9-]/gi, "")}.json`);
export function getMore(id: string, v: Viewer | null): More {
  const raw = v ? (readJson(moreFile(id, v)) as { flashcards?: unknown[]; clinical?: unknown[]; points?: MorePoints } | undefined) : undefined;
  return {
    points: raw?.points ?? {},
    flashcards: (raw?.flashcards ?? []).flatMap((c) => { const x = FlashcardItem.safeParse(c); return x.success ? [x.data] : []; }),
    clinical: (raw?.clinical ?? []).flatMap((q) => { const x = ClinicalItem.safeParse(q); return x.success ? [x.data] : []; }),
  };
}
export const saveMore = (id: string, v: Viewer, more: More) => writeJson(moreFile(id, v), more);

/** PREMIUM — callers must check can(v,'flashcards.review') first. */
export function getFlashcards(id: string, v: Viewer | null): Flashcard[] {
  const d = lectureDir(id, v);
  if (!d) return [];
  const raw = readJson(path.join(d, "flashcards.json")) as { flashcards?: unknown[] } | undefined;
  const r = FlashcardsContent.safeParse(raw);
  const first = r.success ? r.data.flashcards : (raw?.flashcards ?? []).flatMap((c) => { const x = FlashcardItem.safeParse(c); return x.success ? [x.data] : []; });
  const cards = [...first, ...getMore(id, v).flashcards];
  // Older saved cards have one `hint`; every API response now carries exactly two, using safe
  // indirect fallbacks only when the stored pair is missing or reveals the answer.
  return hideNonStudySlides(id, v, cards.map((c) => ({ ...c, hints: flashcardHints(c) })));
}

/** PREMIUM — callers must check can(v,'qbank.access') first. */
export function getQuestions(id: string, v: Viewer | null): { mcqs: MCQ[]; clinical: ClinicalMCQ[] } {
  const d = lectureDir(id, v);
  if (!d) return { mcqs: [], clinical: [] };
  const raw = readJson(path.join(d, "questions.json")) as { mcqs?: unknown[]; clinical?: unknown[] } | undefined;
  const r = QuestionsContent.safeParse(raw);
  const more = getMore(id, v).clinical;
  if (r.success) return hideNonStudySlides(id, v, { ...r.data, clinical: [...r.data.clinical, ...more] });
  // partially generated: keep each individually valid question
  return hideNonStudySlides(id, v, {
    mcqs: (raw?.mcqs ?? []).flatMap((q) => { const x = MCQItem.safeParse(q); return x.success ? [x.data] : []; }),
    clinical: [...(raw?.clinical ?? []).flatMap((q) => { const x = ClinicalItem.safeParse(q); return x.success ? [x.data] : []; }), ...more],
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
