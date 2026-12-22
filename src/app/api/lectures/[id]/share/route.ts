import { getViewer } from "@/lib/auth/session";
import { packGuide, ShareError } from "@/lib/content/share";
import { err } from "@/lib/api";

/** The finished guide of one lecture as a file for classmates. No AI. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  const { id } = await ctx.params;
  try {
    const { name, bytes } = await packGuide(id, v);
    return new Response(bytes as BodyInit, { headers: { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="guide.mednexus"; filename*=UTF-8''${encodeURIComponent(name)}`, "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof ShareError) return err(e.status, e.message);
    throw e;
  }
}
