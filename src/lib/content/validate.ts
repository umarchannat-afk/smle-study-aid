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
} from "../schema/lecture";
import { isAdministrativeStudyTerm, isStudySlide } from "./slide-filter";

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
    add("questions-schema", `${tg.mcq} short + ${tg.clinical} clinical MCQs, 2 hints each${tg.mcq < 35 ? " (reduced: short lecture)" : ""}`, !!qs?.success && qs.data.mcqs.length >= tg.mcq && qs.data.clinical.length >= tg.clinical, qs ? (qs.success ? `${qs.data.mcqs.length} + ${qs.data.clinical.length}` : zodMsg(qs.error)) : "missing");
  }

  const allowedPages = new Set(exParsed?.success ? exParsed.data.pages.filter((p) => isStudySlide(p, exParsed.data.pageCount)).map((p) => p.n) : Array.from({ length: pageCount }, (_, i) => i + 1));
  const pageOk = (ps: number[]) => ps.every((p) => allowedPages.has(p));
  const badRefs: string[] = [];
  const refCheck = (where: string, ps: number[]) => {
    if (!pageOk(ps)) badRefs.push(`${where}→[${ps.join(",")}]`);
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
    add("activity-types", "≥25 distinct functional activity types", missingTypes.length === 0, missingTypes.length ? `missing: ${missingTypes.join(", ")}` : `${types.size} types`);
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

  // emphasized keyword audit
  const ex = parts.extraction ? Extraction.safeParse(parts.extraction) : null;
  if (ex?.success && study.success) {
    const audit = keywordAudit(ex.data, study.data.keywords.map((k) => [k.term, k.answer, k.definition, k.sentence].join(" ")));
    add("keyword-audit", "Emphasized lecture terms accounted for (≥70% matched)", audit.ratio >= 0.7, `${audit.matched}/${audit.total} emphasized phrases matched to keyword entries`);
  }

  return { lectureId, complete: checks.every((c) => c.ok), checks, warnings };
}

export function activityProblems(a: Activity, diagramIds: Set<string>): string[] {
  const p: string[] = [];
  const optCheck = (opts: string[], ans: number, where: string) => {
    if (ans < 0 || ans >= opts.length) p.push(`${a.id} ${where} answer out of range`);
  };
  switch (a.type) {
    case "pathway":
      a.nodes.forEach((n, i) => n.checkpoint && optCheck(n.checkpoint.options, n.checkpoint.answer, `node${i}`));
      break;
    case "beforeAfter":
    case "virtualLab":
      optCheck(a.question.options, a.question.answer, "question");
      break;
    case "sorting":
      a.items.forEach((it) => !a.categories.includes(it.category) && p.push(`${a.id} unknown category ${it.category}`));
      break;
    case "decisionTree": {
      const ids = new Set(a.nodes.map((n) => n.id));
      if (!ids.has(a.start)) p.push(`${a.id} start node missing`);
      a.nodes.forEach((n) => n.options.forEach((o) => {
        if (o.next && !ids.has(o.next)) p.push(`${a.id} next ${o.next} missing`);
        if (!o.next && !o.result) p.push(`${a.id} option without next/result`);
      }));
      break;
    }
    case "identification":
      a.items.forEach((it, i) => {
        optCheck(it.options, it.answer, `item${i}`);
        if (it.diagramId && !diagramIds.has(it.diagramId)) p.push(`${a.id} diagram ${it.diagramId}`);
      });
      break;
    case "clinicalDetective":
      a.cases.forEach((c, i) => optCheck(c.options, c.answer, `case${i}`));
      break;
    case "rapidFire":
      a.questions.forEach((q, i) => optCheck(q.options, q.answer, `q${i}`));
      break;
    case "escapeRoom":
      a.rooms.forEach((r, i) => optCheck(r.options, r.answer, `room${i}`));
      break;
    case "bossBattle":
      a.tiers.forEach((t) => t.questions.forEach((q, i) => optCheck(q.options, q.answer, `${t.name}${i}`)));
      break;
    case "fillBlank":
      a.items.forEach((it, i) => !it.options.map(norm).includes(norm(it.answer)) && p.push(`${a.id} blank${i} answer not in options`));
      break;
    case "variableExplorer":
      a.variables.forEach((v) => v.effects.forEach((e) => !a.targets.includes(e.target) && p.push(`${a.id} unknown target ${e.target}`)));
      break;
    case "spotDifference":
      if (!a.features.some((f) => f.differs) || a.features.every((f) => f.differs)) p.push(`${a.id} needs both differing and shared features`);
      break;
    case "trueFalse":
      if (!a.statements.some((s) => s.isTrue) || a.statements.every((s) => s.isTrue)) p.push(`${a.id} needs both true and false statements`);
      break;
  }
  return p;
}

/** Map every emphasized phrase in the extraction to keyword entries (fuzzy token overlap). */
export function keywordAudit(ex: Extraction, keywordTexts: string[]) {
  const stop = new Set(["the", "and", "with", "for", "of", "in", "to", "a", "an", "by", "or", "is", "are", "on", "from", "as", "at"]);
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
      const hit = kwTokens.some((set) => words.filter((w) => set.has(w)).length / words.length >= 0.5);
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
