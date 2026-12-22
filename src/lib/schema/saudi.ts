/**
 * "Saudi Lens": one lecture seen the way the SMLE (Saudi Medical Licensing Exam) and Saudi practice see it —
 * why it matters here, Hajj / Ramadan / ethics / public-health angles (only where truly linked),
 * the traps exam questions set, and a few practice questions set in Saudi hospitals.
 * One cheap AI call per lecture; the answer is checked and cleaned here before it is saved.
 */
import { z } from "zod";

export const SAUDI_TAGS = ["saudi", "hajj", "ramadan", "ethics", "public", "genetic"] as const;
const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const pageList = z.array(z.number().int().positive()).max(6).default([]);

export const SaudiPoint = z.object({
  tag: z.enum(SAUDI_TAGS).catch("saudi"),
  title: text(3, 90),
  text: text(10, 520),
  check: z.boolean().default(false), // depends on a current Saudi guideline or goes beyond the lecture
  pages: pageList,
});
export const SaudiTrap = z.object({ tempt: text(3, 240), truth: text(3, 240), why: text(5, 420), pages: pageList });
export const SaudiMcq = z.object({
  stem: text(30, 900),
  options: z.array(text(1, 200)).min(4).max(5),
  answer: z.number().int().min(0).max(4),
  why: text(10, 640),
  pages: pageList,
});
export const SaudiLens = z.object({
  why: text(20, 640),
  points: z.array(SaudiPoint).min(3).max(7),
  traps: z.array(SaudiTrap).min(2).max(6),
  mcqs: z.array(SaudiMcq).min(2).max(5),
});
export type SaudiPoint = z.infer<typeof SaudiPoint>;
export type SaudiTrap = z.infer<typeof SaudiTrap>;
export type SaudiMcq = z.infer<typeof SaudiMcq>;
export type SaudiLens = z.infer<typeof SaudiLens>;

export const SAUDI_PROMPT = `Write the "Saudi Lens" for this lecture: how its topics show up for a doctor working in Saudi Arabia and in the SMLE (Saudi Medical Licensing Exam).
Write in simple English: short sentences, everyday words, explain any hard term in a few words.
Return JSON only, in this shape:
{"why":"...","points":[{"tag":"saudi","title":"...","text":"...","check":false,"pages":[3]}],"traps":[{"tempt":"...","truth":"...","why":"...","pages":[5]}],"mcqs":[{"stem":"...","options":["...","...","...","..."],"answer":1,"why":"...","pages":[7]}]}

why: 2–3 sentences on why this lecture's topics matter in Saudi practice.
points: 4–6 items. tag is one of:
- "saudi": how often it is seen or how it is handled in Saudi hospitals and clinics
- "hajj": Hajj or Umrah (crowds, heat, shared camps and food, vaccines for pilgrims)
- "ramadan": fasting (fitting doses into suhoor and iftar, who should not fast)
- "ethics": consent, privacy, chaperones, same-gender care, end of life, Islamic rulings that change what a doctor does
- "public": vaccines, screening, prevention and public health in Saudi Arabia
- "genetic": consanguinity and inherited conditions common in the region (sickle cell disease, thalassaemia, G6PD deficiency)
Check every angle against the topic: does fasting change it? Do the heat, crowds and exertion of Hajj change it? Does consanguinity matter? Is there an ethical or Islamic rule that changes what the doctor does? Is there a local habit or exposure (for example traditional remedies, kohl, camel milk, the diet)? Include an angle only when the answer is yes, and make it concrete. Never force a link.
text: 1–3 practical sentences. check: true when the point depends on a current Saudi guideline or schedule, or goes beyond the lecture.
traps: 3–5 items: "tempt" is a wrong answer exam questions tempt students with, "truth" is the right answer, "why" explains it in 1–2 sentences.
mcqs: exactly 3 SMLE-style questions set in Saudi Arabia. stem: a short clinical vignette (age, sex, a Saudi city or setting, the key findings) that ends with a question. options: 4 answers. answer: the 0-based index of the right option. why: why it is right and why the most tempting wrong option is wrong.
Rules:
- Base every medical fact on the lecture or on standard, well-established medicine.
- Never give exact prevalence figures, percentages, years or drug doses. Use words like "common" or "a leading cause".
- Do not name a specific Saudi guideline document unless you are sure of it; set check to true instead.
- pages: lecture page numbers that support the item ([] when it goes beyond the lecture).`;

type Obj = Record<string, unknown>;
const objs = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter((x): x is Obj => !!x && typeof x === "object") : []);

/** Validates an AI answer: keeps only real page numbers, fixes letter answers ("B") and "A) " option prefixes, drops broken items. */
export function cleanSaudi(raw: unknown, pageCount: number): SaudiLens | null {
  const top = raw && typeof raw === "object" ? (raw as Obj) : null;
  const o = top && top.lens && typeof top.lens === "object" ? (top.lens as Obj) : top;
  if (!o) return null;
  const pg = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= pageCount))].slice(0, 6) : []);
  const keep = <T,>(list: Obj[], schema: z.ZodType<T>, fix: (x: Obj) => Obj, max: number) =>
    list.flatMap((x) => { const r = schema.safeParse(fix(x)); return r.success ? [r.data] : []; }).slice(0, max);
  const points = keep(objs(o.points), SaudiPoint, (p) => ({ ...p, check: p.check === true || p.check === "true", pages: pg(p.pages) }), 7);
  const traps = keep(objs(o.traps), SaudiTrap, (t) => ({ ...t, pages: pg(t.pages) }), 6);
  const mcqs = keep(objs(o.mcqs), SaudiMcq, (m) => {
    let a: unknown = m.answer;
    if (typeof a === "string") { const s = a.trim(); a = /^[A-Ea-e]$/.test(s) ? s.toUpperCase().charCodeAt(0) - 65 : Number(s); }
    const options = Array.isArray(m.options) ? m.options.map((x) => String(x).replace(/^\s*[A-Ea-e][).:]\s+/, "").trim()) : [];
    return { ...m, options, answer: a, pages: pg(m.pages) };
  }, 5).filter((m) => m.answer < m.options.length);
  const r = SaudiLens.safeParse({ why: o.why, points, traps, mcqs });
  return r.success ? r.data : null;
}
