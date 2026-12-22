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
import { isDuplicateCard } from "@/lib/content/flashcard-dedupe";
import { zodToJsonSchema } from "zod-to-json-schema";
import { Activity, ClinicalMCQ, Concept, Diagram, EmphasisKind, Extraction, Flashcard, Interlink, Keyword, LoopAnim, MCQ, MIN_GAMES, PageExplanation, StudyContent, hintRevealsAnswer, type ActivityType, type Extraction as Ex, type Summaries } from "../schema/lecture";
import { activityProblems, ENOUGH_MCQS, keywordAudit, validateLecture, type ValidationReport } from "../content/validate";
import { GAME_TITLES, gamesFromGuide } from "../content/guide-games";
import { nameLinks } from "../content/concept-map";
import { informativeWhenCorrect, itemMedicalProblems, organismIssues } from "../content/medical-checks";
import { isAdministrativeStudyTerm, isStudySlide } from "../content/slide-filter";
import { cleanMath } from "../text/math";
import { readJson, writeJson } from "../content/store";
import { AIError, costUsd, estimateCostUsd, type AIProvider, type Usage } from "./provider";
import { batchOf, pointsRequest, readPoints, toMorePoints } from "./points";
import { POINT_BATCH } from "../content/more-limits";
import { withPoints } from "../content/more-points";
import { pointCount, repeatedLines, slidePoints } from "../content/slide-points";
import { isWeakRecall } from "../content/smart-recall";
import { ACTIVITY_BATCHES, CONFIG_VERSION, SYSTEM, T, lectureBlock } from "./prompts";

export type StageName = "vision" | "pages" | "links" | "summaries" | "visuals" | "activities" | "flashcards" | "mcqs" | "clinical" | "validate";
export type StageState = { name: StageName; status: "pending" | "running" | "done" | "cached" | "skipped" | "failed"; error?: string; costUsd?: number };
export type PipelineHooks = {
  onStage: (s: StageState) => void;
  onUsage: (u: Usage, cost: number, stage: StageName) => void;
  /** throw to abort (budget exceeded / canceled) */
  guard: (estimateUsd: number) => void;
};

/** Type-only normalisation for small models: numeric ids → strings, page numbers → int arrays. Never changes text. */
export function normalizeTypes(x: unknown): unknown {
  if (typeof x === "string") return cleanMath(x); // generated text never keeps raw LaTeX
  if (Array.isArray(x)) return x.map(normalizeTypes);
  if (!x || typeof x !== "object") return x;
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
    if (k === "id" && typeof v === "number") o[k] = String(v);
    else if ((k === "pages") && (typeof v === "number" || typeof v === "string")) o[k] = [Number(v)].filter(Number.isFinite);
    // a list of page NUMBERS only — a list of page objects (e.g. OCR results {n, text}) is normalised recursively instead
    else if (k === "pages" && Array.isArray(v) && v.every((n) => typeof n === "number" || typeof n === "string")) o[k] = v.map((n) => (typeof n === "string" ? Number(n) : n)).filter((n) => Number.isInteger(n));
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
  if (a < 0) throw new Error("No JSON object in model output");
  try {
    if (b < a) throw new Error("No complete JSON object in model output");
    return JSON.parse(t.slice(a, b + 1));
  } catch (e) {
    try {
      return JSON.parse(repairJson(t.slice(a)));
    } catch {
      throw e;
    }
  }
}

/**
 * Repairs common structured-output slips without changing content: trailing commas, comments, raw line breaks
 * inside strings, text after the object, and output cut off mid-way (closed after the last complete value).
 */
export function repairJson(src: string): string {
  let out = "";
  let inStr = false;
  let esc = false;
  const stack: string[] = [];
  let safe = -1;
  let safeStack: string[] = [];
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (esc) { out += ch; esc = false; continue; }
      if (ch === "\\") { out += ch; esc = true; continue; }
      if (ch === '"') { inStr = false; out += ch; continue; }
      if (ch === "\n") { out += "\\n"; continue; }
      if (ch === "\r") continue;
      if (ch === "\t") { out += "\\t"; continue; }
      out += ch;
      continue;
    }
    if (ch === '"') { inStr = true; out += ch; continue; }
    // single-quoted string -> double-quoted (outside double-quoted strings only)
    if (ch === "'") {
      let j = i + 1;
      let body = "";
      while (j < src.length && src[j] !== "'" && src[j] !== "\n") { body += src[j] === '"' ? '\\"' : src[j]; j++; }
      if (src[j] === "'") { out += `"${body}"`; i = j; continue; }
    }
    // unquoted property name: {key: ...} / , key: ...
    if (/[A-Za-z_$]/.test(ch) && /[{,]\s*$/.test(out)) {
      const m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i));
      if (m && /^\s*:/.test(src.slice(i + m[0].length))) { out += `"${m[0]}"`; i += m[0].length - 1; continue; }
    }
    // Python-style literals
    if (/[TFN]/.test(ch)) {
      const m = /^(True|False|None)\b/.exec(src.slice(i));
      if (m) { out += m[1] === "True" ? "true" : m[1] === "False" ? "false" : "null"; i += m[1].length - 1; continue; }
    }
    if (ch === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (ch === "/" && src[i + 1] === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? src.length : e + 1; continue; }
    if (ch === ",") {
      let j = i + 1;
      while (j < src.length && /\s/.test(src[j])) j++;
      if (src[j] === "}" || src[j] === "]") continue;
      out += ch;
      continue;
    }
    if (ch === "{" || ch === "[") { stack.push(ch === "{" ? "}" : "]"); out += ch; continue; }
    if (ch === "}" || ch === "]") {
      stack.pop();
      out += ch;
      if (!stack.length) return out; // ignore anything after the top-level value
      safe = out.length;
      safeStack = [...stack];
      continue;
    }
    out += ch;
  }
  if (safe < 0) return out;
  return out.slice(0, safe).replace(/,\s*$/, "") + [...safeStack].reverse().join("");
}

/** Games in a model answer: one object per type name, or a plain list of games. */
export function gamesIn(text: string, types: string[]): unknown[] {
  let j: unknown;
  try { j = extractJson(text); } catch { return salvageItems(text, "activities"); }
  const o = j as Record<string, unknown>;
  const inner = o.activities ?? o.games ?? o;
  if (Array.isArray(inner)) return inner;
  if (!inner || typeof inner !== "object") return [];
  return Object.entries(inner as Record<string, unknown>).flatMap(([k, v]) => (types.includes(k) && v && typeof v === "object" ? [{ ...(Array.isArray(v) ? (v[0] as object) : v), type: k }] : []));
}

/** Item objects from a `{"key": [ {...}, {...} ]}` answer that is not valid JSON as a whole: each item parsed on its own. */
export function salvageItems(text: string, key: string): unknown[] {
  const ki = text.indexOf(`"${key}"`);
  let i = text.indexOf("[", ki < 0 ? 0 : ki);
  if (i < 0) return [];
  const items: unknown[] = [];
  let depth = 0;
  let inStr = false;
  let esc = false;
  let start = -1;
  for (i += 1; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === "{" || ch === "[") { if (depth === 0 && ch === "{") start = i; depth++; continue; }
    if (ch === "}" || ch === "]") {
      if (depth === 0) break; // end of the items array
      depth--;
      if (depth === 0 && start >= 0) {
        try { items.push(JSON.parse(repairJson(text.slice(start, i + 1)))); } catch { /* unrecoverable item: skipped */ }
        start = -1;
      }
    }
  }
  return items;
}

/**
 * Repair the outer shape of a game item without changing its medical content.
 * Small models sometimes omit the common fields or mark a differing pair as shared.
 */
export function normalizeActivityShape(x: unknown, fallbackPages: number[] = []): unknown {
  if (!x || typeof x !== "object" || Array.isArray(x)) return x;
  const o = { ...(x as Record<string, unknown>) };
  const type = typeof o.type === "string" ? o.type : "";
  if (!type) return o;
  const title = typeof o.title === "string" && o.title.trim() ? o.title : (GAME_TITLES[type as ActivityType] ?? type);
  if (typeof o.id !== "string" || !o.id.trim()) o.id = `act-${type}`;
  if (typeof o.title !== "string" || !o.title.trim()) o.title = title;
  if (typeof o.instructions !== "string" || !o.instructions.trim()) o.instructions = "Complete this activity using the lecture.";
  if (typeof o.concept !== "string" || !o.concept.trim()) o.concept = title;
  if ((!Array.isArray(o.pages) || !o.pages.length) && fallbackPages.length) o.pages = fallbackPages;
  if (type === "virtualLab" && (typeof o.scenario !== "string" || !o.scenario.trim())) o.scenario = "Use the lecture to interpret each test result.";
  if (type === "spotDifference" && Array.isArray(o.features)) {
    o.features = o.features.map((feature) => {
      if (!feature || typeof feature !== "object") return feature;
      const row = { ...(feature as Record<string, unknown>) };
      if (typeof row.a === "string" && typeof row.b === "string" && row.a.trim().toLowerCase() !== row.b.trim().toLowerCase()) row.differs = true;
      else if (typeof row.a === "string" && typeof row.b === "string") row.differs = false;
      return row;
    });
  }
  return o;
}

const GIVE_STOP = new Set("with that this from into which when where what there their than then also only such have been were will would could should about after before because between during most more less very each other these those them they patient presents years year old history shows reveals following likely best next most".split(" "));
const giveStems = (s = "") => new Set((s.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !GIVE_STOP.has(w)).map((w) => w.slice(0, 5)));

/**
 * The correct option must not simply repeat the case: if it shares clearly more of the vignette's
 * distinctive words than every distractor, a student can match words instead of reasoning.
 */
export function giveawayProblems(q: { stem: string; vignette?: string; options: string[]; answer: number }): string[] {
  const caseWords = giveStems(`${q.vignette ?? ""} ${q.stem}`);
  const hits = q.options.map((o) => [...giveStems(o)].filter((w) => caseWords.has(w)).length);
  const right = hits[q.answer] ?? 0;
  const bestWrong = Math.max(0, ...hits.filter((_, i) => i !== q.answer));
  return right >= 3 && right - bestWrong >= 2
    ? ["the correct option repeats the case's own words, giving the answer away: paraphrase it with the underlying concept, and make every distractor an equally plausible alternative about the SAME topic"]
    : [];
}

export function mcqOptionProblems(q: { answer: number; whyWrong: string[] }): string[] {
  return q.whyWrong.flatMap((why, i) => (i !== q.answer && why.trim().length < 8 ? [`option ${i + 1} needs a reason`] : []));
}

/**
 * MCQ-shaped items (stem + options + whyWrong): answer letters/texts become the option index, extra hints are trimmed
 * to two, a fifth option is dropped while keeping the correct answer and the per-option explanations aligned, and a
 * "when would this be right" note that only repeats why the option is wrong is left empty (the page hides empty ones).
 */
export function normalizeMcqShape(x: unknown): unknown {
  if (!x || typeof x !== "object" || Array.isArray(x)) return x;
  const o = { ...(x as Record<string, unknown>) };
  if (typeof o.stem !== "string" || !Array.isArray(o.options)) return o;
  const opts = o.options as unknown[];
  if (typeof o.answer === "string") {
    const a = o.answer.trim();
    const letter = /^\(?([A-Ea-e])\)?[.)]?$/.exec(a)?.[1];
    if (letter) o.answer = letter.toUpperCase().charCodeAt(0) - 65;
    else if (/^\d+$/.test(a)) o.answer = Number(a);
    else {
      const i = opts.findIndex((v) => typeof v === "string" && v.trim().toLowerCase() === a.toLowerCase());
      if (i >= 0) o.answer = i;
    }
  }
  if (Array.isArray(o.hints) && o.hints.length > 2) o.hints = o.hints.slice(0, 2);
  const ans = typeof o.answer === "number" ? o.answer : -1;
  if (opts.length > 4 && ans >= 0 && ans < opts.length) {
    const keep = [ans, ...opts.map((_, i) => i).filter((i) => i !== ans).slice(0, 3)].sort((a, b) => a - b);
    o.options = keep.map((i) => opts[i]);
    if (Array.isArray(o.whyWrong) && o.whyWrong.length === opts.length) o.whyWrong = keep.map((i) => (o.whyWrong as unknown[])[i]);
    if (Array.isArray(o.whenCorrect) && o.whenCorrect.length === opts.length) o.whenCorrect = keep.map((i) => (o.whenCorrect as unknown[])[i]);
    o.answer = keep.indexOf(ans);
  }
  if (Array.isArray(o.whenCorrect)) {
    const why = Array.isArray(o.whyWrong) ? (o.whyWrong as unknown[]) : [];
    const n = (o.options as unknown[]).length;
    o.whenCorrect = (o.whenCorrect as unknown[]).length === n
      ? (o.whenCorrect as unknown[]).map((w, i) => (i !== o.answer && typeof w === "string" && informativeWhenCorrect(w, typeof why[i] === "string" ? (why[i] as string) : undefined) ? w : ""))
      : undefined;
  }
  return o;
}

/** Keyword entries: highlight kinds the schema does not know (e.g. "simplified") are dropped; the entry is kept. */
export function normalizeKeywordShape(x: unknown): unknown {
  if (!x || typeof x !== "object" || Array.isArray(x)) return x;
  const o = x as Record<string, unknown>;
  if (typeof o.term !== "string" || typeof o.definition !== "string" || !("emphasis" in o)) return x;
  const kinds = (Array.isArray(o.emphasis) ? o.emphasis : [o.emphasis]).filter((k) => EmphasisKind.safeParse(k).success);
  return { ...o, emphasis: kinds.length ? kinds : ["term"] };
}

const PAGE_STOP = new Set("with that this from into which when where what there their than then also only such have been were will would could should about after before because between during most more less very each other these those them they".split(" "));
const wordCache = new Map<string, Set<string>>();
const pageWords = (t: string) => {
  let set = wordCache.get(t);
  if (!set) {
    set = new Set((t.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter((w) => !PAGE_STOP.has(w)).map((w) => w.slice(0, 7)));
    if (wordCache.size > 1500) wordCache.clear();
    wordCache.set(t, set);
  }
  return set;
};
/** The slide an item was written from, when the model did not cite one: the page sharing most of the item's distinctive words. */
export function pageOf(item: unknown, pages: { n: number; text: string }[], sharedWords = 2): number | null {
  const own: string[] = [];
  const walk = (v: unknown, k = "") => { if (typeof v === "string") { if (k !== "id") own.push(v); } else if (Array.isArray(v)) v.forEach((x) => walk(x, k)); else if (v && typeof v === "object") for (const [kk, vv] of Object.entries(v)) if (kk !== "whyWrong" && kk !== "whenCorrect" && kk !== "hints") walk(vv, kk); };
  walk(item);
  const want = pageWords(own.join(" "));
  if (!want.size) return null;
  const sets = pages.map((p) => ({ n: p.n, w: pageWords(p.text) }));
  const rarity = (w: string) => 1 / sets.filter((s) => s.w.has(w)).length;
  const scored = sets.map((s) => { const hit = [...want].filter((w) => s.w.has(w)); return { n: s.n, hits: hit.length, score: hit.reduce((a, w) => a + rarity(w), 0) }; }).sort((a, b) => b.score - a.score);
  return scored[0] && scored[0].hits >= sharedWords ? scored[0].n : null;
}

/**
 * Shape-only coercion guided by the item schema (never invents content): a single value where a list is expected
 * becomes a one-item list, numbers/booleans given as strings are converted, enum values match case-insensitively,
 * a list of strings where one string is expected is joined.
 */
export function coerceToSchema(schema: z.ZodTypeAny, v: unknown): unknown {
  const def = (schema as unknown as { _def: Record<string, unknown> & { typeName?: string } })._def;
  switch (def?.typeName) {
    case "ZodOptional": {
      if (v === undefined) return undefined;
      // A local model often writes null for an optional field it does not use.
      // Keep null only when the wrapped schema explicitly allows it (e.g. a nullable colour).
      if (v === null) {
        const inner = (def.innerType as z.ZodTypeAny)._def as { typeName?: string };
        return inner.typeName === "ZodNullable" ? null : undefined;
      }
      return coerceToSchema(def.innerType as z.ZodTypeAny, v);
    }
    case "ZodNullable":
      return v === undefined || v === null ? v : coerceToSchema(def.innerType as z.ZodTypeAny, v);
    case "ZodDefault":
    case "ZodCatch":
    case "ZodReadonly":
      return v === undefined || v === null ? undefined : coerceToSchema(def.innerType as z.ZodTypeAny, v);
    case "ZodEffects":
      return coerceToSchema(def.schema as z.ZodTypeAny, v);
    case "ZodBranded":
      return coerceToSchema(def.type as z.ZodTypeAny, v);
    case "ZodPipeline":
      return coerceToSchema(def.in as z.ZodTypeAny, v);
    case "ZodLazy":
      return coerceToSchema((def.getter as () => z.ZodTypeAny)(), v);
    case "ZodArray":
      if (v === undefined || v === null) return v;
      return (Array.isArray(v) ? v : [v]).map((x) => coerceToSchema(def.type as z.ZodTypeAny, x));
    case "ZodObject": {
      if (!v || typeof v !== "object" || Array.isArray(v)) return v;
      const shape = (typeof def.shape === "function" ? (def.shape as () => Record<string, z.ZodTypeAny>)() : def.shape) as Record<string, z.ZodTypeAny>;
      const o = { ...(v as Record<string, unknown>) };
      for (const [k, sub] of Object.entries(shape)) if (k in o) o[k] = coerceToSchema(sub, o[k]);
      return o;
    }
    case "ZodDiscriminatedUnion": {
      if (!v || typeof v !== "object") return v;
      const opt = (def.optionsMap as Map<unknown, z.ZodTypeAny>).get((v as Record<string, unknown>)[def.discriminator as string]);
      return opt ? coerceToSchema(opt, v) : v;
    }
    case "ZodUnion": {
      for (const opt of def.options as z.ZodTypeAny[]) {
        const c = coerceToSchema(opt, v);
        if (opt.safeParse(c).success) return c;
      }
      return v;
    }
    case "ZodString":
      if (typeof v === "number" || typeof v === "boolean") return String(v);
      if (Array.isArray(v) && v.length && v.every((x) => typeof x === "string" || typeof x === "number")) return v.join("; ");
      return v;
    case "ZodNumber":
      return typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : v;
    case "ZodBoolean":
      return v === "true" ? true : v === "false" ? false : v;
    case "ZodEnum":
      return typeof v === "string" ? ((def.values as string[]).find((x) => x.toLowerCase() === v.trim().toLowerCase()) ?? v) : v;
    default:
      return v;
  }
}

/** express: fastest useful revision set; quick: + slide explanations; complete: all 11 sections; custom: chosen sections only */
export type GenMode = "express" | "quick" | "complete" | "custom";
export type LectureFiles = { dir: string; extraction: Ex; model: string; includePremium: boolean; mode?: GenMode; sections?: string[]; qualityModel?: string; maxPromptChars?: number };

/** Item targets scale with the amount of real lecture content, so short lectures are never padded with invented items. */
export function targetsFor(pages: { text: string }[]) {
  // same slide filter as the validator, so targets never ask for more items than the lecture can support
  const content = pages.filter((p, index) => isStudySlide({ n: index + 1, text: p.text }, pages.length) && p.text.replace(/\s+/g, " ").trim().length > 80).length;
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

/** Clues must be exact vignette substrings: match case-insensitively and take the vignette's own wording. */
export function exactClues(q: { vignette: string; clues: string[] }): string[] {
  const exact = (c: string) => {
    const want = c.trim().replace(/[.;,:]+$/, "");
    if (!want) return null;
    const at = q.vignette.toLowerCase().indexOf(want.toLowerCase());
    return at >= 0 ? q.vignette.slice(at, at + want.length) : null;
  };
  let clues = [...new Set(q.clues.map(exact).filter((x): x is string => !!x))];
  if (clues.length < 2) {
    const parts = q.vignette.split(/(?<=[.;,])\s+/).map((x) => x.trim().replace(/[.;,]$/, "")).filter((x) => x.length > 8 && !clues.includes(x));
    clues = [...clues, ...parts.slice(1), ...parts.slice(0, 1)].slice(0, 2);
    if (clues.length < 2) { const w = q.vignette.split(" "); clues = [w.slice(0, Math.ceil(w.length / 2)).join(" "), w.slice(Math.ceil(w.length / 2)).join(" ")].filter(Boolean); }
  }
  return clues;
}

/** The 11 study-guide sections, in display/priority order. */
export const SECTIONS = ["overview", "keywords", "rapid-revision", "slides", "mcqs", "detailed-summaries", "diagrams", "flashcards", "clinical", "activities", "final-revision"] as const;
export type SectionName = (typeof SECTIONS)[number];
const QUICK: SectionName[] = ["overview", "keywords", "rapid-revision", "slides", "mcqs", "final-revision"];
const EXPRESS: SectionName[] = ["overview", "keywords", "rapid-revision", "detailed-summaries", "mcqs", "final-revision"];
/** Express builds a small first MCQ set; Complete adds to it (nothing is regenerated). */
const EXPRESS_MCQS = 10;
const PREMIUM: SectionName[] = ["mcqs", "flashcards", "clinical"];
/** paused: nothing is wrong with the lecture; the free AI allowance is used up or the models are busy, and the job continues by itself */
export type SectionStatus = "pending" | "running" | "done" | "failed" | "skipped" | "paused";
export type Progress = {
  mode: GenMode; provider: string; model: string; qualityModel?: string;
  sections: Record<string, SectionStatus>;
  detail: Record<string, { ms?: number; reason?: string; note?: string; startedAt?: number; model?: string }>;
  /** sections waiting for free AI, and when to continue */
  paused?: string[]; resumeAt?: string; pauseKind?: "quota" | "busy";
  failures: string[]; done: number; total: number; startedAt: string; updatedAt: string; firstContentMs: number | null; targets: ReturnType<typeof targetsFor>;
};

/** An AI error that clears by itself: when to continue, and why it stopped. */
export function pauseOf(e: unknown): { kind: "quota" | "busy"; at: number } | null {
  const err = e as Partial<AIError> | undefined;
  if (err?.kind === "no_credits") return { kind: "quota", at: err.resumeAt ?? Date.now() + 3600_000 };
  if (err?.kind && ["rate_limited", "server", "timeout", "stalled", "network"].includes(err.kind)) return { kind: "busy", at: Date.now() + 10 * 60_000 };
  return null;
}

/**
 * Accepts an answer whose only problems are small ones, without inventing anything: a missing page reference is looked
 * up in the slides, an unknown label becomes the neutral one, and a broken list entry is left out. Lists that become
 * too short still fail and are asked for again.
 */
export function salvageParse<S extends z.ZodTypeAny>(schema: S, value: unknown, pages: { n: number; text: string }[]): z.SafeParseReturnType<unknown, z.infer<S>> {
  const v = structuredClone(value);
  const at = (path: (string | number)[]) => path.reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string | number, unknown>)[k] : undefined), v);
  const NEUTRAL: Record<string, string> = { provenance: "review", priority: "medium", difficulty: "medium" };
  for (let round = 0; ; round++) {
    const r = schema.safeParse(v);
    if (r.success || round >= 5) return r;
    let changed = false;
    const drop = new Map<unknown[], Set<number>>();
    for (const issue of r.error.issues) {
      const path = issue.path;
      const key = path[path.length - 1];
      const pagesAt = path.lastIndexOf("pages");
      const owner = pagesAt >= 0 && pagesAt >= path.length - 2 ? (at(path.slice(0, pagesAt)) as Record<string, unknown> | undefined) : undefined;
      if (owner && typeof owner === "object" && !Array.isArray(owner)) {
        const n = pageOf(owner, pages);
        if (n !== null) { owner.pages = [n]; changed = true; continue; }
      }
      if (issue.code === "invalid_enum_value" && typeof key === "string" && NEUTRAL[key]) {
        (at(path.slice(0, -1)) as Record<string, unknown>)[key] = NEUTRAL[key];
        changed = true;
        continue;
      }
      for (let i = path.length - 1; i >= 0; i--) {
        const list = typeof path[i] === "number" ? at(path.slice(0, i)) : undefined;
        if (!Array.isArray(list)) continue;
        drop.set(list, (drop.get(list) ?? new Set()).add(path[i] as number));
        break;
      }
    }
    for (const [list, idx] of drop) { for (const i of [...idx].sort((a, b) => b - a)) list.splice(i, 1); changed = true; }
    if (!changed) return r;
  }
}

export async function runPipeline(p: AIProvider, f: LectureFiles, hooks: PipelineHooks): Promise<ValidationReport> {
  const ex = Extraction.parse(f.extraction);
  const studyPages = ex.pages.filter((pg) => isStudySlide(pg, ex.pageCount));
  const stageDir = path.join(f.dir, "stages");
  const local = p.name === "ollama";
  const mode: GenMode = f.mode ?? "complete";
  const promptCap = f.maxPromptChars ?? 30_000;
  const T0 = Date.now();

  // ---- per-call timing log (<lecture>/timings.json) ----
  type Timing = { startedAt: string; calls: { label: string; provider?: string; model: string; ms: number; inTok: number; outTok: number; cachedTok?: number; promptChars: number; at: number }[]; sections: Record<string, number>; firstContentMs: number | null; cacheHits?: number; kbChars?: number; digestChars?: number };
  const timing: Timing = { startedAt: new Date(T0).toISOString(), calls: [], sections: {}, firstContentMs: null };
  const flushTiming = () => { try { writeJson(path.join(f.dir, "timings.json"), timing); } catch { /* diagnostics only */ } };
  const inner = p;
  const call = async (label: string, o: Parameters<AIProvider["complete"]>[0]) => {
    const r = await inner.complete(o);
    timing.calls.push({ label, provider: r.usage.provider, model: r.usage.model, ms: r.ms, inTok: r.usage.inputTokens, outTok: r.usage.outputTokens, cachedTok: r.usage.cacheReadTokens, promptChars: JSON.stringify(o.content).length + o.system.length, at: Date.now() - T0 });
    flushTiming();
    hooks.onUsage(r.usage, costUsd(r.usage), "pages");
    return r;
  };

  // ---- checkpoints: every finished task is cached on disk and never regenerated ----
  // cache key does not depend on which provider/model answered, so resuming on another provider reuses finished work
  const key = (stage: string, model?: string) => {
    // Only invalidate the changed question stages; keep all other saved work to conserve provider usage.
    const version = /^(pages|mcqs|clinical|visualskeywords)/.test(stage) ? "gen-v4-study-filter" : CONFIG_VERSION;
    return crypto.createHash("sha256").update(model === undefined ? `${ex.fileHash}|${version}|${stage}` : `${ex.fileHash}|${model}|${version}|${stage}`).digest("hex").slice(0, 16);
  };
  const legacyModels = [...new Set([f.model, f.qualityModel, process.env.AI_MODEL_FAST, "gemini-3.5-flash-lite", process.env.OLLAMA_MODEL || "qwen2.5:7b"].filter(Boolean) as string[])];
  let cacheHits = 0;
  /** A finished checkpoint, if any (also those written before cache keys became model-independent). */
  function peek<X>(name: StageName, sub: string): X | undefined {
    let cached = readJson(path.join(stageDir, `${name}-${sub}-${key(name + sub)}.json`));
    for (const m of legacyModels) {
      if (cached !== undefined) break;
      cached = readJson(path.join(stageDir, `${name}-${sub}-${key(name + sub, m)}.json`));
    }
    return cached as X | undefined;
  }
  async function stage<X>(name: StageName, sub: string, fn: () => Promise<X>, o: { cache?: boolean } = {}): Promise<X> {
    const file = path.join(stageDir, `${name}-${sub}-${key(name + sub)}.json`);
    if (o.cache !== false) {
      const cached = peek<X>(name, sub);
      // an empty transcription or an empty activity batch is not a result: try again
      const emptyResult = Array.isArray(cached) && cached.length === 0 && (name === "vision" || name === "activities");
      if (cached !== undefined && !emptyResult) { cacheHits++; timing.cacheHits = cacheHits; return cached; }
    }
    const out = await fn();
    // Never checkpoint an empty game batch: it would make every retry look "finished".
    if (o.cache !== false && !(name === "activities" && Array.isArray(out) && out.length === 0)) writeJson(file, out);
    return out;
  }

  /** Valid items of an unfinished list. Saved after every call, so a stop, a limit or a restart never loses them. */
  const bank = <X,>(name: StageName, sub: string) => {
    const file = path.join(stageDir, `${name}-${sub}-bank-${key(`${name}${sub}-bank`)}.json`);
    return {
      load: () => (readJson(file) as X[] | undefined) ?? [],
      save: (xs: X[]) => writeJson(file, xs),
    };
  };
  /** Items kept by earlier runs of a list section (regenerating a section moves these files away first). */
  const earlier = (name: StageName): unknown[] => {
    try {
      return fs.readdirSync(stageDir).filter((x) => x.startsWith(`${name}-`) && x.endsWith(".json")).flatMap((x) => { const v = readJson(path.join(stageDir, x)); return Array.isArray(v) ? v : []; });
    } catch {
      return []; // nothing saved yet
    }
  };

  // ---- progress (read by the page every 2 s) ----
  const wanted = (s: SectionName) => mode === "complete" || (mode === "quick" && QUICK.includes(s)) || (mode === "express" && EXPRESS.includes(s)) || (mode === "custom" && (f.sections ?? []).includes(s));
  const active = SECTIONS.filter((s) => wanted(s) && (f.includePremium || !PREMIUM.includes(s)));
  const progress: Progress = {
    mode, provider: p.name, model: p.model, qualityModel: f.qualityModel,
    sections: Object.fromEntries(SECTIONS.map((s) => [s, active.includes(s) ? "pending" : "skipped"])), detail: {},
    failures: [], done: 0, total: active.length, startedAt: new Date(T0).toISOString(), updatedAt: "", firstContentMs: null, targets: targetsFor(studyPages),
  };
  const saveProgress = () => { progress.done = active.filter((s) => progress.sections[s] === "done").length; progress.updatedAt = new Date().toISOString(); writeJson(path.join(f.dir, "progress.json"), progress); };
  saveProgress();
  // start from what is already saved: sections not run this time (Custom, Express) keep their content
  const core: Record<string, unknown> = { ...((readJson(path.join(f.dir, "study-core.json")) as Record<string, unknown> | undefined) ?? {}) };
  const pagesDoc: Record<string, unknown> = { ...((readJson(path.join(f.dir, "study-pages.json")) as Record<string, unknown> | undefined) ?? {}) };
  const firstContent = () => { if (progress.firstContentMs == null) { progress.firstContentMs = Date.now() - T0; timing.firstContentMs = progress.firstContentMs; } };
  // ---- lecture knowledge base: built once from the extraction + finished sections, reused by later sections and the tutor ----
  const saveKnowledge = () => {
    const kw = (core.keywords as z.infer<typeof Keyword>[] | undefined) ?? [];
    const pages = (pagesDoc.pages as z.infer<typeof PageExplanation>[] | undefined) ?? [];
    const master = ((core.summaries as { master?: { heading: string; points: { text?: string; pages?: number[] }[] }[] } | undefined)?.master) ?? [];
    const byNumber = new Map(pages.map(page => [page.n, page]));
    try {
      writeJson(path.join(f.dir, "knowledge.json"), {
        version: "kb-v1", fingerprint: ex.fileHash, updatedAt: new Date().toISOString(),
        pages: studyPages.map((pg) => {
          const e = byNumber.get(pg.n);
          return { n: pg.n, title: e?.title, essentials: e?.essentials ?? [], terms: [...new Set(pg.emphasis.map((m) => m.text))], mechanism: e?.mechanism, needsReview: !!(pg.needsReview || e?.needsReview) };
        }),
        keywords: kw.map((k) => ({ term: k.term, category: k.category, definition: k.definition, answer: k.answer, pages: k.pages })),
        summary: master.map((m) => ({ heading: m.heading, points: m.points.map((pt) => ({ text: pt.text ?? String(pt), pages: pt.pages ?? [] })) })),
      });
    } catch { /* rebuilt on the next save */ }
  };
  /** Citations point only to real study slides; an item left without one gets the slide it matches best. */
  const studyNumbers = new Set(studyPages.map((pg) => pg.n));
  const fixPages = <X,>(x: X): X => {
    if (Array.isArray(x)) return x.map(fixPages) as X;
    if (!x || typeof x !== "object") return x;
    const o = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, fixPages(v)])) as Record<string, unknown>;
    if (Array.isArray(o.pages) && o.pages.every((n) => typeof n === "number")) {
      const real = [...new Set(o.pages as number[])].filter((n) => studyNumbers.has(n));
      if (real.length !== o.pages.length) o.pages = real.length ? real : [pageOf(o, pagesNow(), 1) ?? studyPages[0]?.n ?? 1];
    }
    return o as X;
  };
  const saveCore = () => { Object.assign(core, fixPages(core)); writeJson(path.join(f.dir, "study-core.json"), core); firstContent(); saveKnowledge(); };
  const savePages = () => { Object.assign(pagesDoc, fixPages(pagesDoc)); writeJson(path.join(f.dir, "study-pages.json"), pagesDoc); firstContent(); saveKnowledge(); };
  /**
   * Compact, fact-preserving lecture context from the knowledge base (master summary, keywords with definitions and
   * page references, per-page essentials). Taken once so every later section shares the same prompt prefix.
   */
  let kbSnap: string | null = null;
  const kbText = () => {
    if (kbSnap !== null) return kbSnap;
    const kw = (core.keywords as z.infer<typeof Keyword>[] | undefined) ?? [];
    const master = ((core.summaries as { master?: { heading: string; points: { text?: string; pages?: number[] }[] }[] } | undefined)?.master) ?? [];
    if (!kw.length || !master.length) return D; // knowledge base not ready: use the lecture digest
    const pages = (pagesDoc.pages as z.infer<typeof PageExplanation>[] | undefined) ?? [];
    const lines = [
      `<lecture_knowledge title="${ex.lectureId}" pages="${ex.pageCount}">`,
      "## Master summary",
      ...master.flatMap((m) => [`### ${m.heading}`, ...m.points.map((pt) => `- ${pt.text ?? String(pt)}${pt.pages?.length ? ` (p.${pt.pages.join(",")})` : ""}`)]),
      "## Keywords (term — definition — exam answer — pages)",
      ...kw.map((k) => `- ${k.term} — ${k.definition} — ${k.answer} (p.${k.pages.join(",")})`),
      ...(pages.length ? ["## Slide essentials", ...pages.map((pg) => `p.${pg.n} ${pg.title}: ${pg.essentials.join("; ")}`)] : []),
      ...(ex.pages.some((pg) => pg.needsReview) ? [`## Pages flagged for review: ${ex.pages.filter((pg) => pg.needsReview).map((pg) => pg.n).join(", ")}`] : []),
      "</lecture_knowledge>",
    ];
    const text = lines.join("\n");
    timing.kbChars = text.length;
    // the knowledge base is used only when it is more compact than the lecture digest (long lectures)
    kbSnap = text.length < D.length ? text : D;
    return kbSnap;
  };
  const isStop = (m: string) => /Canceled by user|budget|cost cap/i.test(m);

  /** The latest "allowance used up / models busy" stop, for sections that only wait for another one. */
  let lastPause: unknown;
  /** One section: runs independently, saved the moment it finishes; a failure never blocks other sections. */
  async function run(name: SectionName, fn: () => Promise<void>) {
    if (!active.includes(name)) return;
    progress.sections[name] = "running";
    progress.detail[name] = { startedAt: Date.now() - T0 };
    saveProgress();
    try {
      await fn();
      progress.sections[name] = "done";
      progress.detail[name].ms = Date.now() - T0;
    } catch (e) {
      const msg = (e as Error).message;
      if (isStop(msg)) { progress.sections[name] = "failed"; progress.detail[name].reason = msg; saveProgress(); throw e; }
      const pause = pauseOf(e);
      progress.sections[name] = pause ? "paused" : "failed";
      progress.detail[name] = { ...progress.detail[name], ms: Date.now() - T0, reason: msg.slice(0, 300) };
      if (pause) {
        lastPause = e;
        (progress.paused ??= []).push(name);
        // the free allowance decides when to continue; a busy model alone is tried again sooner
        if (!progress.resumeAt || (pause.kind === "quota" && progress.pauseKind !== "quota") || (pause.kind === progress.pauseKind && pause.at < Date.parse(progress.resumeAt))) { progress.resumeAt = new Date(pause.at).toISOString(); progress.pauseKind = pause.kind; }
      } else progress.failures.push(`${name}: ${msg.slice(0, 240)}`);
    }
    timing.sections[name] = Date.now() - T0;
    flushTiming();
    saveProgress();
  }

  // ---- page text (OCR of image-only pages fills in when the vision task finishes) ----
  const pageText = new Map(studyPages.map((pg) => [pg.n, pg.text]));
  const pagesNow = () => studyPages.map((pg) => ({ n: pg.n, text: pageText.get(pg.n) ?? "", emphasis: [...new Set(pg.emphasis.map((e) => e.text))].filter((term) => !isAdministrativeStudyTerm(term)).slice(0, 60) }));
  /**
   * Whole-lecture digest within the prompt budget. Long decks get a larger budget (still small enough for every free
   * model) and each page is trimmed evenly, keeping its highlighted phrases.
   */
  const digest = (pg = pagesNow()) => {
    const full = lectureBlock(pg);
    const cap = Math.max(promptCap, Math.min(44_000, pg.length * 260));
    if (full.length <= cap) return full;
    let per = Math.floor(cap / pg.length) - 24;
    for (let i = 0; ; i++) {
      const out = lectureBlock(pg.map((x) => {
        let room = Math.floor(per * 0.35);
        const emphasis = x.emphasis.filter((t) => (room -= t.length + 3) >= 0);
        const space = Math.max(40, per - emphasis.join(" | ").length - 14);
        return { ...x, emphasis, text: x.text.length > space ? `${x.text.slice(0, space)} …` : x.text };
      }));
      if (out.length <= cap || i >= 5) return out;
      per = Math.max(60, Math.floor((per * cap) / out.length) - 4);
    }
  };
  const tg = targetsFor(studyPages);

  const visionTask = (async () => {
    const imgs = (f.extraction as Ex & { images?: Record<string, string> }).images ?? {};
    const scanned = studyPages.filter((pg) => pg.needsReview && imgs[String(pg.n)]);
    const per = local ? 1 : 6;
    for (let i = 0; i < scanned.length; i += per) {
      const batch = scanned.slice(i, i + per);
      try {
        const r = await stage("vision", `b${batch.map((b) => b.n).join("-")}`, async () => {
          hooks.guard(estimateCostUsd(p.model, 2500 * batch.length, 3000 * batch.length));
          const res = await call("vision", {
            system: SYSTEM,
            content: [
              ...batch.map((pg) => ({ type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data: imgs[String(pg.n)].replace(/^data:image\/\w+;base64,/, "") } })),
              { type: "text" as const, text: `These are lecture slides ${batch.map((b) => b.n).join(", ")} in that order. Transcribe ALL educational text and labels on each slide. Write [unreadable] for anything you cannot read. Return {"pages":[{"n":int,"text":string}]}.` },
            ],
            maxTokens: 3000 * batch.length,
            purpose: "generation",
            schema: { type: "object", properties: { pages: { type: "array", items: { type: "object", properties: { n: { type: "integer" }, text: { type: "string" } }, required: ["n", "text"] } } }, required: ["pages"] },
          });
          const j = z.object({ pages: z.array(z.object({ n: z.coerce.number(), text: z.string() })) }).parse(normalizeTypes(extractJson(res.text)));
          // match returned pages by number, or by position when the model renumbered them
          let got = j.pages.filter((x) => batch.some((b) => b.n === x.n) && x.text.trim().length > 0);
          if (!got.length && j.pages.length === batch.length) got = j.pages.map((x, i) => ({ n: batch[i].n, text: x.text })).filter((x) => x.text.trim().length > 0);
          // nothing readable: fail (not cached) so a later run tries again; the page stays flagged for review meanwhile
          if (!got.length) throw new Error(`the vision model returned no usable text (${res.text.replace(/\s+/g, " ").slice(0, 160)})`);
          return got;
        });
        for (const x of r) pageText.set(x.n, `${x.text}\n[transcribed from image — verify]`);
      } catch (e) {
        if (isStop((e as Error).message)) throw e;
        console.warn(`[vision] pages ${batch.map((b) => b.n).join(",")}: ${(e as Error).message.slice(0, 300)}`);
        (timing as Timing & { visionErrors?: string[] }).visionErrors = [...((timing as Timing & { visionErrors?: string[] }).visionErrors ?? []), (e as Error).message.slice(0, 300)];
        for (const pg of batch) pageText.set(pg.n, `${pageText.get(pg.n) ?? ""}\n[IMAGE-ONLY PAGE ${pg.n}: could not be transcribed (${(e as Error).message.slice(0, 80)}). Set needsReview true for this page and do not invent its content.]`);
      }
    }
  })();

  type AskOpts<T> = {
    /** most calls to make */
    rounds?: number;
    accept?: (x: T, have: T[]) => boolean;
    problems?: (x: T, have: T[]) => string[];
    batch?: number;
    validator?: z.ZodTypeAny;
    quality?: boolean;
    /** keeps valid items on disk between calls and runs */
    saved?: { load: () => T[]; save: (xs: T[]) => void };
  };
  /** Schema-shaped list of items: valid ones are kept, only the shortfall is asked for again, and the model is told what exists. */
  async function askItems<S extends z.ZodTypeAny>(label: string, content: string, task: (need: number, have: z.infer<S>[]) => string, k: string, item: S, target: number, min: number, maxTokens: number, opts: AskOpts<z.infer<S>> = {}): Promise<z.infer<S>[]> {
    const batch = opts.batch ?? target;
    const rounds = opts.rounds ?? Math.ceil(target / batch) + (local ? 3 : 2);
    const validator = opts.validator ?? item;
    const got: z.infer<S>[] = [];
    const errs: string[] = [];
    const slides = pagesNow();
    const take = (x: unknown) => {
      const v = salvageParse(validator, coerceToSchema(validator, normalizeKeywordShape(normalizeMcqShape(normalizeTypes(x)))), slides);
      if (!v.success) { errs.push(v.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")); return; }
      const data = fixPages(v.data) as z.infer<S>;
      const bad = badPages(data as { pages?: number[] });
      if (bad) { errs.push(bad); return; }
      const med = itemMedicalProblems(data);
      if (med.length) { errs.push(med.join("; ")); return; } // e.g. a bacterium called a virus: rejected and re-requested
      const quality = opts.problems?.(data, got) ?? [];
      if (quality.length) { errs.push(quality.slice(0, 4).join("; ")); return; }
      if (!opts.accept || opts.accept(data, got)) got.push(data);
      else errs.push("duplicate or not matching the request");
    };
    opts.saved?.load().forEach(take);
    let lastErr = "";
    let avoid: string | undefined;
    for (let r = 0; r < rounds && got.length < target; r++) {
      const n = Math.max(1, Math.min(target - got.length, batch));
      const prompt = `${content}\n\n${task(n, got)}\nReturn ONLY a JSON object of the form {"${k}": [ ...exactly ${n} item(s)... ]}.${lastErr ? `\nSome earlier items were rejected: ${lastErr.slice(0, 500)}. Avoid those problems.` : ""}`;
      hooks.guard(estimateCostUsd(p.model, Math.ceil(prompt.length / 3), maxTokens));
      const res = await call(label, { system: SYSTEM, content: prompt, maxTokens, purpose: "generation", schema: wrapItems(k, item, n), quality: opts.quality, avoid });
      let arr: unknown[] = [];
      try {
        const j = extractJson(res.text) as Record<string, unknown> | unknown[];
        arr = Array.isArray(j) ? j : Array.isArray(j[k]) ? (j[k] as unknown[]) : ((Object.values(j).find(Array.isArray) as unknown[]) ?? []);
      } catch (e) {
        arr = salvageItems(res.text, k); // keep every item that is valid on its own
        if (!arr.length) {
          lastErr = (e as Error).message + (res.stop === "length" || res.stop === "max_tokens" ? " (output was cut off — write shorter items)" : "");
          avoid = res.usage.model;
          continue;
        }
      }
      errs.length = 0;
      const before = got.length;
      arr.forEach(take);
      if (got.length > before) opts.saved?.save(got);
      avoid = errs.length > arr.length / 2 ? res.usage.model : undefined; // mostly unusable: let another free model try
      lastErr = errs.slice(0, 4).join(" | ");
      if (errs.length) { try { fs.mkdirSync(stageDir, { recursive: true }); fs.appendFileSync(path.join(stageDir, "_rejects.log"), `[${new Date().toISOString()}] ${label}: ${errs.length} rejected — ${errs.slice(0, 6).join(" | ")}\n`); } catch { /* diagnostics only */ } }
    }
    if (got.length < min) throw new Error(`${label}: only ${got.length} of ${min} required items passed validation. Last problems: ${lastErr.slice(0, 300) || "none reported"}`);
    return got.slice(0, target);
  }
  /** Single structured object. A failed check is sent back once to another free model, then to a quality model. */
  async function askOne<S extends z.ZodTypeAny>(label: string, content: string, task: string, schema: S, maxTokens: number, quality = false): Promise<z.infer<S>> {
    let prompt = `${content}\n\n${task}`;
    let lastErr = "";
    let avoid: string | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      hooks.guard(estimateCostUsd(p.model, Math.ceil(prompt.length / 3), maxTokens));
      const r = await call(label, { system: SYSTEM, content: prompt, maxTokens, purpose: "generation", schema: jsonSchemaOf(schema), quality: quality || attempt > 1, avoid });
      avoid = r.usage.model;
      try {
        const parsed = salvageParse(schema, coerceToSchema(schema, normalizeTypes(extractJson(r.text))), pagesNow());
        const med = parsed.success ? organismIssues(JSON.stringify(parsed.data)) : [];
        if (parsed.success && !med.length) return parsed.data;
        if (med.length) { lastErr = med.map((m) => `Medical error: ${m.message} ("${m.excerpt.slice(0, 90)}")`).join("\n"); prompt = `${content}\n\n${task}\n\nYour previous answer contained factual errors:\n${lastErr}\nReturn the complete corrected JSON object only.`; continue; }
        if (!parsed.success) lastErr = parsed.error.issues.slice(0, 12).map((i) => `${i.path.join(".")}: ${i.message}`).join("\n");
      } catch (e) {
        lastErr = (e as Error).message + (r.stop === "length" || r.stop === "max_tokens" ? " (output was truncated)" : "");
      }
      prompt = `${content}\n\n${task}\n\nYour previous answer failed validation:\n${lastErr}\nReturn the complete corrected JSON object only.`;
    }
    throw new Error(`${label} produced invalid output: ${lastErr.slice(0, 300)}`);
  }
  /** "Do not repeat these" line for a request that continues a list. */
  const already = (what: string, xs: string[], each = 60) => (xs.length ? `\nAlready made, do not repeat these ${what}: ${xs.map((x) => x.replace(/\s+/g, " ").slice(0, each)).join(" | ")}` : "");
  const badPages = (x: { pages?: number[] }) => (Array.isArray(x?.pages) && x.pages.some((n) => n < 1 || n > ex.pageCount) ? `pages out of range 1–${ex.pageCount}` : null);
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const uniqueBy = <X,>(fn: (x: X) => string) => (x: X, have: X[]) => !have.some((h) => norm(fn(h)) === norm(fn(x)));
  const split = <X,>(xs: X[], parts: number) => Array.from({ length: parts }, (_, i) => xs.slice(Math.floor((i * xs.length) / parts), Math.floor(((i + 1) * xs.length) / parts))).filter((x) => x.length);
  const shares = (total: number, parts: number) => Array.from({ length: parts }, (_, i) => Math.floor(((i + 1) * total) / parts) - Math.floor((i * total) / parts));
  const sp = StudyContent.shape.summaries;
  const summaries = () => ({ ...((core.summaries as object) ?? {}) }) as Record<string, unknown>;
  const writeQuestions = (patch: Record<string, unknown>) => { const prev = (readJson(path.join(f.dir, "questions.json")) as Record<string, unknown>) ?? {}; writeJson(path.join(f.dir, "questions.json"), { mcqs: [], clinical: [], ...prev, ...patch }); };

  // ---------------- the task graph ----------------
  const tasks: Promise<void>[] = [];
  // 1. Overview starts at once (does not wait for OCR) so the first section appears within seconds
  tasks.push(run("overview", async () => {
    const o = await stage("summaries", "overview", () => askOne("overview", digest(), `Task: return ONLY {"overview":{"summary":string,"objectives":[{"text":string,"pages":[int]}] (at least 3),"topics":[{"id":"t1","name":string,"pages":[int]}] (at least 3)}}. Adapt the topics to this lecture's subject (pathways for biochemistry, microscopic features for histology, morphology/pathogenesis for pathology, organisms/diagnosis for microbiology).`, StudyContent.pick({ overview: true }), 4000));
    Object.assign(core, o); saveCore();
  }));
  try {
    await visionTask;
  } catch (e) {
    if (isStop((e as Error).message)) { await Promise.allSettled(tasks); throw e; }
  }
  const D = digest();
  timing.digestChars = D.length;
  const halves = split(pagesNow(), Math.max(1, Math.ceil(studyPages.length / 15)));

  const keywordsTask = run("keywords", async () => {
    const kw = await stage("visuals", "keywords", () => askItems("keywords", D, (n, have) => `${T.visuals}\nFor this request return ONLY ${n} "keywords" (cover the EMPHASIZED phrases first), each a different term.${already("terms", have.map((k) => k.term))}`, "keywords", Keyword, tg.keywords, tg.keywordsMin, local ? 7000 : 14000, { accept: uniqueBy((k) => k.term), batch: local ? 12 : tg.keywords, saved: bank("visuals", "keywords-list") }));
    // coverage-driven top-up: code finds the highlighted lecture terms no keyword covers yet; AI writes entries only for those
    const audit = keywordAudit(ex, kw.map((k) => [k.term, k.answer, k.definition, k.sentence].join(" ")));
    const missing = audit.rows.filter((r) => !r.excluded && !r.matched);
    let extra: typeof kw = [];
    if (missing.length && audit.ratio < 0.85) {
      const terms = missing.slice(0, 120);
      const onPages = new Set(terms.flatMap((t) => t.pages));
      const need = Math.min(60, terms.length);
      const have = new Set(kw.map((k) => k.term.toLowerCase()));
      extra = await stage("visuals", `keywords-topup-${crypto.createHash("sha1").update(terms.map((t) => t.text).join("|")).digest("hex").slice(0, 10)}`, () =>
        askItems("keywords top-up", digest(pagesNow().filter((pg) => onPages.has(pg.n))), (n, made) => `${T.visuals}\nThese EMPHASIZED lecture terms have no keyword entry yet: ${terms.filter((t) => !made.some((k) => norm(`${k.term} ${k.sentence}`).includes(norm(t.text)))).map((t) => `"${t.text}" (p.${[...new Set(t.pages)].join(",")})`).join("; ")}.\nReturn ONLY ${n} "keywords" entries that cover them (one per term; merge near-duplicates into one entry; keep the exact lecture wording in "term"). Use only what these pages say.`, "keywords", Keyword, need, 1, local ? 7000 : 14000, { accept: (k, got) => !have.has(k.term.toLowerCase()) && !got.some((g) => g.term.toLowerCase() === k.term.toLowerCase()), batch: local ? 12 : 30, rounds: Math.ceil(need / (local ? 12 : 30)) })).catch((e) => { if (isStop((e as Error).message)) throw e; return [] as typeof kw; });
    }
    core.keywords = [...kw, ...extra].map((k, i) => ({ ...k, id: `kw${i + 1}` })); saveCore();
  });
  tasks.push(keywordsTask);
  const rapidTask = run("rapid-revision", async () => {
    const b1 = await stage("summaries", "quick", () => askOne("rapid-revision", D, `Task: revision summaries, return ONLY the top-level keys master, fiveMinute (8 items), sixtySecond (5 strings), slideKeywords (one per content page), triggers (10 keyword→answer items). priority is high|medium|low; provenance is lecture|simplified|supplementary|review. The master summary must cover every educational point of the lecture.`, sp.pick({ master: true, fiveMinute: true, sixtySecond: true, slideKeywords: true, triggers: true }), local ? 8000 : 12000));
    core.summaries = { ...summaries(), ...b1 }; saveCore();
  });
  tasks.push(rapidTask);
  /** Knowledge base ready (keywords + master summary): later sections use it instead of re-sending the lecture. */
  const kbReady = () => D.length <= 12000 ? Promise.resolve(D) : Promise.allSettled([keywordsTask, rapidTask]).then(() => kbText());
  tasks.push(run("slides", async () => {
    const per = local ? 2 : 5;
    const chunks = split(pagesNow(), Math.ceil(ex.pageCount / per));
    const repeated = repeatedLines(ex.pages);
    const done: z.infer<typeof PageExplanation>[] = [];
    const results = await Promise.allSettled(chunks.map(async (chunk) => {
      const range = `${chunk[0].n}-${chunk[chunk.length - 1].n}`;
      const r = await stage("pages", range, async () => {
        // Remember valid pages even if a later reply is truncated or fails validation.
        const accepted = new Map<number, z.infer<typeof PageExplanation>>();
        for (const page of chunk) {
          const prior = peek<z.infer<typeof PageExplanation>>("pages", `slide-${page.n}`) ??
            (pagesDoc.pages as z.infer<typeof PageExplanation>[] | undefined)?.find(item => item.n === page.n);
          if (prior?.n === page.n && PageExplanation.safeParse(prior).success) {
            prior.recall = prior.recall.filter((c) => !isWeakRecall(c.q, c.a));
            accepted.set(page.n, prior);
          }
        }
        // a slide is asked for again only when its explanation is missing or invalid: first together, then one by one
        for (let round = 0; round < 3 && accepted.size < chunk.length; round++) {
          const missing = chunk.filter(page => !accepted.has(page.n));
          const groups = round < 2 ? [missing] : missing.map(page => [page]);
          for (const group of groups) {
            const result = await askItems(`slides ${range}`, lectureBlock(group),
              () => `${T.pages(group.map(page => page.n).join(", "))}\nPoints that each need their own sentences entry: ${group.map(page => { const xs = slidePoints(page.text, "", repeated); return `slide ${page.n} has ${xs.length}: ${xs.map((x) => x.slice(0, 28)).join(" | ")}`; }).join("; ")}.`, "pages", PageExplanation.omit({ aside: true }),
              group.length, 0, local ? 7000 : 16000, {
                rounds: 1, quality: round === 2,
                accept: (item, seen) => {
                  const source = group.find(page => page.n === item.n);
                  if (!source || seen.some(page => page.n === item.n)) return false;
                  item.recall = item.recall.filter((c) => !isWeakRecall(c.q, c.a));
                  return true;
                },
              });
            for (const item of result) {
              await stage("pages", `slide-${item.n}`, async () => item);
              accepted.set(item.n, item);
              const saved = (pagesDoc.pages ?? []) as z.infer<typeof PageExplanation>[];
              pagesDoc.pages = [...saved.filter(page => page.n !== item.n), item].sort((a,b) => a.n-b.n);
              savePages();
            }
          }
        }
        const missing = chunk.filter(page => !accepted.has(page.n));
        if (missing.length) throw new Error(`Slides still needing valid explanations: ${missing.map(page => page.n).join(", ")}. Valid pages were saved for retry.`);
        return chunk.map(page => accepted.get(page.n)!);
      });
      done.push(...r);
      const prior = ((pagesDoc.pages as z.infer<typeof PageExplanation>[] | undefined) ?? []).filter((x) => !done.some((d) => d.n === x.n));
      pagesDoc.pages = [...prior, ...done].sort((a, b) => a.n - b.n); savePages(); // a failed chunk keeps its earlier pages
    }));
    const failures = results.filter(result => result.status === "rejected");
    if (failures.length) {
      const stop = failures.find(result => isStop(String(result.reason?.message ?? result.reason)));
      if (stop) throw stop.reason;
      const paused = failures.find(result => pauseOf(result.reason));
      if (paused) throw paused.reason;
      throw new Error(failures.map(result => String(result.reason?.message ?? result.reason)).join(" "));
    }
    // points that the answers above still skipped: up to 20 of them, from any slides, per request
    const pages = () => (pagesDoc.pages as z.infer<typeof PageExplanation>[]) ?? [];
    const missing = () => pointCount(pages(), pagesNow()).missing;
    for (let tries = Math.ceil([...missing().values()].flat().length / POINT_BATCH); tries > 0 && !local; tries--) {
      const points = batchOf(missing());
      if (!points.length) break;
      try {
        const made = toMorePoints(points, readPoints((await call("slide points", pointsRequest(points, pagesNow()))).text));
        if (!Object.keys(made).length) break;
        pagesDoc.pages = withPoints(pages(), made, (n) => pagesNow().find((x) => x.n === n)?.text ?? ""); savePages();
      } catch (e) {
        if (isStop((e as Error).message)) throw e;
        break; // the guide is complete without them; the slide offers "Explain the other points"
      }
    }
  }));
  const mcqsTask = run("mcqs", async () => {
    type Q = z.infer<typeof MCQ>;
    const target = mode === "express" ? Math.min(EXPRESS_MCQS, tg.mcq) : tg.mcq;
    const store = bank<Q>("mcqs", "set");
    const fresh = uniqueBy<Q>((q) => q.stem);
    const problems = (q: Q) => [...mcqOptionProblems(q), ...giveawayProblems(q)];
    const all: Q[] = [];
    const add = (qs: unknown[]) => { for (const x of qs) { const v = MCQ.safeParse(normalizeMcqShape(x)); if (v.success && !hintRevealsAnswer(v.data) && fresh(v.data, all) && !problems(v.data).length && !itemMedicalProblems(v.data).length) all.push(fixPages(v.data)); } };
    add(earlier("mcqs")); // questions kept by an earlier or unfinished run count toward the target (an Express set too)
    const publish = () => {
      store.save(all);
      const shown = (readJson(path.join(f.dir, "questions.json")) as { mcqs?: Q[] } | undefined)?.mcqs ?? [];
      // questions the student has already seen keep their place (answers are saved by number); new ones follow
      const place = new Map(shown.map((q, i) => [norm(q.stem), i]));
      all.sort((a, b) => (place.get(norm(a.stem)) ?? 1e6) - (place.get(norm(b.stem)) ?? 1e6));
      // never replace a longer saved set while a new one is still growing
      if (all.length >= shown.length) writeQuestions({ mcqs: all.slice(0, tg.mcq).map((q, i) => rotate(q, i, "q")) });
    };
    let empty = 0;
    for (let pass = 0; pass < (local ? 14 : 4) && all.length < target && empty < 2; pass++) {
      const before = all.length;
      const need = target - before;
      // first pass: about 12 questions per part of the lecture, side by side; later passes fill the gap across the whole lecture
      const parts = local || pass || need <= 8 ? [null] : split(pagesNow(), Math.max(1, Math.min(Math.ceil(studyPages.length / 6), Math.ceil(need / 12))));
      const counts = shares(local ? Math.min(4, need) : need + parts.length, parts.length); // one spare per part, since a few never pass the checks
      const settled = await Promise.allSettled(parts.map((part, i) => {
        const range = part ? `${part[0].n}-${part[part.length - 1].n}` : "";
        return askItems(part ? `mcqs ${range}` : "mcqs top-up", part ? digest(part) : D, (n) => `${T.mcqs(n, 0)}\n${part ? `Use only slides ${range}.` : "Cover the most exam-relevant points across the whole lecture."} Original BMC-style and SMLE-style practice questions only.${already("questions", all.map((q) => q.stem), 70)}`, "mcqs", MCQ, counts[i], 0, local ? 7000 : 14000, { rounds: 1, accept: (q: Q, have: Q[]) => !hintRevealsAnswer(q) && fresh(q, [...all, ...have]), quality: !local, problems });
      }));
      for (const r of settled) if (r.status === "fulfilled") add(r.value);
      if (all.length > before) publish();
      const failed = settled.find((r) => r.status === "rejected");
      if (failed) throw (failed as PromiseRejectedResult).reason;
      empty = all.length === before ? empty + 1 : 0;
    }
    publish();
    if (all.length < Math.ceil(target * ENOUGH_MCQS)) throw new Error(`only ${all.length} of ${target} MCQs passed the checks so far; they are saved and the rest is written on the next try`);
    if (all.length < target) progress.detail.mcqs.note = `${all.length} of ${target} questions; the others did not pass the checks`;
  });
  tasks.push(mcqsTask);
  const diagramsTask = run("diagrams", async () => {
    const v = await stage("visuals", "diagrams-loops", () => askOne("diagrams", D, `${T.visuals}\nFor this request return ONLY {"diagrams":[${tg.diagrams} diagrams suited to this subject],"loops":[${tg.loops} looping animations with varied templates]} (no keywords).`, z.object({ diagrams: z.array(Diagram).min(2), loops: z.array(LoopAnim).min(tg.loopsMin).max(20) }), local ? 8000 : 10000));
    core.diagrams = v.diagrams.map((d, i) => { const nodes = new Set(d.nodes.map((n) => n.id)); return { ...d, id: `d${i + 1}`, edges: d.edges.filter((e) => nodes.has(e.from) && nodes.has(e.to)) }; });
    core.loops = v.loops.map((l, i) => ({ ...l, id: `loop${i + 1}` })); saveCore();
  });
  tasks.push(diagramsTask);
  tasks.push(run("final-revision", async () => {
    const ctx = await kbReady();
    const a1 = await stage("summaries", "final", () => askOne("final-revision", ctx, `Task: final exam revision. Return ONLY {"finalRevision":{"mustKnow":[8 short facts],"lastMinute":[5 short tips]}} taken from the lecture.`, StudyContent.pick({ finalRevision: true }), 3000));
    Object.assign(core, a1); saveCore();
  }));
  const clinicalTask = run("clinical", async () => {
    const cl = await stage("clinical", `n${tg.clinical}`, () => askItems("clinical", D, (n, have) => `${T.clinical}\nFor this request return ${n} case(s).${already("cases", have.map((c) => c.vignette), 90)}`, "clinical", ClinicalMCQ, tg.clinical, tg.clinicalMin, local ? 7000 : 14000, { accept: (q: z.infer<typeof ClinicalMCQ>, have: z.infer<typeof ClinicalMCQ>[]) => !hintRevealsAnswer(q) && uniqueBy<z.infer<typeof ClinicalMCQ>>((item) => item.vignette.slice(0, 80))(q, have), batch: local ? 1 : tg.clinical, quality: !local, rounds: local ? 8 : 4, saved: bank("clinical", "set"), problems: (q) => [...mcqOptionProblems(q), ...giveawayProblems(q)] }));
    writeQuestions({ clinical: cl.map((q, i) => {
      const r = rotate(q, i + 1, "c");
      return { ...r, id: `c${i + 1}`, clues: exactClues(r) };
    }) });
  });
  tasks.push(clinicalTask);
  const detailedTask = run("detailed-summaries", async () => {
    const [c1, links] = await Promise.all([
      stage("summaries", "visual", () => askOne("detailed-summaries", D, `Task: return ONLY the top-level keys comparisonTables (only where the lecture compares things; at least 1), flowcharts (mechanisms/pathways/diagnostic steps, 3+ steps), mindMap (3+ branches), 20-30 distinct, concise mnemonics and memory hooks with source pages (provenance "simplified"; use fewer only if the source has fewer distinct facts), traps (4 common confusions). Use real page numbers.`, sp.pick({ comparisonTables: true, flowcharts: true, mindMap: true, mnemonics: true, traps: true }), local ? 8000 : 10000)),
      stage("links", "concepts-interlinks", () => askOne("concepts", D, T.links, z.object({ concepts: z.array(Concept).min(3), interlinks: z.array(Interlink).min(3) }), local ? 8000 : 8000)),
    ]);
    core.summaries = { ...summaries(), ...c1 }; saveCore();
    pagesDoc.concepts = links.concepts.map((c, i) => ({ ...c, id: `c${i + 1}` }));
    pagesDoc.interlinks = nameLinks(links.concepts, links.interlinks).map((c, i) => ({ ...c, id: `l${i + 1}` })); savePages();
  });
  tasks.push(detailedTask);
  // flashcards and games may reference diagram ids, so they start once diagrams are done (or failed)
  const diagramIds = () => new Set(((core.diagrams as { id: string }[]) ?? []).map((d) => d.id));
  tasks.push(diagramsTask.then(() => run("flashcards", async () => {
    const ids = diagramIds();
    const hint = ((core.diagrams as { id: string; nodes: { id: string }[] }[]) ?? []).map((d) => `${d.id} (nodes: ${d.nodes.map((n) => n.id).join("/")})`);
    const kb = await kbReady();
    const fc = await stage("flashcards", `n${tg.flash}`, () => askItems("flashcards", kb, (n, have) => `${T.flashcards(hint)}\nFor this request return ${n} cards on different facts.${already("cards", have.map((c) => c.front))}`, "flashcards", Flashcard, tg.flash, tg.flashMin, local ? 6000 : 14000, { accept: (c, have) => uniqueBy<z.infer<typeof Flashcard>>((x) => x.front)(c, have) && !isDuplicateCard(c, have) && (!c.diagramId || ids.has(c.diagramId)) && Array.isArray(c.hints) && c.hints.length === 2 && c.hints.every((hint) => hint.trim().length >= 8), batch: local ? 8 : 20, rounds: local ? 10 : 4, saved: bank("flashcards", "set") }));
    writeJson(path.join(f.dir, "flashcards.json"), { flashcards: fc.map((c, i) => ({ ...c, id: `fc-${String(i + 1).padStart(2, "0")}` })) });
  })));
  tasks.push(diagramsTask.then(() => run("activities", async () => {
    type Game = z.infer<typeof Activity>;
    const ids = diagramIds();
    const ctx = (await kbReady()) + `\nAvailable diagram ids: ${[...ids].join(", ") || "(none)"}`;
    // spelling is checked against the whole lecture, not only the part that fits in the prompt
    const sourceText = `${ctx}\n${pagesNow().map((pg) => pg.text).join("\n")}`;
    const all = ACTIVITY_BATCHES.flat() as ActivityType[];
    const acts = new Map<string, Game>();
    const why = new Map<string, string>();
    const keep = (x: unknown) => {
      const slides = pagesNow();
      const from = pageOf(x, slides);
      const v = salvageParse(Activity, coerceToSchema(Activity, normalizeActivityShape(normalizeTypes(x), from ? [from] : slides.slice(0, 8).map((pg) => pg.n))), slides);
      const type = (x as { type?: string } | null)?.type ?? "?";
      if (!v.success) { why.set(type, v.error.issues.slice(0, 2).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")); return; }
      const game = fixPages(v.data);
      const bad = [...activityProblems(game, ids, { sourceText }), ...itemMedicalProblems(game)];
      if (bad.length) why.set(type, bad.slice(0, 2).join("; "));
      else if (!acts.has(game.type)) acts.set(game.type, { ...game, id: `act-${game.type}` });
    };
    const missing = () => all.filter((t) => !acts.has(t));
    const save = () => writeJson(path.join(f.dir, "activities.json"), { activities: all.flatMap((t) => (acts.has(t) ? [acts.get(t)!] : [])) });
    const before = earlier("activities");
    // games of an earlier run are kept (after "regenerate" its files are gone, so everything is written again)
    if (before.length) [...before, ...((readJson(path.join(f.dir, "activities.json")) as { activities?: unknown[] } | undefined)?.activities ?? [])].forEach(keep);
    /** One request, one game under each requested name, so the model cannot repeat or skip a type. */
    const ask = async (types: ActivityType[]) => {
      if (!types.length) return;
      const variant = (t: ActivityType) => (Activity.options as readonly z.ZodTypeAny[]).find((o) => (o as z.AnyZodObject).shape.type.value === t)!;
      const fix = types.filter((t) => why.has(t)).map((t) => `${t}: ${why.get(t)}`).join(" | ");
      const prompt = `${ctx}\n\n${T.activities(types)}${fix ? `\nProblems in an earlier try, avoid them: ${fix.slice(0, 600)}` : ""}`;
      hooks.guard(estimateCostUsd(p.model, Math.ceil(prompt.length / 3), 14000));
      const r = await call(`games ${types[0]}…`, { system: SYSTEM, content: prompt, maxTokens: local ? 4000 : 14000, purpose: "generation", schema: { type: "object", properties: Object.fromEntries(types.map((t) => [t, jsonSchemaOf(variant(t))])), required: types } });
      gamesIn(r.text, types).forEach(keep);
      save();
      if (acts.size) writeJson(path.join(stageDir, `activities-set-${key("activitiesset")}.json`), [...acts.values()]);
    };
    const groups = (local ? all.map((t) => [t]) : (ACTIVITY_BATCHES as ActivityType[][])).map((g) => g.filter((t) => !acts.has(t)));
    const settled = await Promise.allSettled(groups.map(ask));
    const stop = settled.find((r) => r.status === "rejected" && isStop(String((r.reason as Error)?.message)));
    if (stop) throw (stop as PromiseRejectedResult).reason;
    // Games the model did not write validly are built from the finished guide: checked content, no AI call.
    if (missing().length) {
      await Promise.allSettled([keywordsTask, rapidTask, mcqsTask, clinicalTask, detailedTask]);
      const q = readJson(path.join(f.dir, "questions.json")) as { mcqs?: z.infer<typeof MCQ>[]; clinical?: z.infer<typeof ClinicalMCQ>[] } | undefined;
      const title = (readJson(path.join(f.dir, "meta.json")) as { title?: string } | undefined)?.title ?? "this lecture";
      for (const game of gamesFromGuide({ title, keywords: (core.keywords as z.infer<typeof Keyword>[]) ?? [], summaries: summaries() as Partial<Summaries>, diagrams: (core.diagrams as z.infer<typeof Diagram>[]) ?? [], interlinks: (pagesDoc.interlinks as z.infer<typeof Interlink>[]) ?? [], mcqs: q?.mcqs ?? [], clinical: q?.clinical ?? [], pages: studyPages.map((pg) => pg.n) }, missing())) acts.set(game.type, game);
      save();
    }
    // what is left needs the model once more
    if (missing().length) {
      const again = await Promise.allSettled((local ? missing().map((t) => [t]) : [missing()]).map(ask));
      const s = again.find((x) => x.status === "rejected" && isStop(String((x.reason as Error)?.message)));
      if (s) throw (s as PromiseRejectedResult).reason;
      settled.push(...again);
    }
    save();
    const left = missing();
    if (!left.length) return;
    if (acts.size < MIN_GAMES) {
      // Too few because the allowance ran out, here or in a section the games are built from: wait for it, nothing is wrong.
      const paused = settled.find((r) => r.status === "rejected" && pauseOf(r.reason)) as PromiseRejectedResult | undefined;
      const waitsFor = (["keywords", "rapid-revision", "detailed-summaries", "mcqs", "clinical"] as const).some((x) => progress.sections[x] === "paused") ? lastPause : undefined;
      throw paused?.reason ?? waitsFor ?? new Error(`${left.length} of ${all.length} game types could not be written validly: ${left.join(", ")}`);
    }
    progress.detail.activities.note = `${all.length - left.length} of ${all.length} games; not ready: ${left.join(", ")}`;
  })));

  const settled = await Promise.allSettled(tasks);
  const stop = settled.find((x) => x.status === "rejected" && isStop(String((x.reason as Error)?.message)));
  if (stop && stop.status === "rejected") throw stop.reason;
  saveProgress();

  // slides that were explained before the diagrams existed may name one that was not drawn
  if (Array.isArray(pagesDoc.pages) && Array.isArray(core.diagrams)) {
    const drawn = diagramIds();
    const pages = pagesDoc.pages as z.infer<typeof PageExplanation>[];
    if (pages.some((pg) => pg.diagramId && !drawn.has(pg.diagramId))) {
      pages.forEach((pg) => { if (pg.diagramId && !drawn.has(pg.diagramId)) delete pg.diagramId; });
      savePages();
    }
  }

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
