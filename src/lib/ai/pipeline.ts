/**
 * Multi-stage lecture generation pipeline (spec §17).
 * Stage outputs are validated, cached by (file hash, model, config version, stage) and written
 * atomically, so a failed job can be retried without paying for completed stages again.
 */
import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { ActivitiesContent, Activity, ClinicalMCQ, Concept, Diagram, Extraction, Flashcard, Interlink, Keyword, LoopAnim, MCQ, PageExplanation, StudyContent, type Extraction as Ex } from "../schema/lecture";
import { activityProblems, validateLecture, type ValidationReport } from "../content/validate";
import { readJson, writeJson } from "../content/store";
import { costUsd, estimateCostUsd, type AIProvider, type Usage } from "./provider";
import { ACTIVITY_BATCHES, CONFIG_VERSION, SYSTEM, T, lectureBlock } from "./prompts";

export type StageName = "vision" | "pages" | "links" | "summaries" | "visuals" | "activities" | "flashcards" | "mcqs" | "clinical" | "validate";
export type StageState = { name: StageName; status: "pending" | "running" | "done" | "cached" | "skipped" | "failed"; error?: string; costUsd?: number };
export type PipelineHooks = {
  onStage: (s: StageState) => void;
  onUsage: (u: Usage, cost: number, stage: StageName) => void;
  /** throw to abort (budget exceeded / canceled) */
  guard: (estimateUsd: number) => void;
  /** Fair scheduling: return true when another lecture is waiting; the job then yields after the current section. */
  shouldYield?: () => boolean;
};
export const YIELD = "__yield_to_next_lecture__";

/** Type-only normalisation for small models: numeric ids → strings, page numbers → int arrays. Never changes text. */
export function normalizeTypes(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(normalizeTypes);
  if (!x || typeof x !== "object") return x;
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
    if (k === "id" && typeof v === "number") o[k] = String(v);
    else if ((k === "pages") && (typeof v === "number" || typeof v === "string")) o[k] = [Number(v)].filter(Number.isFinite);
    else if (k === "pages" && Array.isArray(v)) o[k] = v.map((n) => (typeof n === "string" ? Number(n) : n)).filter((n) => Number.isInteger(n));
    else if ((k === "n" || k === "page" || k === "answer") && typeof v === "string" && /^\d+$/.test(v)) o[k] = Number(v);
    else o[k] = normalizeTypes(v);
  }
  return o;
}

/** JSON Schema for constrained decoding (refs inlined so the local grammar compiler can use it). */
export function jsonSchemaOf(schema: z.ZodTypeAny): Record<string, unknown> {
  const js = zodToJsonSchema(schema, { $refStrategy: "none", target: "jsonSchema7" }) as Record<string, unknown>;
  delete js.$schema;
  return js;
}
export const wrapItems = (key: string, item: z.ZodTypeAny, n: number) => ({ type: "object", properties: { [key]: { type: "array", items: jsonSchemaOf(item), minItems: n, maxItems: n } }, required: [key], additionalProperties: false });

export function extractJson(text: string): unknown {
  const t = text.replace(/^```(?:json)?/m, "").replace(/```\s*$/m, "");
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("No JSON object in model output");
  return JSON.parse(t.slice(a, b + 1));
}

async function ask<S extends z.ZodTypeAny>(p: AIProvider, hooks: PipelineHooks, stage: StageName, content: string, task: string, schema: S, maxTokens: number): Promise<z.infer<S>> {
  let prompt = `${content}\n\n${task}`;
  let lastErr = "";
  for (let attempt = 0; attempt < (p.name === "ollama" ? 3 : 2); attempt++) {
    // Preflight reserves the full requested output and a conservative input-token estimate.
    hooks.guard(estimateCostUsd(p.model, Math.ceil(prompt.length / 3), maxTokens));
    const r = await p.complete({ system: SYSTEM, content: prompt, maxTokens, effort: "medium", purpose: "generation", schema: jsonSchemaOf(schema) });
    hooks.onUsage(r.usage, costUsd(r.usage), stage);
    try {
      const parsed = schema.safeParse(normalizeTypes(extractJson(r.text)));
      if (parsed.success) return parsed.data;
      lastErr = parsed.error.issues.slice(0, 12).map((i) => `${i.path.join(".")}: ${i.message}`).join("\n");
    } catch (e) {
      lastErr = (e as Error).message + (r.stop === "max_tokens" ? " (output was truncated)" : "");
    }
    prompt = `${content}\n\n${task}\n\nYour previous answer failed validation:\n${lastErr}\nReturn the complete corrected JSON object only.`;
  }
  throw new Error(`Stage ${stage} produced invalid output: ${lastErr.slice(0, 400)}`);
}
export type GenMode = "quick" | "complete";
export type LectureFiles = { dir: string; extraction: Ex; model: string; includePremium: boolean; mode?: GenMode };

/** Item targets scale with the amount of real lecture content, so short lectures are never padded with invented items. */
export function targetsFor(pages: { text: string }[]) {
  const content = pages.filter((p) => p.text.replace(/\s+/g, " ").trim().length > 80).length;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const mcq = content >= 12 ? 35 : clamp(content * 4, 6, 35);
  const clinical = content >= 12 ? 8 : clamp(Math.floor(content / 2), 2, 8);
  const flash = content >= 10 ? 40 : clamp(content * 5, 10, 40);
  const keywords = content >= 10 ? 40 : clamp(content * 6, 8, 40);
  return { contentPages: content, mcq, mcqMin: mcq, clinical, clinicalMin: clinical, flash, flashMin: Math.max(8, Math.round(flash * 0.75)), keywords, keywordsMin: Math.max(5, Math.round(keywords * 0.5)), diagrams: content >= 10 ? 6 : 3, loops: content >= 10 ? 12 : 6, loopsMin: content >= 10 ? 10 : 4 };
}

/** Balance correct-answer positions (option order is arbitrary). */
export function rotate<Q extends z.infer<typeof MCQ>>(q: Q, i: number, prefix: string): Q {
  const shift = (((i % 4) - q.answer) + 4) % 4;
  const rot = <X,>(arr: X[]) => arr.map((_, k) => arr[(k - shift + 4) % 4]);
  return { ...q, id: `${prefix}${String(i + 1).padStart(2, "0")}`, options: rot(q.options), whyWrong: rot(q.whyWrong), whenCorrect: q.whenCorrect ? rot(q.whenCorrect) : undefined, answer: (q.answer + shift) % 4 };
}

export async function runPipeline(p: AIProvider, f: LectureFiles, hooks: PipelineHooks): Promise<ValidationReport> {
  let calls = 0; // model calls made in this run (cached sections make none)
  const outerUsage = hooks.onUsage;
  hooks = { ...hooks, onUsage: (u, c, st) => { calls++; outerUsage(u, c, st); } };
  const ex = Extraction.parse(f.extraction);
  const stageDir = path.join(f.dir, "stages");
  const key = (stage: string) => crypto.createHash("sha256").update(`${ex.fileHash}|${f.model}|${CONFIG_VERSION}|${stage}`).digest("hex").slice(0, 16);
  async function stage<T>(name: StageName, sub: string, fn: () => Promise<T>): Promise<T> {
    const file = path.join(stageDir, `${name}-${sub}-${key(name + sub)}.json`);
    const cached = readJson(file);
    if (cached !== undefined) {
      hooks.onStage({ name, status: "cached" });
      return cached as T;
    }
    hooks.onStage({ name, status: "running" });
    try {
      const out = await fn();
      writeJson(file, out);
      hooks.onStage({ name, status: "done" });
      return out;
    } catch (e) {
      hooks.onStage({ name, status: "failed", error: (e as Error).message });
      throw e;
    }
  }

  // Stage 1b: vision transcription of scanned pages (images supplied by the uploader)
  const pageText = new Map(ex.pages.map((pg) => [pg.n, pg.text]));
  const imgs = (f.extraction as Ex & { images?: Record<string, string> }).images ?? {};
  const scanned = ex.pages.filter((pg) => pg.needsReview && imgs[String(pg.n)]);
  if (scanned.length) {
    let visionUnsupported = false;
    for (const pg of scanned) {
      if (visionUnsupported) {
        pageText.set(pg.n, `${pageText.get(pg.n) ?? ""}\n[IMAGE-ONLY PAGE ${pg.n}: not transcribed because the configured model cannot read images. Set needsReview true for this page and do not invent its content.]`);
        continue;
      }
      let t: string;
      try { t = await stage("vision", `p${pg.n}`, async () => {
        hooks.guard(estimateCostUsd(p.model, 2500, 4000));
        const data = imgs[String(pg.n)].replace(/^data:image\/\w+;base64,/, "");
        const r = await p.complete({
          system: SYSTEM,
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data } },
            { type: "text", text: `Transcribe ALL educational text and labels visible on this lecture slide (page ${pg.n}). If something is unreadable write [unreadable]. Return {"text": string}.` },
          ],
          maxTokens: 4000,
          purpose: "generation",
        });
        hooks.onUsage(r.usage, costUsd(r.usage), "vision");
        return z.object({ text: z.string() }).parse(extractJson(r.text)).text;
      }); } catch (e) {
        if (/multimodal|vision|image|not installed/i.test((e as Error).message)) {
          // Text-only model: keep the page flagged for review instead of failing the lecture (not cached).
          visionUnsupported = true;
          hooks.onStage({ name: "vision", status: "skipped", error: "Model cannot read images — image-only pages stay flagged for review." });
          pageText.set(pg.n, `${pageText.get(pg.n) ?? ""}\n[IMAGE-ONLY PAGE ${pg.n}: not transcribed because the configured model cannot read images. Set needsReview true for this page and do not invent its content.]`);
          continue;
        }
        throw e;
      }
      pageText.set(pg.n, `${t}\n[transcribed from image — verify]`);
    }
  } else hooks.onStage({ name: "vision", status: "skipped" });

  const pages = ex.pages.map((pg) => ({ n: pg.n, text: pageText.get(pg.n) ?? "", emphasis: [...new Set(pg.emphasis.map((e) => e.text))].slice(0, 60) }));
  const whole = lectureBlock(pages);
  const local = p.name === "ollama";
  const tg = targetsFor(pages);
  const mode: GenMode = f.mode ?? "complete";

  /**
   * Item-level generation: each request is schema-constrained to exactly `batch` items, every item is
   * validated on its own, valid items are kept and only the shortfall is requested again (bounded rounds).
   */
  async function askItems<S extends z.ZodTypeAny>(stageName: StageName, content: string, task: (need: number) => string, key: string, item: S, target: number, min: number, maxTokens: number, rounds: number, accept: (x: z.infer<S>, have: z.infer<S>[]) => boolean = () => true, batch = target, validator: z.ZodTypeAny = item): Promise<z.infer<S>[]> {
    const got: z.infer<S>[] = [];
    let lastErr = "";
    for (let r = 0; r < rounds && got.length < target; r++) {
      const need = target - got.length;
      const n = Math.max(1, Math.min(need, batch));
      const prompt = `${content}\n\n${task(n)}\nReturn ONLY a JSON object of the form {"${key}": [ ...exactly ${n} item(s)... ]}.${lastErr ? `\nSome earlier items were rejected: ${lastErr.slice(0, 500)}. Avoid those problems.` : ""}`;
      hooks.guard(estimateCostUsd(p.model, Math.ceil(prompt.length / 3), maxTokens));
      const res = await p.complete({ system: SYSTEM, content: prompt, maxTokens, effort: "medium", purpose: "generation", schema: wrapItems(key, item, n) });
      hooks.onUsage(res.usage, costUsd(res.usage), stageName);
      let arr: unknown[] = [];
      try {
        const j = extractJson(res.text) as Record<string, unknown> | unknown[];
        arr = Array.isArray(j) ? j : Array.isArray(j[key]) ? (j[key] as unknown[]) : ((Object.values(j).find(Array.isArray) as unknown[]) ?? []);
      } catch (e) {
        lastErr = (e as Error).message + (res.stop === "length" || res.stop === "max_tokens" ? " (output was cut off — write shorter items)" : "");
        continue;
      }
      const errs: string[] = [];
      for (const x of arr) {
        const v = validator.safeParse(normalizeTypes(x));
        if (!v.success) { errs.push(v.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")); continue; }
        const bad = badPages(v.data as { pages?: number[] });
        if (bad) { errs.push(bad); continue; }
        if (accept(v.data, got)) got.push(v.data);
        else errs.push("duplicate or not matching the request");
      }
      lastErr = errs.slice(0, 4).join(" | ");
      if (errs.length) {
        try { fs.mkdirSync(stageDir, { recursive: true }); fs.appendFileSync(path.join(stageDir, "_rejects.log"), `[${new Date().toISOString()}] ${stageName}: ${errs.length} rejected — ${errs.slice(0, 6).join(" | ")}\n`); } catch { /* diagnostics only */ }
      }
    }
    if (got.length < min) throw new Error(`Stage ${stageName}: only ${got.length} of ${min} required items passed validation. Last problems: ${lastErr.slice(0, 300) || "none reported"}`);
    return got.slice(0, target);
  }
  // Source-page validation: every page reference must exist in this lecture.
  const badPages = (x: { pages?: number[] }) => (Array.isArray(x?.pages) && x.pages.some((n) => n < 1 || n > ex.pageCount) ? `pages out of range 1–${ex.pageCount}` : null);
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const uniqueBy = <X,>(f: (x: X) => string) => (x: X, have: X[]) => !have.some((h) => norm(f(h)) === norm(f(x)));

  // ---------- progressive persistence: every validated section is written immediately ----------
  const core: Record<string, unknown> = { ...((readJson(path.join(f.dir, "study-core.json")) as object) ?? {}) };
  const pagesDoc: Record<string, unknown> = { ...((readJson(path.join(f.dir, "study-pages.json")) as object) ?? {}) };
  const sections: Record<string, "done" | "failed" | "skipped"> = {};
  const failures: string[] = [];
  const saveCore = () => writeJson(path.join(f.dir, "study-core.json"), core);
  const savePages = () => writeJson(path.join(f.dir, "study-pages.json"), pagesDoc);
  const saveProgress = () => writeJson(path.join(f.dir, "progress.json"), { mode, sections, failures, targets: tg, updatedAt: new Date().toISOString() });
  /** Runs one section; a failure is recorded and generation continues with the next section. */
  async function section(name: string, fn: () => Promise<void>) {
    const before = calls;
    try {
      await fn();
      sections[name] = "done";
    } catch (e) {
      const msg = (e as Error).message;
      if (/Canceled by user|budget/i.test(msg) || msg === YIELD) throw e; // user/budget stops end the job
      sections[name] = "failed";
      failures.push(`${name}: ${msg.slice(0, 240)}`);
    }
    saveProgress();
    // after a section that did real work, let a waiting lecture take a turn (everything is checkpointed)
    if (calls > before && hooks.shouldYield?.()) throw new Error(YIELD);
  }
  const summarySp = StudyContent.shape.summaries;
  const summaries = () => ({ ...((core.summaries as object) ?? {}) }) as Record<string, unknown>;

  // 1. Essential lecture overview
  await section("overview", async () => {
    const a0 = await stage("summaries", "overview", () => ask(p, hooks, "summaries", whole, `Task: return ONLY {"overview":{"summary":string,"objectives":[{"text":string,"pages":[int]}] (at least 3),"topics":[{"id":"t1","name":string,"pages":[int]}] (at least 3)}}. Adapt the topics to this lecture's subject (e.g. pathways for biochemistry, microscopic features for histology, morphology/pathogenesis for pathology, organisms/diagnosis for microbiology).`, StudyContent.pick({ overview: true }), 4000));
    Object.assign(core, a0); saveCore();
  });
  // 2. High-yield examination keywords
  await section("keywords", async () => {
    const spec = T.visuals;
    const kw = await stage("visuals", "keywords", () => askItems("visuals", whole, (n) => `${spec}\nFor this request return ONLY ${n} "keywords" (cover the EMPHASIZED phrases first).`, "keywords", Keyword, tg.keywords, tg.keywordsMin, local ? 7000 : 16000, 5, uniqueBy((k) => k.term), local ? 12 : 45));
    core.keywords = kw.map((k, i) => ({ ...k, id: `kw${i + 1}` })); saveCore();
  });
  // 3. Rapid revision summary
  await section("rapid-revision", async () => {
    const b1 = await stage("summaries", "quick", () => ask(p, hooks, "summaries", whole, `Task: revision summaries, return ONLY the top-level keys master, fiveMinute (8 items), sixtySecond (5 strings), slideKeywords (one per content page), triggers (10 keyword→answer items). priority is high|medium|low; provenance is lecture|simplified|supplementary|review. The master summary must cover every educational point of the lecture.`, summarySp.pick({ master: true, fiveMinute: true, sixtySecond: true, slideKeywords: true, triggers: true }), local ? 8000 : 16000));
    core.summaries = { ...summaries(), ...b1 }; saveCore();
  });
  // 4. Slide-by-slide explanations (saved after every chunk)
  await section("slides", async () => {
    const per = local ? 2 : 6;
    const done: z.infer<typeof PageExplanation>[] = [];
    for (let i = 0; i < pages.length; i += per) {
      const chunk = pages.slice(i, i + per);
      const range = `${chunk[0].n}-${chunk[chunk.length - 1].n}`;
      const ns = new Set(chunk.map((c) => c.n));
      const r = await stage("pages", range, () => askItems("pages", lectureBlock(chunk), () => T.pages(range), "pages", PageExplanation, chunk.length, chunk.length, local ? 7000 : 24000, local ? 4 : 2, (x, have) => ns.has(x.n) && !have.some((h) => h.n === x.n), chunk.length));
      done.push(...r);
      pagesDoc.pages = [...done].sort((a, b) => a.n - b.n); savePages();
    }
  });
  // 5. MCQs (premium plans)
  if (f.includePremium) await section("mcqs", async () => {
    const mcqs = await stage("mcqs", `n${tg.mcq}`, () => askItems("mcqs", whole, (n) => `${T.mcqs(n, 0)}\nCover lecture topics not yet covered. Original BMC-style and SMLE-style practice questions only.`, "mcqs", MCQ, tg.mcq, tg.mcqMin, local ? 7000 : 24000, local ? 14 : 3, uniqueBy((q) => q.stem), local ? 4 : 18));
    const prev = (readJson(path.join(f.dir, "questions.json")) as { clinical?: unknown[] }) ?? {};
    writeJson(path.join(f.dir, "questions.json"), { mcqs: mcqs.map((q, i) => rotate(q, i, "q")), clinical: prev.clinical ?? [] });
  });
  else sections.mcqs = "skipped";

  if (mode === "complete") {
    // 6. Detailed summaries, final revision, concepts and interlinks
    await section("detailed-summaries", async () => {
      const c1 = await stage("summaries", "visual", () => ask(p, hooks, "summaries", whole, `Task: return ONLY the top-level keys comparisonTables (only where the lecture compares things; at least 1), flowcharts (mechanisms/pathways/diagnostic steps, 3+ steps), mindMap (3+ branches), mnemonics (provenance "simplified"), traps (4 common confusions). Use real page numbers.`, summarySp.pick({ comparisonTables: true, flowcharts: true, mindMap: true, mnemonics: true, traps: true }), local ? 8000 : 16000));
      core.summaries = { ...summaries(), ...c1 }; saveCore();
      const a1 = await stage("summaries", "final", () => ask(p, hooks, "summaries", whole, `Task: final exam revision. Return ONLY {"finalRevision":{"mustKnow":[8 short facts],"lastMinute":[5 short tips]}} taken from the lecture.`, StudyContent.pick({ finalRevision: true }), 3000));
      Object.assign(core, a1); saveCore();
      const concepts = await stage("links", "concepts", () => askItems("links", whole, (n) => `Task: return ${n} "concepts" — the hardest ideas explained simply (simple, analogy, paraphrase, pages).`, "concepts", Concept, 10, 3, 6000, 3, uniqueBy((c) => c.concept), local ? 5 : 10));
      const interlinks = await stage("links", "interlinks", () => askItems("links", whole, (n) => `Task: return ${n} "interlinks" connecting ideas across the lecture (from, to, relation, explanation, pages).`, "interlinks", Interlink, 10, 3, 6000, 3, uniqueBy((c) => c.from + c.to), local ? 5 : 10));
      pagesDoc.concepts = concepts.map((c, i) => ({ ...c, id: `c${i + 1}` }));
      pagesDoc.interlinks = interlinks.map((c, i) => ({ ...c, id: `l${i + 1}` })); savePages();
    });
    // 7. Diagrams and animations
    await section("diagrams", async () => {
      const spec = T.visuals;
      const diagrams = await stage("visuals", "diagrams", () => askItems("visuals", whole, (n) => `${spec}\nFor this request return ONLY ${n} "diagrams" suited to this subject (pathway, cycle, layers, comparison, branch).`, "diagrams", Diagram, tg.diagrams, 2, 6000, 4, uniqueBy((d) => d.title), local ? 2 : 8));
      core.diagrams = diagrams.map((d, i) => ({ ...d, id: `d${i + 1}` })); saveCore();
      const loops = await stage("visuals", "loops", () => askItems("visuals", whole, (n) => `${spec}\nFor this request return ONLY ${n} "loops" using varied templates.`, "loops", LoopAnim, tg.loops, tg.loopsMin, 6000, 4, uniqueBy((d) => d.title), local ? 4 : 14));
      core.loops = loops.map((l, i) => ({ ...l, id: `loop${i + 1}` })); saveCore();
    });
    const diagramIds = new Set(((core.diagrams as { id: string; nodes: { id: string }[] }[]) ?? []).map((d) => d.id));
    // 8. Flashcards (premium plans)
    if (f.includePremium) await section("flashcards", async () => {
      const diagHint = ((core.diagrams as { id: string; nodes: { id: string }[] }[]) ?? []).map((d) => `${d.id} (nodes: ${d.nodes.map((n) => n.id).join("/")})`);
      const fc = await stage("flashcards", `n${tg.flash}`, () => askItems("flashcards", whole, (n) => `${T.flashcards(diagHint)}\nFor this request return ${n} NEW cards on different facts.`, "flashcards", Flashcard, tg.flash, tg.flashMin, local ? 6000 : 20000, local ? 10 : 2, (c, have) => uniqueBy<z.infer<typeof Flashcard>>((x) => x.front)(c, have) && (!c.diagramId || diagramIds.has(c.diagramId)), local ? 8 : 40));
      writeJson(path.join(f.dir, "flashcards.json"), { flashcards: fc.map((c, i) => ({ ...c, id: `fc-${String(i + 1).padStart(2, "0")}` })) });
    });
    else sections.flashcards = "skipped";
    // 9a. Clinical scenarios (premium plans)
    if (f.includePremium) await section("clinical", async () => {
      const cl = await stage("clinical", `n${tg.clinical}`, () => askItems("clinical", whole, (n) => `${T.clinical}\nFor this request return ${n} case(s).`, "clinical", ClinicalMCQ, tg.clinical, tg.clinicalMin, local ? 7000 : 20000, local ? 8 : 2, uniqueBy((q) => q.vignette.slice(0, 80)), local ? 1 : 8));
      const clinical = cl.map((q, i) => {
        const r = rotate(q, i + 1, "c");
        let clues = r.clues.filter((c) => r.vignette.includes(c));
        if (clues.length < 2) clues = r.vignette.split(/(?<=[.;])\s+/).filter((x) => x.length > 12).slice(1, 3).map((x) => x.replace(/[.;]$/, ""));
        return { ...r, id: `c${i + 1}`, clues };
      });
      const prev = (readJson(path.join(f.dir, "questions.json")) as { mcqs?: unknown[] }) ?? {};
      writeJson(path.join(f.dir, "questions.json"), { mcqs: prev.mcqs ?? [], clinical });
    });
    else sections.clinical = "skipped";
    // 9b. All 25 learning games — one schema-constrained request per activity type
    await section("activities", async () => {
      const actContext = whole + `\nAvailable diagram ids: ${[...diagramIds].join(", ") || "(none)"}`;
      const acts: z.infer<typeof Activity>[] = [];
      const missing: string[] = [];
      for (const t of ACTIVITY_BATCHES.flat()) {
        const variant = (Activity.options as readonly z.ZodTypeAny[]).find((o) => (o as z.AnyZodObject).shape.type.value === t)!;
        try {
          const r = await stage("activities", t, () => askItems("activities", actContext, () => T.activities([t]), "activities", variant, 1, 1, local ? 4000 : 8000, local ? 4 : 2, (a) => a.type === t && activityProblems(a, diagramIds).length === 0, 1, Activity));
          acts.push(...r.map((a) => ({ ...a, id: `act-${a.type}` })));
        } catch (e) {
          if (/Canceled by user|budget/i.test((e as Error).message)) throw e;
          missing.push(t);
        }
        writeJson(path.join(f.dir, "activities.json"), { activities: acts });
      }
      if (missing.length) throw new Error(`${missing.length} activity type(s) could not be generated validly: ${missing.join(", ")}`);
    });
  } else {
    for (const s2 of ["detailed-summaries", "diagrams", "flashcards", "clinical", "activities"]) sections[s2] = "skipped";
  }
  saveProgress();
  if (failures.length) hooks.onStage({ name: "summaries", status: "failed", error: `Some sections need a retry: ${failures.map((x) => x.split(":")[0]).join(", ")}` });

  // Stage 7: validation against the completion criteria
  hooks.onStage({ name: "validate", status: "running" });
  const report = validateLecture(
    {
      meta: readJson(path.join(f.dir, "meta.json")),
      studyPages: readJson(path.join(f.dir, "study-pages.json")),
      studyCore: readJson(path.join(f.dir, "study-core.json")),
      activities: readJson(path.join(f.dir, "activities.json")),
      flashcards: readJson(path.join(f.dir, "flashcards.json")),
      questions: readJson(path.join(f.dir, "questions.json")),
      extraction: ex,
    },
    { requirePremium: f.includePremium },
  );
  fs.writeFileSync(path.join(f.dir, "report.json"), JSON.stringify(report, null, 1));
  hooks.onStage({ name: "validate", status: report.complete ? "done" : "failed", error: report.complete ? undefined : "Some completion checks failed — see report" });
  return report;
}
