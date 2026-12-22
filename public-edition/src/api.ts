/**
 * The app's own addresses (/api/…) without a server: the page calls the same route code directly in the browser.
 * Every other request leaves the browser unchanged; the page's security policy lists the few sites it may reach.
 */
import path from "node:path";
import { getMeta, userDir } from "@/lib/content/store";
import { ME, getViewer } from "./shims/session";
import { hydrate, dehydrate, putSource, getSource } from "./storage";

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Response | Promise<Response>;
type Module = Partial<Record<string, unknown>>;
const json = (data: unknown, status = 200) => Response.json(data, { status });

const SIGNATURE: Record<string, number[]> = { pdf: [0x25, 0x50, 0x44, 0x46], pptx: [0x50, 0x4b], docx: [0x50, 0x4b], png: [0x89, 0x50], jpg: [0xff, 0xd8], jpeg: [0xff, 0xd8], webp: [0x52, 0x49, 0x46, 0x46] };
/** The original slides stay in the browser's database, so the slide viewer can draw them. */
const source: Module = {
  async PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
    const { id } = await ctx.params;
    if (!getMeta(id, await getViewer())) return json({ error: "Lecture not found" }, 404);
    const ext = (new URL(req.url).searchParams.get("ext") ?? "pdf").toLowerCase();
    const file = await req.blob();
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (!SIGNATURE[ext]?.every((b, i) => head[i] === b)) return json({ error: "Unsupported file type" }, 400);
    const saved = await putSource(path.join(userDir(ME), id, `source.${ext}`), file);
    return saved ? json({ ok: true, bytes: file.size }) : json({ error: "This browser has no more room for files." }, 507);
  },
  async GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
    const { id } = await ctx.params;
    const file = await getSource(path.join(userDir(ME), id, "source.pdf"));
    return file ? new Response(file, { headers: { "content-type": "application/pdf" } }) : json({ error: "No original PDF stored for this lecture" }, 404);
  },
};
/** Working files are loaded first, because "regenerate" moves them. */
const generate = async (): Promise<Module> => {
  const m = await import("@/app/api/generate/route");
  return {
    GET: m.GET,
    async POST(req: Request) {
      const body = (await req.clone().json().catch(() => null)) as { jobId?: string; lectureId?: string } | null;
      const { getJob } = await import("@/lib/ai/jobs");
      const lecture = body?.jobId ? getJob(body.jobId, ME)?.lectureId : body?.lectureId;
      if (!lecture) return m.POST(req);
      const dir = path.join(userDir(ME), lecture);
      await hydrate(dir);
      try { return await m.POST(req); } finally { dehydrate(dir); }
    },
  };
};
const ROUTES: [string, () => Promise<Module> | Module][] = [
  ["/api/generate", generate],
  ["/api/lectures", () => import("@/app/api/lectures/route")],
  ["/api/lectures/open-guide", () => import("@/app/api/lectures/open-guide/route")],
  ["/api/lectures/:id", () => import("@/app/api/lectures/[id]/route")],
  ["/api/lectures/:id/flashcards", () => import("@/app/api/lectures/[id]/flashcards/route")],
  ["/api/lectures/:id/questions", () => import("@/app/api/lectures/[id]/questions/route")],
  ["/api/lectures/:id/related", () => import("@/app/api/lectures/[id]/related/route")],
  ["/api/lectures/:id/osce", () => import("@/app/api/lectures/[id]/osce/route")],
  ["/api/lectures/:id/saudi", () => import("@/app/api/lectures/[id]/saudi/route")],
  ["/api/lectures/:id/sim", () => import("@/app/api/lectures/[id]/sim/route")],
  ["/api/lectures/:id/share", () => import("@/app/api/lectures/[id]/share/route")],
  ["/api/lectures/:id/source", () => source],
  ["/api/lectures/:id/translation", () => import("@/app/api/lectures/[id]/translation/route")],
  ["/api/lectures/:id/translation/all", () => import("@/app/api/lectures/[id]/translation/all/route")],
  ["/api/tutor", () => import("@/app/api/tutor/route")],
  ["/api/qbank", () => import("@/app/api/qbank/route")],
  ["/api/progress", () => import("@/app/api/progress/route")],
  ["/api/auth/me", () => import("@/app/api/auth/me/route")],
];
function match(pathname: string) {
  const parts = pathname.split("/");
  for (const [pattern, mod] of ROUTES) {
    const want = pattern.split("/");
    if (want.length !== parts.length || !want.every((w, i) => w.startsWith(":") || w === parts[i])) continue;
    return { mod, params: Object.fromEntries(want.flatMap((w, i) => (w.startsWith(":") ? [[w.slice(1), decodeURIComponent(parts[i])]] : []))) };
  }
  return null;
}

async function answer(url: URL, init: RequestInit): Promise<Response> {
  const hit = match(url.pathname);
  const method = (init.method ?? "GET").toUpperCase();
  if (!hit) return json({ error: "Not part of this edition" }, 404);
  const handler = ((await hit.mod()) as Module)[method] as Handler | undefined;
  if (!handler) return json({ error: "Method not allowed" }, 405);
  const { signal, ...rest } = init;
  const work = (async () => {
    try {
      return await handler(new Request(url, { ...rest, method }), { params: Promise.resolve(hit.params) });
    } catch (e) {
      console.error("[app]", url.pathname, e);
      return json({ error: (e as Error).message || "Something went wrong." }, 500);
    }
  })();
  if (!signal) return work;
  if (signal.aborted) throw signal.reason;
  return Promise.race([work, new Promise<never>((_, no) => signal.addEventListener("abort", () => no(signal.reason), { once: true }))]);
}

export function installApi() {
  const outside = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href);
    if (url.origin === location.origin && url.pathname.startsWith("/api/")) return answer(url, init);
    if (url.origin === location.origin || !init.headers) return outside(input, init);
    // the shared code introduces itself to reference sites; a browser does that by itself and would need permission for the extra header
    const headers = new Headers(init.headers);
    headers.delete("user-agent");
    return outside(input, { ...init, headers });
  };
}
