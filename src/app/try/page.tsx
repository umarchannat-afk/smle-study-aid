import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * Landing CTA target. The public site lets a visitor pick a file before signing up; this local build
 * has no guest pipeline, so the button sends people to the real next step instead of a dead page.
 */
export default async function TryPage() {
  const viewer = await getViewer();
  redirect(viewer ? "/upload" : "/signup?next=/upload");
}
