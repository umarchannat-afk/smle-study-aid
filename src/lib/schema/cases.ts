/**
 * "Lecture → Patient" cases: SMLE-style patient stories built from ONE lecture, solved step by step
 * (history → examination → investigations → diagnosis → management). Every step points back to the
 * lecture slides that explain it, so the learner sees why the bedside answer follows from the science.
 * Anything the lecture does not cover (usually treatment) goes in `beyond`, shown with a clear label.
 */
import { z } from "zod";

export const CASE_STAGES = ["history", "exam", "investigations", "diagnosis", "management"] as const;
export const SMLE_AREAS = ["Medicine", "Surgery", "Pediatrics", "Obstetrics & Gynecology", "Family & Community Medicine"] as const;

export const CaseStep = z.object({
  stage: z.enum(CASE_STAGES),
  reveal: z.string().min(10), // new information the learner sees at this step
  question: z.string().min(8),
  options: z.array(z.string().min(1)).min(3).max(5),
  answer: z.number().int().min(0),
  explanation: z.string().min(20), // the reasoning, linked to the lecture science
  pages: z.array(z.number().int().positive()).min(1), // slides that explain this step
});
export type CaseStep = z.infer<typeof CaseStep>;

export const PatientCase = z.object({
  id: z.string(),
  title: z.string().min(3), // short, no diagnosis spoiler
  setting: z.string().min(3), // e.g. "Emergency department, Jeddah"
  area: z.enum(SMLE_AREAS),
  presentation: z.string().min(40), // age, sex, complaint
  steps: z.array(CaseStep).min(3).max(5),
  pearl: z.string().min(10), // one-line bedside take-home
  beyond: z.string().optional(), // management/facts not in the lecture, clearly labelled in the UI
}).refine((c) => c.steps.every((s) => s.answer < s.options.length), { message: "answer index out of range" });
export type PatientCase = z.infer<typeof PatientCase>;

export const CasesContent = z.object({ cases: z.array(PatientCase).min(1).max(6) });
export type CasesContent = z.infer<typeof CasesContent>;

/** Keeps only valid cases and drops slide numbers that do not exist in this lecture. */
export function cleanCases(raw: unknown, pageCount: number): PatientCase[] {
  const list = Array.isArray((raw as { cases?: unknown })?.cases) ? (raw as { cases: unknown[] }).cases : [];
  const out: PatientCase[] = [];
  for (const [i, item] of list.entries()) {
    if (!item || typeof item !== "object") continue;
    const c = { ...(item as Record<string, unknown>), id: `case-${i + 1}` } as Record<string, unknown>;
    if (Array.isArray(c.steps)) c.steps = (c.steps as Record<string, unknown>[]).map((s) => ({ ...s, pages: Array.isArray(s?.pages) ? (s.pages as unknown[]).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= pageCount) : [] }));
    const r = PatientCase.safeParse(c);
    if (r.success) out.push(r.data);
  }
  return out.slice(0, 6);
}

export const CASES_PROMPT = (n: number) => `Task: turn this lecture into ${n} fictional SMLE-style patient cases that a student solves step by step.
Return {"cases":[Case...]}.
Case = {title (short, must NOT reveal the diagnosis), setting (a realistic Saudi setting, e.g. "Primary care clinic, Riyadh"), area: "Medicine"|"Surgery"|"Pediatrics"|"Obstetrics & Gynecology"|"Family & Community Medicine", presentation (age, sex, chief complaint, 1-3 sentences), steps:Step[3-5], pearl (one-line bedside take-home), beyond? (treatment or facts NOT in the lecture, kept short)}.
Step = {stage: "history"|"exam"|"investigations"|"diagnosis"|"management", reveal (the NEW findings shown at this step), question (one focused question), options:string[4] (plausible, one best answer), answer:int (0-based), explanation (2-3 sentences: WHY, linking the finding to the lecture's mechanism), pages:int[] (lecture pages that explain this step)}.
Rules: steps go in clinical order; each case uses at least 3 different stages and ends at diagnosis or management. Every answer must be supported by the lecture pages you cite; anything not in the lecture goes only in "beyond". Cover different topics of the lecture across the cases. Vary the correct option position.`;
