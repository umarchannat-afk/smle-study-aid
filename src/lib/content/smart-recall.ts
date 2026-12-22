/**
 * Active recall that tests understanding, built from what the guide already knows (no AI request).
 * Old saved lectures hold cards such as "What does the slide list immediately before …?" or a slide line with a
 * hole in it. They only test the layout of the slide, so they are left out here and replaced by why, exam-clue,
 * compare, trap and mechanism questions made from the saved explanations, keywords, tables and links.
 */
import type { PageExplanation, StudyContent } from "../schema/lecture";
import { stems } from "./slide-points";

export type RecallKind = "clue" | "why" | "compare" | "trap" | "steps" | "link" | "fact";
export type RecallCard = { q: string; a: string; kind: RecallKind };
type Study = Pick<StudyContent, "keywords" | "concepts" | "interlinks" | "summaries">;

const WEAK = /slide list immediately|_{2,}|^what does (?:this|the) slide|^what is the key point of|^without looking|^what (?:is|are) (?:listed|shown|written|mentioned) (?:on|in) (?:this|the)/i;
/** True for a card that asks about the slide's layout instead of the medicine. */
export const isWeakRecall = (q: string, a: string) => WEAK.test(q.trim()) || !a.trim() || leaks(q, a);
function leaks(q: string, a: string) {
  const inQ = new Set(stems(q));
  const w = stems(a);
  return w.length > 0 && w.every((x) => inQ.has(x));
}
const dot = (s: string) => { const t = s.trim(); return !t || /[.!?؟]$/.test(t) ? t : `${t}.`; };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const low = (s: string) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const first = (s: string, n: number) => s.replace(/\s+/g, " ").split(/(?<=[.!?؟])\s+(?=[\p{Lu}\p{Lo}“"])/u).slice(0, n).join(" ").trim();
const FEATURE = /feature|aspect|criteri|characteristic|propert|parameter|category|point|finding|item|السمة|الميزة|وجه/i;
const VERB = /\b(?:is|are|was|were|can|may|must|has|have|occurs?|shows?|remains?|depends?|increases?|decreases?|affects?|contains?|needs?)\b/i;
const HOW = /\b(?:caus|lead|spread|transmi|replicat|migrat|produc|releas|activat|inhibit|bind|enter|invad|damag|destroy|stimulat|induc|form|develop|progress|result)/i;
/** "If an exam mentions a painful swollen node, think lymphadenitis." → the clue and the answer. */
const LENS = /^(?:if|when|for|on)\b.*?\b(?:mentions?|asks? (?:about|for|which|what|why|how)|describes?|shows?|says?|presents? with|sees?|gives?|lists?|has|have|with)\s+(.{12,}?),\s*(?:you should |always |immediately |first |the answer is |it is |it's )?(?:think(?: of| about)?|remember|choose|suspect|look for|pick|answer|select|consider|recall|identify|know)?\s*(?:that )?(.{3,})$/i;

export function smartRecall(page: PageExplanation, study: Study, max = 14): RecallCard[] {
  if (page.needsReview || /^(references?|thank you|blank slide|image page)$/i.test(page.title.trim())) return [];
  const ar = /\p{Script=Arabic}/u.test(`${page.title} ${page.essentials.join(" ")}`);
  const say = (en: string, arabic: string) => (ar ? arabic : en);
  const here = <T extends { pages?: number[] }>(xs: T[] | undefined) => (xs ?? []).filter((x) => x.pages?.includes(page.n));
  const s = study.summaries;
  const groups: Record<RecallKind, RecallCard[]> = { clue: [], why: [], compare: [], trap: [], steps: [], link: [], fact: [] };
  const add = (kind: RecallKind, q: string, a: string) => { if (q.trim() && a.trim()) groups[kind].push({ kind, q: q.trim(), a: dot(a) }); };

  // exam clue → answer
  for (const x of page.sentences) {
    const m = LENS.exec((x.paraphrases[4] ?? "").trim());
    if (m && stems(m[2]).length <= 12) add("clue", say(`An exam question gives you this clue: ${m[1].replace(/^['"“]|['"”]$/g, "")}. What is your answer, and why?`, `سؤال اختبار يعطيك هذا الدليل: ${m[1]}. ما إجابتك ولماذا؟`), `${cap(dot(m[2]))} ${first(x.why ?? "", 1)}`);
  }
  for (const k of here(study.keywords)) if (k.clue && k.answer && stems(k.clue).length >= 4 && k.clue !== k.sentence) {
    add("clue", say(`What fits this description? “${k.clue.replace(/[.]$/, "")}”`, `ما الذي ينطبق عليه هذا الوصف؟ «${k.clue}»`), k.memory && k.memory.length < 140 ? `${dot(k.answer)} ${k.memory}` : k.answer);
  }
  for (const x of here(s?.triggers)) if (stems(x.answer).length <= 6 && stems(x.keyword).length >= 2) add("clue", say(`You read “${x.keyword}” in a case. What should you think of first?`, `قرأت «${x.keyword}» في حالة. ما أول ما تفكر فيه؟`), x.answer);

  // why / how
  for (const x of page.sentences) if ((x.why ?? "").trim().length >= 40) {
    const point = x.source.replace(/^[\s•*-]+/, "").replace(/\s+/g, " ").replace(/[.;:]$/, "");
    if (point.length > 190) continue;
    add("why", HOW.test(point) ? say(`How does this happen, step by step? “${point}”`, `كيف يحدث هذا خطوة بخطوة؟ «${point}»`)
      : say(`${VERB.test(point) ? "Why is this true?" : "What is the reason behind this point?"} “${point}”`, `ما السبب وراء هذه النقطة؟ «${point}»`), first(x.why!, 3));
  }

  // compare: the rows of a table are shared out between the slides it belongs to
  for (const t of here(s?.comparisonTables)) {
    const at = t.pages.indexOf(page.n);
    const features = FEATURE.test(t.columns[0] ?? "") && t.columns.length >= 3;
    if (features) t.rows.forEach((r, i) => {
      if (i % t.pages.length !== at || !r[1] || !r[2] || r[1] === r[2]) return;
      add("compare", say(`${cap(r[0])}: how does ${t.columns[1]} differ from ${t.columns[2]}?`, `${r[0]}: كيف يختلف ${t.columns[1]} عن ${t.columns[2]}؟`), `${t.columns[1]}: ${dot(r[1])} ${t.columns[2]}: ${dot(r[2])}`);
    });
    else for (let i = 0; i + 1 < t.rows.length; i++) {
      if (i % t.pages.length !== at) continue;
      const [a, b] = [t.rows[i], t.rows[i + 1]];
      const facts = (r: string[]) => t.columns.slice(1, 4).map((c, j) => (r[j + 1] ? `${c}: ${r[j + 1]}` : "")).filter(Boolean).join(", ");
      if (a[0] && b[0] && a[0] !== b[0]) add("compare", say(`How do you tell ${a[0]} apart from ${b[0]}?`, `كيف تفرّق بين ${a[0]} و${b[0]}؟`), `${a[0]}: ${dot(facts(a))} ${b[0]}: ${dot(facts(b))}`);
    }
  }

  // traps
  if (page.examTrap) add("trap", say(`What mistake do students make about “${page.title}” in exams, and what is right?`, `ما الخطأ الشائع في الاختبار حول «${page.title}» وما الصواب؟`), page.examTrap);
  for (const x of here(s?.traps)) {
    const wrong = x.trap.replace(/[.]$/, "");
    add("trap", /^(?:confusing|mixing)\b/i.test(wrong) ? say(`How do you avoid ${low(wrong)}?`, `كيف تتجنب هذا الخلط: ${wrong}؟`)
      : /^\p{L}+ing\b/iu.test(wrong) ? say(`What is wrong with ${low(wrong)}?`, `ما الخطأ في: ${wrong}؟`)
        : say(`True or false, and why? “${wrong}”`, `صح أم خطأ ولماذا؟ «${wrong}»`), /^\p{L}+ing\b/iu.test(wrong) ? x.truth : say(`Watch out: ${x.truth}`, `انتبه: ${x.truth}`));
  }

  // mechanism and order of steps
  if (page.mechanism) add("steps", say(`Explain the mechanism behind “${page.title}” in your own words.`, `اشرح آلية «${page.title}» بكلماتك.`), page.mechanism);
  for (const f of here(s?.flowcharts)) if (f.pages[0] === page.n && f.steps.length >= 3) add("steps", say(`Put these steps in order: ${f.title}. What comes first, next and last?`, `رتّب الخطوات: ${f.title}. ما الأول وما التالي وما الأخير؟`), f.steps.map((x, i) => `${i + 1}) ${x.label}`).join(" "));

  // links between ideas (older guides saved ids here instead of names)
  const name = (x: string) => study.concepts?.find((c) => c.id === x)?.concept ?? (/^c\d+$/.test(x) ? "" : x);
  for (const l of here(study.interlinks)) if (l.pages[0] === page.n && name(l.from) && name(l.to)) add("link", say(`How is ${name(l.from)} linked to ${name(l.to)}?`, `ما العلاقة بين ${name(l.from)} و${name(l.to)}؟`), l.explanation);

  // good cards the guide already had, then word meanings, then the slide's key points
  for (const c of page.recall) if (!isWeakRecall(c.q, c.a)) add("fact", c.q, c.a);
  for (const x of page.terms) if (x.term && x.meaning) add("fact", say(`Which word means: “${x.meaning.replace(/[.]$/, "")}”?`, `ما المصطلح الذي يعني: «${x.meaning}»؟`), x.term);

  // take turns between the kinds, so one slide asks different sorts of questions
  const order: RecallKind[] = ["clue", "why", "compare", "fact", "trap", "steps", "link"];
  const out: RecallCard[] = [];
  const same = (a: RecallCard, b: RecallCard) => { const x = stems(a.a), y = new Set(stems(b.a)); return a.q.toLowerCase() === b.q.toLowerCase() || (x.length > 2 && x.filter((w) => y.has(w)).length / x.length > 0.75 && y.size <= x.length * 1.6); };
  for (let round = 0; out.length < max && order.some((k) => groups[k].length > round); round++) for (const k of order) {
    const card = groups[k][round];
    if (!card || out.length >= max || leaks(card.q, card.a) || out.some((o) => same(card, o))) continue;
    out.push(card);
  }
  if (!out.length && page.essentials.length) out.push({ kind: "fact", q: say(`Teach “${page.title}” to a friend in two sentences. What must you say?`, `اشرح «${page.title}» لصديق في جملتين. ماذا يجب أن تقول؟`), a: dot(page.essentials.slice(0, 3).map(dot).join(" ")) });
  return out;
}
