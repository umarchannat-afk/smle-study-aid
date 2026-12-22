/**
 * Explains the slide points that the study guide skipped. Up to 20 points from several slides go into ONE request,
 * so a whole lecture is filled with a handful of requests. The same answer brings one thinking question per point.
 */
import { z } from "zod";
import { itemMedicalProblems } from "../content/medical-checks";
import type { MorePoints } from "../content/more-points";
import { POINT_BATCH } from "../content/more-limits";
import { coerceToSchema, extractJson, normalizeTypes, salvageItems, wrapItems } from "./pipeline";
import { SYSTEM, lectureBlock } from "./prompts";
import type { AIProvider, Usage } from "./provider";

export type AskedPoint = { id: string; n: number; text: string };
export const PointAnswer = z.object({
  id: z.string(),
  skip: z.boolean().optional(),
  ways: z.array(z.string()).default([]),
  why: z.string().default(""),
  q: z.string().default(""),
  a: z.string().default(""),
});
type Answer = z.infer<typeof PointAnswer>;

/** Numbers the missing points and takes the first batch. */
export const batchOf = (missing: Map<number, string[]>, size = POINT_BATCH): AskedPoint[] =>
  [...missing].sort((a, b) => a[0] - b[0]).flatMap(([n, texts]) => texts.map((text, i) => ({ id: `${n}.${i + 1}`, n, text }))).slice(0, size);

export const pointsTask = (points: AskedPoint[]) => `Task: explain these ${points.length} lecture points. The study guide skipped them.
${points.map((p) => `[${p.id}] (slide ${p.n}) ${p.text}`).join("\n")}
Return ONLY {"points":[{"id":string,"ways":string[5],"why":string,"q":string,"a":string}]} with exactly one entry per id, in the same order.
ways = five different short explanations in simple English, at most 25 words each, in this order: plain words; an analogy; cause and effect; what it means for a patient; how an exam asks it ("If an exam mentions …, think …").
why = 2 to 4 short sentences: why it is true or how it happens, step by step. If the reason is not on the slide, start that sentence with "Beyond the lecture:". Never invent numbers.
q and a = one thinking question about the point and its short answer. Ask why, how, which condition, how to tell apart, or what to do next. Never ask what the slide says or lists, and never leave a blank to fill in.
Some points are cut from a table: use the whole slide to understand them. If a point is only a heading, a label or not medical, return {"id":…,"skip":true}.`;

/** Turns the answers into explained sentences and recall cards per slide. Unusable answers are left out and can be asked for again. */
export function toMorePoints(points: AskedPoint[], raw: unknown[]): MorePoints {
  const out: MorePoints = {};
  const left = new Map(points.map((p) => [p.id, p]));
  for (const x of raw) {
    const v = PointAnswer.safeParse(coerceToSchema(PointAnswer, normalizeTypes(x)));
    if (!v.success) continue;
    const d: Answer = v.data;
    const point = left.get(d.id.replace(/[[\]\s]/g, ""));
    if (!point) continue;
    const slide = (out[point.n] ??= { sentences: [], recall: [], skipped: [] });
    if (d.skip) { slide.skipped.push(point.text); left.delete(point.id); continue; }
    const ways = d.ways.map((w) => w.trim()).filter((w) => w.length >= 8).slice(0, 5);
    if (ways.length < 4 || itemMedicalProblems({ ...d, source: point.text }).length) continue;
    left.delete(point.id);
    slide.sentences.push({ id: `p${point.n}-x${point.id.split(".")[1]}`, source: point.text, provenance: "lecture", paraphrases: ways, why: d.why.trim() || undefined });
    if (d.q.trim() && d.a.trim()) slide.recall.push({ q: d.q.trim(), a: d.a.trim() });
  }
  return out;
}

export const pointsRequest = (points: AskedPoint[], slides: { n: number; text: string }[]) => ({
  system: SYSTEM,
  content: `${lectureBlock(slides.filter((s) => points.some((p) => p.n === s.n)).map((s) => ({ n: s.n, text: s.text.slice(0, 3000), emphasis: [] })))}\n\n${pointsTask(points)}`,
  maxTokens: 14_000,
  purpose: "generation" as const,
  schema: wrapItems("points", PointAnswer, points.length),
});
export function readPoints(text: string): unknown[] {
  try {
    const j = extractJson(text) as Record<string, unknown> | unknown[];
    return Array.isArray(j) ? j : ((Array.isArray(j.points) ? j.points : Object.values(j).find(Array.isArray)) as unknown[]) ?? [];
  } catch { return salvageItems(text, "points"); }
}

export async function askPoints(provider: AIProvider, points: AskedPoint[], slides: { n: number; text: string }[]): Promise<{ made: MorePoints; usage: Usage }> {
  const r = await provider.complete(pointsRequest(points, slides));
  return { made: toMorePoints(points, readPoints(r.text)), usage: r.usage };
}
