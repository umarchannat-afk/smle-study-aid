import { gate, err, json } from "@/lib/api";
import { getMeta, getQuestions } from "@/lib/content/store";

/** PREMIUM: QBank questions (35 short + 8 clinical). Server-side entitlement check. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await gate("qbank.access");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const meta = getMeta(id, g.v);
  if (!meta) return err(404, "Lecture not found");
  return json({ lectureId: id, title: meta.title, ...getQuestions(id, g.v) });
}
