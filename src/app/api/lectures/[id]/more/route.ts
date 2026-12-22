import { z } from "zod";
import { clientIp, limited } from "@/lib/ratelimit";
import { gate, err, json } from "@/lib/api";
import { getExtraction, getFlashcards, getMeta, getMore, getQuestions, getStudy, getStudyPartial, saveMore } from "@/lib/content/store";
import { allowedProviders } from "@/lib/ai/config";
import { costUsd, getProvider } from "@/lib/ai/provider";
import { askMore } from "@/lib/ai/more";
import { askPoints, batchOf } from "@/lib/ai/points";
import { joinPoints } from "@/lib/content/more-points";
import { pointCount } from "@/lib/content/slide-points";
import { MORE_MAX } from "@/lib/content/more-limits";
import { mutate, newId, readDB } from "@/lib/db/store";
import { OPEN_EDITION } from "@/lib/edition";

const Body = z.union([
  z.object({ kind: z.enum(["flashcards", "clinical"]), count: z.number().int().min(1).max(60) }),
  z.object({ kind: z.literal("points"), slide: z.number().int().positive().optional() }),
]);

/** Adds flashcards or clinical cases up to `count`: one AI request per call, and every item made is kept. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (OPEN_EDITION) return err(404, "Not available in this edition.");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return err(400, "Choose how many you want.");
  if (body.data.kind === "points") return explainPoints(req, (await ctx.params).id, body.data.slide);
  const { kind } = body.data;
  const access = await gate(kind === "flashcards" ? "flashcards.review" : "qbank.access");
  if ("res" in access) return access.res;
  const { v } = access;
  const { id } = await ctx.params;
  if (!getMeta(id, v)) return err(404, "Lecture not found");
  const items = () => (kind === "flashcards" ? getFlashcards(id, v) : getQuestions(id, v).clinical);
  const have = items();
  if (!have.length) return err(409, "Make the first set for this lecture, then add more.");
  const target = Math.min(body.data.count, MORE_MAX[kind]);
  if (have.length >= target) return json({ total: have.length, added: 0 });
  const ex = getExtraction(id, v);
  if (!ex) return err(404, "The lecture text is not ready yet.");
  const rl = limited("generate", `u:${v.user.id}`, `ip:${clientIp(req)}`);
  if (rl) return rl;
  const provider = getProvider("generation", { allowed: () => allowedProviders(readDB().users.find((u) => u.id === v.user.id)?.profile) });
  if (!provider) return err(503, "No AI provider is available. Turn on cloud AI (for example Google Gemini) in Settings.");
  try {
    const r = await askMore(provider, kind, ex, have as never, target - have.length, kind === "clinical");
    mutate((db) => db.usage.push({ id: newId("use"), userId: v.user.id, kind: "generation", lectureId: id, inputTokens: r.usage.inputTokens, outputTokens: r.usage.outputTokens, costUsd: costUsd(r.usage), model: r.usage.model, provider: r.usage.provider, ok: true, createdAt: new Date().toISOString() }));
    const room = target - items().length; // counted again: another tab may have added some meanwhile
    const fresh = room > 0 ? (r.items as { id: string }[]).slice(0, room) : [];
    if (fresh.length) {
      const saved = getMore(id, v);
      const at = saved[kind].length;
      const prefix = kind === "flashcards" ? "fx-" : "cx";
      saveMore(id, v, { ...saved, [kind]: [...saved[kind], ...fresh.map((x, i) => ({ ...x, id: `${prefix}${String(at + i + 1).padStart(2, "0")}` }))] });
    }
    return json({ total: items().length, added: fresh.length });
  } catch (e) {
    return err(503, `More could not be made right now: ${(e as Error).message.slice(0, 160)}`);
  }
}

/** One AI request: the next skipped points of one slide, or of the whole lecture. Answers with what is explained now. */
async function explainPoints(req: Request, id: string, slide?: number) {
  const access = await gate("tutor");
  if ("res" in access) return access.res;
  const { v } = access;
  if (!getMeta(id, v)) return err(404, "Lecture not found");
  const ex = getExtraction(id, v);
  const left = () => {
    const pages = (getStudy(id, v) ?? getStudyPartial(id, v))?.pages ?? [];
    return pointCount(pages, ex!.pages).missing;
  };
  if (!ex) return err(404, "The lecture text is not ready yet.");
  const wanted = new Map([...left()].filter(([n]) => !slide || n === slide));
  const points = batchOf(wanted);
  if (!points.length) return json({ added: {}, left: 0 });
  const rl = limited("tutor", `u:${v.user.id}`, `ip:${clientIp(req)}`);
  if (rl) return rl;
  const provider = getProvider("generation", { allowed: () => allowedProviders(readDB().users.find((u) => u.id === v.user.id)?.profile) });
  if (!provider) return err(503, "No AI provider is available. Turn on cloud AI (for example Google Gemini) in Settings.");
  try {
    const r = await askPoints(provider, points, ex.pages);
    mutate((db) => db.usage.push({ id: newId("use"), userId: v.user.id, kind: "generation", lectureId: id, inputTokens: r.usage.inputTokens, outputTokens: r.usage.outputTokens, costUsd: costUsd(r.usage), model: r.usage.model, provider: r.usage.provider, ok: true, createdAt: new Date().toISOString() }));
    const saved = getMore(id, v);
    if (Object.keys(r.made).length) saveMore(id, v, { ...saved, points: joinPoints(saved.points, r.made) });
    return json({ added: r.made, left: [...left().values()].reduce((sum, x) => sum + x.length, 0) });
  } catch (e) {
    return err(503, `The points could not be explained right now: ${(e as Error).message.slice(0, 160)}`);
  }
}
