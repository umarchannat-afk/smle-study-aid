import { uploadProblem } from "@/lib/upload-validation";
import { clientIp, limited } from "@/lib/ratelimit";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { can, getViewer, isOwnerUser } from "@/lib/auth/session";
import { aiConfigured } from "@/lib/ai/provider";
import { getAIConfig, isFreeModel } from "@/lib/ai/config";
import { enqueue } from "@/lib/ai/jobs";
import { generationCheck } from "@/lib/generation-access";
import { getBeta } from "@/lib/beta";
import { Extraction } from "@/lib/schema/lecture";
import { listLectures, userDir, writeJson } from "@/lib/content/store";
import { effectivePlans } from "@/lib/db/store";
import { err, json } from "@/lib/api";

export async function GET() {
  const v = await getViewer();
  return json({ lectures: listLectures(v) });
}

const Body = z.object({
  title: z.string().trim().min(2).max(160),
  subject: z.string().trim().max(60).default("General"),
  module: z.string().trim().max(120).default("Not specified"),
  year: z.number().int().min(1).max(7).optional(),
  semester: z.number().int().min(1).max(3).optional(),
  extraction: Extraction.extend({ images: z.record(z.string(), z.string().max(3_000_000)).optional() }),
  /** start generation automatically (only with the free local provider; paid providers need explicit confirmation) */
  autoGenerate: z.boolean().default(true),
  mode: z.enum(["express", "quick", "complete"]).default("complete"),
});

  if (!canUpload(v.user)) return err(403, "New lecture uploads are paused for now. All existing lectures stay available.");
/** Save an uploaded lecture (browser-side extraction result) privately for its owner. No AI cost. */
export async function POST(req: Request) {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  const rl = limited("upload", `u:${v.user.id}`, `ip:${clientIp(req)}`);
  if (rl) return rl;
  const lenHeader = Number(req.headers.get("content-length") ?? 0);
  if (lenHeader > 30_000_000) return err(413, "Lecture is too large (30 MB extracted data limit)");
  const raw = await req.text();
  if (raw.length > 30_000_000) return err(413, "Lecture is too large (30 MB extracted data limit)");
  let parsed;
  try {
    parsed = Body.safeParse(JSON.parse(raw));
  } catch {
    return err(400, "Invalid JSON");
  }
  if (!parsed.success) return err(400, "Invalid lecture data: " + parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")} ${i.message}`).join("; "));
  const b = parsed.data;
  const bad = uploadProblem(b.extraction);
  if (bad) return err(415, bad);
  // free-trial students: no uploads beyond the trial, and the trial page limit applies before anything is stored
  if (v.plan.id === "none" && !isOwnerUser(v.user)) {
    if (!v.trial?.canGenerate || v.trial.remaining <= 0) return err(403, v.trial?.reason ?? "Uploading lectures needs a plan or the free trial.");
    if (b.extraction.pageCount > getBeta().maxPages) return err(413, `Free trial lectures can have up to ${getBeta().maxPages} pages (this one has ${b.extraction.pageCount}).`);
  }
  const dir = userDir(v.user.id);
  const existing = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  const storageMb = existing.reduce((a, d) => a + dirSize(path.join(dir, d)), 0) / 1e6;
  const limit = effectivePlans()[v.plan.id].allowances.storageMb;
  if (storageMb + raw.length / 1e6 > limit) return err(413, `Storage allowance reached (${limit} MB on your plan). Delete lectures or upgrade.`);
  const slug = b.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "lecture";
  const id = `u-${slug}-${crypto.randomBytes(3).toString("hex")}`;
  const ld = path.join(dir, id);
  writeJson(path.join(ld, "extraction.json"), { ...b.extraction, lectureId: id });
  writeJson(path.join(ld, "meta.json"), {
    id, title: b.title, subject: b.subject, module: b.module, university: v.user.profile?.university ?? "Not specified", year: b.year, semester: b.semester,
    pageCount: b.extraction.pageCount, sourceFile: b.extraction.sourceFile, fileHash: b.extraction.fileHash, public: false, synthetic: false,
    generator: { mode: "live", model: "not generated yet", configVersion: "gen-v1", generatedAt: new Date().toISOString() }, reviewStatus: "needs-review",
  });
  // Automatic generation: free local provider only, entitled user, within allowance. Lecture text stays on this computer.
  let generation: { started: boolean; reason?: string; jobId?: string } = { started: false };
  if (b.autoGenerate) {
    const cfg = getAIConfig();
    if (!can(v, "lecture.generate")) generation = { started: false, reason: "Your plan does not include lecture generation." };
    else if (!aiConfigured()) generation = { started: false, reason: "No AI provider is configured on this server." };
    else if (!isFreeModel(cfg.provider, cfg.modelFast) || !isFreeModel(cfg.provider, cfg.modelQuality)) generation = { started: false, reason: "A paid AI model is configured — confirm the cost on the lecture page first." };
    else {
      const chk = generationCheck(v, id, b.extraction.pageCount, clientIp(req), "start");
      if (!chk.ok) generation = { started: false, reason: chk.error };
      else {
        const job = chk.trial ? enqueue(v.user.id, id, true, "complete", undefined, true) : enqueue(v.user.id, id, can(v, "flashcards.generate") && can(v, "qbank.generate"), b.mode);
        generation = { started: true, jobId: job.id };
      }
    }
  }
  return json({ ok: true, id, generation });
}

function dirSize(p: string): number {
  if (!fs.existsSync(p)) return 0;
  const st = fs.statSync(p);
  if (st.isFile()) return st.size;
  return fs.readdirSync(p).reduce((a, f) => a + dirSize(path.join(p, f)), 0);
}
