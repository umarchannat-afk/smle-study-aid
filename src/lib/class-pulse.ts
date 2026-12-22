/**
 * Class Pulse: what a whole class is sure about, but wrong. No server, no accounts, no names and no AI.
 * Each student turns their latest answers into one short code and sends it, for example in the class WhatsApp group.
 * The teacher pastes the whole chat and sees only the class. It works because classmates share the same guide file,
 * so everybody has the same questions.
 *
 * Privacy: one answer in five inside every code is replaced at random, so no single answer can be proved.
 * For the whole class the random part is taken out again (randomised response).
 */
import type { MCQ } from "./schema/lecture";

export type PulseQuestion = Pick<MCQ, "id" | "stem" | "options" | "answer" | "pages"> & Partial<Pick<MCQ, "whyWrong" | "explanation" | "takeaway">>;
/** 0 = not said, 1 = guessing, 2 = fairly sure, 3 = certain */
export type Sure = 0 | 1 | 2 | 3;
export type PulseAnswer = { choice: number; sure: Sure };
export type PulseRow = {
  q: PulseQuestion;
  /** Students who answered this question. */
  n: number;
  /** Estimated students, with the random answers taken out. */
  wrong: number;
  sureWrong: number;
  /** The wrong option most students chose. */
  top: { choice: number; n: number } | null;
};
export type Pulse = ReturnType<typeof classPulse>;

/** The result stays closed until this many students have sent a code. */
export const MIN_CLASS = 5;
export const MIN_ANSWERS = 5;
export const NOISE = 0.2;

const ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // no I, L, O or U: nothing a phone keyboard or a chat app changes
const CODE = /MNP1-([0-9A-Z]{5})-([0-9A-Z]{5})-([0-9A-Z]{1,60})-([0-9A-Z]{2})(?![0-9A-Z])/gi;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}
const letters = (s: string, n: number) => Array.from({ length: n }, (_, i) => ABC[hash(`${i}|${s}`) % 32]).join("");

/** The same seed always gives the same numbers. */
export function seeded(seed: string) {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Same guide, same tag. A guide that was made again has other questions, so its codes are not mixed in. */
export const guideTag = (questions: PulseQuestion[]) => letters(questions.map((q) => `${q.id}|${q.stem}|${q.options.length}|${q.answer}`).join("\n"), 5);

/**
 * One student's code. `secret` is a random text that never leaves the device. It decides which answers are replaced,
 * always the same ones, so sending the code again does not give the real answers away.
 */
export function pulseCode(questions: PulseQuestion[], answers: Record<string, PulseAnswer | undefined>, secret: string): string | null {
  const tag = guideTag(questions);
  const body = questions.map((q) => {
    const said = answers[q.id];
    if (!said || said.choice < 0 || said.choice >= q.options.length) return "0";
    const next = seeded(`${secret}|${tag}|${q.id}`);
    const a = next() < NOISE ? { choice: Math.floor(next() * q.options.length), sure: Math.floor(next() * 4) } : said;
    return ABC[1 + a.choice + 4 * a.sure];
  }).join("").replace(/0+$/, "");
  if (!body) return null;
  const core = `${tag}-${letters(`${secret}|${tag}`, 5)}-${body}`;
  return `MNP1-${core}-${letters(core, 2)}`;
}

/** Finds the codes in a pasted chat. Names, times and everything else in the chat are ignored and not kept. */
export function readPulse(text: string, questions: PulseQuestion[]) {
  const tag = guideTag(questions);
  const codes = new Map<string, string>();
  let good = 0, other = 0;
  for (const m of text.matchAll(CODE)) {
    const [t, who, body, sum] = m.slice(1).map((x) => x.toUpperCase());
    if (letters(`${t}-${who}-${body}`, 2) !== sum || (t === tag && body.length > questions.length)) continue;
    good++;
    if (t !== tag) other++;
    else codes.set(who, body); // a newer code from the same student replaces the older one
  }
  return { codes: [...codes.values()], other, broken: (text.match(/MNP1-/gi) ?? []).length - good };
}

/** How many students really belong to a group, when `seen` codes show it and the random answers are taken out. Can fall just below 0. */
const real = (seen: number, n: number, byChance: number) => (seen - NOISE * n * byChance) / (1 - NOISE);
const within = (x: number, n: number) => Math.min(n, Math.max(0, x));
const add = (list: number[]) => list.reduce((a, b) => a + b, 0);

export function classPulse(questions: PulseQuestion[], codes: string[]) {
  const all = questions.map((q, i) => {
    const k = q.options.length;
    const count = q.options.map(() => [0, 0, 0, 0]);
    let n = 0;
    for (const code of codes) {
      const s = ABC.indexOf(code[i] ?? "0") - 1;
      if (s < 0 || s > 15 || s % 4 >= k) continue;
      count[s % 4][s >> 2]++;
      n++;
    }
    const missed = count.filter((_, c) => c !== q.answer);
    const wrong = real(add(missed.map(add)), n, (k - 1) / k);
    const sureWrong = real(add(missed.map((c) => c[3])), n, (k - 1) / k / 4);
    const top = count.map((c, choice) => ({ choice, n: real(add(c), n, 1 / k) })).filter((x) => x.choice !== q.answer).sort((a, b) => b.n - a.n)[0];
    const shown = within(wrong, n);
    const row: PulseRow = { q, n, wrong: shown, sureWrong: within(sureWrong, shown), top: top && Math.round(top.n) > 0 ? { choice: top.choice, n: within(top.n, shown) } : null };
    return { row, n, wrong, sureWrong };
  });
  // Totals use the plain estimates. Cutting each one off at 0 first would make a good class look worse than it is.
  const share = (some: typeof all, key: "wrong" | "sureWrong") => {
    const n = add(some.map((x) => x.n));
    return n ? within(add(some.map((x) => x[key])) / n, 1) : 0;
  };
  const rows = all.map((x) => x.row);
  const pages = [...new Set(questions.flatMap((q) => q.pages))].sort((a, b) => a - b);
  const slides = pages.map((page) => {
    const on = all.filter((x) => x.row.q.pages.includes(page) && x.n > 0);
    const wrong = share(on, "wrong");
    return { page, questions: on.length, wrong, sureWrong: Math.min(wrong, share(on, "sureWrong")) };
  }).filter((s) => s.questions > 0);
  const wrong = share(all, "wrong");
  return { students: codes.length, answers: add(all.map((x) => x.n)), rows, slides, wrong, sureWrong: Math.min(wrong, share(all, "sureWrong")), first: whatFirst(rows) };
}

/** What to teach again first: up to three questions many are sure about but wrong. If there are none, the ones most got wrong. */
function whatFirst(rows: PulseRow[]) {
  const enough = rows.filter((r) => r.n >= MIN_CLASS);
  const sure = enough.filter((r) => r.sureWrong >= Math.max(2, r.n * 0.12)).sort((a, b) => b.sureWrong / b.n - a.sureWrong / a.n || b.wrong - a.wrong);
  return (sure.length ? sure : enough.filter((r) => r.wrong >= r.n * 0.35).sort((a, b) => b.wrong / b.n - a.wrong / a.n)).slice(0, 3);
}

/** How far a count can be off, in students (one standard deviation), because of the random answers. */
export function giveOrTake(row: PulseRow) {
  const byChance = (NOISE * (row.q.options.length - 1)) / row.q.options.length / 4;
  const stay = 1 - NOISE + byChance;
  return Math.max(1, Math.round(Math.sqrt(row.sureWrong * stay * (1 - stay) + (row.n - row.sureWrong) * byChance * (1 - byChance)) / (1 - NOISE)));
}

/** The latest answer to each question, from the progress kept on this device. */
export function latestAnswers(questions: PulseQuestion[], lectureId: string, mcq: Record<string, { attempts: { choice: number; confidence?: "low" | "med" | "high" }[] }>) {
  const out: Record<string, PulseAnswer> = {};
  for (const q of questions) {
    const last = mcq[`${lectureId}:${q.id}`]?.attempts.at(-1);
    if (last && last.choice >= 0) out[q.id] = { choice: last.choice, sure: last.confidence ? ({ low: 1, med: 2, high: 3 } as const)[last.confidence] : 0 };
  }
  return out;
}
