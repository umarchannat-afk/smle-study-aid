import { z } from "zod";
import { getViewer } from "@/lib/auth/session";
import { mutate, newId } from "@/lib/db/store";
import { err, json } from "@/lib/api";

const Body = z.object({ lectureId: z.string().max(80), itemId: z.string().max(80), kind: z.enum(["question", "flashcard", "explanation", "other"]), message: z.string().trim().min(3).max(2000) });

export async function POST(req: Request) {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return err(400, "Please describe the problem");
  mutate((db) => db.reports.push({ id: newId("rep"), userId: v.user.id, ...b.data, status: "open", createdAt: new Date().toISOString() }));
  return json({ ok: true });
}
