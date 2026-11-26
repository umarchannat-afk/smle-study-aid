import { z } from "zod";
import { mutate } from "@/lib/db/store";
import { err, json } from "@/lib/api";

const Body = z.object({ email: z.string().trim().email().max(160), studentProof: z.string().max(200).optional() });

export async function POST(req: Request) {
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return err(400, "Please enter a valid email");
  mutate((db) => {
    if (!db.waitlist.some((w) => w.email === b.data.email.toLowerCase())) db.waitlist.push({ email: b.data.email.toLowerCase(), createdAt: new Date().toISOString(), studentProof: b.data.studentProof });
  });
  return json({ ok: true, message: "You're on the Student Lifetime waitlist. We'll email you before anything is available — no payment is taken." });
}
