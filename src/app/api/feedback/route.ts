import { z } from "zod";
import { getViewer } from "@/lib/auth/session";
import { mutate, newId } from "@/lib/db/store";
import { clientIp, limited } from "@/lib/ratelimit";
import { err, json } from "@/lib/api";

const Body = z.object({
  category: z.enum(["explanation", "animation", "mcq", "missing", "translation", "suggestion"]),
  message: z.string().trim().min(3).max(2000),
  lectureId: z.string().max(100).regex(/^[\w-]*$/).optional(),
  page: z.string().max(200).optional(),
});

/** Student feedback (signed-in only). Stored in the server DB; visible to administrators in the admin dashboard. */
export async function POST(req: Request) {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  const rl = limited("feedback", `u:${v.user.id}`, `ip:${clientIp(req)}`);
  if (rl) return rl;
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return err(400, "Please choose a category and describe the problem (at least 3 characters).");
  mutate((db) => {
    db.feedback ??= [];
    db.feedback.push({ id: newId("fb"), userId: v.user.id, ...b.data, status: "open", createdAt: new Date().toISOString() });
    if (db.feedback.length > 5000) db.feedback.splice(0, db.feedback.length - 5000);
  });
  return json({ ok: true });
}
