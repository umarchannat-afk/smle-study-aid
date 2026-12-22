/**
 * Learning games built from the finished study guide, without any AI call. Every fact comes from material that has
 * already passed the checks (keywords, summaries, diagrams, questions), so a game that the model could not write
 * validly still appears, and no free allowance is spent on asking again and again.
 */
import type { z } from "zod";
import { Activity, type ActivityType, type ClinicalMCQ, type Diagram, type Interlink, type Keyword, type MCQ, type Summaries } from "../schema/lecture";
import { isAdministrativeStudyTerm } from "./slide-filter";
import { activityProblems, ensureDecisionTree, sortingFromKeywords } from "./validate";

export type GuideParts = {
  title: string;
  keywords: Keyword[];
  summaries: Partial<Summaries>;
  diagrams: Diagram[];
  interlinks: z.infer<typeof Interlink>[];
  mcqs: MCQ[];
  clinical: ClinicalMCQ[];
  /** pages that may be cited */
  pages: number[];
};

export const GAME_TITLES: Record<ActivityType, string> = {
  mechanism: "Mechanism builder", hotspots: "Hotspot tour", causeEffect: "Cause and effect", timeline: "Timeline", pathway: "Pathway",
  beforeAfter: "Before and after", labeling: "Label the structure", keywordSentence: "Keyword sentences", memoryPairs: "Memory pairs", sequence: "Sequence",
  sorting: "Sorting", decisionTree: "Decision tree", virtualLab: "Virtual lab", identification: "Identification", buildDiagram: "Build a diagram",
  clinicalDetective: "Clinical detective", rapidFire: "Rapid fire", crossword: "Crossword", wordReconstruct: "Word reconstruction", fillBlank: "Fill in the blank",
  trueFalse: "True or false", spotDifference: "Spot the difference", variableExplorer: "Variable explorer", escapeRoom: "Escape room", bossBattle: "Boss battle",
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
const short = (s: string, n: number) => { const t = tidy(s); if (t.length <= n) return t; const cut = t.slice(0, n - 1); return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), Math.floor(n * 0.6)))}…`; };
const uniq = <X,>(xs: X[], by: (x: X) => string) => { const seen = new Set<string>(); return xs.filter((x) => { const k = norm(by(x)); if (!k || seen.has(k)) return false; seen.add(k); return true; }); };
const pagesOf = (xs: { pages?: number[] }[]) => [...new Set(xs.flatMap((x) => x.pages ?? []))].slice(0, 8);
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Hides a term (and its plural) inside a sentence. */
const mask = (text: string, term: string) => tidy(text.replace(new RegExp(`${escapeRe(term.trim())}(?:es|s)?`, "gi"), "_____"));
const hides = (text: string, term: string) => !norm(text).includes(norm(term));
/** Starts at a different question for each game, so the games do not all repeat the same few items. */
const slice = <X,>(xs: X[], from: number, n: number) => (xs.length ? Array.from({ length: Math.min(n, xs.length) }, (_, i) => xs[(from + i) % xs.length]) : []);

/** everyday words that make poor puzzle answers */
const PLAIN = /^(?:lecture|related|against|between|positive|negative|factors?|symptoms?|methods?|results?|increased|decreased|associated|clinical|features?|treatment|diagnosis|investigations?|general|common|different|patients?|disease|syndrome|disorders?|process|system|normal|abnormal|require|requires|invasive|noninvasive)$/i;
type Draft = Record<string, unknown> & { pages: number[]; instructions: string; concept: string };

function draft(type: ActivityType, g: GuideParts): Draft | null {
  const kw = uniq(g.keywords.filter((k) => k.term.trim() && k.definition.trim() && !isAdministrativeStudyTerm(k.term) && !/\b(?:lecture|objectives?|references?|department|college)\b/i.test(k.term)), (k) => k.term);
  const flows = (g.summaries.flowcharts ?? []).map((f) => ({ ...f, steps: uniq(f.steps, (s) => s.label) })).filter((f) => f.steps.length >= 3).sort((a, b) => b.steps.length - a.steps.length);
  const chains = g.diagrams.filter((d) => (d.kind === "flow" || d.kind === "cycle") && uniq(d.nodes, (n) => n.label).length >= 3);
  const tables = (g.summaries.comparisonTables ?? []).filter((t) => t.columns.length >= 3 && t.rows.every((r) => r.length >= 3));
  const qs = uniq(g.mcqs, (q) => q.stem);
  const byCategory = new Map<string, Keyword[]>();
  for (const k of kw) byCategory.set(norm(k.category), [...(byCategory.get(norm(k.category)) ?? []), k]);
  const groups = [...byCategory.values()].sort((a, b) => b.length - a.length);
  const quiz = (q: MCQ) => ({ q: tidy(q.stem), options: q.options, answer: q.answer, explanation: q.explanation });
  /** four terms, the right one plus three others (same kind first); position varies */
  const choices = (k: Keyword, i: number, n = 4) => {
    const same = (byCategory.get(norm(k.category)) ?? []).filter((x) => x !== k);
    const others = uniq([...same.slice(i % Math.max(1, same.length)), ...same, ...kw.filter((x) => x !== k)], (x) => x.term).filter((x) => norm(x.term) !== norm(k.term)).slice(0, n - 1).map((x) => x.term);
    const at = i % (others.length + 1);
    return { options: [...others.slice(0, at), k.term, ...others.slice(at)], answer: at };
  };
  /** single words for word games: whole one-word terms first, then the most distinctive word of a longer term */
  const words = () => {
    const single = kw.filter((k) => /^[A-Za-z]{4,14}$/.test(k.term.trim())).map((k) => ({ word: k.term.trim(), clue: short(mask(k.definition, k.term), 150), pages: k.pages }));
    const part = kw.filter((k) => !/^[A-Za-z]+$/.test(k.term.trim())).flatMap((k) => {
      const word = k.term.split(/[^A-Za-z]+/).filter((w) => /^[A-Za-z]{6,14}$/.test(w) && !PLAIN.test(w)).sort((a, b) => b.length - a.length)[0];
      return word ? [{ word, clue: `Complete the term “${short(mask(k.term, word), 60)}”: ${short(mask(k.definition, word), 120)}`, pages: k.pages }] : [];
    });
    return uniq([...single, ...part], (w) => w.word).filter((w) => hides(w.clue, w.word) && norm(w.clue).split(" ").length >= 4);
  };
  const clueOf = (k: Keyword) => (k.clue.trim() && !/\?$|^(?:name|list|which|what|state|give)\b/i.test(k.clue.trim()) ? k.clue : k.definition);

  switch (type) {
    case "sorting": { const s = sortingFromKeywords(kw); return s ? { ...s } as unknown as Draft : null; }
    case "decisionTree": { const t = ensureDecisionTree([], { keywords: kw }, g.title).find((a) => a.type === "decisionTree"); return t ? { ...t } as unknown as Draft : null; }
    case "mechanism": {
      const f = flows[0];
      if (f) return { instructions: "Put the mechanism together step by step.", concept: f.title, pages: f.pages, steps: f.steps.map((s, i) => ({ title: short(s.label, 60), detail: s.detail ?? (f.steps[i + 1] ? `Next: ${f.steps[i + 1].label}` : `This is the final result of “${f.title}”.`), actors: [] })) };
      const d = chains[0];
      return d ? { instructions: "Put the mechanism together step by step.", concept: d.title, pages: d.pages, steps: uniq(d.nodes, (n) => n.label).map((n) => ({ title: n.label, detail: n.detail ?? d.caption, actors: [] })) } : null;
    }
    case "timeline": {
      const f = flows[1] ?? flows[0];
      return f ? { instructions: "Follow what happens first, next and last.", concept: f.title, pages: f.pages, events: f.steps.map((s, i) => ({ label: short(s.label, 60), detail: s.detail ?? `Step ${i + 1} of ${f.steps.length} in “${f.title}”.` })) } : null;
    }
    case "sequence": {
      const f = [...flows].reverse().find((x) => x.steps.length >= 4);
      return f ? { instructions: "Put the steps in the correct order.", concept: f.title, pages: f.pages, steps: f.steps.map((s) => short(s.label, 80)) } : null;
    }
    case "pathway": {
      const d = chains[0];
      if (d) return { instructions: "Walk through the pathway and explain each link.", concept: d.title, pages: d.pages, cyclic: d.kind === "cycle", nodes: uniq(d.nodes, (n) => n.label).map((n) => ({ label: n.label, detail: n.detail ?? d.edges.find((e) => e.from === n.id)?.label ?? d.caption })) };
      const f = flows[0];
      return f ? { instructions: "Walk through the pathway and explain each link.", concept: f.title, pages: f.pages, cyclic: false, nodes: f.steps.map((s) => ({ label: short(s.label, 60), detail: s.detail ?? f.title })) } : null;
    }
    case "hotspots": {
      const d = g.diagrams.find((x) => uniq(x.nodes.filter((n) => n.detail), (n) => n.label).length >= 4);
      if (d) return { instructions: "Open each point and explain it before you read the note.", concept: d.title, pages: d.pages, centerLabel: short(d.title, 40), spots: uniq(d.nodes.filter((n) => n.detail), (n) => n.label).slice(0, 10).map((n) => ({ label: n.label, info: n.detail! })) };
      const k = (groups[0]?.length ?? 0) >= 4 ? groups[0].slice(0, 8) : kw.slice(0, 8);
      return k.length >= 4 ? { instructions: "Open each point and explain it before you read the note.", concept: k[0].category, pages: pagesOf(k), centerLabel: short(g.title, 40), spots: k.map((x) => ({ label: short(x.term, 40), info: x.definition })) } : null;
    }
    case "labeling": {
      const k = uniq(((groups.find((x) => x.length >= 3) ?? kw)).map((x) => ({ ...x, clue2: short(mask(x.definition, x.term), 140) })), (x) => x.clue2).slice(0, 7);
      return k.length >= 3 ? { instructions: "Read each clue and choose the matching label.", concept: k[0].category, pages: pagesOf(k), structure: short(`${k[0].category} in ${g.title}`, 60), targets: k.map((x) => ({ label: x.term, clue: x.clue2 })) } : null;
    }
    case "causeEffect": {
      const links = uniq(g.interlinks.filter((l) => /caus|lead|result|trigger|produc|induc|increas|reduc|damag/i.test(l.relation) && norm(l.from) !== norm(l.to)), (l) => l.from);
      const used = new Set(links.flatMap((l) => [norm(l.from), norm(l.to)]));
      const decoys = kw.filter((k) => !used.has(norm(k.term))).slice(0, 2).map((k) => k.term);
      if (links.length >= 2) return { instructions: "Match each cause with its effect.", concept: "Cause and effect in this lecture", pages: pagesOf(links), causes: links.slice(0, 5).map((l) => ({ cause: l.from, effects: [l.to], explanation: l.explanation })), decoys };
      const f = flows[0];
      return f && f.steps.length >= 3 ? { instructions: "Match each cause with its direct effect.", concept: f.title, pages: f.pages, causes: f.steps.slice(0, -1).slice(0, 5).map((s, i) => ({ cause: short(s.label, 80), effects: [short(f.steps[i + 1].label, 80)], explanation: s.detail ?? `In “${f.title}”, this step comes directly before the effect.` })), decoys: [] } : null;
    }
    case "beforeAfter": {
      const t = tables[0];
      if (!t) return null;
      const rows = uniq(t.rows.filter((r) => norm(r[1]) !== norm(r[2])), (r) => r[0]).slice(0, 6);
      if (rows.length < 2) return null;
      // ask about the row whose two sides have the least in common, so only one side fits
      const alike = (r: string[]) => { const a = norm(r[1]).split(" "), b = new Set(norm(r[2]).split(" ")); return a.filter((w) => b.has(w)).length / Math.max(1, Math.min(a.length, b.size)); };
      const ask = [...rows].sort((a, b) => alike(a) - alike(b))[0];
      if (alike(ask) > 0.5) return null;
      return { instructions: "Compare the two sides, then answer the question.", concept: t.title, pages: t.pages, left: { title: t.columns[1], features: rows.map((r) => `${r[0]}: ${r[1]}`) }, right: { title: t.columns[2], features: rows.map((r) => `${r[0]}: ${r[2]}`) }, question: { q: `Which one fits this: ${ask[0]}: ${ask[2]}?`, options: [t.columns[1], t.columns[2]], answer: 1, explanation: `${t.columns[2]}: ${ask[2]}. ${t.columns[1]}: ${ask[1]}.` } };
    }
    case "spotDifference": {
      for (const t of tables) {
        const rows = uniq(t.rows, (r) => r[0]).slice(0, 8);
        const features = rows.map((r) => ({ feature: r[0], a: tidy(r[1]), b: norm(r[1]) === norm(r[2]) ? tidy(r[1]) : tidy(r[2]), differs: norm(r[1]) !== norm(r[2]) }));
        if (features.length >= 5 && features.some((f) => f.differs) && features.some((f) => !f.differs)) return { instructions: "Mark the features that differ.", concept: t.title, pages: t.pages, a: t.columns[1], b: t.columns[2], features };
      }
      // two terms of the same kind: the kind is what they share, the rest is what sets them apart
      const pair = groups.find((x) => x.length >= 2);
      if (!pair) return null;
      const [a, b] = pair;
      return { instructions: "Mark the features that differ.", concept: `${a.term} and ${b.term}`, pages: pagesOf([a, b]), a: a.term, b: b.term, features: [
        { feature: "Kind of term", a: a.category, b: a.category, differs: false },
        { feature: "Meaning", a: short(a.definition, 140), b: short(b.definition, 140), differs: true },
        { feature: "Exam clue", a: short(a.clue, 140), b: short(b.clue, 140), differs: true },
        { feature: "In the lecture", a: short(a.sentence, 140), b: short(b.sentence, 140), differs: true },
        { feature: "Exam answer", a: short(a.answer, 100), b: short(b.answer, 100), differs: true },
      ] };
    }
    case "keywordSentence": {
      const k = uniq(kw.filter((x) => tidy(x.sentence).length >= 15).map((x) => ({ ...x, s: short(mask(x.sentence, x.term), 170) })), (x) => x.s).slice(0, 8);
      return k.length >= 4 ? { instructions: "Match each keyword with its sentence.", concept: "Keywords in context", pages: pagesOf(k), pairs: k.map((x) => ({ keyword: x.term, sentence: x.s })) } : null;
    }
    case "memoryPairs": {
      const k = uniq(kw.map((x) => ({ ...x, m: short(mask(x.definition, x.term), 80) })), (x) => x.m).slice(-8);
      return k.length >= 4 ? { instructions: "Find the pairs that belong together.", concept: "Terms and meanings", pages: pagesOf(k), pairs: k.map((x) => ({ a: x.term, b: x.m })) } : null;
    }
    case "identification": {
      const k = uniq(kw.map((x) => ({ ...x, c: short(mask(clueOf(x), x.term), 170) })), (x) => x.c).filter((x) => x.c.length >= 12).slice(0, 6);
      return kw.length >= 4 && k.length >= 3 ? { instructions: "Name what each clue describes.", concept: "Recognise the term", pages: pagesOf(k), items: k.map((x, i) => ({ prompt: x.c, ...choices(x, i), explanation: `${x.term}: ${x.definition}` })) } : null;
    }
    case "buildDiagram": {
      const m = g.summaries.mindMap;
      const branches = m ? uniq(m.branches, (b) => b.label).filter((b) => b.children.length).slice(0, 5) : [];
      if (m && branches.length >= 2) return { instructions: "Build the map branch by branch.", concept: m.center, pages: g.pages.slice(0, 6), center: m.center, branches: branches.map((b) => ({ label: b.label, leaves: uniq(b.children, (c) => c).slice(0, 4) })) };
      const gs = groups.filter((x) => x.length >= 2).slice(0, 5);
      return gs.length >= 2 ? { instructions: "Build the map branch by branch.", concept: g.title, pages: pagesOf(gs.flat()), center: short(g.title, 40), branches: gs.map((x) => ({ label: x[0].category, leaves: x.slice(0, 4).map((k) => k.term) })) } : null;
    }
    case "clinicalDetective": {
      const cases = g.clinical.slice(0, 4).map((c) => {
        const bits = uniq([...c.clues, ...c.vignette.split(/(?<=[.;])\s+/)].map((x) => x.replace(/[.;]$/, "")), (x) => x).filter((x) => x.length > 6);
        return { clues: [`Question: ${tidy(c.stem)}`, ...bits.slice(0, 4)], options: c.options, answer: c.answer, explanation: c.explanation };
      }).filter((c) => c.clues.length >= 3);
      return cases.length >= 2 ? { instructions: "Open the clues one by one and answer as early as you can.", concept: "Clinical reasoning", pages: pagesOf(g.clinical.slice(0, 4)), cases } : null;
    }
    case "virtualLab": {
      const k = kw.filter((x) => /invest|test|lab|find|sign|stain|imag|diagnos|marker|morpholog|patholog|histolog|symptom/i.test(x.category)).slice(0, 5);
      const q = qs.find((x) => k.some((y) => norm(`${x.stem} ${x.options.join(" ")}`).includes(norm(y.term)))) ?? qs[0];
      return k.length >= 3 && q ? { instructions: "Open each finding, decide what it tells you, then answer.", concept: k[0].category, pages: pagesOf([...k, q]), scenario: `You are working up a patient on the topic “${g.title}”. Decide what each finding tells you before you read the interpretation.`, tests: k.map((x) => ({ name: x.term, result: short(x.sentence, 140), interpretation: x.definition, useful: true })), question: quiz(q) } : null;
    }
    case "rapidFire": {
      const q = [...qs].sort((a, b) => a.stem.length - b.stem.length).slice(0, 10);
      return q.length >= 8 ? { instructions: "Answer each question before the time runs out.", concept: "Quick recall", pages: pagesOf(q), seconds: 25, questions: q.map(quiz) } : null;
    }
    case "crossword": {
      const w = words().slice(0, 12);
      return w.length >= 6 ? { instructions: "Fill the crossword with terms from the lecture.", concept: "Lecture vocabulary", pages: pagesOf(w), entries: w.map((x) => ({ answer: x.word.toUpperCase(), clue: x.clue })) } : null;
    }
    case "wordReconstruct": {
      const all = words();
      const w = all.length >= 11 ? all.slice(-5) : all.slice(0, 8);
      return w.length >= 5 ? { instructions: "Rebuild each word from its clue.", concept: "Lecture vocabulary", pages: pagesOf(w), words: w.map((x) => ({ word: x.word.toUpperCase(), definition: x.clue })) } : null;
    }
    case "fillBlank": {
      const k = uniq(kw.map((x) => ({ ...x, s: tidy(x.sentence.replace(new RegExp(escapeRe(x.term.trim()), "i"), "___")) })).filter((x) => x.s.includes("___") && hides(x.s, x.term) && x.s.length >= 20), (x) => x.s).slice(0, 8);
      return kw.length >= 4 && k.length >= 5 ? { instructions: "Choose the term that completes each sentence.", concept: "Keywords in context", pages: pagesOf(k), items: k.map((x, i) => ({ sentence: x.s, answer: x.term, options: choices(x, i).options })) } : null;
    }
    case "trueFalse": {
      const q = slice(qs, 6, 8);
      return q.length >= 6 ? { instructions: "Decide whether the answer given is right.", concept: "Check the answer", pages: pagesOf(q), statements: q.map((x, i) => { const right = i % 2 === 0; const at = right ? x.answer : (x.answer + 1 + (i % 3)) % 4; return { text: `${tidy(x.stem)} Answer given: ${x.options[at]}.`, isTrue: right, why: right ? x.explanation : `${x.whyWrong[at]} The right answer is: ${x.options[x.answer]}.` }; }) } : null;
    }
    case "escapeRoom": {
      const q = slice(qs, 14, 4);
      return q.length >= 3 ? { instructions: "Answer each question to get the code for the next door.", concept: "Mixed review", pages: pagesOf(q), rooms: q.map((x, i) => ({ title: `Room ${i + 1}: ${short(x.topic, 40)}`, ...quiz(x), code: `${"ABCDEF"[i]}${((i * 37 + 11) % 90) + 10}` })) } : null;
    }
    case "bossBattle": {
      const rank = { easy: 0, medium: 1, hard: 2 } as const;
      const q = slice(qs, 18, 9).sort((a, b) => rank[a.difficulty] - rank[b.difficulty]);
      const n = Math.floor(q.length / 3);
      return n >= 2 ? { instructions: "Win each round to reach the final boss.", concept: "Mixed review", pages: pagesOf(q), boss: short(g.title, 40), tiers: ["Warm-up", "Harder", "Final boss"].map((name, i) => ({ name, questions: q.slice(i * n, (i + 1) * n).map(quiz) })) } : null;
    }
    default:
      return null; // variableExplorer needs directions (up/down) that the guide does not hold in a checkable form
  }
}

/** Builds the requested games from the guide; only games that pass the same checks as generated ones are returned. */
export function gamesFromGuide(g: GuideParts, types: readonly ActivityType[]): Activity[] {
  const ids = new Set(g.diagrams.map((d) => d.id));
  const allowed = new Set(g.pages);
  return types.flatMap((type) => {
    const d = draft(type, g);
    if (!d) return [];
    const pages = d.pages.filter((n) => allowed.has(n));
    const parsed = Activity.safeParse({ ...d, id: `act-${type}`, type, title: GAME_TITLES[type], pages: pages.length ? pages : g.pages.slice(0, 3) });
    return parsed.success && !activityProblems(parsed.data, ids).length ? [parsed.data] : [];
  });
}
