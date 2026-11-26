import fs from "node:fs";
import path from "node:path";
import { getViewer } from "@/lib/auth/session";
import { getMeta, isUserLecture, userDir } from "@/lib/content/store";
import { err, json } from "@/lib/api";

const MAX = 60 * 1024 * 1024;
const SIGS: Record<string, (b: Buffer) => boolean> = {
  pdf: (b) => b.subarray(0, 4).toString() === "%PDF",
  pptx: (b) => b[0] === 0x50 && b[1] === 0x4b,
  docx: (b) => b[0] === 0x50 && b[1] === 0x4b,
  png: (b) => b[0] === 0x89,
  jpg: (b) => b[0] === 0xff,
  jpeg: (b) => b[0] === 0xff,
  webp: (b) => b.subarray(8, 12).toString() === "WEBP",
};

/** Store the original uploaded file privately with its lecture (owner only, validated type and size). */
export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  const { id } = await ctx.params;
  if (!isUserLecture(id) || !getMeta(id, v)) return err(404, "Lecture not found");
  const ext = (new URL(req.url).searchParams.get("ext") ?? "pdf").toLowerCase();
  if (!SIGS[ext]) return err(400, "Unsupported file type");
  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length) return err(400, "Empty file");
  if (buf.length > MAX) return err(413, "File larger than 60 MB");
  if (!SIGS[ext](buf)) return err(400, `File content is not a valid .${ext}`);
  const dir = path.join(userDir(v.user.id), id);
  fs.writeFileSync(path.join(dir, `source.${ext}`), buf, { mode: 0o600 });
  return json({ ok: true, bytes: buf.length });
}
