import { clientIp, limited } from "@/lib/ratelimit";
import path from "node:path";
import { gate, err, json } from "@/lib/api";
import { getExtraction, getMeta, readJson, userDir, writeJson } from "@/lib/content/store";
import { allowedProviders } from "@/lib/ai/config";
import { costUsd, getProvider } from "@/lib/ai/provider";
import { extractJson } from "@/lib/ai/pipeline";
import { mutate, newId, readDB } from "@/lib/db/store";
import { PatientSim, SIM_PROMPT, cleanSims } from "@/lib/schema/sim";
import { MORE_BATCH, MORE_MAX } from "@/lib/content/more-limits";
import { OPEN_EDITION } from "@/lib/edition";
import { DEMO_SIMS, DEMO_SIM_LECTURE } from "@/lib/content/demo-sim";

/**
 * ER Simulator for one lecture: GET returns the saved simulations (or [] until made);
 * POST builds them once with the user's AI provider and saves them per user and lecture.
 */
const SYSTEM = "You are an experienced SMLE (Saudi Medical Licensing Exam) clinical educator. You write realistic, guideline-safe emergency and ward simulations grounded in the lecture you are given. Reply with JSON only.";
const fileFor = (uid: string, id: string) => path.join(userDir(uid), "sims", `${id.replace(/[^a-z0-9-]/gi, "")}.json`);
type Ctx = { params: Promise<{ id: string }> };

function saved(uid: string, id: string): PatientSim[] {
  const raw = readJson(fileFor(uid, id)) as { sims?: unknown[] } | undefined;
  return (raw?.sims ?? []).flatMap((s) => { const r = PatientSim.safeParse(s); return r.success ? [r.data] : []; });
}

export async function GET(_: Request, ctx: Ctx) {
  const access = await gate();
  if ("res" in access) return access.res;
  const { id } = await ctx.params;
  if (!getMeta(id, access.v)) return err(404, "Lecture not found");
  const sims = saved(access.v.user.id, id);
  return json({ sims: sims.length ? sims : id === DEMO_SIM_LECTURE ? DEMO_SIMS : [] });
}

export async function POST(req: Request, ctx: Ctx) {
  const access = await gate();
  if ("res" in access) return access.res;
  const { v } = access;
  const { id } = await ctx.params;
  if (!getMeta(id, v)) return err(404, "Lecture not found");
  // 3 patients unless the slider asks for more; one call adds at most 3 (the page calls again for the rest)
  const asked = Number(((await req.json().catch(() => null)) as { count?: unknown } | null)?.count);
  const total = OPEN_EDITION || !Number.isInteger(asked) ? MORE_BATCH.sims : Math.min(MORE_MAX.sims, Math.max(MORE_BATCH.sims, asked));
  const already = saved(v.user.id, id);
  const WANT = Math.min(total, already.length + MORE_BATCH.sims);
  if (already.length >= WANT) return json({ sims: already });
  const ex = getExtraction(id, v);
  if (!ex) return err(404, "The lecture text is not ready yet. Try again after it finishes processing.");
  const rl = limited("generate", `u:${v.user.id}`, `ip:${clientIp(req)}`);
  if (rl) return rl;
  const provider = getProvider("generation", { allowed: () => allowedProviders(readDB().users.find((u) => u.id === v.user.id)?.profile) });
  if (!provider) return err(503, "No AI provider is available. Turn on cloud AI (for example Google Gemini) in Settings.");
  const lecture = ex.pages.map((p) => `[Page ${p.n}]\n${p.text.trim()}`).join("\n\n").slice(0, 60000);
  let sims = [...already];
  const save = () => writeJson(fileFor(v.user.id, id), { sims, createdAt: new Date().toISOString() });
  try {
    // One call normally returns all of them. Only the missing patients are requested again, at most twice in total.
    for (let attempt = 0; attempt < 2 && sims.length < WANT; attempt++) {
      const need = WANT - sims.length;
      const avoid = sims.length ? `\nAlready written (do NOT repeat these presentations or diagnoses): ${sims.map((s) => `"${s.title}" — ${s.patient.slice(0, 90)}`).join("; ")}.` : "";
      const content = `${SIM_PROMPT(need)}${avoid}\nReturn exactly ${need} simulation${need > 1 ? "s" : ""}, each with 3 to 5 stages.\n\nLECTURE (${ex.pageCount} pages):\n${lecture}`;
      const r = await provider.complete({ system: SYSTEM, content, maxTokens: 4500 * need + 1500, purpose: "generation", quality: attempt > 0 });
      mutate((db) => db.usage.push({ id: newId("use"), userId: v.user.id, kind: "generation", lectureId: id, inputTokens: r.usage.inputTokens, outputTokens: r.usage.outputTokens, costUsd: costUsd(r.usage), model: r.usage.model, provider: r.usage.provider, ok: true, createdAt: new Date().toISOString() }));
      let parsed: unknown;
      try { parsed = extractJson(r.text); } catch { continue; }
      const seen = new Set(sims.map((s) => s.title.toLowerCase()));
      const fresh = cleanSims(Array.isArray(parsed) ? { sims: parsed } : parsed, ex.pageCount).filter((s) => !seen.has(s.title.toLowerCase()));
      if (!fresh.length) continue;
      sims = [...sims, ...fresh].slice(0, WANT).map((s, i) => ({ ...s, id: `sim-${i + 1}` }));
      save(); // keep what we have even if the top-up fails
    }
    if (sims.length) return json({ sims });
    return err(502, "The AI answer did not pass the quality check. Please try again.");
  } catch (e) {
    return err(503, `The ER simulator could not be generated right now: ${(e as Error).message.slice(0, 160)}`);
  }
}
