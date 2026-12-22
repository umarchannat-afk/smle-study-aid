/** Whole-lecture Arabic translation: status + coverage, assembled Arabic bundle, and start / pause / retry. */
import { clientIp, limited } from "@/lib/ratelimit";
import { z } from "zod";
import { gate, err, json } from "@/lib/api";
import { getMeta } from "@/lib/content/store";
import { can, type Viewer } from "@/lib/auth/session";
const ent = (v: Viewer) => ({ flashcards: can(v, "flashcards.review"), qbank: can(v, "qbank.access") });
import { assemble, coverageFor, lectureSources, loadTM, pauseLectureTranslation, startLectureTranslation, translationJob, TRANSLATION_SECTIONS } from "@/lib/translate/engine";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const access = await gate();
  if ("res" in access) return access.res;
  const { id } = await ctx.params;
  if (!getMeta(id, access.v)) return err(404, "Lecture not found");
  const coverage = coverageFor(id, access.v, ent(access.v));
  const job = translationJob(access.v.user.id, id);
  const out: Record<string, unknown> = { coverage, job: job && { status: job.status, current: job.current, progress: job.progress, failures: job.failures.length, error: job.error, startedAt: job.startedAt, finishedAt: job.finishedAt } };
  if (new URL(req.url).searchParams.get("bundle") === "1") {
    // assembled Arabic copies (same shape as the English content); untranslated strings stay English
    const tm = loadTM(access.v.user.id, id);
    const src = lectureSources(id, access.v, ent(access.v));
    out.bundle = Object.fromEntries(Object.entries(src).map(([k, v]) => [k, assemble(v, tm).value]));
  }
  return json(out);
}

const Body = z.object({ action: z.enum(["start", "pause", "retry"]), sections: z.array(z.enum(TRANSLATION_SECTIONS)).optional() });
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const access = await gate();
  if ("res" in access) return access.res;
  const rl = limited("translate", `u:${access.v.user.id}`, `ip:${clientIp(req)}`);
  if (rl) return rl;
  const { id } = await ctx.params;
  if (!getMeta(id, access.v)) return err(404, "Lecture not found");
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return err(400, "Invalid request");
  if (b.data.action === "pause") return json({ job: pauseLectureTranslation(access.v.user.id, id) });
  const job = startLectureTranslation(access.v, id, ent(access.v), b.data.sections);
  return json({ job: { status: job.status, current: job.current } });
}
