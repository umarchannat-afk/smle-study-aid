import { clientIp, limited } from "@/lib/ratelimit";
import path from "node:path";
import { gate, err, json } from "@/lib/api";
import { getExtraction, getMeta, readJson, userDir, writeJson } from "@/lib/content/store";
import { allowedProviders } from "@/lib/ai/config";
import { costUsd, getProvider } from "@/lib/ai/provider";
import { extractJson } from "@/lib/ai/pipeline";
import { mutate, newId, readDB } from "@/lib/db/store";
import { SaudiLens, SAUDI_PROMPT, cleanSaudi } from "@/lib/schema/saudi";
import { DEMO_SAUDI, DEMO_SAUDI_LECTURE } from "@/lib/content/demo-saudi";

/**
 * Saudi Lens for one lecture: GET returns the saved lens (or null until made);
 * POST makes it once with the fast (cheap) model and saves it per user and lecture.
 */
const SYSTEM = "You are an experienced SMLE (Saudi Medical Licensing Exam) educator who knows clinical practice in Saudi Arabia. You write in simple English, grounded in the lecture you are given. Reply with JSON only.";
const fileFor = (uid: string, id: string) => path.join(userDir(uid), "saudi", `${id.replace(/[^a-z0-9-]/gi, "")}.json`);
type Ctx = { params: Promise<{ id: string }> };

function saved(uid: string, id: string): SaudiLens | null {
  const raw = readJson(fileFor(uid, id)) as { lens?: unknown } | undefined;
  const r = SaudiLens.safeParse(raw?.lens);
  return r.success ? r.data : null;
}

export async function GET(_: Request, ctx: Ctx) {
  const access = await gate();
  if ("res" in access) return access.res;
  const { id } = await ctx.params;
  if (!getMeta(id, access.v)) return err(404, "Lecture not found");
  return json({ lens: saved(access.v.user.id, id) ?? (id === DEMO_SAUDI_LECTURE ? DEMO_SAUDI : null) });
}

export async function POST(req: Request, ctx: Ctx) {
  const access = await gate();
  if ("res" in access) return access.res;
  const { v } = access;
  const { id } = await ctx.params;
  if (!getMeta(id, v)) return err(404, "Lecture not found");
  const already = saved(v.user.id, id);
  if (already) return json({ lens: already });
  const ex = getExtraction(id, v);
  if (!ex) return err(404, "The lecture text is not ready yet. Try again after it finishes processing.");
  const rl = limited("generate", `u:${v.user.id}`, `ip:${clientIp(req)}`);
  if (rl) return rl;
  const provider = getProvider("generation", { allowed: () => allowedProviders(readDB().users.find((u) => u.id === v.user.id)?.profile) });
  if (!provider) return err(503, "No AI provider is available. Turn on cloud AI (for example Google Gemini) in Settings.");
  const lecture = ex.pages.map((p) => `[Page ${p.n}]\n${p.text.trim()}`).join("\n\n").slice(0, 50000);
  try {
    for (let attempt = 0; attempt < 3; attempt++) { // the stream sometimes ends early mid-answer; a cut-off answer fails the check
      const r = await provider.complete({ system: SYSTEM, content: `${SAUDI_PROMPT}\n\nLECTURE (${ex.pageCount} pages):\n${lecture}`, maxTokens: 8000, purpose: "generation" });
      mutate((db) => db.usage.push({ id: newId("use"), userId: v.user.id, kind: "generation", lectureId: id, inputTokens: r.usage.inputTokens, outputTokens: r.usage.outputTokens, costUsd: costUsd(r.usage), model: r.usage.model, provider: r.usage.provider, ok: true, createdAt: new Date().toISOString() }));
      let lens: SaudiLens | null = null;
      try { lens = cleanSaudi(extractJson(r.text), ex.pageCount); } catch { /* unreadable JSON: try again */ }
      if (!lens) continue;
      writeJson(fileFor(v.user.id, id), { lens, model: r.usage.model, createdAt: new Date().toISOString() });
      return json({ lens });
    }
    return err(502, "The AI answer did not pass the quality check. Please try again.");
  } catch (e) {
    return err(503, `Saudi Lens could not be generated right now: ${(e as Error).message.slice(0, 160)}`);
  }
}
