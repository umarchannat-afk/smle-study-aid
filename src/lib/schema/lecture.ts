/**
 * Lecture content contract.
 *
 * Every lecture (pre-generated demo or live AI generated) is stored as structured JSON
 * that matches these Zod schemas. React components render this data; AI never emits
 * HTML/JS. Split into parts so premium parts (flashcards, questions) can be served
 * only through entitlement-checked API routes.
 */
import { z } from "zod";

export const Pages = z.array(z.number().int().positive()).min(1);

/** Where a statement comes from. Rendered as a visible badge. */
export const Provenance = z.enum([
  "lecture", // directly supported by the uploaded lecture
  "simplified", // an explanation we added to simplify lecture content
  "supplementary", // verified extra clinical/SMLE knowledge not in the lecture
  "review", // uncertain — needs educator review
]);
export type Provenance = z.infer<typeof Provenance>;

export const Priority = z.enum(["high", "medium", "low"]);

/* ---------------------------------- meta ---------------------------------- */
export const LectureMeta = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(3),
  subject: z.string(), // Microbiology, Pathology, Biochemistry, Anatomy ...
  module: z.string(), // block / system e.g. "Digestion & Defense II"
  university: z.string(),
  year: z.number().int().min(1).max(7).optional(),
  semester: z.number().int().min(1).max(3).optional(),
  pageCount: z.number().int().positive(),
  sourceFile: z.string(),
  fileHash: z.string(),
  public: z.boolean().default(false), // only synthetic/licensed lectures may be public
  synthetic: z.boolean().default(false),
  generator: z.object({
    mode: z.enum(["demo", "live"]),
    model: z.string(),
    configVersion: z.string(),
    generatedAt: z.string(),
  }),
  reviewStatus: z.enum(["ai-generated", "reviewed", "needs-review"]),
});
export type LectureMeta = z.infer<typeof LectureMeta>;

/* ------------------------------ study (core) ------------------------------ */
export const Topic = z.object({ id: z.string(), name: z.string(), pages: Pages });

export const ExplainedSentence = z.object({
  id: z.string(),
  source: z.string().min(3), // the lecture sentence/bullet (verbatim or lightly cleaned)
  provenance: Provenance,
  paraphrases: z.array(z.string().min(8)).min(4).max(5), // 4–5 genuinely different simple-English explanations
  why: z.string().optional(), // WHY / HOW it happens
});

export const PageExplanation = z.object({
  n: z.number().int().positive(),
  title: z.string(),
  needsReview: z.boolean().optional(),
  reviewNote: z.string().optional(),
  essentials: z.array(z.string()).min(1), // first level of progressive disclosure
  sentences: z.array(ExplainedSentence),
  terms: z.array(z.object({ term: z.string(), meaning: z.string() })).default([]),
  mechanism: z.string().optional(),
  memoryTip: z.string().optional(),
  examTrap: z.string().optional(),
  recall: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
  diagramId: z.string().optional(),
});
export type PageExplanation = z.infer<typeof PageExplanation>;

const recallText = (value: string) => value.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
// When the entire vignette and its answer choices use the same highlight style,
// PDF line runs are layout fragments. Only distinct, short highlights in the stem
// identify extra recall targets. The full case is still used for the explanation.
export function recallTargets(source: string, emphasis: string[]) {
  const choices = [...source.matchAll(/^\s*[a-h][.)]\s+/gim)];
  if (choices.length < 3) return emphasis;
  const stem = source.slice(0, choices[0].index);
  const dense = emphasis.reduce((n, t) => n + t.length, 0) >= source.length * 0.65;
  return emphasis.filter(t => {
    if (/^\s*[a-h][.)]\s+/i.test(t)) return false;
    if (!dense) return true;
    const phrase = t.trim();
    if (!stem.includes(phrase) || phrase.length < 4 || phrase.split(/\s+/).length > 5) return false;
    return !/^(?:case (?:problem|study)|there (?:are|is)|the |for |during |and |of |date\.|[A-Z]\s*\()/i.test(phrase)
      && !/\b(?:which|examination shows|organism of)\b/i.test(phrase);
  });
}

/** Keeps a green/done recall state from hiding a missing slide or emphasized fact. */
export function recallCoverageProblem(page: Pick<PageExplanation, "recall" | "needsReview">, emphasis: string[]): string | null {
  if (page.needsReview) return null;
  const phrases = [...new Set(emphasis.map(recallText).filter((x) => x.length >= 3))];
  const cards = page.recall ?? [];
  // PDF text runs can split one fact into many coloured fragments. Count facts through coverage.
  const meaningful = phrases.filter(phrase => phrase.split(" ").some(word => !/^(it|the|a|an|of|is|are|for|into|in|and|or|to|by|these|one|about)$/.test(word)));
  // slides with few or no emphasized facts need fewer cards (a title slide must not block the guide)
  if (cards.filter(card => card.q.trim() && card.a.trim()).length < Math.min(2, Math.max(1, meaningful.length))) return "need answered recall questions";
  const missing = meaningful.filter((phrase) => !cards.some((card) => {
    const text = `${recallText(card.q)} ${recallText(card.a)}`;
    if (text.includes(phrase)) return true;
    const words = phrase.split(" ").filter((word) => word.length > 2);
    return words.length > 0 && words.filter((word) => text.includes(word)).length / words.length >= 0.7;
  }));
  // allow up to a quarter of emphasized fragments to be missed (PDF runs split facts); report, don't block
  return missing.length > Math.floor(meaningful.length * 0.25) ? `active recall misses ${missing.length} emphasized fact(s)` : null;
}

/** Recover missing recall from the actual slide before spending a request on a rewrite. */
export function completeSlideRecall(page: PageExplanation, source: string, emphasis: string[]) {
  emphasis = recallTargets(source, emphasis);
  if (!recallCoverageProblem(page, emphasis)) return;
  const lines = source.split(/[\n▪•●]|(?<=[.!?])\s+/u).map(line => line.trim()).filter(Boolean);
  for (const raw of emphasis) {
    const phrase = raw.trim();
    if (phrase.length < 3 || !recallCoverageProblem(page, [phrase])) continue;
    const line = lines.find(line => line.toLowerCase().includes(phrase.toLowerCase()) && line.length - phrase.length >= 8)
      ?? page.sentences.find(sentence => sentence.source.toLowerCase().includes(phrase.toLowerCase()))?.source
      ?? lines.find(line => line.toLowerCase().includes(phrase.toLowerCase()));
    if (!line) continue;
    let answer = phrase;
    let start = line.toLowerCase().indexOf(answer.toLowerCase());
    if (line.length - answer.length < 8) {
      // A whole highlighted assertion can still test its value or stated outcome.
      const part = /(?:\b(?:is|are|releases?|causes?|produces?|requires?)\s+)([^,;.?!]+)[.!?]?$/i.exec(line);
      if (!part) {
        const position = lines.indexOf(line);
        const next = lines[position + 1];
        const previous = lines[position - 1];
        if (position < 0 || (!previous && !next)) continue;
        const question = next
          ? `What does the slide list immediately before “${next}”?`
          : `What does the slide list immediately after “${previous}”?`;
        if (!page.recall.some(card => card.q === question && card.a === line)) page.recall.push({ q: question, a: line });
        continue;
      }
      answer = part[1].trim();
      start = line.lastIndexOf(answer);
    }
    const question = line.slice(0, start) + "_____" + line.slice(start + answer.length);
    if (question.replace("_____", "").trim().length >= 8 && !page.recall.some(card => card.q === question && card.a === answer)) {
      page.recall.push({ q: question, a: answer });
    }
  }
}

/**
 * Highlighted points still without a recall card get one from the explanation already written for this slide (no AI
 * call, nothing invented): the question names the point, the answer is the sentence that explains it.
 */
export function finishSlideRecall(page: PageExplanation, source: string, emphasis: string[], max = 12) {
  completeSlideRecall(page, source, emphasis);
  if (page.needsReview) return;
  const facts = [...page.sentences.flatMap((s) => [s.source, s.why ?? ""]), ...page.essentials].filter((t) => t.trim().length >= 12);
  const overlap = (phrase: string, text: string) => { const words = recallText(phrase).split(" ").filter((w) => w.length > 2); const t = recallText(text); return words.length ? words.filter((w) => t.includes(w)).length / words.length : 0; };
  let added = 0;
  for (const phrase of [...new Set(recallTargets(source, emphasis).map((t) => t.trim()))]) {
    if (added >= max) break;
    if (recallText(phrase).length < 3 || !recallCoverageProblem({ recall: [...page.recall, { q: "x", a: "x" }, { q: "y", a: "y" }] }, [phrase])) continue;
    const best = facts.map((f) => ({ f, s: overlap(phrase, f) })).sort((a, b) => b.s - a.s)[0];
    if (!best || best.s < 0.5) continue;
    page.recall.push({ q: `What does this slide teach about “${phrase}”?`, a: best.f });
    added++;
  }
  const answered = () => page.recall.filter((c) => c.q.trim() && c.a.trim()).length;
  for (const t of page.terms) if (answered() < 2 && t.term.trim() && t.meaning.trim() && !page.recall.some((c) => c.q.includes(t.term))) page.recall.push({ q: `What does “${t.term}” mean?`, a: t.meaning });
  if (answered() < 2 && page.essentials[0] && !page.recall.some((c) => c.a === page.essentials[0])) page.recall.push({ q: `What is the key point of “${page.title}”?`, a: page.essentials[0] });
}

/** Rejects hints that simply repeat the correct answer option; older saved material remains readable. */
export function hintRevealsAnswer(item: Pick<MCQ, "options" | "answer" | "hints">): boolean {
  const answer = item.options[item.answer];
  if (!answer) return false;
  const normalizedAnswer = recallText(answer);
  if (normalizedAnswer.length < 5) return false;
  return item.hints.some((hint) => {
    const normalizedHint = recallText(hint);
    return normalizedHint.includes(normalizedAnswer) || /\b(the answer is|correct answer|choose|select)\b/i.test(hint);
  });
}

export const Concept = z.object({
  id: z.string(),
  concept: z.string(),
  simple: z.string(), // explained simply
  analogy: z.string().optional(),
  paraphrase: z.string(),
  pages: Pages,
});

export const Interlink = z.object({
  id: z.string(),
  from: z.string(),
  to: z.string(),
  relation: z.string(), // "causes", "contrasts with", "diagnosed by" ...
  explanation: z.string(),
  pages: Pages,
});

export const SummaryPoint = z.object({
  text: z.string(),
  pages: Pages,
  priority: Priority,
  provenance: Provenance,
});

export const Summaries = z.object({
  master: z.array(z.object({ heading: z.string(), points: z.array(SummaryPoint).min(1) })).min(1),
  fiveMinute: z.array(z.object({ text: z.string(), pages: Pages })).min(5),
  sixtySecond: z.array(z.string()).min(3).max(10),
  slideKeywords: z.array(z.object({ page: z.number().int().positive(), keywords: z.array(z.string()) })).min(1),
  comparisonTables: z
    .array(z.object({ title: z.string(), columns: z.array(z.string()).min(2), rows: z.array(z.array(z.string())).min(2), pages: Pages }))
    .min(1),
  flowcharts: z
    .array(z.object({ id: z.string(), title: z.string(), steps: z.array(z.object({ label: z.string(), detail: z.string().optional() })).min(3), pages: Pages }))
    .min(1),
  mindMap: z.object({ center: z.string(), branches: z.array(z.object({ label: z.string(), children: z.array(z.string()).min(1) })).min(3) }),
  mnemonics: z.array(z.object({ title: z.string(), mnemonic: z.string(), expansion: z.array(z.string()), pages: Pages, provenance: Provenance })).min(1),
  traps: z.array(z.object({ trap: z.string(), truth: z.string(), pages: Pages })).min(3),
  triggers: z.array(z.object({ keyword: z.string(), answer: z.string(), pages: Pages })).min(8),
});
export type Summaries = z.infer<typeof Summaries>;
export const SUMMARY_FORMATS = [
  ["master", "Complete master summary"],
  ["fiveMinute", "5-minute high-yield sheet"],
  ["sixtySecond", "60-second emergency sheet"],
  ["slideKeywords", "Slide-by-slide keywords"],
  ["comparisonTables", "Comparison tables"],
  ["flowcharts", "Mechanism flowcharts"],
  ["mindMap", "Mind map"],
  ["mnemonics", "Mnemonics & memory hooks"],
  ["traps", "Exam traps & confusables"],
  ["triggers", "Keyword → answer triggers"],
] as const;

/** Schematic diagram spec. Layout is computed by the renderer; no coordinates from AI. */
export const Diagram = z.object({
  id: z.string(),
  title: z.string(),
  kind: z.enum(["flow", "cycle", "hub", "layers", "compare", "branch"]),
  caption: z.string(),
  nodes: z.array(z.object({ id: z.string(), label: z.string(), detail: z.string().optional(), group: z.string().optional() })).min(2),
  edges: z.array(z.object({ from: z.string(), to: z.string(), label: z.string().optional() })).default([]),
  legend: z.array(z.object({ group: z.string(), label: z.string() })).default([]),
  pages: Pages,
});
export type Diagram = z.infer<typeof Diagram>;

/** Looping educational animation (exportable as a real animated GIF). */
export const LoopAnim = z.object({
  id: z.string(),
  title: z.string(),
  template: z.enum(["conveyor", "orbit", "cascade", "invasion", "seesaw", "pulse", "assembly", "filter"]),
  stages: z.array(z.string()).min(2).max(8),
  caption: z.string(),
  pages: Pages,
});
export type LoopAnim = z.infer<typeof LoopAnim>;

export const EmphasisKind = z.enum(["bold", "underline", "color", "highlight", "term"]);
export const Keyword = z.object({
  id: z.string(),
  term: z.string(),
  emphasis: z.array(EmphasisKind).min(1),
  category: z.string(), // disease, organism, drug, investigation, finding, enzyme, ...
  definition: z.string(),
  sentence: z.string(), // lecture-supported associated sentence
  clue: z.string(), // exam clue
  answer: z.string(),
  pages: Pages,
  memory: z.string().optional(),
  confusedWith: z.array(z.string()).default([]),
  difficulty: z.number().int().min(1).max(3),
});
export type Keyword = z.infer<typeof Keyword>;

export const StudyContent = z.object({
  overview: z.object({
    summary: z.string(),
    objectives: z.array(z.object({ text: z.string(), pages: Pages })).min(3),
    topics: z.array(Topic).min(3),
  }),
  pages: z.array(PageExplanation).min(1),
  concepts: z.array(Concept).min(3),
  interlinks: z.array(Interlink).min(3),
  summaries: Summaries,
  diagrams: z.array(Diagram).min(2),
  loops: z.array(LoopAnim).min(4).max(20),
  keywords: z.array(Keyword).min(5),
  finalRevision: z.object({
    mustKnow: z.array(z.string()).min(5),
    lastMinute: z.array(z.string()).min(3),
  }),
});
export type StudyContent = z.infer<typeof StudyContent>;

/* ------------------------------- activities ------------------------------- */
const Q4 = z.object({ q: z.string(), options: z.array(z.string()).min(2).max(5), answer: z.number().int().min(0), explanation: z.string() });

export const ACTIVITY_TYPES = [
  "mechanism", "hotspots", "causeEffect", "timeline", "pathway",
  "beforeAfter", "labeling", "keywordSentence", "memoryPairs", "sequence",
  "sorting", "decisionTree", "virtualLab", "identification", "buildDiagram",
  "clinicalDetective", "rapidFire", "crossword", "wordReconstruct", "fillBlank",
  "trueFalse", "spotDifference", "variableExplorer", "escapeRoom", "bossBattle",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

const base = { id: z.string(), title: z.string(), instructions: z.string(), concept: z.string(), pages: Pages };

export const Activity = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("mechanism"), steps: z.array(z.object({ title: z.string(), detail: z.string(), actors: z.array(z.string()).default([]) })).min(3) }),
  z.object({ ...base, type: z.literal("hotspots"), centerLabel: z.string(), spots: z.array(z.object({ label: z.string(), info: z.string() })).min(4).max(10) }),
  z.object({ ...base, type: z.literal("causeEffect"), causes: z.array(z.object({ cause: z.string(), effects: z.array(z.string()).min(1), explanation: z.string() })).min(2), decoys: z.array(z.string()).default([]) }),
  z.object({ ...base, type: z.literal("timeline"), events: z.array(z.object({ label: z.string(), detail: z.string() })).min(3) }),
  z.object({ ...base, type: z.literal("pathway"), cyclic: z.boolean().default(false), nodes: z.array(z.object({ label: z.string(), detail: z.string(), checkpoint: Q4.optional() })).min(3) }),
  z.object({ ...base, type: z.literal("beforeAfter"), left: z.object({ title: z.string(), features: z.array(z.string()).min(2) }), right: z.object({ title: z.string(), features: z.array(z.string()).min(2) }), question: Q4 }),
  z.object({ ...base, type: z.literal("labeling"), structure: z.string(), targets: z.array(z.object({ label: z.string(), clue: z.string() })).min(3).max(8) }),
  z.object({ ...base, type: z.literal("keywordSentence"), pairs: z.array(z.object({ keyword: z.string(), sentence: z.string() })).min(4) }),
  z.object({ ...base, type: z.literal("memoryPairs"), pairs: z.array(z.object({ a: z.string(), b: z.string() })).min(4).max(10) }),
  z.object({ ...base, type: z.literal("sequence"), steps: z.array(z.string()).min(4) }),
  z.object({ ...base, type: z.literal("sorting"), categories: z.array(z.string()).min(2).max(4), items: z.array(z.object({ text: z.string(), category: z.string() })).min(6) }),
  z.object({
    ...base,
    type: z.literal("decisionTree"),
    start: z.string(),
    nodes: z.array(z.object({ id: z.string(), prompt: z.string(), options: z.array(z.object({ label: z.string(), next: z.string().optional(), result: z.string().optional(), correct: z.boolean().default(true) })).min(2) })).min(2),
  }),
  z.object({ ...base, type: z.literal("virtualLab"), scenario: z.string(), tests: z.array(z.object({ name: z.string(), result: z.string(), interpretation: z.string(), useful: z.boolean() })).min(3), question: Q4 }),
  z.object({ ...base, type: z.literal("identification"), items: z.array(z.object({ prompt: z.string(), diagramId: z.string().optional(), options: z.array(z.string()).min(3).max(4), answer: z.number().int().min(0), explanation: z.string() })).min(3) }),
  z.object({ ...base, type: z.literal("buildDiagram"), center: z.string(), branches: z.array(z.object({ label: z.string(), leaves: z.array(z.string()).min(1).max(4) })).min(2).max(5) }),
  z.object({ ...base, type: z.literal("clinicalDetective"), cases: z.array(z.object({ clues: z.array(z.string()).min(3), options: z.array(z.string()).min(3).max(5), answer: z.number().int().min(0), explanation: z.string() })).min(2) }),
  z.object({ ...base, type: z.literal("rapidFire"), seconds: z.number().int().min(5).max(30).default(12), questions: z.array(Q4).min(8) }),
  z.object({ ...base, type: z.literal("crossword"), entries: z.array(z.object({ answer: z.string().regex(/^[A-Za-z]{3,15}$/), clue: z.string() })).min(6).max(14) }),
  z.object({ ...base, type: z.literal("wordReconstruct"), words: z.array(z.object({ word: z.string().regex(/^[A-Za-z]{3,18}$/), definition: z.string() })).min(5) }),
  z.object({ ...base, type: z.literal("fillBlank"), items: z.array(z.object({ sentence: z.string().includes("___"), answer: z.string(), options: z.array(z.string()).min(3).max(5) })).min(5) }),
  z.object({ ...base, type: z.literal("trueFalse"), statements: z.array(z.object({ text: z.string(), isTrue: z.boolean(), why: z.string() })).min(6) }),
  z.object({ ...base, type: z.literal("spotDifference"), a: z.string(), b: z.string(), features: z.array(z.object({ feature: z.string(), a: z.string(), b: z.string(), differs: z.boolean() })).min(5) }),
  z.object({
    ...base,
    type: z.literal("variableExplorer"),
    targets: z.array(z.string()).min(2).max(5),
    variables: z.array(z.object({ name: z.string(), effects: z.array(z.object({ target: z.string(), direction: z.enum(["up", "down", "none"]), note: z.string() })).min(1) })).min(2).max(6),
  }),
  z.object({ ...base, type: z.literal("escapeRoom"), rooms: z.array(z.object({ title: z.string(), q: z.string(), options: z.array(z.string()).min(3).max(4), answer: z.number().int().min(0), code: z.string().max(12), explanation: z.string() })).min(3).max(6) }),
  z.object({ ...base, type: z.literal("bossBattle"), boss: z.string(), tiers: z.array(z.object({ name: z.string(), questions: z.array(Q4).min(2) })).min(3) }),
]);
export type Activity = z.infer<typeof Activity>;
export type ActivityOf<T extends ActivityType> = Extract<Activity, { type: T }>;
/** All 25 game types are planned; a guide with a few missing ones is still complete. */
export const MIN_GAMES = 22;
export const ActivitiesContent = z.object({ activities: z.array(Activity).min(MIN_GAMES) });

/* ------------------------------- flashcards ------------------------------- */
export const FLASHCARD_FORMATS = ["qa", "term", "clue", "image", "occlusion", "cloze", "compare", "mechanism", "lab", "number"] as const;
export const Flashcard = z.object({
  id: z.string(),
  format: z.enum(FLASHCARD_FORMATS),
  front: z.string(),
  /** Two progressive, indirect hints, broad first. */
  hints: z.array(z.string().min(3)).length(2).optional(),
  /** Legacy single hint from older saved material; still read when `hints` is absent. */
  hint: z.string().optional(),
  back: z.string(),
  explanation: z.string(),
  terms: z.array(z.string()).default([]),
  memory: z.string().optional(),
  topic: z.string(),
  pages: Pages,
  clinical: z.boolean().default(false),
  highlighted: z.boolean().default(false), // derived from emphasized lecture keyword
  diagramId: z.string().optional(), // for image / occlusion cards
  occlude: z.array(z.string()).optional(), // node ids hidden on occlusion cards
});
export type Flashcard = z.infer<typeof Flashcard>;
// Counts scale with lecture length (see targetsFor); full-length lectures still require 30–40.
export const FlashcardsContent = z.object({ flashcards: z.array(Flashcard).min(8).max(60) });

/* -------------------------------- questions ------------------------------- */
export const MCQ = z.object({
  id: z.string(),
  stem: z.string().min(10),
  options: z.array(z.string()).length(4),
  answer: z.number().int().min(0).max(3),
  difficulty: z.enum(["easy", "medium", "hard"]),
  topic: z.string(),
  hints: z.array(z.string()).length(2),
  explanation: z.string(),
  whyWrong: z.array(z.string()).length(4), // entry at `answer` may be ""
  whenCorrect: z.array(z.string()).length(4).optional(),
  takeaway: z.string(),
  pages: Pages,
  diagramId: z.string().optional(),
});
export type MCQ = z.infer<typeof MCQ>;

export const ClinicalMCQ = MCQ.extend({
  vignette: z.string().min(60),
  reasoning: z.array(z.string()).min(2),
  clues: z.array(z.string()).min(2), // exact substrings of the vignette to highlight after submission
  pearl: z.string(),
  supplementary: z.string().optional(), // clearly labelled verified supplementary info
});
export type ClinicalMCQ = z.infer<typeof ClinicalMCQ>;

export const QuestionsContent = z.object({
  mcqs: z.array(MCQ).min(6).max(35),
  clinical: z.array(ClinicalMCQ).min(2).max(20),
});

/* ------------------------------- extraction ------------------------------- */
export const ExtractedPage = z.object({
  n: z.number().int().positive(),
  text: z.string(),
  emphasis: z.array(z.object({ text: z.string(), kinds: z.array(z.string()), color: z.string().nullable().optional(), size: z.number().optional() })),
  imageCount: z.number().int().min(0),
  needsReview: z.boolean(),
  reviewReason: z.string().nullable().optional(),
});
export const Extraction = z.object({
  lectureId: z.string(),
  sourceFile: z.string(),
  fileHash: z.string(),
  pageCount: z.number().int().positive(),
  extractor: z.string(),
  pages: z.array(ExtractedPage),
});
export type Extraction = z.infer<typeof Extraction>;

export type LectureBundle = {
  meta: LectureMeta;
  study: StudyContent;
  activities: Activity[];
};
