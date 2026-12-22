/** Checks an English case note against what the patient said in Arabic. Word matching only: no AI, nothing leaves the device. */
import type { Fact, RoomCase } from "./cases";

export type FactResult = "noted" | "wrong" | "lost" | "not-asked";
export type Row = { fact: Fact; result: FactResult; why?: string };

const NEG = /\b(no|not|non|nil|none|denies|denied|deny|without|never|negative|nkda|nka|healthy)\b|n't\b/i;
/** "No fever, sweating with pain": a comma ends the negative. "but" and "and has" end it too. */
const phrases = (note: string) => note.split(/[.;,\n]|\bbut\b|\band has\b/i).map((p) => p.trim()).filter(Boolean);

export function checkFact(f: Fact, note: string): { result: "noted" | "wrong" | "lost"; why?: string } {
  const all = phrases(note);
  const hits = all.filter((p) => new RegExp(f.need[0], "i").test(p));
  if (f.trap && new RegExp(f.trap.pattern, "i").test(note)) {
    // a trap word counts only when the student was writing about this fact, or never wrote the right word at all
    const right = f.need.every((n) => new RegExp(n, "i").test(note)) && hits.some((p) => !new RegExp(f.trap!.pattern, "i").test(p) && f.need.every((n) => new RegExp(n, "i").test(p)));
    if (!right) return { result: "wrong", why: f.trap.why };
  }
  const full = hits.filter((p) => f.need.every((n) => new RegExp(n, "i").test(p)));
  // two parts of one fact may be written in separate phrases ("Diabetes, hypertension")
  const found = full.length ? full : hits.length && f.need.every((n) => new RegExp(n, "i").test(note)) ? hits : [];
  if (!found.length) return { result: "lost" };
  const negated = found.every((p) => NEG.test(p));
  if (f.negative) return found.some((p) => NEG.test(p)) ? { result: "noted" } : { result: "wrong", why: "The patient said no. The note reads as yes." };
  // "cannot pass urine", "not pregnant", "no relief" are correct notes for facts that already read as a negative
  if (negated && !NEG.test(f.note) && !/difficult|only/i.test(f.note)) return { result: "wrong", why: "The patient said yes. The note reads as no." };
  return { result: "noted" };
}

export function review(c: RoomCase, asked: string[], note: string, confirmed: string[] = []): { rows: Row[]; redTotal: number; redNoted: number } {
  const rows = c.facts.flatMap((fact): Row[] => {
    if (!asked.includes(fact.id)) return fact.red ? [{ fact, result: "not-asked" }] : [];
    return [confirmed.includes(fact.id) ? { fact, result: "noted" } : { fact, ...checkFact(fact, note) }];
  });
  const red = rows.filter((r) => r.fact.red);
  return { rows, redTotal: red.length, redNoted: red.filter((r) => r.result === "noted").length };
}
