/**
 * Med Nexus guest trial backend (Cloudflare Pages Functions + D1).
 * - signed anonymous guest session (cookie), Turnstile, per-guest / per-IP / site-wide daily limits
 * - one lecture per guest, reserved atomically; failed lectures release the allowance
 * - generation runs section by section (one AI call per request), saved in D1, so it resumes after interruptions
 * - only free AI routes (Gemini free tier, Groq free); keys are server secrets, never sent to the browser
 */
import { ACTIVITY_BATCHES, SYSTEM, T, lectureBlock } from "../../src/lib/ai/prompts";
import { Activity as ActivitySchema, ClinicalMCQ, Concept, Diagram, Flashcard, Interlink, Keyword, LoopAnim, MCQ, PageExplanation, Summaries, hintRevealsAnswer, completeSlideRecall, recallTargets, recallCoverageProblem } from "../../src/lib/schema/lecture";
import { cleanMath } from "../../src/lib/text/math";
import { CASES_PROMPT, cleanCases } from "../../src/lib/schema/cases";
import { SIM_PROMPT, cleanSims } from "../../src/lib/schema/sim";
import { OSCE_PLAN_PROMPT, cleanOsce, cleanPlan, mergeOsce, osceStationPrompt, type OsceOutline } from "../../src/lib/schema/osce";
import { SAUDI_PROMPT, cleanSaudi } from "../../src/lib/schema/saudi";
import { repairJson, salvageItems } from "../../src/lib/ai/json-repair";
import { findTrustedMedicalImages } from "../../src/lib/media/trusted-image";
import { isAdministrativeStudyTerm, isStudySlide, stripExcludedStudyMaterial } from "../../src/lib/content/slide-filter";

type D1 = { prepare(q: string): { run(): Promise<{ meta: { changes: number } }>; bind(...v: unknown[]): { run(): Promise<{ meta: { changes: number } }>; first<T = Record<string, unknown>>(): Promise<T | null>; all<T = Record<string, unknown>>(): Promise<{ results: T[] }> }; first<T = Record<string, unknown>>(): Promise<T | null>; all<T = Record<string, unknown>>(): Promise<{ results: T[] }> }; batch(s: unknown[]): Promise<unknown> };
type Env = Record<string, string | undefined> & { DB: D1 };
type Page = { n: number; text: string; emphasis: string[]; needsReview?: boolean; reviewReason?: string | null };
type Ctx = { request: Request; env: Env; params: { path?: string[] } };
type TranslationEntry = { section: string; itemId: string; value: unknown };

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
const num = (env: Env, k: string, d: number) => Number(env[k] ?? d) || d;
const now = () => Date.now();
const day = () => new Date().toISOString().slice(0, 10);
const b64url = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function hmac(secret: string, msg: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg)));
}
async function guestFrom(req: Request, env: Env): Promise<string | null> {
  const m = (req.headers.get("cookie") ?? "").match(/(?:^|;\s*)mn_g=([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)/);
  if (!m || !env.SESSION_SECRET) return null;
  return (await hmac(env.SESSION_SECRET, m[1])) === m[2] ? m[1] : null;
}
async function cookieFor(env: Env, id: string) {
  return `mn_g=${id}.${await hmac(env.SESSION_SECRET!, id)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}`;
}
async function bump(env: Env, k: string) {
  const r = await env.DB.prepare("INSERT INTO counters (k, n) VALUES (?, 1) ON CONFLICT(k) DO UPDATE SET n = n + 1 RETURNING n").bind(k).first<{ n: number }>();
  return r?.n ?? 1;
}
async function count(env: Env, k: string) {
  return (await env.DB.prepare("SELECT n FROM counters WHERE k = ?").bind(k).first<{ n: number }>())?.n ?? 0;
}
function deepClean<X>(x: X): X {
  if (typeof x === "string") return cleanMath(x) as X;
  if (Array.isArray(x)) return x.map(deepClean) as X;
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, deepClean(v)])) as X;
  return x;
}
export function parseJson(text: string): Record<string, unknown> | unknown[] | null {
  const s = text.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  try { return JSON.parse(s); } catch { /* try the outermost object */ }
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  const body = a >= 0 && b > a ? s.slice(a, b + 1) : s;
  try { return JSON.parse(body); } catch { /* repair below */ }
  // Medical text often carries LaTeX-like or stray backslashes ("\alpha", "\%"), which are invalid JSON escapes:
  // one such character used to throw away a whole 4-slide answer and regenerate it.
  const escaped = body.replace(/\\(["\\/bfnrtu]?)/g, (m, c: string) => (c ? m : "\\\\"));
  try { return JSON.parse(escaped.replace(/,\s*([}\]])/g, "$1")); } catch { /* deeper repair below */ }
  // raw line breaks inside strings, comments, text after the object, an answer cut off mid-way (closed after the last complete value)
  try { return JSON.parse(repairJson(escaped.slice(Math.max(0, escaped.indexOf("{"))))); } catch { return null; }
}

/* ------------------------------ free AI providers ------------------------------ */
class RateLimited extends Error {}
const TRANSIENT = /: (?:429|5\d\d|timeout)$/;
/** Each claim costs 1 attempt and bad content 1 more: bad content fails a section after 3 tries, a busy provider after 6. */
const MAX_ATTEMPTS = 6;
async function ai(env: Env, system: string, content: string, maxTokens: number, preferStrong = false): Promise<{ text: string; model: string }> {
  const errors: string[] = [];
  // Hard time budget, under the 130 s section claim: a stalled provider must never hang the request
  // (the learner's page would wait forever and a second step could start on the same lecture).
  const deadline = Date.now() + 115_000; // long sections on the stronger model can take over a minute
  const budget = () => Math.min(100_000, deadline - Date.now());
  const timed = async (url: string, init: RequestInit): Promise<Response | null> => {
    if (budget() < 8_000) return null;
    try { return await fetch(url, { ...init, signal: AbortSignal.timeout(budget()) }); } catch { return null; }
  };
  // free Gemini models in order: fast model first, then the second free model when the first is overloaded
  const geminiModels = [env.AI_MODEL ?? "gemini-3.5-flash-lite", env.AI_MODEL_FALLBACK ?? "gemini-3.8-flash"];
  if (preferStrong) geminiModels.reverse(); // a section that already failed once goes to the stronger model first
  for (const model of env.GEMINI_API_KEY ? geminiModels : []) {
    const r = await timed(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY! },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: content }] }], // Gemini's thinking tokens count against maxOutputTokens: the old tight caps cut the JSON off
      // mid-answer ("unparsable"), so allow 3x. Only tokens actually generated are used.
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: Math.min(65_536, maxTokens * 3), temperature: 0.4 } }),
    });
    if (!r) { errors.push(`${model}: timeout`); continue; }
    if (r.ok) {
      const j = (await r.json()) as { candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[] };
      const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      if (j.candidates?.[0]?.finishReason === "MAX_TOKENS") { errors.push(`${model}: cut off at the output limit`); continue; }
      if (text) return { text, model };
      errors.push(`${model}: empty`);
    } else errors.push(`${model}: ${r.status}`);
  }
  if (env.GROQ_API_KEY && content.length < 24000) { // Groq free tier has small per-minute token limits
    const model = env.GROQ_MODEL ?? "llama-3.3-70b-versatile";
    const r = await timed("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${env.GROQ_API_KEY}` },
      body: JSON.stringify({ model, messages: [{ role: "system", content: system }, { role: "user", content }], response_format: { type: "json_object" }, max_tokens: Math.min(maxTokens, 8000), temperature: 0.4 }),
    });
    if (!r) errors.push("groq: timeout");
    else if (r.ok) {
      const j = (await r.json()) as { choices?: { message?: { content?: string } }[] };
      const text = j.choices?.[0]?.message?.content ?? "";
      if (text) return { text, model };
      errors.push("groq: empty");
    } else errors.push(`groq: ${r.status}`);
  }
  if (!errors.length) throw new Error("no free AI provider is configured");
  // busy/overloaded/timed-out providers are not the section's fault: retry later without using up a content attempt
  if (errors.every((e) => TRANSIENT.test(e))) throw new RateLimited(errors.join("; "));
  throw new Error(errors.join("; "));
}

/* ------------------------------ generation plan ------------------------------ */
/**
 * Sections in generation order: the overview and slide explanations first (what a student opens first),
 * then the practice sections. Slides go 2 per request: smaller answers come back faster and fail less.
 * Lectures created before this change keep their 4-slide keys (existingKeys), so nothing is regenerated.
 */
export function plan(pages: Page[], existingKeys: string[] = []) {
  const old = existingKeys.some((k) => /^pages:(\d+)-(\d+)$/.test(k) && Number(k.split("-")[1]) - Number(k.slice(6).split("-")[0]) >= 2);
  const size = old ? 4 : 2;
  const chunks: string[] = [];
  for (let i = 0; i < pages.length; i += size) chunks.push(`pages:${pages[i].n}-${pages[Math.min(i + size - 1, pages.length - 1)].n}`);
  return ["overview", ...chunks, "quick", "keywords", "concepts", "mcqs", "clinical", "flashcards", "visuals", ...ACTIVITY_BATCHES.map((_, i) => `activities:${i + 1}`), "final"];
}
function targetsFor(pages: Page[]) {
  const content = pages.filter((p) => isStudySlide(p, pages.length) && p.text.replace(/\s+/g, " ").trim().length > 80).length;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  return {
    content,
    mcq: content >= 12 ? 35 : clamp(content * 4, 6, 35),
    clinical: content >= 12 ? 8 : clamp(Math.floor(content / 2), 2, 8),
    flash: content >= 10 ? 40 : clamp(content * 5, 10, 40),
    keywords: content >= 10 ? 40 : clamp(content * 6, 8, 40),
    concepts: content >= 12 ? 10 : 3,
    diagrams: content >= 10 ? 6 : 3,
    loops: content >= 10 ? 12 : 6,
  };
}
function task(key: string, pages: Page[]): { content: string; expect: string; tokens: number } {
  const studyPages = pages.filter((page) => isStudySlide(page, pages.length));
  const targets = targetsFor(pages);
  const flagged = studyPages.filter((p) => p.needsReview).map((p) => p.n);
  const caution = flagged.length ? `\nOCR review required for source page(s) ${flagged.join(", ")}. Do not guess their contents; mark those page explanations needsReview: true and cite only readable source pages.` : "";
  if (key.startsWith("pages:")) {
    const [a, b] = key.slice(6).split("-").map(Number);
    return { content: `${lectureBlock(studyPages.filter((p) => p.n >= a && p.n <= b).map((page) => ({ ...page, emphasis: page.emphasis.filter((term) => !isAdministrativeStudyTerm(term)) })))}\n${T.pages(studyPages.filter(p => p.n >= a && p.n <= b).map(p => p.n).join(", "))}`, expect: "pages", tokens: 12000 };
  }
  const all = `${lectureBlock(studyPages.map((page) => ({ ...page, emphasis: page.emphasis.filter((term) => !isAdministrativeStudyTerm(term)) })))}${caution}`;
  const t: Record<string, [string, string, number]> = {
    overview: [`Task: return ONLY {"overview":{"summary":string,"objectives":[{"text":string,"pages":[int]}] (at least 3),"topics":[{"id":"t1","name":string,"pages":[int]}] (at least 3)}}. Adapt the topics to this lecture's subject.`, "overview", 3000],
    keywords: [`${T.visuals.replace("(45-90; cover EVERY meaningful emphasized phrase)", `(${targets.keywords}; cover EVERY meaningful emphasized phrase)`) }\nFor this request return ONLY {"keywords":[${targets.keywords} keywords]} (cover the EMPHASIZED phrases first).`, "keywords", 8000],
    quick: [`${T.summaries.replace("(12-20)", `(${Math.min(20, Math.max(5, targets.content))})`).replace("(2-5)", `(${targets.content >= 10 ? "2-5" : "1"})`).replace("(5-8 branches)", `(${targets.content >= 10 ? "5-8" : "3-5"} branches)`).replace("(3-6)", `(${targets.content >= 10 ? "3-6" : "1-3"})`).replace("(6-12)", `(${targets.content >= 10 ? "6-12" : "3-5"})`).replace("(15-30)", `(${targets.content >= 10 ? "15-30" : Math.max(8, targets.content * 2)})`)}\nReturn ONLY the top-level key "summaries" with all 10 complete summary formats.`, "summaries", 12000],
    mcqs: [`${T.mcqs(targets.mcq, 0)}\nCover the most exam-relevant points across the whole lecture.`, "mcqs", 12000],
    concepts: [T.links.replace("10-16 hardest ideas", `${targets.concepts} hardest ideas`).replace("10-16 cross-lecture connections", `${targets.concepts} cross-lecture connections`), "concepts", 6000],
    clinical: [`${T.clinical.replace("with exactly 8 SMLE-style fictional clinical vignettes", `with exactly ${targets.clinical} SMLE-style fictional clinical vignettes`)}\nFor this request, return exactly ${targets.clinical} fictional vignette(s), grounded in the lecture.`, "clinical", 12000],
    flashcards: [`${T.flashcards([]).replace("30-40 unique cards (target 40)", `${targets.flash} unique cards (target ${targets.flash})`)}\nFor this request return exactly ${targets.flash} cards.`, "flashcards", 9000],
    visuals: [`${T.visuals.replace(/, "keywords":\[.*$/s, ".").replace("(6-10, varied kinds", `(${targets.diagrams} diagrams, varied kinds`).replace("(12-16)", `(${targets.loops})`)}\nFor this request return ONLY {"diagrams":[${targets.diagrams} diagrams suited to this subject],"loops":[${targets.loops} looping animations with varied templates]} (no keywords).`, "diagrams", 12000],
    final: [`Task: final exam revision. Return ONLY {"finalRevision":{"mustKnow":[8 short facts],"lastMinute":[5 short tips]}} taken from the lecture.`, "finalRevision", 2000],
  };
  if (key.startsWith("activities:")) {
    const batch = Number(key.split(":")[1]) - 1;
    const types = ACTIVITY_BATCHES[batch] ?? [];
    return { content: `${all}\n${T.activities(types)}`, expect: "activities", tokens: 12000 };
  }
  const [instr, expect, tokens] = t[key];
  return { content: `${all}\n${instr}`, expect, tokens };
}

/** At least this share of a list target must survive validation (invalid items are dropped, never shown). */
const enough = (target: number) => Math.max(1, Math.ceil(target * 0.7));

/** A slide explanation that is complete enough to show for source page p. */
function pageOk(item: Record<string, unknown> | undefined, p: Page): boolean {
  if (!item || typeof item.title !== "string" || !item.title.trim()) return false;
  if (!(item.needsReview === true || (Array.isArray(item.essentials) && item.essentials.length) || (Array.isArray(item.sentences) && item.sentences.length))) return false;
  const parsed = PageExplanation.safeParse(item);
  return parsed.success && !recallCoverageProblem(parsed.data, recallTargets(p.text, p.emphasis));
}

/**
 * Keep every valid item of an AI answer and drop only the invalid ones (previously one weak MCQ or slide
 * threw away the whole answer, which was regenerated up to 3 times). For slides it also returns the source
 * pages that still need an explanation, so only those are requested again.
 */
export function salvage(key: string, value: Record<string, unknown>, pages: Page[]): { value: Record<string, unknown>; missingPages: number[] } {
  const studyPages = pages.filter((page) => isStudySlide(page, pages.length));
  const keep = (k: string, ok: (x: unknown) => boolean) => { if (Array.isArray(value[k])) value[k] = (value[k] as unknown[]).filter(ok); };
  if (key.startsWith("pages:")) {
    const [a, b] = key.slice(6).split("-").map(Number);
    const expected = studyPages.filter((p) => p.n >= a && p.n <= b);
    const got = Array.isArray(value.pages) ? value.pages as Record<string, unknown>[] : [];
    const kept = expected.map((p) => got.find((x) => x?.n === p.n && pageOk(x, p))).filter((x): x is Record<string, unknown> => !!x);
    value.pages = kept;
    return { value, missingPages: expected.filter((p) => !kept.some((x) => x.n === p.n)).map((p) => p.n) };
  }
  keep("keywords", (x) => { const p = Keyword.safeParse(x); return p.success && !isAdministrativeStudyTerm(p.data.term) && p.data.pages.some((n) => studyPages.some((sp) => sp.n === n)); });
  keep("mcqs", (x) => { const p = MCQ.safeParse(x); return p.success && !hintRevealsAnswer(p.data); });
  keep("clinical", (x) => { const p = ClinicalMCQ.safeParse(x); return p.success && !hintRevealsAnswer(p.data); });
  keep("flashcards", (x) => Flashcard.safeParse(x).success);
  keep("concepts", (x) => Concept.safeParse(x).success);
  keep("interlinks", (x) => Interlink.safeParse(x).success);
  keep("diagrams", (x) => Diagram.safeParse(x).success);
  keep("loops", (x) => LoopAnim.safeParse(x).success);
  if (key.startsWith("activities:")) {
    const types = ACTIVITY_BATCHES[Number(key.split(":")[1]) - 1] ?? [];
    keep("activities", (x) => !!x && typeof x === "object" && types.includes(String((x as Record<string, unknown>).type)) && ActivitySchema.safeParse(x).success);
  }
  return { value, missingPages: [] };
}

function sectionProblem(key: string, value: unknown, pages: Page[]): string | null {
  const studyPages = pages.filter((page) => isStudySlide(page, pages.length));
  const targets = targetsFor(pages);
  const obj = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const list = (v: unknown, n: number) => Array.isArray(v) && v.length >= n;
  const text = (v: unknown) => typeof v === "string" && v.trim().length > 0;
  if (key.startsWith("pages:")) {
    const range = key.slice(6).split("-").map(Number), expected = studyPages.filter((p) => p.n >= range[0] && p.n <= range[1]);
    const got = Array.isArray(obj.pages) ? obj.pages as Record<string, unknown>[] : [];
    const gotForStudyPages = got.filter((item) => studyPages.some((page) => page.n === item.n && page.n >= range[0] && page.n <= range[1]));
    const bad = gotForStudyPages.some((item) => { const p = expected.find((x) => x.n === item.n); return !p || !pageOk(item, p); });
    if ((expected.length && !gotForStudyPages.length) || bad) return "not every instructional page has a renderable explanation or an explicit review flag";
  } else if (key === "overview") {
    const x = obj.overview as Record<string, unknown> | undefined;
    if (!x || !text(x.summary) || !list(x.objectives, 3) || !list(x.topics, 3)) return "overview is missing its summary, objectives, or topics";
  } else if (key === "keywords") {
    const expected = targets.keywords;
    if (!list(obj.keywords, enough(expected)) || !(obj.keywords as Record<string, unknown>[]).every((x) => { const parsed = Keyword.safeParse(x); return parsed.success && !isAdministrativeStudyTerm(parsed.data.term) && parsed.data.pages.some((n) => studyPages.some((p) => p.n === n)); })) return `high-yield keywords are incomplete or include lecture housekeeping (need ${expected})`;
  } else if (key === "quick") {
    const x = obj.summaries as Record<string, unknown> | undefined;
    const expectedFiveMinute = Math.min(20, Math.max(5, targets.content));
    const long = targets.content >= 10;
    if (!x || !Summaries.safeParse(x).success || !list(x.master, long ? 2 : 1) || !list(x.fiveMinute, expectedFiveMinute) || !list(x.sixtySecond, 5) || !list(x.comparisonTables, long ? 2 : 1) || !list(x.flowcharts, long ? 2 : 1) || !list(x.mindMap && (x.mindMap as Record<string, unknown>).branches, long ? 5 : 3) || !list(x.mnemonics, long ? 3 : 1) || !list(x.traps, long ? 6 : 3) || !list(x.triggers, long ? 15 : Math.max(8, targets.content * 2)) || !list(x.slideKeywords, pages.length) || pages.some((p) => !(x.slideKeywords as Record<string, unknown>[]).some((r) => r.page === p.n))) return "one or more required revision formats are missing or too short";
  } else if (key === "concepts") {
    if (!list(obj.concepts, enough(targets.concepts)) || !list(obj.interlinks, enough(targets.concepts)) || !(obj.concepts as unknown[]).every((x) => Concept.safeParse(x).success) || !(obj.interlinks as unknown[]).every((x) => Interlink.safeParse(x).success)) return `concept explanations or interlinks are missing (need at least ${targets.concepts} each)`;
  } else if (key === "mcqs") {
    if (!list(obj.mcqs, enough(targets.mcq)) || !(obj.mcqs as unknown[]).every((x) => { const parsed = MCQ.safeParse(x); return parsed.success && !hintRevealsAnswer(parsed.data); })) return `MCQs are incomplete, have invalid answer choices, or reveal answers in hints (need ${targets.mcq})`;
  } else if (key === "clinical") {
    if (!list(obj.clinical, enough(targets.clinical)) || !(obj.clinical as unknown[]).every((x) => { const parsed = ClinicalMCQ.safeParse(x); return parsed.success && !hintRevealsAnswer(parsed.data); })) return `clinical scenarios are incomplete or reveal answers in hints (need ${targets.clinical})`;
  } else if (key === "flashcards") {
    if (!list(obj.flashcards, enough(targets.flash)) || !(obj.flashcards as unknown[]).every((x) => Flashcard.safeParse(x).success)) return `flashcards are incomplete (need ${targets.flash})`;
  } else if (key === "visuals") {
    if (!list(obj.diagrams, enough(targets.diagrams)) || !list(obj.loops, enough(targets.loops)) || !(obj.diagrams as unknown[]).every((x) => Diagram.safeParse(x).success) || !(obj.loops as unknown[]).every((x) => LoopAnim.safeParse(x).success)) return `diagrams or animations are missing (need ${targets.diagrams} diagrams and ${targets.loops} animations)`;
  } else if (key.startsWith("activities:")) {
    const expected = ACTIVITY_BATCHES[Number(key.split(":")[1]) - 1] ?? [];
    const got = Array.isArray(obj.activities) ? obj.activities as Record<string, unknown>[] : [];
    const valid = expected.filter((type) => got.some((x) => x.type === type && ActivitySchema.safeParse(x).success));
    if (valid.length < enough(expected.length)) return `missing or invalid activities: ${expected.filter((type) => !got.some((x) => x.type === type && ActivitySchema.safeParse(x).success)).join(", ")}`;
  } else if (key === "final") {
    const x = obj.finalRevision as Record<string, unknown> | undefined;
    if (!x || !list(x.mustKnow, 8) || !list(x.lastMinute, 5)) return "final revision points are incomplete (need 8 key facts and 5 last-minute tips)";
  }
  return null;
}

function guestTranslationEntries(rows: { key: string; status: string; data: string | null }[]): TranslationEntry[] {
  const data = new Map(rows.filter((r) => r.status === "done" && r.data).map((r) => [r.key, JSON.parse(r.data!) as Record<string, unknown>]));
  const out: TranslationEntry[] = [];
  const add = (section: string, value: unknown, itemId = "") => { if (value != null) out.push({ section, itemId, value }); };
  add("overview", data.get("overview")?.overview);
  for (const p of data.keys()) if (p.startsWith("pages:")) for (const page of (data.get(p)?.pages as Record<string, unknown>[] ?? [])) add("pages", page, String(page.n));
  const summaries = data.get("quick")?.summaries as Record<string, unknown> | undefined;
  if (summaries) for (const [key, value] of Object.entries(summaries)) add(`summary:${key}`, value);
  const concepts = data.get("concepts"); if (concepts) add("conceptsAndInterlinks", { concepts: concepts.concepts, interlinks: concepts.interlinks });
  const visuals = data.get("visuals"); if (visuals) add("atlas", { diagrams: visuals.diagrams, loops: visuals.loops });
  add("keywords", data.get("keywords")?.keywords);
  add("finalRevision", data.get("final")?.finalRevision);
  for (const part of ACTIVITY_BATCHES.map((_, i) => data.get(`activities:${i + 1}`)).filter(Boolean)) for (const activity of (part!.activities as Record<string, unknown>[] ?? [])) add("activity", activity, String(activity.id ?? ""));
  for (const card of (data.get("flashcards")?.flashcards as Record<string, unknown>[] ?? [])) add("flashcard", card, String(card.id ?? ""));
  for (const item of (data.get("mcqs")?.mcqs as Record<string, unknown>[] ?? [])) add("mcq", item, String(item.id ?? ""));
  for (const item of (data.get("clinical")?.clinical as Record<string, unknown>[] ?? [])) add("clinical", item, String(item.id ?? ""));
  return out;
}

function sameStructure(source: unknown, target: unknown, key = ""): boolean {
  const fixed = new Set(["id", "type", "pages", "page", "n", "answer", "correct", "isTrue", "format", "template", "difficulty", "kind", "provenance", "priority", "group", "direction", "code", "seconds", "diagramId", "occlude", "clinical", "highlighted", "needsReview"]);
  if (Array.isArray(source)) return Array.isArray(target) && source.length === target.length && source.every((x, i) => sameStructure(x, target[i], key));
  if (source && typeof source === "object") {
    if (!target || typeof target !== "object" || Array.isArray(target)) return false;
    const a = Object.keys(source as object).sort(), b = Object.keys(target as object).sort();
    return a.join("\0") === b.join("\0") && a.every((k) => sameStructure((source as Record<string, unknown>)[k], (target as Record<string, unknown>)[k], k));
  }
  if (typeof source !== typeof target) return false;
  if (fixed.has(key)) return JSON.stringify(source) === JSON.stringify(target);
  if (typeof source === "string") {
    if (!/[A-Za-z]{3,}/.test(source) || /^[A-Z0-9_ -]+$/.test(source)) return true;
    const ar = String(target);
    if (!/[\u0600-\u06FF]/.test(ar) || (source.length > 40 && ar.length < source.length * 0.25)) return false;
    const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/٫/g, ".");
    return (source.match(/\d+(?:\.\d+)?/g) ?? []).every((n) => digits(ar).includes(n));
  }
  return Object.is(source, target);
}

async function ensureTranslationTable(env: Env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS guest_translations (lecture_id TEXT NOT NULL, section TEXT NOT NULL, item_id TEXT NOT NULL DEFAULT '', data TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (lecture_id, section, item_id))").run();
}

async function translationStatus(env: Env, lec: { id: string }, bundle: boolean) {
  const rows = await env.DB.prepare("SELECT key, status, data FROM sections WHERE lecture_id = ? ORDER BY ord").bind(lec.id).all<{ key: string; status: string; data: string | null }>();
  const entries = guestTranslationEntries(rows.results);
  const requiredSources = plan(JSON.parse((await env.DB.prepare("SELECT pages FROM lectures WHERE id = ?").bind(lec.id).first<{ pages: string }>())?.pages ?? "[]") as Page[], rows.results.map((r) => r.key));
  const sourceComplete = requiredSources.length > 0 && requiredSources.every((key) => rows.results.some((r) => r.key === key && r.status === "done" && !!r.data));
  const cachedRows = (await env.DB.prepare("SELECT section, item_id, data FROM guest_translations WHERE lecture_id = ?").bind(lec.id).all<{ section: string; item_id: string; data: string }>()).results;
  const cache = new Map(cachedRows.map((r) => [`${r.section}|${r.item_id}`, JSON.parse(r.data) as unknown]));
  const groups: Record<string, { total: number; translated: number; complete: boolean }> = {};
  for (const e of entries) {
    const g = groups[e.section] ?? (groups[e.section] = { total: 0, translated: 0, complete: false });
    g.total++;
    if (cache.has(`${e.section}|${e.itemId}`)) g.translated++;
  }
  for (const g of Object.values(groups)) g.complete = g.translated === g.total;
  const translated = entries.filter((e) => cache.has(`${e.section}|${e.itemId}`)).length;
  const result: Record<string, unknown> = { coverage: { total: entries.length, translated, complete: sourceComplete && entries.length > 0 && translated === entries.length, sourceComplete, sections: groups }, job: { status: sourceComplete && entries.length > 0 && translated === entries.length ? "done" : "paused", current: null, progress: {}, failures: 0 } };
  if (bundle) {
    const take = (section: string) => entries.filter((e) => e.section === section).map((e) => cache.get(`${e.section}|${e.itemId}`));
    const slides = take("pages") as unknown[];
    const games = take("activity") as unknown[];
    result.bundle = {
      overview: take("overview")[0], slides,
      summaries: Object.fromEntries(Object.keys(groups).filter((k) => k.startsWith("summary:")).map((k) => [k.slice(8), take(k)[0]])),
      concepts: take("conceptsAndInterlinks")[0], atlas: take("atlas")[0], keywords: take("keywords")[0], final: take("finalRevision")[0],
      games, flashcards: take("flashcard"), mcqs: take("mcq"), clinical: take("clinical"),
    };
  }
  return result;
}

async function translateGuest(ctx: Ctx, body: { lectureId?: string; section?: string; itemId?: string }) {
  const { env, request } = ctx;
  const lec = await lectureFor(env, await guestFrom(request, env), body.lectureId ?? null);
  if (!lec) return json({ error: "Lecture not found or expired." }, 404);
  await ensureTranslationTable(env);
  const rows = (await env.DB.prepare("SELECT key, status, data FROM sections WHERE lecture_id = ? ORDER BY ord").bind(lec.id).all<{ key: string; status: string; data: string | null }>()).results;
  const entries = guestTranslationEntries(rows);
  const entry = entries.find((e) => e.section === body.section && e.itemId === (body.itemId ?? ""));
  if (!entry) return json({ error: "This section is not ready to translate yet." }, 409);
  const cached = await env.DB.prepare("SELECT data FROM guest_translations WHERE lecture_id = ? AND section = ? AND item_id = ?").bind(lec.id, entry.section, entry.itemId).first<{ data: string }>();
  if (cached) return json({ translated: JSON.parse(cached.data), status: "cached" });
  if (env.AI_PAUSED === "1") return json({ error: "Arabic translation is paused right now. Your English study guide is still available." }, 503);
  const used = await count(env, `translation:${lec.id}`), limit = Math.min(180, Math.max(160, lec.page_count + 130));
  if (used >= limit || (await count(env, `ai:${day()}`)) >= num(env, "DAILY_AI_REQUESTS", 600)) return json({ error: "The free Arabic translation limit is reached. Your English study guide is still available." }, 429);
  await bump(env, `translation:${lec.id}`); await bump(env, `ai:${day()}`);
  try {
    const prompt = "Translate the human-readable English prose in this JSON into clear Modern Standard Arabic for a medical student. Preserve JSON shape, array order, identifiers, source page numbers, medical facts, answer indices, enum values and all numbers. Keep standard English medical terms alongside Arabic explanations. Do not add or omit fields. Return only valid JSON.";
    const result = await ai(env, prompt, JSON.stringify(entry.value), 12000);
    const translated = parseJson(result.text);
    if (!translated || !sameStructure(entry.value, translated)) throw new Error("The translation did not preserve the study structure, identifiers, answers, or Arabic text.");
    await env.DB.prepare("INSERT OR REPLACE INTO guest_translations (lecture_id, section, item_id, data, updated) VALUES (?, ?, ?, ?, ?)").bind(lec.id, entry.section, entry.itemId, JSON.stringify(deepClean(translated)), now()).run();
    return json({ translated: deepClean(translated), status: "generated" });
  } catch (e) {
    return json({ error: String((e as Error).message).slice(0, 180) }, 422);
  }
}

/* ------------------------------ handlers ------------------------------ */
async function lectureFor(env: Env, guest: string | null, id: string | null) {
  if (!guest || !id) return null;
  return env.DB.prepare("SELECT * FROM lectures WHERE id = ? AND guest_id = ? AND expires > ?").bind(id, guest, now()).first<{ id: string; title: string; page_count: number; pages: string; created: number; expires: number }>();
}

/** The guest's current lecture id, or null. A lecture that expired or was deleted frees the free-trial slot. */
async function activeLecture(env: Env, guest: string): Promise<string | null> {
  const g = await env.DB.prepare("SELECT lecture_id FROM guests WHERE id = ?").bind(guest).first<{ lecture_id: string | null }>();
  if (!g?.lecture_id) return null;
  const alive = await env.DB.prepare("SELECT id FROM lectures WHERE id = ? AND expires > ?").bind(g.lecture_id, now()).first<{ id: string }>();
  if (alive) return g.lecture_id;
  await env.DB.prepare("UPDATE guests SET lecture_id = NULL WHERE id = ? AND lecture_id = ?").bind(guest, g.lecture_id).run();
  return null;
}
async function deleteLecture(env: Env, id: string) {
  await ensureTranslationTable(env);
  await env.DB.prepare("DELETE FROM guest_translations WHERE lecture_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM sections WHERE lecture_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM guest_cases WHERE lecture_id = ?").bind(id).run().catch(() => {}); // table exists once cases were made
  await env.DB.prepare("DELETE FROM guest_sims WHERE lecture_id = ?").bind(id).run().catch(() => {});
  await env.DB.prepare("DELETE FROM guest_osce WHERE lecture_id = ?").bind(id).run().catch(() => {});
  await env.DB.prepare("DELETE FROM guest_saudi WHERE lecture_id = ?").bind(id).run().catch(() => {});
  await env.DB.prepare("DELETE FROM lectures WHERE id = ?").bind(id).run();
  await env.DB.prepare("UPDATE guests SET lecture_id = NULL WHERE lecture_id = ?").bind(id).run();
}

async function start(ctx: Ctx) {
  const { request: req, env } = ctx;
  if (env.GUEST_ENABLED === "0" || env.AI_PAUSED === "1") return json({ error: "New guest lectures are paused right now. The prepared demo is still available.", demo: true }, 503);
  if (!env.GEMINI_API_KEY && !env.GROQ_API_KEY) return json({ error: "Live AI generation is not configured yet. The prepared demo is still available.", demo: true }, 503);
  const b = (await req.json().catch(() => null)) as { title?: unknown; pages?: unknown; consent?: unknown; turnstile?: unknown; replace?: unknown } | null;
  const maxPages = num(env, "MAX_PAGES", 100);
  const pages = Array.isArray(b?.pages) ? (b!.pages as Page[]).filter((p) => Number.isInteger(p?.n) && typeof p?.text === "string").map((p) => ({ n: p.n, text: p.text.slice(0, 8000), emphasis: (Array.isArray(p.emphasis) ? p.emphasis : []).filter((e) => typeof e === "string").slice(0, 30).map((e) => e.slice(0, 120)), needsReview: p.needsReview === true, reviewReason: typeof p.reviewReason === "string" ? p.reviewReason.slice(0, 180) : null })) : [];
  // validation happens BEFORE the allowance is reserved, so a bad upload never uses the trial
  if (b?.consent !== true) return json({ error: "Please confirm the privacy notice first." }, 400);
  if (!pages.length) return json({ error: "No pages were received." }, 400);
  if (pages.length > maxPages) return json({ error: `The free trial accepts up to ${maxPages} pages or slides. This lecture has ${pages.length}.` }, 413);
  const chars = pages.reduce((a, p) => a + p.text.length, 0);
  if (chars > num(env, "MAX_TEXT_KB", 1200) * 1024) return json({ error: "This lecture has too much text for the free trial." }, 413);
  if (chars < 200) return json({ error: "We could not extract enough readable text. Try a clearer English scan or a text-based PDF/PowerPoint; Arabic-only scanned pages are not supported by OCR yet." }, 422);
  const title = String(b?.title ?? "My lecture").replace(/\s+/g, " ").trim().slice(0, 120) || "My lecture";
  const ip = req.headers.get("CF-Connecting-IP") ?? "unknown";
  if (!env.TURNSTILE_SECRET) return json({ error: "Bot protection is not configured." }, 503);
  const tv = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: String(b?.turnstile ?? ""), remoteip: ip }) }).then((r) => r.json() as Promise<{ success?: boolean }>).catch(() => ({ success: false }));
  if (!tv.success) return json({ error: "The human check failed or expired. Please try again." }, 403);

  // tidy up expired guest content (48 h retention) — no separate cron needed
  const t = now();
  await ensureTranslationTable(env);
  await env.DB.prepare("DELETE FROM guest_translations WHERE lecture_id IN (SELECT id FROM lectures WHERE expires < ?)").bind(t).run();
  await env.DB.prepare("DELETE FROM sections WHERE lecture_id IN (SELECT id FROM lectures WHERE expires < ?)").bind(t).run();
  await env.DB.prepare("DELETE FROM lectures WHERE expires < ?").bind(t).run();

  let guest = await guestFrom(req, env);
  const headers: Record<string, string> = {};
  if (!guest) {
    guest = crypto.randomUUID().replace(/-/g, "");
    await env.DB.prepare("INSERT INTO guests (id, created) VALUES (?, ?)").bind(guest, t).run();
    headers["set-cookie"] = await cookieFor(env, guest);
  } else await env.DB.prepare("INSERT OR IGNORE INTO guests (id, created) VALUES (?, ?)").bind(guest, t).run();
  // one active free lecture per guest: uploading again replaces it (only when the learner confirmed that)
  const current = await activeLecture(env, guest);
  if (current && b?.replace !== true) return json({ error: "You already have a study guide. Continue it, or confirm replacing it with this lecture.", lectureId: current, replaceable: true }, 409, headers);
  const ipKey = `ip:${day()}:${await hmac(env.SESSION_SECRET!, ip)}`;
  // daily per-network and site-wide caps still apply to replacements, so this cannot drain the free AI quota
  if ((await count(env, ipKey)) >= num(env, "PER_IP_DAILY", 15)) return json({ error: "Too many free lectures were started from this network today. Please try again tomorrow." }, 429, headers);
  if ((await count(env, `lectures:${day()}`)) >= num(env, "DAILY_GUEST_LECTURES", 40)) return json({ error: "Today's free trial places are full. Please try again tomorrow, or explore the prepared demo.", demo: true }, 429, headers);

  if (current) await deleteLecture(env, current);
  const id = `g-${crypto.randomUUID().slice(0, 12)}`;
  const reserved = await env.DB.prepare("UPDATE guests SET lecture_id = ? WHERE id = ? AND lecture_id IS NULL").bind(id, guest).run();
  if (reserved.meta.changes !== 1) return json({ error: "Your free lecture has already been used." }, 409, headers);
  await env.DB.prepare("INSERT INTO lectures (id, guest_id, title, page_count, pages, created, expires) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, guest, title, pages.length, JSON.stringify(pages), t, t + num(env, "GUEST_HOURS", 48) * 3600_000).run();
  await env.DB.batch(plan(pages).map((k, i) => env.DB.prepare("INSERT INTO sections (lecture_id, ord, key) VALUES (?, ?, ?)").bind(id, i, k)));
  await bump(env, ipKey);
  await bump(env, `lectures:${day()}`);
  return json({ lectureId: id }, 200, headers);
}

async function step(ctx: Ctx) {
  const { request: req, env } = ctx;
  const b = (await req.json().catch(() => ({}))) as { id?: string };
  const lec = await lectureFor(env, await guestFrom(req, env), b.id ?? null);
  if (!lec) return json({ error: "Lecture not found or expired." }, 404);
  return json(await generateNext(env, lec));
}

export type GuestLecture = { id: string; pages: string };
const timingReady = new WeakSet<object>();
/** Per-section timing (added once, nullable): real AI durations for benchmarks and the progress list. */
async function ensureTiming(env: Env) {
  if (timingReady.has(env.DB)) return;
  const cols = (await env.DB.prepare("PRAGMA table_info(sections)").all<{ name: string }>()).results.map((c) => c.name);
  for (const c of ["started", "finished", "ms"]) if (!cols.includes(c)) await env.DB.prepare(`ALTER TABLE sections ADD COLUMN ${c} INTEGER`).run().catch(() => null);
  timingReady.add(env.DB);
}

/**
 * Generate the next section of one lecture: claim it atomically (status 'running' until the claim expires),
 * call the AI, keep every valid part, save it at once. Used by the open study page AND by the scheduled
 * generator Worker, so generation continues when Safari is closed. A claim left by a killed request expires
 * after 130 s and is picked up again; every claim costs an attempt, so nothing retries forever.
 */
export async function generateNext(env: Env, lec: GuestLecture): Promise<Record<string, unknown>> {
  if (env.AI_PAUSED === "1") return { paused: true, message: "AI generation is paused by the administrator. Finished sections stay available." };
  await ensureTiming(env);
  const t = now();
  // site-wide cap on AI calls in flight (open pages + the generator together) to stay inside the free per-minute limits
  const inflight = await env.DB.prepare("SELECT COUNT(*) AS c FROM sections WHERE status = 'running' AND retry_at > ?").bind(t).first<{ c: number }>();
  if ((inflight?.c ?? 0) >= num(env, "MAX_INFLIGHT", 4)) return { busy: true };
  const s = await env.DB.prepare("SELECT key, ord, attempts, error FROM sections WHERE lecture_id = ? AND status IN ('pending', 'running') AND retry_at <= ? ORDER BY ord LIMIT 1").bind(lec.id, t).first<{ key: string; ord: number; attempts: number; error: string | null }>();
  if (!s) {
    const waiting = await env.DB.prepare("SELECT MIN(CASE WHEN status = 'pending' THEN retry_at END) AS r, SUM(status = 'running') AS running FROM sections WHERE lecture_id = ? AND status IN ('pending', 'running')").bind(lec.id).first<{ r: number | null; running: number | null }>();
    return { idle: true, retryAt: waiting?.r ?? null, running: waiting?.running ?? 0 };
  }
  const claimed = await env.DB.prepare("UPDATE sections SET status = 'running', retry_at = ?, attempts = attempts + 1, started = ? WHERE lecture_id = ? AND key = ? AND status IN ('pending', 'running') AND retry_at <= ?").bind(t + 130_000, t, lec.id, s.key, t).run();
  if (claimed.meta.changes !== 1) return { busy: true };
  const attempts = s.attempts + 1;
  const pages = JSON.parse(lec.pages) as Page[];
  if (s.key.startsWith("pages:")) {
    const [a, b] = s.key.slice(6).split("-").map(Number);
    if (!pages.some((page) => page.n >= a && page.n <= b && isStudySlide(page, pages.length))) {
      await env.DB.prepare("UPDATE sections SET status = 'done', data = ?, model = 'filtered', error = NULL, finished = ?, ms = 0 WHERE lecture_id = ? AND key = ?").bind(JSON.stringify({ pages: [] }), now(), lec.id, s.key).run();
      return { done: s.key, skipped: true };
    }
  }
  if ((await count(env, `ai:${day()}`)) >= num(env, "DAILY_AI_REQUESTS", 600)) {
    await env.DB.prepare("UPDATE sections SET status = 'pending', attempts = ?, retry_at = 0 WHERE lecture_id = ? AND key = ?").bind(s.attempts, lec.id, s.key).run();
    return { quota: true, message: "Today's free AI budget is used up. Finished sections stay available; generation continues tomorrow." };
  }
  await bump(env, `ai:${day()}`);
  const tk = task(s.key, pages);
  const log = (outcome: string, extra: Record<string, unknown> = {}) => console.log(JSON.stringify({ gen: s.key, lecture: lec.id, outcome, ms: now() - t, attempt: attempts, ...extra }));
  try {
    // the stronger model only after this section returned bad content (not after a busy provider)
    const r = await ai(env, SYSTEM, tk.content, tk.tokens, !!s.error && !TRANSIENT.test(s.error.split("; ").pop() ?? ""));
    let parsed = parseJson(r.text);
    // tolerate common shapes: a bare array, or a single page object instead of {"pages":[...]}
    if (Array.isArray(parsed)) parsed = { [tk.expect]: parsed };
    else if (parsed && !parsed[tk.expect] && tk.expect === "pages" && "n" in parsed) parsed = { pages: [parsed] };
    // still unreadable as a whole: keep every list item that parses on its own (the checks below drop weak ones)
    if (!parsed?.[tk.expect] && ["pages", "mcqs", "clinical", "flashcards", "keywords", "activities"].includes(tk.expect)) {
      const items = salvageItems(r.text, tk.expect);
      if (items.length) parsed = { ...(parsed && !Array.isArray(parsed) ? parsed : {}), [tk.expect]: items };
    }
    const value = parsed?.[tk.expect];
    if (!value || (Array.isArray(value) && !value.length)) throw new Error(`missing "${tk.expect}" (${parsed ? Object.keys(parsed).slice(0, 4).join(",") : `unparsable, ${r.text.length} chars`})`);
    if (s.key.startsWith("pages:") && Array.isArray(value)) {
      for (const item of value) {
        const result = PageExplanation.safeParse(item);
        const source = result.success && pages.find(page => page.n === result.data.n);
        if (result.success && source) {
          completeSlideRecall(result.data, source.text, source.emphasis);
          item.recall = result.data.recall;
        }
      }
    }
    const { value: kept, missingPages } = salvage(s.key, parsed as Record<string, unknown>, pages);
    const issue = sectionProblem(s.key, kept, pages);
    if (issue) throw new Error(issue);
    const done = now();
    // slides that still lack a complete explanation get their own small section; the good ones are saved now
    if (missingPages.length) await env.DB.batch(missingPages.map((n) => env.DB.prepare("INSERT OR IGNORE INTO sections (lecture_id, ord, key) VALUES (?, ?, ?)").bind(lec.id, s.ord, `pages:${n}-${n}`)));
    await env.DB.prepare("UPDATE sections SET status = 'done', data = ?, model = ?, error = NULL, finished = ?, ms = ? WHERE lecture_id = ? AND key = ?").bind(JSON.stringify(deepClean(kept)), r.model, done, done - t, lec.id, s.key).run();
    log("done", { model: r.model, requeued: missingPages });
    return { done: s.key };
  } catch (e) {
    const limited = e instanceof RateLimited;
    const used = attempts + (limited ? 0 : 1);
    const failed = used >= MAX_ATTEMPTS;
    // busy provider: back off 30 s, 60 s, 120 s; bad content: try again in 20 s
    const wait = limited ? Math.min(120_000, 30_000 * 2 ** Math.max(0, attempts - 1)) : 20_000;
    await env.DB.prepare("UPDATE sections SET attempts = ?, status = ?, retry_at = ?, error = ?, finished = ?, ms = ? WHERE lecture_id = ? AND key = ?").bind(used, failed ? "failed" : "pending", now() + wait, String((e as Error).message).slice(0, 200), now(), now() - t, lec.id, s.key).run();
    log(limited ? "busy" : "invalid", { error: String((e as Error).message).slice(0, 120), failed });
    if (failed && s.key === "overview") {
      const ok = await env.DB.prepare("SELECT COUNT(*) AS c FROM sections WHERE lecture_id = ? AND status = 'done'").bind(lec.id).first<{ c: number }>();
      if (!ok?.c) await env.DB.prepare("UPDATE guests SET lecture_id = NULL WHERE lecture_id = ?").bind(lec.id).run(); // nothing generated: give the trial back
    }
    return { error: limited ? "The free AI provider is busy; retrying shortly." : "One section could not be generated.", section: s.key, retry: !failed };
  }
}

async function lecture(ctx: Ctx, id: string | null, lite = false) {
  const lec = await lectureFor(ctx.env, await guestFrom(ctx.request, ctx.env), id);
  if (!lec) return json({ error: "Lecture not found or expired." }, 404);
  const pages = JSON.parse(lec.pages) as Page[];
  const includedPages = new Set(pages.filter((page) => isStudySlide(page, pages.length)).map((page) => page.n));
  const existing = await ctx.env.DB.prepare("SELECT key FROM sections WHERE lecture_id = ?").bind(lec.id).all<{ key: string }>();
  const have = new Set(existing.results.map((r) => r.key));
  const required = plan(pages, [...have]);
  for (const [i, key] of required.entries()) if (!have.has(key)) await ctx.env.DB.prepare("INSERT OR IGNORE INTO sections (lecture_id, ord, key) VALUES (?, ?, ?)").bind(lec.id, required.length + i, key).run();
  const rows = (await ctx.env.DB.prepare("SELECT key, status, data, model, error FROM sections WHERE lecture_id = ? ORDER BY ord").bind(lec.id).all<{ key: string; status: string; data: string | null; model: string | null; error: string | null }>()).results;
  const get = (k: string) => { const r = rows.find((x) => x.key === k && x.data); return r ? JSON.parse(r.data!) : null; };
  const pageRows = rows.filter((r) => r.key.startsWith("pages:") && r.data).flatMap((r) => (JSON.parse(r.data!).pages ?? []) as unknown[]);
  const quick = get("quick") ?? {}, vis = get("visuals") ?? {};
  const activityRows = rows.filter((r) => r.key.startsWith("activities:") && r.data).flatMap((r) => (JSON.parse(r.data!).activities ?? []) as unknown[]);
  const clinical = get("clinical")?.clinical ?? [];
  const statuses = Object.fromEntries(rows.map((r) => {
    let status = r.status;
    if (status === "done" && r.data) {
      try { const issue = sectionProblem(r.key, JSON.parse(r.data), pages); if (issue) status = "failed"; }
      catch { status = "failed"; }
    }
    return [r.key, status];
  }));
  for (const r of rows) if (statuses[r.key] === "failed" && r.status === "done") await ctx.env.DB.prepare("UPDATE sections SET status = 'failed', error = ? WHERE lecture_id = ? AND key = ?").bind("Saved content did not pass the completeness check; retry this section.", lec.id, r.key).run();
  const study = stripExcludedStudyMaterial({
    overview: get("overview")?.overview ?? { summary: "", objectives: [], topics: [] },
    pages: pageRows, concepts: get("concepts")?.concepts ?? [], interlinks: get("concepts")?.interlinks ?? [],
    summaries: quick.summaries ?? { master: [], fiveMinute: [], sixtySecond: [], slideKeywords: [], comparisonTables: [], flowcharts: [], mindMap: { center: "", branches: [] }, mnemonics: [], traps: [], triggers: [] },
    diagrams: vis.diagrams ?? [], loops: vis.loops ?? [], keywords: get("keywords")?.keywords ?? [],
    finalRevision: get("final")?.finalRevision ?? { mustKnow: [], lastMinute: [] },
  }, includedPages);
  return json({
    id: lec.id, title: lec.title, pageCount: lec.page_count, expires: lec.expires,
    model: "Med Nexus AI",
    // lite: the page polls after every generated section; the extracted text never changes, so it is sent once
    ...(lite ? {} : { pageText: pages.map((p) => ({ n: p.n, text: p.text, needsReview: p.needsReview === true || p.text.trim().length < 20 })) }),
    sections: statuses,
    failures: rows.filter((r) => statuses[r.key] === "failed").map((r) => `${r.key}: ${r.error ?? "Content is incomplete; retry this section."}`),
    complete: required.every((k) => k.startsWith("pages:") || statuses[k] === "done") && rows.every((r) => statuses[r.key] === "done")
      && [...includedPages].every((n) => pageRows.some((x) => (x as { n?: number })?.n === n)),
    study, activities: stripExcludedStudyMaterial(activityRows, includedPages), flashcards: stripExcludedStudyMaterial(get("flashcards")?.flashcards ?? [], includedPages), mcqs: stripExcludedStudyMaterial(get("mcqs")?.mcqs ?? [], includedPages), clinical: stripExcludedStudyMaterial(clinical, includedPages),
  });
}

async function premium(ctx: Ctx, id: string, kind: string) {
  const lec = await lectureFor(ctx.env, await guestFrom(ctx.request, ctx.env), id);
  if (!lec) return json({ error: "Not found" }, 404);
  const row = await ctx.env.DB.prepare("SELECT data FROM sections WHERE lecture_id = ? AND key = ? AND status = 'done'").bind(id, kind === "flashcards" ? "flashcards" : "mcqs").first<{ data: string }>();
  const data = row ? JSON.parse(row.data) : {};
  if (kind === "flashcards") return json({ flashcards: data.flashcards ?? [] });
  const clinicalRow = await ctx.env.DB.prepare("SELECT data FROM sections WHERE lecture_id = ? AND key = 'clinical' AND status = 'done'").bind(id).first<{ data: string }>();
  return json({ mcqs: data.mcqs ?? [], clinical: clinicalRow ? JSON.parse(clinicalRow.data).clinical ?? [] : [] });
}

/** Saudi Lens: the lecture through Saudi eyes (SMLE traps, Hajj / Ramadan / ethics angles, Saudi-set questions); one cheap AI call, then served from D1. */
async function saudi(ctx: Ctx, id: string) {
  const { request: req, env } = ctx;
  const lec = await lectureFor(env, await guestFrom(req, env), id);
  if (!lec) return json({ error: "Saudi Lens is available for your own trial lecture." }, 404);
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS guest_saudi (lecture_id TEXT PRIMARY KEY, data TEXT NOT NULL, model TEXT, updated INTEGER NOT NULL)").run();
  const saved = await env.DB.prepare("SELECT data FROM guest_saudi WHERE lecture_id = ?").bind(lec.id).first<{ data: string }>();
  if (saved) return json({ lens: JSON.parse(saved.data) });
  if (req.method !== "POST") return json({ lens: null });
  if (env.AI_PAUSED === "1" || (await count(env, `ai:${day()}`)) >= num(env, "DAILY_AI_REQUESTS", 600)) return json({ error: "Live AI is unavailable right now (free AI budget reached). Please try again later." }, 503);
  if ((await count(env, `saudi:${lec.id}`)) >= num(env, "CASE_ATTEMPTS", 3)) return json({ error: "Saudi Lens could not be made for this lecture after several tries." }, 429);
  await bump(env, `saudi:${lec.id}`);
  const block = lectureBlock(JSON.parse(lec.pages) as Page[]).slice(0, 50000);
  try {
    for (let attempt = 0; attempt < 2; attempt++) { // a cut-off answer fails the check: one more try
      await bump(env, `ai:${day()}`);
      const r = await ai(env, SYSTEM, `${SAUDI_PROMPT}\n${block}`, 4000);
      let lens = null;
      try { lens = cleanSaudi(deepClean(parseJson(r.text)), lec.page_count); } catch { /* unreadable JSON: retry */ }
      if (!lens) continue;
      await env.DB.prepare("INSERT OR REPLACE INTO guest_saudi (lecture_id, data, model, updated) VALUES (?, ?, ?, ?)").bind(lec.id, JSON.stringify(lens), r.model, now()).run();
      return json({ lens });
    }
    return json({ error: "The AI answer did not pass the quality check. Please try again." }, 502);
  } catch (e) {
    return json({ error: e instanceof RateLimited ? "The free AI provider is busy; please try again in a minute." : "Saudi Lens could not be generated right now. Please try again." }, e instanceof RateLimited ? 429 : 502);
  }
}

/** History taking (OSCE): worked example stations in simple English; one cheap AI call, then served from D1. */
async function osce(ctx: Ctx, id: string) {
  const { request: req, env } = ctx;
  const lec = await lectureFor(env, await guestFrom(req, env), id);
  if (!lec) return json({ error: "History taking is available for your own trial lecture." }, 404);
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS guest_osce (lecture_id TEXT PRIMARY KEY, data TEXT NOT NULL, model TEXT, updated INTEGER NOT NULL)").run();
  const saved = await env.DB.prepare("SELECT data FROM guest_osce WHERE lecture_id = ?").bind(lec.id).first<{ data: string }>();
  if (saved) return json({ stations: JSON.parse(saved.data) });
  if (req.method !== "POST") return json({ stations: [] });
  if (env.AI_PAUSED === "1" || (await count(env, `ai:${day()}`)) >= num(env, "DAILY_AI_REQUESTS", 600)) return json({ error: "Live AI is unavailable right now (free AI budget reached). Please try again later." }, 503);
  if ((await count(env, `osce:${lec.id}`)) >= num(env, "CASE_ATTEMPTS", 3)) return json({ error: "History taking could not be made for this lecture after several tries." }, 429);
  await bump(env, `osce:${lec.id}`);
  for (let k = 0; k < 7; k++) await bump(env, `ai:${day()}`);
  const block = lectureBlock(JSON.parse(lec.pages) as Page[]).slice(0, 50000);
  // Step 1: one short call plans 6 different stations. Step 2: 6 cheap calls write them at once (about the time of one).
  const one = async (o: OsceOutline) => {
    const r = await ai(env, SYSTEM, `${osceStationPrompt(o)}\n${block}`, 5000);
    const parsed = parseJson(r.text);
    return { list: cleanOsce(deepClean(Array.isArray(parsed) ? { stations: parsed } : parsed), lec.page_count), model: r.model };
  };
  try {
    let plan: OsceOutline[] = [];
    for (let k = 0; k < 2 && plan.length < 5; k++) { // a short plan means the answer was cut off: ask once more
      const p = cleanPlan(parseJson((await ai(env, SYSTEM, `${OSCE_PLAN_PROMPT(6)}\n${block}`, 1500)).text));
      if (p.length > plan.length) plan = p;
    }
    if (!plan.length) return json({ error: "The AI answer did not pass the quality check. Please try again." }, 502);
    const got = await Promise.allSettled(plan.map(one));
    const ok = got.flatMap((g) => (g.status === "fulfilled" ? [g.value] : []));
    if (!ok.length) throw (got[0] as PromiseRejectedResult).reason;
    const list = mergeOsce(...ok.map((x) => x.list));
    const r = { model: ok[0].model };
    if (!list.length) return json({ error: "The AI answer did not pass the quality check. Please try again." }, 502);
    await env.DB.prepare("INSERT OR REPLACE INTO guest_osce (lecture_id, data, model, updated) VALUES (?, ?, ?, ?)").bind(lec.id, JSON.stringify(list), r.model, now()).run();
    return json({ stations: list });
  } catch (e) {
    return json({ error: e instanceof RateLimited ? "The free AI provider is busy; please try again in a minute." : "History taking could not be generated right now. Please try again." }, e instanceof RateLimited ? 429 : 502);
  }
}

/** ER Simulator: live patients whose vitals react to each decision; generated once (one AI call), then served from D1. */
async function sims(ctx: Ctx, id: string) {
  const { request: req, env } = ctx;
  const lec = await lectureFor(env, await guestFrom(req, env), id);
  if (!lec) return json({ error: "The ER simulator is available for your own trial lecture." }, 404);
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS guest_sims (lecture_id TEXT PRIMARY KEY, data TEXT NOT NULL, model TEXT, updated INTEGER NOT NULL)").run();
  const saved = await env.DB.prepare("SELECT data FROM guest_sims WHERE lecture_id = ?").bind(lec.id).first<{ data: string }>();
  if (saved) return json({ sims: JSON.parse(saved.data) });
  if (req.method !== "POST") return json({ sims: [] });
  if (env.AI_PAUSED === "1" || (await count(env, `ai:${day()}`)) >= num(env, "DAILY_AI_REQUESTS", 600)) return json({ error: "Live AI is unavailable right now (free AI budget reached). Please try again later." }, 503);
  if ((await count(env, `sims:${lec.id}`)) >= num(env, "CASE_ATTEMPTS", 3)) return json({ error: "The ER simulator could not be made for this lecture after several tries." }, 429);
  await bump(env, `sims:${lec.id}`);
  await bump(env, `ai:${day()}`);
  const pages = JSON.parse(lec.pages) as Page[];
  try {
    const r = await ai(env, SYSTEM, `${SIM_PROMPT(2)}\n${lectureBlock(pages).slice(0, 60000)}`, 9000);
    const parsed = parseJson(r.text);
    const list = cleanSims(deepClean(Array.isArray(parsed) ? { sims: parsed } : parsed), lec.page_count);
    if (!list.length) return json({ error: "The AI answer did not pass the quality check. Please try again." }, 502);
    await env.DB.prepare("INSERT OR REPLACE INTO guest_sims (lecture_id, data, model, updated) VALUES (?, ?, ?, ?)").bind(lec.id, JSON.stringify(list), r.model, now()).run();
    return json({ sims: list });
  } catch (e) {
    return json({ error: e instanceof RateLimited ? "The free AI provider is busy; please try again in a minute." : "The ER simulator could not be generated right now. Please try again." }, e instanceof RateLimited ? 429 : 502);
  }
}

/** "Lecture → Patient" cases: generated once on request (one AI call), then served from D1. */
async function cases(ctx: Ctx, id: string) {
  const { request: req, env } = ctx;
  const lec = await lectureFor(env, await guestFrom(req, env), id);
  if (!lec) return json({ error: "Patient cases are available for your own trial lecture." }, 404);
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS guest_cases (lecture_id TEXT PRIMARY KEY, data TEXT NOT NULL, model TEXT, updated INTEGER NOT NULL)").run();
  const saved = await env.DB.prepare("SELECT data FROM guest_cases WHERE lecture_id = ?").bind(lec.id).first<{ data: string }>();
  if (saved) return json({ cases: JSON.parse(saved.data) });
  if (req.method !== "POST") return json({ cases: [] });
  if (env.AI_PAUSED === "1" || (await count(env, `ai:${day()}`)) >= num(env, "DAILY_AI_REQUESTS", 600)) return json({ error: "Live AI is unavailable right now (free AI budget reached). Please try again later." }, 503);
  if ((await count(env, `cases:${lec.id}`)) >= num(env, "CASE_ATTEMPTS", 3)) return json({ error: "Patient cases could not be made for this lecture after several tries." }, 429);
  await bump(env, `cases:${lec.id}`);
  await bump(env, `ai:${day()}`);
  const pages = JSON.parse(lec.pages) as Page[];
  try {
    const r = await ai(env, SYSTEM, `${CASES_PROMPT(pages.length >= 12 ? 4 : 3)}\n${lectureBlock(pages).slice(0, 60000)}`, 9000);
    const parsed = parseJson(r.text);
    const list = cleanCases(deepClean(Array.isArray(parsed) ? { cases: parsed } : parsed), lec.page_count);
    if (!list.length) return json({ error: "The AI answer did not pass the quality check. Please try again." }, 502);
    await env.DB.prepare("INSERT OR REPLACE INTO guest_cases (lecture_id, data, model, updated) VALUES (?, ?, ?, ?)").bind(lec.id, JSON.stringify(list), r.model, now()).run();
    return json({ cases: list });
  } catch (e) {
    return json({ error: e instanceof RateLimited ? "The free AI provider is busy; please try again in a minute." : "Patient cases could not be generated right now. Please try again." }, e instanceof RateLimited ? 429 : 502);
  }
}

async function tutor(ctx: Ctx) {
  const { request: req, env } = ctx;
  if (req.method === "GET") return json({ history: [] });
  const b = (await req.json().catch(() => ({}))) as { lectureId?: string; action?: string; q?: string; imageTerms?: string[]; imageContext?: { title?: unknown; entities?: unknown }; answerLanguage?: string };
  const lec = await lectureFor(env, await guestFrom(req, env), b.lectureId ?? null);
  if (!lec) return json({ error: "The live tutor is available for your own trial lecture." }, 404);
  if (b.action === "simplify") return json({ simple: null }); // the page builds this card from the lecture's own explanation
  const imageForWhy = async () => {
    // the slide's own title and the lecture's medical entities decide what the images must show
    const c = b.imageContext ?? {};
    const context = { title: typeof c.title === "string" ? c.title.slice(0, 200) : undefined, entities: Array.isArray(c.entities) ? c.entities.filter((x): x is string => typeof x === "string").slice(0, 60).map((x) => x.slice(0, 80)) : [] };
    try { const images = await findTrustedMedicalImages(String(b.q ?? ""), Array.isArray(b.imageTerms) ? b.imageTerms.filter((x) => typeof x === "string").slice(0, 12) : [], 4, context); return { images, imageStatus: images.length ? "found" as const : "not-found" as const }; }
    catch { return { images: [], imageStatus: "unavailable" as const }; }
  };
  const limit = num(env, "TUTOR_QUESTIONS", 8);
  if ((await count(env, `tutor:${lec.id}`)) >= limit) return json({ answer: `You have used the ${limit} free tutor questions for this lecture. Create a free account to keep asking (coming soon).`, pages: [], supported: true, mode: "offline", label: "Free trial limit reached", ...(b.action === "why" ? await imageForWhy() : {}) });
  if (env.AI_PAUSED === "1" || (await count(env, `ai:${day()}`)) >= num(env, "DAILY_AI_REQUESTS", 600)) return json({ answer: "The live tutor is unavailable right now (free AI budget reached). Your study guide is still available.", pages: [], supported: true, mode: "offline", label: "Live AI unavailable", ...(b.action === "why" ? await imageForWhy() : {}) });
  await bump(env, `tutor:${lec.id}`);
  await bump(env, `ai:${day()}`);
  const pages = JSON.parse(lec.pages) as Page[];
  const lang = b.answerLanguage === "ar" ? "Answer in clear, simple Arabic with common words and short sentences; define difficult terms and keep key English medical terms in parentheses." : b.answerLanguage === "both" ? "Answer first in simple English, then in equivalent clear, simple Arabic; define difficult terms and keep key English medical terms in parentheses." : "Answer in simple English with common words, short sentences, and a plain-language definition the first time each difficult term appears.";
  const depth = b.action === "why" ? "For this WHY/HOW request, explain the full useful causal chain: cause or host context → cells/tissues → mechanism → each finding/symptom and what it means. Explain every finding named, not just the main diagnosis. If the question asks why particular organs are affected, explain each organ and whether the examples are exhaustive; never assume unlisted organs are unaffected. For CMV in advanced HIV, correct any claim that disease affects only the eyes and gut: retinitis and GI disease are classic/common, but esophagitis, neurologic disease, and rare pneumonitis are also recognized; severe CD4 T-cell loss can allow CMV reactivation. Do not invent one organ-specific mechanism when the evidence does not give one. Separate lecture facts from relevant, well-established extra context under 'Beyond the lecture'. If the lecture does not support a precise mechanism, say what is uncertain instead of guessing. Finish with a short exam link." : "";
  try {
    const r = await ai(env, `You are a patient medical tutor for ONE uploaded lecture. Use the lecture as the primary source and cite page numbers like [p.3]. If the lecture does not support an answer, say so; never invent citations or present outside facts as if they came from the lecture. Write for a learner who wants easy English: use common words, short sentences, and one idea at a time. Keep exact medical terms but define difficult terms the first time they appear. A short list may give examples, not every possible site or effect; do not turn it into an "only" claim. Never write a placeholder such as "[Diagram: ...]" or claim an image is attached: the app attaches a real, attributed source image separately when one is available. ${depth} Never use LaTeX or $ signs. ${lang} Return JSON {"answer":string,"pages":[int],"supported":boolean}.`,
      `${lectureBlock(pages).slice(0, 60000)}\nStudent request (${String(b.action ?? "ask")}): ${String(b.q ?? "").slice(0, 1500)}`, 2500);
    const j = parseJson(r.text) as { answer?: string; pages?: number[]; supported?: boolean } | null;
    if (!j?.answer) throw new Error("empty");
    return json({ answer: cleanMath(j.answer), pages: (j.pages ?? []).filter((p) => Number.isInteger(p) && p >= 1), supported: j.supported !== false, mode: "live", label: "Med Nexus AI tutor", ...(b.action === "why" ? await imageForWhy() : {}) });
  } catch {
    return json({ answer: "The free AI tutor is busy right now. Please try again in a minute.", pages: [], supported: true, mode: "offline", label: "Live AI busy", ...(b.action === "why" ? await imageForWhy() : {}) });
  }
}

export const onRequest = async (ctx: Ctx) => {
  const p = ctx.params.path ?? [];
  const m = ctx.request.method;
  const url = new URL(ctx.request.url);
  if (!ctx.env.DB || !ctx.env.SESSION_SECRET) return json({ error: "The live edition is not configured on this server yet.", demo: true }, 503);
  try {
    if (p[0] === "guest" && p[1] === "status" && m === "GET") {
      const guest = await guestFrom(ctx.request, ctx.env);
      const lectureId = guest ? await activeLecture(ctx.env, guest) : null;
      const live = ctx.env.GUEST_ENABLED !== "0" && ctx.env.AI_PAUSED !== "1" && !!(ctx.env.GEMINI_API_KEY || ctx.env.GROQ_API_KEY);
      return json({ live, lectureId, limits: { pages: num(ctx.env, "MAX_PAGES", 100), hours: num(ctx.env, "GUEST_HOURS", 48), tutor: num(ctx.env, "TUTOR_QUESTIONS", 8) }, siteKey: ctx.env.TURNSTILE_SITE_KEY ?? null });
    }
    if (p[0] === "guest" && p[1] === "start" && m === "POST") return start(ctx);
    if (p[0] === "guest" && p[1] === "step" && m === "POST") return step(ctx);
    if (p[0] === "guest" && p[1] === "retry" && m === "POST") {
      const body = await ctx.request.json().catch(() => ({})) as { id?: string };
      const lec = await lectureFor(ctx.env, await guestFrom(ctx.request, ctx.env), body.id ?? null);
      if (!lec) return json({ error: "Lecture not found or expired." }, 404);
      await ctx.env.DB.prepare("UPDATE sections SET status = 'pending', attempts = 0, retry_at = 0, error = NULL WHERE lecture_id = ? AND status = 'failed'").bind(lec.id).run();
      const remaining = await ctx.env.DB.prepare("SELECT COUNT(*) AS c FROM sections WHERE lecture_id = ? AND status = 'pending'").bind(lec.id).first<{ c: number }>();
      return json({ retried: remaining?.c ?? 0 });
    }
    if (p[0] === "guest" && p[1] === "translation" && p[2] === "all" && m === "GET") {
      const lec = await lectureFor(ctx.env, await guestFrom(ctx.request, ctx.env), url.searchParams.get("id"));
      if (!lec) return json({ error: "Lecture not found or expired." }, 404);
      await ensureTranslationTable(ctx.env);
      return json(await translationStatus(ctx.env, lec, url.searchParams.get("bundle") === "1"));
    }
    if (p[0] === "guest" && p[1] === "translation" && p[2] === "all" && m === "POST") {
      const body = await ctx.request.json().catch(() => ({})) as { lectureId?: string; action?: string };
      const lec = await lectureFor(ctx.env, await guestFrom(ctx.request, ctx.env), body.lectureId ?? null);
      if (!lec) return json({ error: "Lecture not found or expired." }, 404);
      await ensureTranslationTable(ctx.env);
      if (body.action === "pause") return json({ paused: true, ...(await translationStatus(ctx.env, lec, false)) });
      const status = await translationStatus(ctx.env, lec, false) as { coverage: { complete: boolean } };
      if (status.coverage.complete) return json(await translationStatus(ctx.env, lec, false));
      const rows = (await ctx.env.DB.prepare("SELECT key, status, data FROM sections WHERE lecture_id = ? ORDER BY ord").bind(lec.id).all<{ key: string; status: string; data: string | null }>()).results;
      const entries = guestTranslationEntries(rows);
      const cachedRows = (await ctx.env.DB.prepare("SELECT section, item_id FROM guest_translations WHERE lecture_id = ?").bind(lec.id).all<{ section: string; item_id: string }>()).results;
      const cached = new Set(cachedRows.map((r) => `${r.section}|${r.item_id}`));
      const next = entries.find((e) => !cached.has(`${e.section}|${e.itemId}`));
      if (!next) {
        const latest = await translationStatus(ctx.env, lec, false) as { coverage: { complete: boolean; translated: number; total: number; sourceComplete: boolean } };
        return json({ ...latest, complete: latest.coverage.complete, waiting: !latest.coverage.sourceComplete && !latest.coverage.complete, done: latest.coverage.translated, total: latest.coverage.total });
      }
      const result = await translateGuest(ctx, { lectureId: lec.id, section: next.section, itemId: next.itemId });
      if (result.status >= 400) return result;
      const updated = await translationStatus(ctx.env, lec, false) as { coverage: { complete: boolean; translated: number; total: number; sourceComplete: boolean } };
      return json({ ...updated, item: next.section, complete: updated.coverage.complete, waiting: !updated.coverage.sourceComplete && !updated.coverage.complete, done: updated.coverage.translated, total: updated.coverage.total });
    }
    if (p[0] === "guest" && p[1] === "translation" && p[2] !== "all" && m === "POST") {
      const body = await ctx.request.json().catch(() => ({})) as { lectureId?: string; section?: string; itemId?: string };
      return translateGuest(ctx, body);
    }
    if (p[0] === "guest" && p[1] === "lecture" && m === "GET") return lecture(ctx, url.searchParams.get("id"), url.searchParams.get("lite") === "1");
    if (p[0] === "guest" && p[1] === "lecture" && m === "DELETE") {
      const lec = await lectureFor(ctx.env, await guestFrom(ctx.request, ctx.env), url.searchParams.get("id"));
      if (!lec) return json({ error: "Not found" }, 404);
      await deleteLecture(ctx.env, lec.id); // also frees the guest's free-lecture slot
      return json({ deleted: true });
    }
    if (p[0] === "lectures" && p[1] && (p[2] === "questions" || p[2] === "flashcards") && m === "GET") return premium(ctx, p[1], p[2]);
    if (p[0] === "lectures" && p[1] && p[2] === "cases" && (m === "GET" || m === "POST")) return cases(ctx, p[1]);
    if (p[0] === "lectures" && p[1] && p[2] === "sim" && (m === "GET" || m === "POST")) return sims(ctx, p[1]);
    if (p[0] === "lectures" && p[1] && p[2] === "osce" && (m === "GET" || m === "POST")) return osce(ctx, p[1]);
    if (p[0] === "lectures" && p[1] && p[2] === "saudi" && (m === "GET" || m === "POST")) return saudi(ctx, p[1]);
    if (p[0] === "tutor") return tutor(ctx);
    if (p[0] === "auth") return json({ error: "Accounts are coming soon." }, 401);
    return json({ error: "Not available in the public edition." }, 404);
  } catch (e) {
    return json({ error: "Server error", detail: String((e as Error).message).slice(0, 160) }, 500);
  }
};
