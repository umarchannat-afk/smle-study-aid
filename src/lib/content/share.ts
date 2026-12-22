import "server-only";
/**
 * A finished study guide as one small file, so that one student makes it and the whole class studies it without
 * any AI. The file holds the guide and the lecture's text. It never holds the original slides, the account, study
 * progress or an AI key. A file from someone else is untrusted: every part is checked against the same schemas as
 * AI output, unknown fields are dropped, and it is saved as a new private lecture.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { DATA_DIR } from "../paths";
import type { Viewer } from "../auth/session";
import { effectivePlans } from "../db/store";
import { ActivitiesContent, Activity, ClinicalMCQ, Extraction, Flashcard, FlashcardsContent, LectureMeta, MCQ, QuestionsContent, StudyContent } from "../schema/lecture";
import { OsceStation } from "../schema/osce";
import { SaudiLens } from "../schema/saudi";
import { PatientSim } from "../schema/sim";
import { getActivities, getExtraction, getFlashcards, getMeta, getQuestions, getStudy, isUserLecture, listLectures, readJson, storedMb, userDir, writeJson } from "./store";

const FORMAT = "med-nexus-guide";
const VERSION = 1;
export const GUIDE_EXT = "mednexus";
/** Largest file taken, packed and unpacked (a 280-slide guide is well under 2 MB packed). */
export const MAX_PACKED = 12_000_000;
const MAX_TEXT = 40_000_000;
export class ShareError extends Error {
  constructor(message: string, public status = 400, public lectureId?: string) { super(message); }
}

const safe = (s: string) => s.replace(/[^a-z0-9-]/gi, "");
const extraFile = (uid: string, kind: "osce" | "saudi" | "sims", id: string) => path.join(userDir(uid), kind, `${safe(id)}.json`);
const arabicFile = (uid: string, id: string) => path.join(DATA_DIR, "translations", safe(uid), safe(id), "ar", "tm.json");

async function through(data: Uint8Array, stream: CompressionStream | DecompressionStream, max: number): Promise<Uint8Array> {
  const reader = new Blob([data as BlobPart]).stream().pipeThrough(stream as unknown as TransformStream<Uint8Array, Uint8Array>).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      throw new ShareError("This guide file is too large.", 413);
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.byteLength; }
  return out;
}

/** The guide file of one lecture. Only a guide that can be opened on its own is shared. */
export async function packGuide(id: string, v: Viewer): Promise<{ name: string; bytes: Uint8Array }> {
  const meta = getMeta(id, v);
  if (!meta) throw new ShareError("Lecture not found", 404);
  if (!isUserLecture(id)) throw new ShareError("Only lectures you uploaded can be shared.", 403);
  const study = getStudy(id, v);
  if (!study) throw new ShareError("This guide is not finished yet. Finish its missing sections first, then share it.", 409);
  const uid = v.user.id;
  const extra = (kind: "osce" | "saudi" | "sims") => readJson(extraFile(uid, kind, id)) as Record<string, unknown> | undefined;
  const guide = {
    format: FORMAT, version: VERSION, sharedAt: new Date().toISOString(),
    meta: { ...meta, public: false },
    study, activities: getActivities(id, v), flashcards: getFlashcards(id, v), questions: getQuestions(id, v), extraction: getExtraction(id, v),
    osce: extra("osce")?.stations, saudi: extra("saudi")?.lens, sims: extra("sims")?.sims,
    arabic: readJson(arabicFile(uid, id)),
  };
  const bytes = await through(new TextEncoder().encode(JSON.stringify(guide)), new CompressionStream("gzip"), MAX_PACKED);
  const name = meta.title.replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 70) || "Study guide";
  return { name: `${name}.${GUIDE_EXT}`, bytes };
}

const list = <T extends z.ZodTypeAny>(item: T, raw: unknown): z.infer<T>[] => (Array.isArray(raw) ? raw : []).flatMap((x) => { const r = item.safeParse(x); return r.success ? [r.data] : []; });
const Envelope = z.object({
  format: z.literal(FORMAT), version: z.number(), meta: z.unknown(), study: z.unknown(), activities: z.unknown(), flashcards: z.unknown(),
  questions: z.object({ mcqs: z.unknown(), clinical: z.unknown() }).partial().optional(), extraction: z.unknown(), osce: z.unknown(), saudi: z.unknown(), sims: z.unknown(), arabic: z.unknown(),
}).partial({ activities: true, flashcards: true, osce: true, saudi: true, sims: true, arabic: true });

/** Saves a guide file as a new lecture of this account. A guide that is already in the library is not saved twice. */
export async function openGuide(data: Uint8Array, v: Viewer): Promise<{ id: string; title: string; already: boolean }> {
  if (data.byteLength > MAX_PACKED) throw new ShareError("This guide file is too large.", 413);
  const notOurs = new ShareError(`This is not a Med Nexus guide file. Ask your classmate to press "Share with classmates" again and send you the .${GUIDE_EXT} file.`, 415);
  let raw: unknown;
  let mb = 0;
  try {
    const text = data[0] === 0x1f && data[1] === 0x8b ? await through(data, new DecompressionStream("gzip"), MAX_TEXT) : data;
    mb = text.byteLength / 1e6;
    raw = JSON.parse(new TextDecoder().decode(text));
  } catch (e) {
    throw e instanceof ShareError ? e : notOurs;
  }
  const env = Envelope.safeParse(raw);
  if (!env.success) throw notOurs;
  if (env.data.version > VERSION) throw new ShareError("This guide was made with a newer version of Med Nexus. Update the app, then open it again.", 409);
  const meta = LectureMeta.safeParse(env.data.meta);
  const study = StudyContent.safeParse(env.data.study);
  const extraction = Extraction.safeParse(env.data.extraction);
  if (!meta.success || !study.success || !extraction.success) throw new ShareError("This guide file is damaged or incomplete. Ask for it again.", 422);

  const twin = listLectures(v).find((m) => m.fileHash === meta.data.fileHash && m.generator.generatedAt === meta.data.generator.generatedAt);
  if (twin) return { id: twin.id, title: twin.title, already: true };

  const uid = v.user.id;
  const limit = effectivePlans()[v.plan.id].allowances.storageMb;
  if (storedMb(uid) + mb > limit) throw new ShareError(`Storage allowance reached (${limit} MB). Delete lectures you no longer need, then open the guide again.`, 413);
  const slug = meta.data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "lecture";
  const id = `u-${slug}-${crypto.randomBytes(3).toString("hex")}`;
  const dir = path.join(userDir(uid), id);
  const { pages, concepts, interlinks, ...core } = study.data;
  const all = <T>(whole: { success: true; data: T } | { success: false }, parts: T): T => (whole.success ? whole.data : parts);
  writeJson(path.join(dir, "study-pages.json"), { pages, concepts, interlinks });
  writeJson(path.join(dir, "study-core.json"), core);
  writeJson(path.join(dir, "activities.json"), all(ActivitiesContent.safeParse({ activities: env.data.activities }), { activities: list(Activity, env.data.activities) }));
  writeJson(path.join(dir, "flashcards.json"), all(FlashcardsContent.safeParse({ flashcards: env.data.flashcards }), { flashcards: list(Flashcard, env.data.flashcards) }));
  writeJson(path.join(dir, "questions.json"), all(QuestionsContent.safeParse(env.data.questions), { mcqs: list(MCQ, env.data.questions?.mcqs), clinical: list(ClinicalMCQ, env.data.questions?.clinical) }));
  writeJson(path.join(dir, "extraction.json"), { ...extraction.data, lectureId: id });
  const osce = list(OsceStation, env.data.osce);
  if (osce.length) writeJson(extraFile(uid, "osce", id), { stations: osce });
  const sims = list(PatientSim, env.data.sims);
  if (sims.length) writeJson(extraFile(uid, "sims", id), { sims });
  const saudi = SaudiLens.safeParse(env.data.saudi);
  if (saudi.success) writeJson(extraFile(uid, "saudi", id), { lens: saudi.data });
  const arabic = z.record(z.string().regex(/^[0-9a-f]{20}$/), z.string().max(20_000)).safeParse(env.data.arabic);
  if (arabic.success) writeJson(arabicFile(uid, id), arabic.data);
  // written last: a lecture without meta.json is not listed, so a half-saved guide never shows up
  fs.mkdirSync(dir, { recursive: true });
  writeJson(path.join(dir, "meta.json"), { ...meta.data, id, public: false, synthetic: meta.data.synthetic });
  return { id, title: meta.data.title, already: false };
}
