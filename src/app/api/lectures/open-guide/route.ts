import { canUpload, getViewer } from "@/lib/auth/session";
import { MAX_PACKED, openGuide, ShareError } from "@/lib/content/share";
import { clientIp, limited } from "@/lib/ratelimit";
import { err, json } from "@/lib/api";

/** Adds a guide file from a classmate to the library. No AI. */
export async function POST(req: Request) {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  if (!canUpload(v.user)) return err(403, "New lecture uploads are paused for now. All existing lectures stay available.");
  const rl = limited("upload", `u:${v.user.id}`, `ip:${clientIp(req)}`);
  if (rl) return rl;
  if (Number(req.headers.get("content-length") ?? 0) > MAX_PACKED) return err(413, "This guide file is too large.");
  try {
    return json({ ok: true, ...(await openGuide(new Uint8Array(await req.arrayBuffer()), v)) });
  } catch (e) {
    if (e instanceof ShareError) return err(e.status, e.message);
    throw e;
  }
}
