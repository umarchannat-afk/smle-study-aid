import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { getViewer } from "@/lib/auth/session";
import { getMeta, isUserLecture, readJson, userDir, writeJson } from "@/lib/content/store";
import { err, json } from "@/lib/api";

const Patch = z.object({ title: z.string().trim().min(2).max(160).optional(), subject: z.string().max(60).optional(), module: z.string().max(120).optional(), year: z.number().int().min(1).max(7).optional(), semester: z.number().int().min(1).max(3).optional() });

/** Rename / re-organise an uploaded lecture (owner only). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  const { id } = await ctx.params;
  if (!isUserLecture(id) || !getMeta(id, v)) return err(404, "Lecture not found");
  const p = Patch.safeParse(await req.json().catch(() => null));
  if (!p.success) return err(400, "Invalid update");
  const f = path.join(userDir(v.user.id), id, "meta.json");
  writeJson(f, { ...(readJson(f) as object), ...p.data });
  return json({ ok: true });
}

/** Delete an uploaded lecture and all generated material (owner only). Demo lectures cannot be deleted. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  const { id } = await ctx.params;
  if (!isUserLecture(id)) return err(403, "Demonstration lectures cannot be deleted (you can hide them from your library)");
  if (!getMeta(id, v)) return err(404, "Lecture not found");
  fs.rmSync(path.join(userDir(v.user.id), id), { recursive: true, force: true });
  return json({ ok: true });
}
