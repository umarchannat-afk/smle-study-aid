import { clientIp, limited } from "@/lib/ratelimit";
import path from "node:path";
import { gate, err, json } from "@/lib/api";
import { getExtraction, getMeta, readJson, userDir, writeJson } from "@/lib/content/store";
import { allowedProviders } from "@/lib/ai/config";
import { costUsd, getProvider } from "@/lib/ai/provider";
import { extractJson } from "@/lib/ai/pipeline";
import { mutate, newId, readDB } from "@/lib/db/store";
import { OsceStation, OSCE_PLAN_PROMPT, cleanOsce, cleanPlan, mergeOsce, osceStationPrompt, type OsceOutline } from "@/lib/schema/osce";
import { MORE_BATCH, MORE_MAX } from "@/lib/content/more-limits";
import { OPEN_EDITION } from "@/lib/edition";
import { DEMO_OSCE, DEMO_OSCE_LECTURE } from "@/lib/content/demo-osce";

/**
 * History taking (OSCE) for one lecture: GET returns the saved stations (or [] until made);
 * POST builds them once with the fast (cheap) model and saves them per user and lecture.
 */
const SYSTEM = "You are an experienced SMLE (Saudi Medical Licensing Exam) clinical educator. You write OSCE history-taking stations in simple, patient-friendly English, grounded in the lecture you are given. Reply with JSON only.";
const fileFor = (uid: string, id: string) => path.join(userDir(uid), "osce", `${id.replace(/[^a-z0-9-]/gi, "")}.json`);
type Ctx = { params: Promise<{ id: string }> };

function saved(uid: string, id: string): OsceStation[] {
  const raw = readJson(fileFor(uid, id)) as { stations?: unknown[] } | undefined;
  return (raw?.stations ?? []).flatMap((s) => { const r = OsceStation.safeParse(s); return r.success ? [r.data] : []; });
}

export async function GET(_: Request, ctx: Ctx) {
  const access = await gate();
  if ("res" in access) return access.res;
  const { id } = await ctx.params;
  if (!getMeta(id, access.v)) return err(404, "Lecture not found");
  const stations = saved(access.v.user.id, id);
  return json({ stations: stations.length ? stations : id === DEMO_OSCE_LECTURE ? DEMO_OSCE : [] });
}

export async function POST(req: Request, ctx: Ctx) {
  const access = await gate();
  if ("res" in access) return access.res;
  const { v } = access;
  const { id } = await ctx.params;
  if (!getMeta(id, v)) return err(404, "Lecture not found");
  const already = saved(v.user.id, id);
  // 6 stations the first time. The slider asks for a larger total; each call then adds at most 3 (the page calls again).
  const asked = Number(((await req.json().catch(() => null)) as { count?: unknown } | null)?.count);
  const total = OPEN_EDITION || !Number.isInteger(asked) ? 0 : Math.min(MORE_MAX.osce, asked);
  if (already.length && already.length >= total) return json({ stations: already });
  const want = already.length ? Math.min(MORE_BATCH.osce, total - already.length) : 6;
  const ex = getExtraction(id, v);
  if (!ex) return err(404, "The lecture text is not ready yet. Try again after it finishes processing.");
  const rl = limited("generate", `u:${v.user.id}`, `ip:${clientIp(req)}`);
  if (rl) return rl;
  const provider = getProvider("generation", { allowed: () => allowedProviders(readDB().users.find((u) => u.id === v.user.id)?.profile) });
  if (!provider) return err(503, "No AI provider is available. Turn on cloud AI (for example Google Gemini) in Settings.");
  const lecture = ex.pages.map((p) => `[Page ${p.n}]\n${p.text.trim()}`).join("\n\n").slice(0, 50000);
  // Step 1: one short call plans 6 different stations. Step 2: one call per station, all at once, each tried up to 3 times.
  // One station per call because Gemini's thinking counts against the 8k output cap here (longer answers were cut off).
  const call = async (prompt: string, maxTokens: number) => {
    const r = await provider.complete({ system: SYSTEM, content: `${prompt}\n\nLECTURE (${ex.pageCount} pages):\n${lecture}`, maxTokens, purpose: "generation" });
    mutate((db) => db.usage.push({ id: newId("use"), userId: v.user.id, kind: "generation", lectureId: id, inputTokens: r.usage.inputTokens, outputTokens: r.usage.outputTokens, costUsd: costUsd(r.usage), model: r.usage.model, provider: r.usage.provider, ok: true, createdAt: new Date().toISOString() }));
    return r;
  };
  const one = async (o: OsceOutline): Promise<{ list: OsceStation[]; model: string }> => {
    for (let attempt = 0; attempt < 3; attempt++) { // the stream sometimes ends early mid-answer: try again
      const r = await call(osceStationPrompt(o), 8000);
      let parsed: unknown;
      try { parsed = extractJson(r.text); } catch { continue; }
      const list = cleanOsce(Array.isArray(parsed) ? { stations: parsed } : parsed, ex.pageCount);
      if (list.length) return { list, model: r.usage.model };
    }
    return { list: [], model: "" };
  };
  try {
    // The stream sometimes ends early, leaving a short plan: try again until it has at least 5 stations.
    let plan: OsceOutline[] = [];
    const made = already.length ? `\nAlready made, do not repeat these patients or complaints: ${already.map((x) => `"${x.title}" (${x.diagnosis})`).join("; ")}.` : "";
    for (let attempt = 0; attempt < 3 && plan.length < Math.min(want, 5); attempt++) {
      try { const p = cleanPlan(extractJson((await call(`${OSCE_PLAN_PROMPT(want)}${made}`, 4000)).text)).slice(0, want); if (p.length > plan.length) plan = p; } catch (e) { if (attempt === 2 && !plan.length) throw e; }
    }
    if (!plan.length) return err(502, "The AI answer did not pass the quality check. Please try again.");
    const got = await Promise.allSettled(plan.map(one));
    const ok = got.flatMap((g) => (g.status === "fulfilled" ? [g.value] : []));
    if (!ok.length) throw (got[0] as PromiseRejectedResult).reason;
    const stations = mergeOsce(already, ...ok.map((x) => x.list));
    if (stations.length) {
      writeJson(fileFor(v.user.id, id), { stations, model: ok.find((x) => x.model)?.model, createdAt: new Date().toISOString() });
      return json({ stations });
    }
    return err(502, "The AI answer did not pass the quality check. Please try again.");
  } catch (e) {
    return err(503, `History taking could not be generated right now: ${(e as Error).message.slice(0, 160)}`);
  }
}
