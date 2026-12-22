/**
 * Lecture completeness + quality validation (spec §22 completion criteria).
 * Pure functions: used by scripts/validate-content.ts, the live AI pipeline (stage 7)
 * and the lecture status panel in the UI.
 */
import { z } from "zod";
import {
  ACTIVITY_TYPES,
  ActivitiesContent,
  Extraction,
  FlashcardsContent,
  LectureMeta,
  QuestionsContent,
  StudyContent,
  SUMMARY_FORMATS,
  Activity,
  MIN_GAMES,
} from "../schema/lecture";
import { isAdministrativeStudyTerm, isStudySlide } from "./slide-filter";

/** Questions that fail the quality checks are dropped, so this share of the planned number already makes a complete set. */
export const ENOUGH_MCQS = 0.85;

export type Check = { id: string; label: string; ok: boolean; detail?: string };
export type ValidationReport = { lectureId: string; complete: boolean; checks: Check[]; warnings: string[] };

export type RawLectureParts = {
  meta?: unknown;
  studyPages?: unknown;
  studyCore?: unknown;
  activities?: unknown;
  flashcards?: unknown;
  questions?: unknown;
  extraction?: unknown;
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function zodMsg(e: z.ZodError) {
  return e.issues
    .slice(0, 6)
    .map((i) => `${i.path.join(".")}: ${i.message}`)
    .join("; ");
}

export function validateLecture(parts: RawLectureParts, opts: { requirePremium?: boolean } = {}): ValidationReport {
  const checks: Check[] = [];
  const warnings: string[] = [];
  const add = (id: string, label: string, ok: boolean, detail?: string) => checks.push({ id, label, ok, detail });

  const meta = LectureMeta.safeParse(parts.meta);
  add("meta", "Metadata valid", meta.success, meta.success ? undefined : zodMsg(meta.error));
  const lectureId = meta.success ? meta.data.id : "unknown";
  const pageCount = meta.success ? meta.data.pageCount : 0;

  const studyObj = { ...(parts.studyPages as object), ...(parts.studyCore as object) };
  const study = StudyContent.safeParse(studyObj);
  add("study-schema", "Study content passes schema validation", study.success, study.success ? undefined : zodMsg(study.error));

  const acts = ActivitiesContent.safeParse(parts.activities);
  add("activities-schema", "Activities pass schema validation", acts.success, acts.success ? undefined : zodMsg(acts.error));

  const premium = opts.requirePremium ?? true;
  // Expected item counts scale with real lecture content (35 MCQs / 8 clinical / 30–40 cards for full lectures).
  const exParsed = parts.extraction ? Extraction.safeParse(parts.extraction) : null;
  const tg = targetCounts(exParsed?.success ? exParsed.data.pages : Array.from({ length: pageCount }, () => ({ text: "x".repeat(200) })));
  const fc = parts.flashcards !== undefined ? FlashcardsContent.safeParse(parts.flashcards) : null;
  const qs = parts.questions !== undefined ? QuestionsContent.safeParse(parts.questions) : null;
  if (premium) {
    add("flashcards-schema", `${tg.flashMin}–40 valid flashcards`, !!fc?.success && fc.data.flashcards.length >= tg.flashMin, fc ? (fc.success ? `${fc.data.flashcards.length} cards` : zodMsg(fc.error)) : "missing");
    add("questions-schema", `${tg.mcq} short + ${tg.clinical} clinical MCQs, 2 hints each${tg.mcq < 35 ? " (reduced: short lecture)" : ""}`, !!qs?.success && qs.data.mcqs.length >= Math.ceil(tg.mcq * ENOUGH_MCQS) && qs.data.clinical.length >= tg.clinical, qs ? (qs.success ? `${qs.data.mcqs.length} + ${qs.data.clinical.length}` : zodMsg(qs.error)) : "missing");
  }

  const allowedPages = new Set(exParsed?.success ? exParsed.data.pages.filter((p) => isStudySlide(p, exParsed.data.pageCount)).map((p) => p.n) : Array.from({ length: pageCount }, (_, i) => i + 1));
  const pageOk = (ps: number[]) => ps.every((p) => allowedPages.has(p));
  const badRefs: string[] = [];
  let sideRefs = 0; // the slide exists, but it is a title, contents or reference slide
  const refCheck = (where: string, ps: number[]) => {
    if (ps.some((p) => p < 1 || p > pageCount)) badRefs.push(`${where}→[${ps.join(",")}]`);
    else if (!pageOk(ps)) sideRefs++;
  };

  const diagramIds = new Set<string>();
  // diagram ids from the saved content even when another part fails its schema (avoids false "bad reference" reports)
  for (const d of ((studyObj as { diagrams?: { id?: unknown }[] } | undefined)?.diagrams ?? [])) if (typeof d?.id === "string") diagramIds.add(d.id);
  if (study.success) {
    const s = study.data;
    s.diagrams.forEach((d) => diagramIds.add(d.id));
    // every page processed or flagged
    const covered = new Set(s.pages.map((p) => p.n));
    const missing = [...allowedPages].filter((n) => !covered.has(n));
    add("pages", "Every instructional page processed or flagged for review", missing.length === 0, missing.length ? `missing pages ${missing.join(",")}` : `${allowedPages.size} instructional pages`);
    const thin = s.pages.filter((p) => !p.needsReview && p.sentences.length === 0 && p.essentials.length < 2);
    if (thin.length) warnings.push(`Thin explanation on pages ${thin.map((p) => p.n).join(",")}`);
    const fewPara = s.pages.flatMap((p) => p.sentences).filter((x) => new Set(x.paraphrases.map(norm)).size < x.paraphrases.length);
    add("paraphrases", "Each sentence explained 4–5 distinct ways", fewPara.length === 0, fewPara.length ? `${fewPara.length} sentences have duplicate paraphrases` : `${s.pages.reduce((a, p) => a + p.sentences.length, 0)} sentences`);
    add("summaries", "All 10 summary formats present", SUMMARY_FORMATS.every(([k]) => k in s.summaries), undefined);
    add("loops", `${tg.loopsMin}–20 looping animations`, s.loops.length >= tg.loopsMin && s.loops.length <= 20, `${s.loops.length}`);
    s.pages.forEach((p) => {
      refCheck(`page ${p.n}`, [p.n]);
      if (p.diagramId && !diagramIds.has(p.diagramId)) badRefs.push(`page ${p.n} diagram ${p.diagramId}`);
    });
    s.overview.objectives.forEach((o, i) => refCheck(`objective ${i}`, o.pages));
    s.keywords.forEach((k) => refCheck(`keyword ${k.term}`, k.pages));
    s.diagrams.forEach((d) => {
      refCheck(`diagram ${d.id}`, d.pages);
      const ids = new Set(d.nodes.map((n) => n.id));
      d.edges.forEach((e) => {
        if (!ids.has(e.from) || !ids.has(e.to)) badRefs.push(`diagram ${d.id} edge ${e.from}->${e.to}`);
      });
    });
    s.loops.forEach((l) => refCheck(`loop ${l.id}`, l.pages));
    s.concepts.forEach((c) => refCheck(`concept ${c.id}`, c.pages));
    s.interlinks.forEach((c) => refCheck(`interlink ${c.id}`, c.pages));
    s.summaries.master.forEach((m) => m.points.forEach((p) => refCheck(`master ${m.heading}`, p.pages)));
    const dupKw = s.keywords.length - new Set(s.keywords.map((k) => norm(k.term))).size;
    if (dupKw) warnings.push(`${dupKw} duplicate keyword terms`);
  }

  if (acts.success) {
    const types = new Set(acts.data.activities.map((a) => a.type));
    const missingTypes = ACTIVITY_TYPES.filter((t) => !types.has(t));
    add("activity-types", `At least ${MIN_GAMES} of ${ACTIVITY_TYPES.length} activity types`, types.size >= MIN_GAMES, missingTypes.length ? `missing: ${missingTypes.join(", ")}` : `${types.size} types`);
    const problems = acts.data.activities.flatMap((a) => activityProblems(a, diagramIds));
    add("activity-integrity", "Activity answers/links are internally consistent", problems.length === 0, problems.slice(0, 5).join("; "));
    acts.data.activities.forEach((a) => refCheck(`activity ${a.id}`, a.pages));
  }

  if (fc?.success) {
    const f = fc.data.flashcards;
    const dup = f.length - new Set(f.map((c) => norm(c.front))).size;
    add("flashcards-unique", "Flashcards are unique", dup === 0, dup ? `${dup} duplicate fronts` : undefined);
    f.forEach((c) => {
      refCheck(`flashcard ${c.id}`, c.pages);
      if ((c.format === "image" || c.format === "occlusion") && (!c.diagramId || !diagramIds.has(c.diagramId))) badRefs.push(`flashcard ${c.id} diagram ${c.diagramId}`);
      if (c.format === "cloze" && !c.front.includes("___")) warnings.push(`cloze card ${c.id} has no ___ blank`);
    });
    const formats = new Set(f.map((c) => c.format));
    if (formats.size < 6) warnings.push(`only ${formats.size} flashcard formats used`);
  }

  if (qs?.success) {
    const all = [...qs.data.mcqs, ...qs.data.clinical];
    const missingExpl = all.filter((q) => q.whyWrong.some((w, i) => i !== q.answer && w.trim().length < 8));
    add("option-explanations", "Every incorrect option has an explanation", missingExpl.length === 0, missingExpl.map((q) => q.id).slice(0, 8).join(","));
    const dup = all.length - new Set(all.map((q) => norm(q.stem))).size;
    add("questions-unique", "No duplicate question stems", dup === 0, dup ? `${dup} duplicates` : undefined);
    const dist = [0, 0, 0, 0];
    qs.data.mcqs.forEach((q) => dist[q.answer]++);
    const n = qs.data.mcqs.length;
    add("answer-distribution", "Correct-answer positions are not predictable", Math.max(...dist) <= Math.ceil(n * 0.4) && Math.min(...dist) >= Math.floor(n * 0.11), `A/B/C/D = ${dist.join("/")}`);
    const badClues = qs.data.clinical.filter((q) => q.clues.some((c) => !q.vignette.includes(c)));
    add("clinical-clues", "Clinical clues are present in vignettes", badClues.length === 0, badClues.map((q) => q.id).join(","));
    all.forEach((q) => {
      refCheck(`question ${q.id}`, q.pages);
      if (q.diagramId && !diagramIds.has(q.diagramId)) badRefs.push(`question ${q.id} diagram ${q.diagramId}`);
    });
    const topics = new Set(qs.data.mcqs.map((q) => norm(q.topic)));
    if (topics.size < 6) warnings.push(`MCQs cover only ${topics.size} topics`);
  }

  add("page-refs", "All source page references are valid", badRefs.length === 0, badRefs.slice(0, 8).join("; "));
  if (sideRefs) warnings.push(`${sideRefs} items cite a title, contents or reference slide`);

  // emphasized keyword audit
  const ex = parts.extraction ? Extraction.safeParse(parts.extraction) : null;
  if (ex?.success && study.success) {
    const explained = new Map(study.data.pages.map((p) => [p.n, [p.title, ...p.essentials, ...p.sentences.flatMap((x) => [x.source, x.why, ...x.paraphrases]), ...p.terms.flatMap((t) => [t.term, t.meaning])].join(" ")]));
    const audit = keywordAudit(ex.data, study.data.keywords.map((k) => [k.term, k.answer, k.definition, k.sentence].join(" ")), explained);
    add("keyword-audit", "Emphasized lecture terms accounted for (≥70% matched)", audit.ratio >= 0.7, `${audit.matched}/${audit.total} emphasized phrases matched to keyword entries or slide explanations`);
  }

  return { lectureId, complete: checks.every((c) => c.ok), checks, warnings };
}

export function activityProblems(a: Activity, diagramIds: Set<string>, opts: { sourceText?: string } = {}): string[] {
  const p: string[] = [];
  const clean = (s: string) => s.replace(/\s+/g, " ").trim();
  const words = (s: string) => norm(s).split(" ").filter(Boolean);
  const source = opts.sourceText ? norm(opts.sourceText) : "";
  const inSource = (answer: string) => {
    if (!source) return true;
    const k = norm(answer);
    if (!k) return true;
    if (source.includes(k)) return true;
    const stem = k.replace(/(?:es|s)$/, "");
    return stem.length >= 3 && source.includes(stem);
  };
  const sourceCheck = (answer: string, where: string) => {
    if (!inSource(answer)) p.push(a.id + " " + where + " \"" + clean(answer) + "\" is not in the lecture — use the lecture's exact spelling");
  };
  const distinct = (values: string[], where: string) => {
    const seen = new Set<string>();
    for (const value of values) {
      const k = norm(value);
      if (!k) p.push(a.id + " " + where + " has an empty entry");
      else if (seen.has(k)) p.push(a.id + " " + where + " repeats '" + clean(value).slice(0, 48) + "'");
      seen.add(k);
    }
  };
  const leak = (clue: string, answer: string, where: string) => {
    const c = norm(clue);
    const k = norm(answer);
    if (k.length >= 3 && c.includes(k)) p.push(a.id + " " + where + " repeats the answer instead of giving a clue");
  };
  const optCheck = (opts: string[], ans: number, where: string) => {
    if (ans < 0 || ans >= opts.length) p.push(a.id + " " + where + " answer out of range");
    if (opts.some((o) => !clean(o))) p.push(a.id + " " + where + " has an empty option");
    if (new Set(opts.map(norm)).size !== opts.length) p.push(a.id + " " + where + " has duplicate options");
  };
  const qCheck = (q: { q: string; options: string[]; answer: number }, where: string) => {
    if (!clean(q.q)) p.push(a.id + " " + where + " has an empty question");
    optCheck(q.options, q.answer, where);
  };
  switch (a.type) {
    case "mechanism":
      distinct(a.steps.map((s) => s.title), "step titles");
      break;
    case "hotspots":
      distinct(a.spots.map((s) => s.label), "hotspot labels");
      break;
    case "causeEffect":
      distinct(a.causes.map((c) => c.cause), "causes");
      distinct(a.decoys, "decoys");
      a.causes.forEach((c) => distinct(c.effects, "effects"));
      break;
    case "timeline":
      distinct(a.events.map((e) => e.label), "timeline labels");
      break;
    case "pathway":
      distinct(a.nodes.map((n) => n.label), "pathway labels");
      a.nodes.forEach((n, i) => n.checkpoint && qCheck(n.checkpoint, "node" + i));
      break;
    case "beforeAfter":
      distinct(a.left.features, "left features");
      distinct(a.right.features, "right features");
      qCheck(a.question, "question");
      break;
    case "labeling":
      distinct(a.targets.map((t) => t.label), "labels");
      distinct(a.targets.map((t) => t.clue), "clues");
      break;
    case "keywordSentence":
      distinct(a.pairs.map((p) => p.keyword), "keywords");
      distinct(a.pairs.map((p) => p.sentence), "sentences");
      break;
    case "memoryPairs": {
      const seen = new Set<string>();
      a.pairs.forEach((pair) => {
        const k = norm(pair.a) + "|" + norm(pair.b);
        if (seen.has(k)) p.push(a.id + " repeats a memory pair");
        seen.add(k);
      });
      break;
    }
    case "sequence":
      distinct(a.steps, "steps");
      break;
    case "sorting":
      distinct(a.categories, "categories");
      distinct(a.items.map((it) => it.text), "items");
      a.items.forEach((it) => !a.categories.includes(it.category) && p.push(a.id + " unknown category " + it.category));
      break;
    case "decisionTree": {
      const ids = new Set(a.nodes.map((n) => n.id));
      if (ids.size !== a.nodes.length) p.push(a.id + " has duplicate node ids");
      if (!ids.has(a.start)) p.push(a.id + " start node missing");
      a.nodes.forEach((n) => {
        distinct(n.options.map((o) => o.label), "options");
        n.options.forEach((o) => {
          if (o.next && !ids.has(o.next)) p.push(a.id + " next " + o.next + " missing");
          if (!o.next && !o.result) p.push(a.id + " option without next/result");
        });
      });
      break;
    }
    case "virtualLab":
      distinct(a.tests.map((t) => t.name), "test names");
      qCheck(a.question, "question");
      break;
    case "identification":
      distinct(a.items.map((it) => it.prompt), "prompts");
      a.items.forEach((it, i) => {
        optCheck(it.options, it.answer, "item" + i);
        if (it.diagramId && !diagramIds.has(it.diagramId)) p.push(a.id + " diagram " + it.diagramId);
      });
      break;
    case "buildDiagram":
      distinct(a.branches.map((b) => b.label), "branch labels");
      break;
    case "clinicalDetective":
      a.cases.forEach((c, i) => optCheck(c.options, c.answer, "case" + i));
      break;
    case "rapidFire":
      distinct(a.questions.map((q) => q.q), "questions");
      a.questions.forEach((q, i) => qCheck(q, "q" + i));
      break;
    case "crossword":
      distinct(a.entries.map((e) => e.answer), "answers");
      distinct(a.entries.map((e) => e.clue), "clues");
      a.entries.forEach((e) => {
        leak(e.clue, e.answer, "clue");
        sourceCheck(e.answer, "answer");
      });
      break;
    case "wordReconstruct":
      distinct(a.words.map((w) => w.word), "words");
      distinct(a.words.map((w) => w.definition), "definitions");
      a.words.forEach((w) => {
        if (words(w.definition).length < 4) p.push(a.id + " definition for " + w.word + " is too short to be a real clue");
        leak(w.definition, w.word, "definition");
        sourceCheck(w.word, "word");
      });
      break;
    case "fillBlank":
      distinct(a.items.map((it) => it.sentence), "sentences");
      a.items.forEach((it, i) => {
        optCheck(it.options, 0, "blank" + i);
        if (!it.options.map(norm).includes(norm(it.answer))) p.push(a.id + " blank" + i + " answer not in options");
        sourceCheck(it.answer, "blank" + i + " answer");
      });
      break;
    case "trueFalse":
      distinct(a.statements.map((s) => s.text), "statements");
      if (!a.statements.some((s) => s.isTrue) || a.statements.every((s) => s.isTrue)) p.push(a.id + " needs both true and false statements");
      break;
    case "spotDifference":
      distinct(a.features.map((f) => f.feature), "features");
      if (!a.features.some((f) => f.differs) || a.features.every((f) => f.differs)) p.push(a.id + " needs both differing and shared features");
      a.features.forEach((f, i) => {
        if (!clean(f.a) || !clean(f.b)) p.push(a.id + " feature" + i + " has an empty value");
        const identical = clean(f.a).toLowerCase() === clean(f.b).toLowerCase();
        if (f.differs && identical) p.push(a.id + " feature" + i + " is marked as a difference but both columns say the same thing");
        if (!f.differs && !identical) p.push(a.id + " feature" + i + " is marked shared but the two columns differ — repeat the identical value in both or mark it as a difference");
      });
      break;
    case "variableExplorer":
      distinct(a.targets, "targets");
      distinct(a.variables.map((v) => v.name), "variables");
      a.variables.forEach((v) => {
        distinct(v.effects.map((e) => e.target), "effect targets");
        v.effects.forEach((e) => !a.targets.includes(e.target) && p.push(a.id + " unknown target " + e.target));
      });
      break;
    case "escapeRoom":
      distinct(a.rooms.map((r) => r.title), "room titles");
      distinct(a.rooms.map((r) => r.q), "questions");
      distinct(a.rooms.map((r) => r.code), "codes");
      a.rooms.forEach((r, i) => qCheck(r, "room" + i));
      break;
    case "bossBattle":
      distinct(a.tiers.map((t) => t.name), "tier names");
      a.tiers.forEach((t) => {
        distinct(t.questions.map((q) => q.q), "questions");
        t.questions.forEach((q, i) => qCheck(q, t.name + i));
      });
      break;
  }
  return p;
}

/** Map every emphasized phrase in the extraction to keyword entries (fuzzy token overlap). */
/** explained: what the guide says about each slide. A highlighted phrase explained on its own slide counts too: a 280-slide deck has far more phrases than a keyword list can hold. */
export function keywordAudit(ex: Extraction, keywordTexts: string[], explained?: Map<number, string>) {
  const stop = new Set(["the", "and", "with", "for", "of", "in", "to", "a", "an", "by", "or", "is", "are", "on", "from", "as", "at"]);
  const pageTokens = new Map([...(explained ?? [])].map(([n, text]) => [n, new Set(norm(text).split(" "))]));
  const kwTokens = keywordTexts.map((t) => new Set(norm(t).split(" ").filter((w) => w.length > 2 && !stop.has(w))));
  const seen = new Map<string, { text: string; pages: number[]; kinds: Set<string>; matched: boolean; excluded?: string }>();
  for (const p of ex.pages.filter((page) => isStudySlide(page, ex.pageCount))) {
    for (const e of p.emphasis) {
      if (isAdministrativeStudyTerm(e.text)) continue;
      const key = norm(e.text);
      const words = key.split(" ").filter((w) => w.length > 2 && !stop.has(w));
      let entry = seen.get(key);
      if (!entry) {
        entry = { text: e.text, pages: [], kinds: new Set(), matched: false };
        seen.set(key, entry);
      }
      entry.pages.push(p.n);
      e.kinds.forEach((k) => entry!.kinds.add(k));
      if (words.length === 0) {
        entry.excluded = "no meaningful words (connector/punctuation)";
        continue;
      }
      // headings/titles in bold that are the slide title are still counted
      const covers = (set?: Set<string>) => !!set && words.filter((w) => set.has(w)).length / words.length >= 0.5;
      const hit = kwTokens.some(covers) || covers(pageTokens.get(p.n));
      if (hit) entry.matched = true;
    }
  }
  const rows = [...seen.values()];
  const meaningful = rows.filter((r) => !r.excluded);
  const matched = meaningful.filter((r) => r.matched).length;
  return { rows, total: meaningful.length, matched, ratio: meaningful.length ? matched / meaningful.length : 1 };
}

/** Same scaling rule as the generator (kept here so validation needs no AI imports). */
export function targetCounts(pages: { text: string }[]) {
  const content = pages.filter((p, index) => isStudySlide({ n: index + 1, text: p.text }, pages.length) && p.text.replace(/\s+/g, " ").trim().length > 80).length;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const flash = content >= 10 ? 40 : clamp(content * 5, 10, 40);
  return { mcq: content >= 12 ? 35 : clamp(content * 4, 6, 35), clinical: content >= 12 ? 8 : clamp(Math.floor(content / 2), 2, 8), flashMin: Math.max(8, Math.round(flash * 0.75)), loopsMin: content >= 10 ? 10 : 4 };
}

/** Reuse the lecture's classified terms when a generated sorting game is missing. */
export function sortingFromKeywords(keywords: { term: string; category: string; pages: number[] }[]) {
  const groups = new Map<string, typeof keywords>();
  const seen = new Set<string>();
  for (const keyword of keywords) {
    const category = keyword.category.trim().toLowerCase();
    const term = keyword.term.trim().toLowerCase();
    if (!term || !category || !keyword.pages.length || seen.has(term)) continue;
    seen.add(term);
    const group = groups.get(category) ?? [];
    group.push(keyword);
    groups.set(category, group);
  }
  const selected = [...groups].sort((a, b) => b[1].length - a[1].length).slice(0, 4);
  const entries = selected.flatMap(([category, group]) => group.slice(0, 6).map(k => ({ ...k, category })));
  const parsed = Activity.safeParse({
    id: "act-sorting", type: "sorting", title: "Sort the lecture terms",
    instructions: "Match each term to its category.", concept: "Lecture terminology",
    pages: [...new Set(entries.flatMap(k => k.pages))], categories: selected.map(([name]) => name),
    items: entries.map(k => ({ text: k.term, category: k.category })),
  });
  return parsed.success ? parsed.data : null;
}

type DecisionOption = { label: string; next?: string; result?: string; correct: boolean };
type DecisionNode = { id: string; prompt: string; options: DecisionOption[] };
type StudyLite = Pick<z.infer<typeof StudyContent>, "keywords">;
type PathwayActivity = Extract<Activity, { type: "pathway" }>;

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** Turn a generated pathway into a branch-choice tree, using its own checkpoints. */
function treeFromPathway(pathway: PathwayActivity, title: string): Activity | null {
  const points = pathway.nodes
    .map((node, index) => ({ node, index }))
    .filter(({ node }) => node.checkpoint && node.checkpoint.options.length >= 2);
  if (points.length < 2) return null;
  const nodes: DecisionNode[] = [];
  for (let i = 0; i < points.length; i++) {
    const { node } = points[i];
    const cp = node.checkpoint!;
    const seen = new Set<string>();
    const options: DecisionOption[] = [];
    for (let j = 0; j < cp.options.length; j++) {
      const label = tidy(cp.options[j]);
      const key = label.toLowerCase();
      if (!label || seen.has(key)) continue;
      seen.add(key);
      if (j === cp.answer) {
        if (i === points.length - 1) {
          const conclusion = tidy(node.detail) || tidy(node.label);
          options.push({ label, correct: true, result: `Conclusion: ${tidy(node.label)}${conclusion ? ` — ${conclusion}` : ""}` });
        } else options.push({ label, correct: true, next: `dt-${i + 2}` });
      } else {
        options.push({ label, correct: false, result: tidy(cp.explanation) || "Not this branch." });
      }
    }
    if (options.length < 2 || !options.some((o) => o.correct)) return null;
    nodes.push({ id: `dt-${i + 1}`, prompt: tidy(cp.q) || `Decision ${i + 1}`, options });
  }
  const parsed = Activity.safeParse({
    id: "act-decisionTree", type: "decisionTree",
    title: tidy(`Decision tree: ${pathway.title}`) || `Decision tree: ${title}`,
    instructions: pathway.instructions || "Follow the pathway one decision at a time. Wrong branches are dead ends.",
    concept: pathway.concept, pages: pathway.pages, start: "dt-1", nodes,
  });
  return parsed.success ? parsed.data : null;
}

/** Build a three-step diagnostic tree from the lecture's own keyword clues when no pathway has checkpoints. */
function treeFromKeywords(study: StudyLite, title: string): Activity | null {
  const chosen: StudyLite["keywords"] = [];
  const seen = new Set<string>();
  for (const k of study.keywords) {
    const right = tidy(k.answer || k.term);
    if (!right || tidy(k.clue).length < 12 || seen.has(right.toLowerCase())) continue;
    seen.add(right.toLowerCase());
    chosen.push(k);
    if (chosen.length === 3) break;
  }
  if (chosen.length < 3) return null;
  const answers = [...new Set(study.keywords.flatMap((k) => [k.answer, k.term]).map(tidy).filter(Boolean))];
  if (answers.length < 3) return null;
  const nodes: DecisionNode[] = [];
  for (let i = 0; i < chosen.length; i++) {
    const k = chosen[i];
    const right = tidy(k.answer || k.term);
    const wrong = answers.filter((x) => x.toLowerCase() !== right.toLowerCase()).slice(0, 2);
    if (wrong.length < 2) return null;
    const labels = [right, ...wrong];
    const shift = (i + 1) % labels.length;
    const rotated = [...labels.slice(shift), ...labels.slice(0, shift)];
    const options: DecisionOption[] = rotated.map((label) => label.toLowerCase() === right.toLowerCase()
      ? (i === chosen.length - 1
        ? { label, correct: true, result: `Conclusion: ${tidy(k.term)} — ${tidy(k.definition)}` }
        : { label, correct: true, next: `dt-${i + 2}` })
      : { label, correct: false, result: `Not this branch. ${tidy(k.clue)} points to ${tidy(k.term)}: ${tidy(k.definition)}` });
    nodes.push({ id: `dt-${i + 1}`, prompt: tidy(k.clue), options });
  }
  const parsed = Activity.safeParse({
    id: "act-decisionTree", type: "decisionTree",
    title: tidy(`Decision tree: ${title}`) || "Clinical decision tree",
    instructions: "Read each clue and choose the branch that fits this lecture. Wrong branches are dead ends; back up and try again.",
    concept: "Clinical decision-making", pages: [...new Set(chosen.flatMap((k) => k.pages))], start: "dt-1", nodes,
  });
  return parsed.success ? parsed.data : null;
}

/**
 * Every completed lecture should offer the interactive decision tree. Older generated lectures can
 * predate that game type, so build a valid one from the lecture itself instead of requiring a full
 * regeneration. The returned list is unchanged when a tree already exists.
 */
export function ensureDecisionTree(activities: Activity[], study: StudyLite | null, title = "this lecture"): Activity[] {
  if (activities.some((a) => a.type === "decisionTree")) return activities;
  const pathway = activities.find((a): a is PathwayActivity => a.type === "pathway");
  const tree = (study && treeFromKeywords(study, title)) || (pathway && treeFromPathway(pathway, title));
  return tree ? [...activities, tree] : activities;
}
