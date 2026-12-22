/** A made-up class for the judge tour and for teachers who want to see an example first. Nobody in it is real. */
import { explanationArabic, optionArabic, questionArabic, slideArabic } from "@/app/demo/copy";
import { questions, slides } from "@/app/demo/jaundice";
import { pulseCode, seeded, type PulseAnswer, type PulseQuestion, type Sure } from "@/lib/class-pulse";

export const DEMO_QUESTIONS: PulseQuestion[] = questions.map((q, i) => ({ id: `jaundice-${i + 1}`, stem: q.q, options: q.options, answer: q.answer, explanation: q.explanation, pages: [q.page] }));
export const demoText = (q: PulseQuestion, ar: boolean): PulseQuestion => {
  const i = DEMO_QUESTIONS.findIndex((x) => x.id === q.id);
  return ar && i >= 0 ? { ...q, stem: questionArabic[i], options: q.options.map((o) => optionArabic[o] ?? o), explanation: explanationArabic[i] } : q;
};
export const demoSlide = (n: number, ar: boolean) => (ar ? slideArabic : slides)[n - 1] as [string, string] | undefined;

export type Trap = { choice: number; share: number };
/** The mistakes built into the made-up class: what they believe, and how many of them. */
export const DEMO_TRAPS: Record<string, Trap> = {
  "jaundice-2": { choice: DEMO_QUESTIONS[1].options.indexOf("Unconjugated"), share: 0.62 },
  "jaundice-8": { choice: DEMO_QUESTIONS[7].options.indexOf("Accelerated heme breakdown alone"), share: 0.36 },
};

export function madeUpClass(list: PulseQuestion[], size: number, traps: Record<string, Trap> = {}, seed = "class") {
  return Array.from({ length: size }, (_, s) => {
    const next = seeded(`${seed}|${s}`);
    const able = 0.6 + next() * 0.35;
    const answers: Record<string, PulseAnswer> = {};
    for (const q of list) {
      if (next() < 0.05) continue; // not everybody answers everything
      const trap = traps[q.id];
      if (trap && next() < trap.share) { answers[q.id] = { choice: trap.choice, sure: next() < 0.88 ? 3 : 2 }; continue; }
      const right = next() < able;
      const others = q.options.map((_, i) => i).filter((i) => i !== q.answer);
      const sure: Sure = right ? (next() < 0.6 ? 3 : 2) : next() < 0.12 ? 3 : next() < 0.5 ? 2 : 1;
      answers[q.id] = { choice: right ? q.answer : others[Math.floor(next() * others.length)], sure };
    }
    return { answers, code: pulseCode(list, answers, `${seed}|student|${s}`)! };
  });
}
