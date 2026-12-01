import { getViewer } from "@/lib/auth/session";
import { getExtraction, listLectures } from "@/lib/content/store";
import { passages, related } from "@/lib/content/lecture-evidence";

export async function GET(_: Request, ctx: { params: Promise<{id:string}> }) {
  const viewer = await getViewer();
  if (!viewer) return new Response(null, { status: 401 });
  const { id } = await ctx.params;
  const source = getExtraction(id, viewer);
  if (!source) return new Response(null, {status:404});
  const others = listLectures(viewer).filter(l => l.id !== id).map(l => ({
    id:l.id, title:l.title, passages:passages(getExtraction(l.id, viewer)?.pages ?? [])
  }));
  return Response.json(related(passages(source.pages), others), {headers:{"Cache-Control":"private, no-store"}});
}
