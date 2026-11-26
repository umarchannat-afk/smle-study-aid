import { getViewer } from "@/lib/auth/session";
import { mutate, readDB } from "@/lib/db/store";
import { err, json } from "@/lib/api";

export async function GET() {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  const row = readDB().progress[v.user.id];
  return json({ updatedAt: row?.updatedAt ?? 0, data: row?.data ?? null });
}

export async function PUT(req: Request) {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  const text = await req.text();
  if (text.length > 4_000_000) return err(413, "Progress payload too large");
  let body: { updatedAt?: number; data?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return err(400, "Invalid JSON");
  }
  if (typeof body.updatedAt !== "number" || typeof body.data !== "object") return err(400, "Invalid progress");
  mutate((db) => {
    const cur = db.progress[v.user.id];
    if (!cur || cur.updatedAt <= body.updatedAt!) db.progress[v.user.id] = { updatedAt: body.updatedAt!, data: body.data };
  });
  return json({ ok: true });
}
