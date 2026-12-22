/** Shows the app's own pages (src/app). On a server Next.js runs them; here their functions run in the browser. */
import type { ReactNode } from "react";
import { getViewer, type Viewer } from "./shims/session";
import { NotFound, Redirect } from "./shims/next-navigation";
import { hasKey } from "./key";
import { go, type Place } from "./location";
import { listLectures } from "@/lib/content/store";

type Context = { params: Promise<Record<string, string>>; searchParams: Promise<Record<string, string>> };
type Title = { title?: unknown };
type Module = { default: (c: never) => ReactNode | Promise<ReactNode>; metadata?: Title; generateMetadata?: (c: never) => Promise<Title> };
export type Shown = { path: string; title: string; element: ReactNode; bare?: boolean };

const PAGES: [string, () => Promise<Module>][] = [
  ["/dashboard", () => import("@/app/(app)/dashboard/page")],
  ["/lectures", () => import("@/app/(app)/lectures/page")],
  ["/lectures/:id", () => import("@/app/(app)/lectures/[id]/page")],
  ["/upload", () => import("@/app/(app)/upload/page")],
  ["/revision", () => import("@/app/(app)/revision/page")],
  ["/atlas", () => import("@/app/(app)/atlas/page")],
  ["/games", () => import("@/app/(app)/games/page")],
  ["/keywords", () => import("@/app/(app)/keywords/page")],
  ["/flashcards", () => import("@/app/(app)/flashcards/page")],
  ["/qbank", () => import("@/app/(app)/qbank/page")],
  ["/clinical", () => import("@/app/(app)/clinical/page")],
  ["/tutor", () => import("@/app/(app)/tutor/page")],
  ["/twin", () => import("@/app/(app)/twin/page")],
  ["/weaknesses", () => import("@/app/(app)/weaknesses/page")],
  ["/smle", () => import("@/app/(app)/smle/page")],
  ["/progress", () => import("@/app/(app)/progress/page")],
];
/** Pages of this edition. */
const OWN: Record<string, (v: Viewer) => Promise<Omit<Shown, "path">>> = {
  "/": async (v) => {
    if (hasKey() || listLectures(v).length) throw new Redirect("/dashboard");
    const { default: Welcome } = await import("./pages/Welcome");
    return { title: "", element: <Welcome />, bare: true };
  },
  "/key": async () => { const { default: Key } = await import("./pages/Key"); return { title: "Your free AI key", element: <Key /> }; },
  "/settings": async (v) => { const { default: Settings } = await import("./pages/Settings"); return { title: "Settings", element: <Settings user={v.user} /> }; },
  "/privacy": async () => { const { default: Privacy } = await import("./pages/Privacy"); return { title: "Privacy", element: <Privacy /> }; },
  "/sample": async () => { const { SamplePage } = await import("./pages/Extras"); return { title: "Sample lecture", element: <SamplePage /> }; },
  "/patient-room": async () => { const { PatientRoomPage } = await import("./pages/Extras"); return { title: "Arabic Patient Room", element: <PatientRoomPage /> }; },
};
/** Addresses of the server edition that shared components still link to. */
const ELSEWHERE: Record<string, string> = { "/signup": "/key", "/login": "/", "/pricing": "/", "/onboarding": "/settings", "/demo": "/sample", "/judge": "/sample" };

function find(path: string) {
  const parts = path.split("/");
  for (const [pattern, load] of PAGES) {
    const want = pattern.split("/");
    if (want.length === parts.length && want.every((w, i) => w.startsWith(":") || w === parts[i]))
      return { load, params: Object.fromEntries(want.flatMap((w, i) => (w.startsWith(":") ? [[w.slice(1), parts[i]]] : []))) };
  }
  return null;
}

/** The page at this address, or null when the address leads to another one. */
export async function open(place: Place): Promise<Shown | null> {
  const { path } = place;
  try {
    const viewer = (await getViewer())!;
    if (ELSEWHERE[path]) throw new Redirect(ELSEWHERE[path]);
    if (OWN[path]) return { path, ...(await OWN[path](viewer)) };
    const hit = find(path);
    if (!hit) throw new NotFound(path);
    const page = await hit.load();
    const context = { params: Promise.resolve(hit.params), searchParams: Promise.resolve(Object.fromEntries(new URLSearchParams(place.query))) } satisfies Context as never;
    const element = await page.default(context);
    return { path, element, title: String((page.generateMetadata ? await page.generateMetadata(context) : page.metadata)?.title ?? "") };
  } catch (e) {
    if (e instanceof Redirect) { go(e.to, { replace: true }); return null; }
    const { NotFoundPage, Trouble } = await import("./pages/Trouble");
    if (e instanceof NotFound) return { path, title: "Not found", element: <NotFoundPage /> };
    console.error(e);
    return { path, title: "Problem", element: <Trouble error={e as Error} /> };
  }
}
