/**
 * ER Simulator: a live patient built from ONE lecture. The learner makes the decisions an SMLE
 * candidate would make, and every decision moves the vital signs. Unsafe choices are logged as
 * critical errors and the examiner-style debrief says whether the management was safe.
 * Diagnosis and tests are grounded in the cited lecture slides; anything outside the lecture has
 * no slide reference and is labelled "beyond this lecture" in the UI.
 */
import { z } from "zod";
export const SMLE_AREAS = ["Medicine", "Surgery", "Pediatrics", "Obstetrics & Gynecology", "Family & Community Medicine"] as const;

export const VITAL_KEYS = ["hr", "sbp", "dbp", "rr", "spo2", "temp"] as const;
export type VitalKey = (typeof VITAL_KEYS)[number];
const RANGE: Record<VitalKey, [number, number]> = { hr: [20, 220], sbp: [40, 260], dbp: [20, 160], rr: [4, 60], spo2: [50, 100], temp: [33, 42.5] };

export const Vitals = z.object({
  hr: z.number().min(20).max(220), sbp: z.number().min(40).max(260), dbp: z.number().min(20).max(160),
  rr: z.number().min(4).max(60), spo2: z.number().min(50).max(100), temp: z.number().min(33).max(42.5),
});
export type Vitals = z.infer<typeof Vitals>;
const Change = z.object(Object.fromEntries(VITAL_KEYS.map((k) => [k, z.number().min(-80).max(80).optional()])) as Record<VitalKey, z.ZodOptional<z.ZodNumber>>);

export const VERDICTS = ["best", "ok", "wrong", "harmful"] as const;
export const VERDICT_POINTS: Record<(typeof VERDICTS)[number], number> = { best: 2, ok: 1, wrong: 0, harmful: 0 };

export const SimAction = z.object({
  label: z.string().min(2),
  verdict: z.enum(VERDICTS),
  result: z.string().min(8), // what happens to the patient / what the test shows
  why: z.string().min(15),
  change: Change.default({}),
  pages: z.array(z.number().int().positive()).default([]), // [] = not covered by the lecture
});
export type SimAction = z.infer<typeof SimAction>;

export const SimStage = z.object({
  title: z.string().min(3),
  situation: z.string().min(15),
  actions: z.array(SimAction).min(3).max(5),
}).refine((s) => s.actions.filter((a) => a.verdict === "best").length === 1, { message: "exactly one best action" });
export type SimStage = z.infer<typeof SimStage>;

export const PatientSim = z.object({
  id: z.string(),
  title: z.string().min(3),
  setting: z.string().min(3),
  area: z.enum(SMLE_AREAS),
  patient: z.string().min(30),
  vitals: Vitals,
  stages: z.array(SimStage).min(3).max(5),
  debrief: z.string().min(20),
  beyond: z.string().optional(),
});
export type PatientSim = z.infer<typeof PatientSim>;

export const SimContent = z.object({ sims: z.array(PatientSim).min(1).max(10) });

/** New vital signs after an action, kept inside physiological limits. */
export function applyChange(v: Vitals, c: Partial<Record<VitalKey, number>>): Vitals {
  const out = { ...v };
  for (const k of VITAL_KEYS) {
    const [lo, hi] = RANGE[k];
    out[k] = Math.round(Math.min(hi, Math.max(lo, v[k] + (c[k] ?? 0))) * 10) / 10;
  }
  return out;
}

/** Vital signs outside the usual adult alarm limits. */
export function alarms(v: Vitals): VitalKey[] {
  const bad: VitalKey[] = [];
  if (v.hr > 120 || v.hr < 50) bad.push("hr");
  if (v.sbp < 90 || v.sbp > 180) bad.push("sbp");
  if (v.rr > 24 || v.rr < 10) bad.push("rr");
  if (v.spo2 < 92) bad.push("spo2");
  if (v.temp >= 38.5 || v.temp < 35) bad.push("temp");
  return bad;
}

/** Examiner score: points, critical (harmful) errors by stage, and a safe / unsafe verdict. */
export function simResult(sim: PatientSim, picks: number[]) {
  let score = 0;
  const critical: number[] = [];
  picks.forEach((p, i) => {
    const a = sim.stages[i]?.actions[p];
    if (!a) return;
    score += VERDICT_POINTS[a.verdict];
    if (a.verdict === "harmful") critical.push(i);
  });
  const max = sim.stages.length * 2;
  return { score, max, critical, safe: critical.length === 0 && score >= Math.ceil(max * 0.7) };
}

/** Keeps only valid simulations and drops slide numbers that do not exist in this lecture. */
export function cleanSims(raw: unknown, pageCount: number): PatientSim[] {
  const list = Array.isArray((raw as { sims?: unknown })?.sims) ? (raw as { sims: unknown[] }).sims : [];
  const out: PatientSim[] = [];
  const num = (x: unknown) => (typeof x === "number" ? x : Number(x));
  for (const [i, item] of list.entries()) {
    if (!item || typeof item !== "object") continue;
    const s = { ...(item as Record<string, unknown>), id: `sim-${i + 1}` } as Record<string, unknown>;
    if (s.vitals && typeof s.vitals === "object") s.vitals = Object.fromEntries(VITAL_KEYS.map((k) => [k, num((s.vitals as Record<string, unknown>)[k])]));
    if (Array.isArray(s.stages)) s.stages = (s.stages as Record<string, unknown>[]).slice(0, 5).map((st) => ({
      ...st,
      actions: Array.isArray(st?.actions) ? (st.actions as Record<string, unknown>[]).slice(0, 5).map((a) => ({
        ...a,
        change: Object.fromEntries(VITAL_KEYS.filter((k) => a?.change && Number.isFinite(num((a.change as Record<string, unknown>)[k]))).map((k) => [k, num((a.change as Record<string, unknown>)[k])])),
        pages: Array.isArray(a?.pages) ? (a.pages as unknown[]).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= pageCount) : [],
      })) : st?.actions,
    }));
    const r = PatientSim.safeParse(s);
    if (r.success) out.push(r.data);
  }
  return out.slice(0, 10);
}

export const SIM_PROMPT = (n: number) => `Task: build ${n} fictional SMLE-style "live patient" simulations from this lecture. The learner manages an evolving patient and every decision changes the vital signs.
Return {"sims":[Sim...]}.
Sim = {title (short, must NOT reveal the diagnosis), setting (a realistic Saudi setting, e.g. "Emergency department, Riyadh"), area: "Medicine"|"Surgery"|"Pediatrics"|"Obstetrics & Gynecology"|"Family & Community Medicine", patient (age, sex, complaint and key history in 1-3 sentences), vitals: {hr, sbp, dbp, rr, spo2, temp} (realistic starting numbers), stages: Stage[3-5], debrief (3-4 sentences: the safe approach in order, linked to the lecture), beyond? (management facts NOT in the lecture, short)}.
Stage = {title (e.g. "First 5 minutes", "Results are back"), situation (what is happening now and the new findings), actions: Action[3-4]}.
Action = {label (a concrete clinical action, max 12 words), verdict: "best"|"ok"|"wrong"|"harmful", result (what happens to the patient or what the test shows, 1-2 sentences), why (1-2 sentences of reasoning), change: {hr?, sbp?, dbp?, rr?, spo2?, temp?} (plausible change in each vital sign caused by this action), pages: int[] (lecture pages that support it; [] if the lecture does not cover it)}.
Rules: exactly one "best" action per stage, in varied positions; include at least one "harmful" (unsafe) option a careless candidate might choose; stages follow real clinical order (stabilise first if unstable, then assess, investigate, diagnose, treat, follow up). Ground diagnosis and investigations in the lecture pages you cite and never invent lecture content. Vital-sign changes must be physiologically plausible.`;
