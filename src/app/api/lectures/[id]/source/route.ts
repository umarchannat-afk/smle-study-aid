import fs from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { getViewer } from "@/lib/auth/session";
import { getMeta, isUserLecture, userDir } from "@/lib/content/store";
import { err, json } from "@/lib/api";

const MAX = 200_000_000;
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
  if (!Object.prototype.hasOwnProperty.call(SIGS, ext)) return err(400, "Unsupported file type");
  if (Number(req.headers.get("content-length")) > MAX) return err(413, "File larger than 200 MB");
  if (!req.body) return err(400, "Empty file");
  const dir = path.join(userDir(v.user.id), id);
  const temp = path.join(dir, `.source-${randomUUID()}.tmp`);
  const reader = req.body.getReader();
  try {
    const file = await fs.promises.open(temp, "wx", 0o600);
    let bytes = 0;
    let prefix = Buffer.alloc(0);
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX) {
          await reader.cancel();
          return err(413, "File larger than 200 MB");
        }
        if (prefix.length < 12) prefix = Buffer.concat([prefix, value.subarray(0, 12 - prefix.length)]);
        await file.writeFile(value);
      }
    } finally {
      await file.close();
    }
    if (!bytes) return err(400, "Empty file");
    if (!SIGS[ext](prefix)) return err(400, `File content is not a valid .${ext}`);
    await fs.promises.rename(temp, path.join(dir, `source.${ext}`));
    return json({ ok: true, bytes });
  } finally {
    reader.releaseLock();
    await fs.promises.rm(temp, { force: true });
  }
}

/** Owner only: the original uploaded file, so the slide viewer can draw the real slide (no AI, no cost). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  const { id } = await ctx.params;
  if (!isUserLecture(id) || !getMeta(id, v)) return err(404, "Lecture not found");
  const file = path.join(userDir(v.user.id), id, "source.pdf");
  if (!fs.existsSync(file)) return err(404, "No original PDF stored for this lecture");
  const buf = await fs.promises.readFile(file);
  return new Response(new Uint8Array(buf), { headers: { "content-type": "application/pdf", "cache-control": "private, max-age=3600" } });
}
