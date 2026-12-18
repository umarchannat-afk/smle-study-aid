/**
 * Read-only stand-in for the app's API while the public demo is open.
 *
 * The study guide components call `/api/...` (premium flashcards and questions, the tutor, narration).
 * On /demo those calls are answered here, in the browser, from the pre-generated static lecture:
 * no request reaches the server, no AI provider is called, no quota is used and no data can be written.
 * Anything this file does not recognise gets an honest "not in the demo" answer instead of a network call.
 */
import type { ClinicalMCQ, Flashcard, MCQ, StudyContent } from "@/lib/schema/lecture";
import { offlineAnswer, type TutorAction } from "@/lib/tutor-core";
import { DEMO_DATA, DEMO_LECTURE_ID } from "./demo-lecture";
import { DEMO_CASES } from "./demo-cases";
import { DEMO_SIMS } from "./demo-sim";
import { DEMO_OSCE } from "./demo-osce";
import { DEMO_SAUDI } from "./demo-saudi";

export type DemoPractice = { flashcards: Flashcard[]; mcqs: MCQ[]; clinical: ClinicalMCQ[] };

/** GET a static demo file with a timeout and two retries; one shared promise per file, so no duplicate requests. */
const cache = new Map<string, Promise<unknown>>();
export function getDemoJson<T>(url: string): Promise<T> {
  let p = cache.get(url) as Promise<T> | undefined;
  if (!p) {
    p = (async () => {
      let last: unknown;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const r = await fetchOriginal(url, { signal: AbortSignal.timeout(20_000) });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return (await r.json()) as T;
        } catch (e) {
          last = e;
          await new Promise((res) => setTimeout(res, 600 * (attempt + 1)));
        }
      }
      throw last;
    })();
    cache.set(url, p);
    p.catch(() => cache.delete(url)); // a later retry starts fresh
  }
  return p;
}
export const loadPractice = () => getDemoJson<DemoPractice>(DEMO_DATA.practice);

let fetchOriginal: typeof fetch = (...a) => fetch(...a);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
export const DEMO_TUTOR_LABEL = "demo: no live AI";
const ACTIONS = new Set<TutorAction>(["ask", "beginner", "why", "memorize", "compare", "source", "diagram", "clinical", "harder", "wrong", "brief"]);

async function readBody(init?: RequestInit): Promise<Record<string, unknown>> {
  try { return typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : {}; } catch { return {}; }
}

/** Exported for tests: answers one API call the way the demo does. */
export async function demoResponse(url: URL, method: string, init: RequestInit | undefined, study: StudyContent): Promise<Response> {
  const p = url.pathname.replace(/\/+$/, "").split("/").slice(2); // drop "", "api"
  if (p[0] === "lectures" && p[1] === DEMO_LECTURE_ID && method === "GET") {
    if (p[2] === "cases") return json({ cases: DEMO_CASES });
    if (p[2] === "sim") return json({ sims: DEMO_SIMS });
    if (p[2] === "osce") return json({ stations: DEMO_OSCE });
    if (p[2] === "saudi") return json({ lens: DEMO_SAUDI });
    if (p[2] === "flashcards") return json({ flashcards: (await loadPractice()).flashcards });
    if (p[2] === "questions") { const x = await loadPractice(); return json({ mcqs: x.mcqs, clinical: x.clinical }); }
  }
  if (p[0] === "tutor") {
    if (method === "GET") return json({ history: [] }); // nothing is stored for demo visitors
    const b = await readBody(init);
    const action = String(b.action ?? "ask");
    if (action === "simplify") return json({}); // the slide uses its own pre-generated plain-English version
    const a = offlineAnswer(study, ACTIONS.has(action as TutorAction) ? (action as TutorAction) : "ask", String(b.q ?? ""));
    return json({ ...a, label: a.supported ? `${a.label} · ${DEMO_TUTOR_LABEL}` : a.label, images: [], imageStatus: "unavailable" });
  }
  if (p[0] === "tts") return json({ error: "Narration uses this device's own voices in the demo." }, 404);
  return json({ error: "This action needs the full app. The demo is read-only and never changes any data." }, 503);
}

/** Route same-origin `/api/*` calls to {@link demoResponse} while the demo is mounted. Returns the uninstall function. */
export function installDemoApi(study: StudyContent): () => void {
  const real = window.fetch.bind(window);
  fetchOriginal = real;
  const demoFetch: typeof fetch = async (input, init) => {
    const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) return real(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    return demoResponse(url, method, init, study);
  };
  window.fetch = demoFetch;
  return () => { if (window.fetch === demoFetch) window.fetch = real; };
}

/** Anki-ready CSV (front, back, tags) built from the demo flashcards: the app's export link would otherwise need a server. */
export function ankiCsv(cards: Flashcard[]): string {
  const cell = (s: string) => `"${s.replace(/"/g, '""').replace(/\r?\n/g, "<br>")}"`;
  return cards.map((c) => [cell(c.front), cell(`${c.back}${c.explanation ? `<br><br>${c.explanation}` : ""}`), cell(`MedNexus ${c.topic.replace(/\s+/g, "_")}`)].join(",")).join("\n");
}
