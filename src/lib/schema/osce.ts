/**
 * "History taking (OSCE)": worked example stations built from one lecture. Each station shows
 * the exact, simple-English words a good candidate says — history questions with a short "why",
 * the explanation to the patient, instructions, side effects and safety-netting.
 */
import { z } from "zod";

export const OSCE_KINDS = ["ask", "explain", "instruct", "warn", "safetynet"] as const;
const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const pageList = (max: number) => z.array(z.number().int().positive()).max(max).default([]);

export const OsceLine = z.object({
  label: z.string().trim().max(40).default(""),
  say: text(3, 420),
  why: z.string().trim().max(300).default(""),
});
export const OsceSection = z.object({ title: text(3, 90), kind: z.enum(OSCE_KINDS), lines: z.array(OsceLine).min(1).max(8), pages: pageList(6) });
export const OsceStation = z.object({
  id: text(1, 40),
  title: text(3, 90),
  setting: text(3, 80),
  patient: text(20, 600),
  diagnosis: text(3, 140),
  task: text(10, 300),
  plan: z.string().trim().max(600).default(""),
  sections: z.array(OsceSection).min(7).max(9), // fewer means the answer was cut off: try again
  pages: pageList(8),
});
export type OsceLine = z.infer<typeof OsceLine>;
export type OsceSection = z.infer<typeof OsceSection>;
export type OsceStation = z.infer<typeof OsceStation>;
export const OsceContent = z.object({ stations: z.array(OsceStation).min(1).max(15) });

/** Validates AI output: keeps only real lecture pages, accepts plain-string lines, drops broken stations. */
export function cleanOsce(raw: unknown, pageCount: number): OsceStation[] {
  const obj = raw as { stations?: unknown } | null;
  const list = Array.isArray(raw) ? raw : obj && typeof obj === "object" && Array.isArray(obj.stations) ? obj.stations : [];
  const pages = (p: unknown) => (Array.isArray(p) ? [...new Set(p.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= pageCount))].slice(0, 6) : []);
  const line = (l: unknown) => (typeof l === "string" ? { say: l } : l);
  return list
    .flatMap((s, i) => {
      if (!s || typeof s !== "object") return [];
      const o = s as Record<string, unknown>;
      const sections = (Array.isArray(o.sections) ? o.sections : []).flatMap((x) => {
        if (!x || typeof x !== "object") return [];
        const sec = x as Record<string, unknown>;
        const kind = (OSCE_KINDS as readonly string[]).includes(String(sec.kind)) ? sec.kind : "ask";
        const r = OsceSection.safeParse({ ...sec, kind, pages: pages(sec.pages), lines: (Array.isArray(sec.lines) ? sec.lines : []).map(line).slice(0, 8) });
        return r.success ? [r.data] : [];
      });
      const r = OsceStation.safeParse({ ...o, id: `osce-${i + 1}`, pages: pages(o.pages).slice(0, 8), sections: sections.slice(0, 9) });
      return r.success ? [r.data] : [];
    })
    .slice(0, 15);
}

/** Joins the stations from the parallel AI calls, drops repeated titles and numbers them (at most 15). */
export function mergeOsce(...lists: OsceStation[][]): OsceStation[] {
  const seen = new Set<string>();
  const key = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
  return lists.flat().filter((s) => {
    if (seen.has(key(s.title))) return false;
    seen.add(key(s.title));
    return true;
  }).slice(0, 15).map((s, i) => ({ ...s, id: `osce-${i + 1}` }));
}

/** Step 1 of generation: one short AI call plans 6 different stations, so the parallel writers never repeat a patient. */
export const OsceOutline = z.object({
  title: text(3, 90),
  patient: text(10, 300),
  diagnosis: text(3, 140),
  kind: z.enum(["history", "explain", "treatment"]).catch("history"),
});
export type OsceOutline = z.infer<typeof OsceOutline>;
export function cleanPlan(raw: unknown): OsceOutline[] {
  const obj = raw as { plan?: unknown; stations?: unknown } | null;
  const list = Array.isArray(raw) ? raw : obj && typeof obj === "object" ? (Array.isArray(obj.plan) ? obj.plan : Array.isArray(obj.stations) ? obj.stations : []) : [];
  const seen = new Set<string>();
  return list.flatMap((o) => {
    const r = OsceOutline.safeParse(o);
    if (!r.success) return [];
    const k = r.data.title.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (seen.has(k)) return [];
    seen.add(k);
    return [r.data];
  }).slice(0, 6);
}
export const OSCE_PLAN_PROMPT = (n: number) => `Task: plan ${n} different OSCE history-taking stations from this lecture for a medical student preparing for the SMLE.
Mix three kinds, about equally: "history" (a patient comes with symptoms; take a focused history), "explain" (take a short history, then explain a diagnosis or a test), "treatment" (take a short history, then counsel on a treatment: how to take it, side effects, when to come back).
Spread the stations across ALL the conditions in the lecture and vary age, sex and setting (adult, child with a parent, older adult, pregnant woman). Never repeat the same patient or complaint.
Return {"plan":[{title (the main complaint in everyday words, never the diagnosis), patient (1 sentence: age, sex, setting and complaint; a realistic Saudi patient), diagnosis (from the lecture), kind: "history"|"explain"|"treatment"}]}. JSON only.`;
const KIND_HINT: Record<OsceOutline["kind"], string> = {
  history: "focus on asking the right questions",
  explain: "after a short history, focus on explaining the diagnosis or the test in plain English",
  treatment: "after a short history, focus on counselling about the treatment: how and when to take it, how long, side effects and when to come back",
};
/** Step 2: one call per planned station (run in parallel). */
export const osceStationPrompt = (o: OsceOutline) => `${OSCE_PROMPT(1)}
Write exactly this station — title: "${o.title}"; patient: ${o.patient}; diagnosis: ${o.diagnosis}; kind: ${o.kind} (${KIND_HINT[o.kind]}).`;

export const OSCE_PROMPT = (n: number) => `Task: write ${n} different OSCE history-taking stations from this lecture for a medical student preparing for the SMLE.
Each station is a worked EXAMPLE of exactly what a good candidate says — not a quiz. Use SIMPLE English: short sentences and everyday words a patient understands; use medical words only in the student notes.
Return {"stations":[Station...]}.
Station = {title (short: the patient's main complaint in everyday words, never the diagnosis), setting (e.g. "GP clinic, Jeddah"), patient (who comes in and why, 1-3 sentences, a realistic Saudi patient), diagnosis (the most likely diagnosis, from the lecture), task (the examiner's instruction, e.g. "Take a focused history, explain the likely diagnosis and agree a plan."), plan (2-3 sentences for the student: what you decide and why — the "your choice" step), sections: Section[6-9], pages (lecture pages the station is based on)}.
Section = {title, kind, lines: Line[2-6], pages}. Use these sections, in this order:
1. kind "ask", title "Step 1: Start the station" — greet, introduce yourself, check name and age, ask consent, open question.
2. kind "ask", title "Step 2: Ask about the main problem" — when it started, where, what it feels like, timing, what makes it better or worse.
3. kind "ask", title "Step 3: Red flags and safety questions" — dangerous features, and anything that would stop a treatment (contraindications).
4. kind "ask", title "Step 4: Past, drug, family and social history" — include allergies.
5. kind "ask", title "Step 5: Ideas, concerns and expectations".
6. kind "explain", title "Step 6: Explain it to the patient (plain English)".
7. kind "instruct", title "Step 7: The plan and your instructions" — each line has a label such as "Tests", "When to take it", "How to take it", "Duration", "Lifestyle".
8. kind "warn", title "Step 8: Side effects to warn about" — only if a treatment is given.
9. kind "safetynet", title "Step 9: When to come back (red flags)" — then close the consultation.
Line = {label ("" unless the section kind is "instruct"), say (the exact words spoken to the patient: friendly, simple, no jargon, no quotation marks), why (a short note for the student: why this matters or what a "yes" would change; "" if obvious)}.
Rules: facts must agree with the lecture. Anything not in the lecture (drug names, doses, guidelines) must be standard and safe, and that section's pages must be []. Never invent exact doses — say "as prescribed". JSON only.`;
