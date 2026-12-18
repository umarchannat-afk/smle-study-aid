/**
 * Exam Twin: a model of ONE student, built only from that student's own answers.
 *  - what the twin still knows today and on exam day (FSRS memory model, replayed over every answer)
 *  - why marks are lost ("Mistake DNA")
 *  - which questions are worth the next ten minutes
 * No AI call is involved, and it gets sharper with every answer. It is a study estimate, not an SMLE score prediction.
 */
import { review } from "../srs";
import type { Attempt, CardState, MissReason, Progress, Rating } from "./client";
import { GUESS, recall } from "./twin-math";

const DAY = 864e5;
export const WAKE_AT = 5; // answers needed before the twin says anything
export const SLIP = 0.85; // below this a known answer counts as slipping away
export const MISS_REASONS: MissReason[] = ["trap", "forgot", "gap", "misread", "mixed", "rushed", "changed"];

export type TwinItem = {
  key: string; lectureId: string; qid: string; topic: string;
  known: boolean; // last answer was right
  lucky: boolean; // right, but marked as a guess
  sureWrong: boolean; // wrong while "Certain"
  stability: number; last: number; card: CardState;
};
export type DnaRow = { reason: MissReason; count: number; pct: number };
export type Twin = { items: TwinItem[]; now: number; sureWrong: TwinItem[]; slipping: TwinItem[]; solid: number; dna: DnaRow[]; misses: number };
export type RescueReason = "sure" | "wrong" | "slipping" | "new";
export type RescuePick = { key: string; lectureId: string; qid: string; reason: RescueReason };

const rate = (a: Attempt): Rating => (!a.correct ? 1 : a.confidence === "low" ? 2 : a.confidence === "high" ? 4 : 3);

/** Chance that this answer would be right at time `at`. Wrong answers stay a guess until they are answered correctly. */
export function chance(x: TwinItem, at: number) {
  if (!x.known) return GUESS;
  const r = recall((at - x.last) / DAY, x.stability);
  const p = x.lucky ? r * 0.6 : r; // a lucky guess is weak evidence
  return GUESS + (1 - GUESS) * p;
}
export const scoreAt = (items: TwinItem[], at: number) => (items.length ? Math.round((100 * items.reduce((s, x) => s + chance(x, at), 0)) / items.length) : 0);

/** Why one wrong answer was wrong: the student's own label first, otherwise read from how they answered. */
export function missReason(a: Attempt, knewBefore: boolean): MissReason {
  if (a.why) return a.why;
  if (a.dropped) return "changed";
  if (a.confidence === "high") return "trap";
  if (knewBefore) return "forgot";
  if (a.fast) return "rushed";
  return "gap";
}

export function buildTwin(p: Pick<Progress, "mcq">, now = Date.now(), scope?: string | string[]): Twin {
  const inScope = (id: string) => !scope || (typeof scope === "string" ? scope === id : scope.includes(id));
  const items: TwinItem[] = [];
  const tally = new Map<MissReason, number>();
  for (const [key, m] of Object.entries(p.mcq)) {
    const cut = key.indexOf(":");
    const lec = key.slice(0, cut);
    if (!m.attempts.length || !inScope(lec)) continue;
    let card: CardState | undefined, knew = false;
    for (const a of m.attempts) {
      if (!a.correct) { const r = missReason(a, knew); tally.set(r, (tally.get(r) ?? 0) + 1); }
      card = review(card, rate(a), new Date(a.at));
      knew ||= a.correct;
    }
    const last = m.attempts[m.attempts.length - 1];
    items.push({ key, lectureId: lec, qid: key.slice(cut + 1), topic: m.topic, known: last.correct, lucky: last.correct && last.confidence === "low", sureWrong: !last.correct && last.confidence === "high", stability: card!.stability, last: last.at, card: card! });
  }
  const misses = [...tally.values()].reduce((a, b) => a + b, 0);
  const slipping = items.filter((x) => x.known && chance(x, now) < SLIP);
  return {
    items, now: scoreAt(items, now), slipping,
    sureWrong: items.filter((x) => x.sureWrong),
    solid: items.filter((x) => x.known).length - slipping.length,
    dna: MISS_REASONS.map((reason) => ({ reason, count: tally.get(reason) ?? 0, pct: misses ? Math.round((100 * (tally.get(reason) ?? 0)) / misses) : 0 })).filter((r) => r.count > 0).sort((a, b) => b.count - a.count),
    misses,
  };
}

/** The most valuable questions right now: sure-but-wrong, then wrong, then slipping (weakest first), then unseen ones to fill the set. */
export function rescuePlan(t: Twin, now = Date.now(), max = 10, pool: { lectureId: string; qid: string }[] = []): RescuePick[] {
  const pick = (reason: RescueReason) => (x: { lectureId: string; qid: string }) => ({ key: `${x.lectureId}:${x.qid}`, lectureId: x.lectureId, qid: x.qid, reason });
  const oldFirst = (a: TwinItem, b: TwinItem) => a.last - b.last;
  const known = new Set(t.items.map((x) => x.key));
  return [
    ...[...t.sureWrong].sort(oldFirst).map(pick("sure")),
    ...t.items.filter((x) => !x.known && !x.sureWrong).sort(oldFirst).map(pick("wrong")),
    ...[...t.slipping].sort((a, b) => chance(a, now) - chance(b, now)).map(pick("slipping")),
    ...pool.filter((q) => !known.has(`${q.lectureId}:${q.qid}`)).map(pick("new")),
  ].slice(0, max);
}

/** The same twin after today's rescue, if those answers are right: used for the second line on the chart. */
export function afterRescue(t: Twin, picks: RescuePick[], now = Date.now()): TwinItem[] {
  const keys = new Set(picks.filter((x) => x.reason !== "new").map((x) => x.key));
  return t.items.map((x) => {
    if (!keys.has(x.key)) return x;
    const card = review(x.card, 3, new Date(now));
    return { ...x, known: true, lucky: false, sureWrong: false, card, stability: card.stability, last: now };
  });
}
