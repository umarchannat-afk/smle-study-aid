import { canUpload } from "@/lib/auth/session";
import { clientIp, limited } from "@/lib/ratelimit";
import { z } from "zod";
import { SECTIONS } from "@/lib/ai/pipeline";
import { gate, err, json } from "@/lib/api";
import { can, isOwnerUser } from "@/lib/auth/session";
import { getMeta, getProgress, isUserLecture } from "@/lib/content/store";
import { aiConfigured, aiStatus } from "@/lib/ai/provider";
import { getAIConfig } from "@/lib/ai/config";
import { generationCheck } from "@/lib/generation-access";
import { getBeta } from "@/lib/beta";
import { cancel, enqueue, retireCheckpoints, generationsThisMonth, getJob, listJobs, monthSpendUsd, retry } from "@/lib/ai/jobs";

export async function GET(req: Request) {
  const g = await gate();
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const lecture = sp.get("lecture");
  if (lecture) {
    // lightweight live progress for one lecture (polled every 2 s by the page)
    if (!getMeta(lecture, g.v)) return err(404, "Lecture not found");
    const job = listJobs(g.v.user.id).find((j) => j.lectureId === lecture) ?? null;
    return json({ ai: aiStatus(), job, progress: getProgress(lecture, g.v) });
  }
  const id = sp.get("job");
  if (id) {
    const j = getJob(id, g.v.user.id);
    return j ? json({ job: j }) : err(404, "Job not found");
  }
  return json({
    aiConfigured: aiConfigured(),
    ai: aiStatus(),
    jobs: listJobs(g.v.user.id),
    allowance: { used: generationsThisMonth(g.v.user.id), limit: isOwnerUser(g.v.user) ? null : g.v.plan.allowances.lectureGenerationsPerMonth },
    trial: g.v.trial ? { canGenerate: g.v.trial.canGenerate, remaining: g.v.trial.remaining, reason: g.v.trial.reason ?? null, maxPages: g.v.trial.limits.maxPages, lectureIds: g.v.trial.claim?.lectureIds ?? [] } : null,
    paused: getBeta().generationPaused,
    budget: { spentUsd: Math.round(monthSpendUsd() * 100) / 100, capUsd: Number(process.env.AI_MONTHLY_BUDGET_USD ?? "25") },
    costPreflight: { provider: getAIConfig().provider, jobCapUsd: Number(process.env.AI_JOB_BUDGET_USD ?? "5"), paid: !aiStatus().free },
  });
}

const Body = z.object({ action: z.enum(["start", "retry", "cancel"]), lectureId: z.string().optional(), jobId: z.string().optional(), confirmPaid: z.boolean().default(false), mode: z.enum(["express", "quick", "complete", "custom"]).optional(), sections: z.array(z.enum(SECTIONS)).min(1).max(SECTIONS.length).optional(), regenerate: z.boolean().default(false) });

export async function POST(req: Request) {
  const g = await gate("lecture.generate");
  if ("res" in g) return g.res;
  const rl = limited("generate", `u:${g.v.user.id}`, `ip:${clientIp(req)}`);
  if (rl) return rl;
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return err(400, "Invalid request");
  const v = g.v;
  if (b.data.action !== "cancel" && !canUpload(v.user)) return err(403, "Generating new lecture content is paused for now. Existing study guides stay available.");
  const paidProvider = !aiStatus().free;
  if (paidProvider && b.data.action !== "cancel" && !b.data.confirmPaid) return err(428, "Confirm the displayed cost limit before starting a paid AI request.");
  if (b.data.action === "cancel" || b.data.action === "retry") {
    const j = b.data.jobId ? getJob(b.data.jobId, v.user.id) : null;
    if (!j) return err(404, "Job not found");
    if (b.data.action === "cancel") cancel(j);
    else {
      if (!aiConfigured()) return err(503, "Live AI generation is not configured on this server (demo mode).");
      const chk = generationCheck(v, j.lectureId, getMeta(j.lectureId, v)?.pageCount ?? 0, clientIp(req), "retry");
      if (!chk.ok) return err(chk.status, chk.error);
      if (b.data.mode === "custom" && !b.data.sections?.length) return err(400, "Choose at least one section.");
      if (b.data.regenerate && b.data.sections?.length) retireCheckpoints(v.user.id, j.lectureId, b.data.sections);
      retry(j, b.data.mode, b.data.sections);
    }
    return json({ ok: true, job: j });
  }
  const id = b.data.lectureId ?? "";
  if (!isUserLecture(id) || !getMeta(id, v)) return err(404, "Lecture not found");
  if (!aiConfigured()) return err(503, "Live AI generation is not configured on this server (demo mode). Your extraction is saved; generation will be available once an administrator configures an AI provider.");
  const chk = generationCheck(v, id, getMeta(id, v)?.pageCount ?? 0, clientIp(req), "start");
  if (!chk.ok) return err(chk.status, chk.error);
  // trial packs are the complete Advanced pack (premium sections included) in complete mode
  const job = chk.trial
    ? enqueue(v.user.id, id, true, "complete", undefined, true)
    : enqueue(v.user.id, id, can(v, "flashcards.generate") && can(v, "qbank.generate"), b.data.mode ?? "complete", b.data.sections);
  return json({ ok: true, job });
}
