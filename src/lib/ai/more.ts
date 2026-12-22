/**
 * "Add more" for a finished lecture (server app only): one AI request adds up to 20 flashcards or 8 clinical
 * cases to what is already there. Nothing that exists is made again, and only the slides that the existing
 * items use least are sent, so long merged PDFs get covered evenly and each request stays small.
 */
import { z } from "zod";
import { ClinicalMCQ, Flashcard, hintRevealsAnswer, type Extraction } from "../schema/lecture";
import { itemMedicalProblems } from "../content/medical-checks";
import { isDuplicateCard } from "../content/flashcard-dedupe";
import { isAdministrativeStudyTerm, isStudySlide } from "../content/slide-filter";
import { MORE_BATCH, type MoreKind } from "../content/more-limits";
import { coerceToSchema, exactClues, extractJson, giveawayProblems, mcqOptionProblems, normalizeMcqShape, normalizeTypes, rotate, salvageItems, salvageParse, wrapItems } from "./pipeline";
import { SYSTEM, T, lectureBlock } from "./prompts";
import type { AIProvider, Usage } from "./provider";

type Ex = z.infer<typeof Extraction>;
type Card = z.infer<typeof Flashcard>;
type Case = z.infer<typeof ClinicalMCQ>;
const PROMPT_CHARS = 30_000;
const short = (s: string, n: number) => s.replace(/\s+/g, " ").slice(0, n);

/** The slides that existing items cite least, up to the prompt budget, back in lecture order. */
export function leastUsedPages(ex: Ex, have: { pages: number[] }[], cap = PROMPT_CHARS) {
  const uses = new Map<number, number>();
  for (const x of have) for (const n of new Set(x.pages)) uses.set(n, (uses.get(n) ?? 0) + 1);
  const pages = ex.pages
    .filter((p) => isStudySlide(p, ex.pageCount) && p.text.trim().length > 40)
    .map((p) => ({ n: p.n, text: p.text.slice(0, 4000), emphasis: [...new Set(p.emphasis.map((e) => e.text))].filter((t) => !isAdministrativeStudyTerm(t)).slice(0, 20) }));
  const picked: typeof pages = [];
  let room = cap;
  for (const p of [...pages].sort((a, b) => (uses.get(a.n) ?? 0) - (uses.get(b.n) ?? 0) || a.n - b.n)) {
    const size = lectureBlock([p]).length;
    if (size > room && picked.length) continue;
    picked.push(p);
    room -= size;
  }
  return picked.sort((a, b) => a.n - b.n);
}

/** One request. Returns only new items that pass the same checks as the first set. */
export async function askMore<K extends MoreKind>(provider: AIProvider, kind: K, ex: Ex, have: (K extends "flashcards" ? Card : Case)[], want: number, quality = false): Promise<{ items: (K extends "flashcards" ? Card : Case)[]; usage: Usage }> {
  const n = Math.min(want, MORE_BATCH[kind]);
  const slides = leastUsedPages(ex, have);
  const known = have as (Card | Case)[];
  const made = known.map((x) => ("vignette" in x ? short(x.vignette, 90) : short((x as Card).front, 60))).join(" | ");
  const schema: z.ZodTypeAny = kind === "flashcards" ? Flashcard : ClinicalMCQ;
  const task = kind === "flashcards" ? `${T.flashcards([])}\nFor this request return ${n} cards on different facts.` : `${T.clinical}\nFor this request return ${n} case(s).`;
  const content = `${lectureBlock(slides)}\n\n${task}${made ? `\nAlready made, do not repeat these: ${made}` : ""}\nReturn ONLY a JSON object of the form {"${kind}": [ ...exactly ${n} item(s)... ]}.`;
  const r = await provider.complete({ system: SYSTEM, content, maxTokens: 14_000, purpose: "generation", schema: wrapItems(kind, schema, n), quality });
  let raw: unknown[];
  try {
    const j = extractJson(r.text) as Record<string, unknown> | unknown[];
    raw = Array.isArray(j) ? j : ((Array.isArray(j[kind]) ? j[kind] : Object.values(j).find(Array.isArray)) as unknown[]) ?? [];
  } catch { raw = salvageItems(r.text, kind); }

  const study = new Set(ex.pages.filter((p) => isStudySlide(p, ex.pageCount)).map((p) => p.n));
  const got: (Card | Case)[] = [];
  for (const x of raw) {
    const v = salvageParse(schema, coerceToSchema(schema, normalizeMcqShape(normalizeTypes(x))), slides);
    if (!v.success) continue;
    // title and closing slides are hidden in the app, so an item must cite a real study slide to be seen
    const item = { ...(v.data as Card | Case), pages: (v.data as Card | Case).pages.filter((p) => study.has(p)) };
    if (!item.pages.length || itemMedicalProblems(item).length) continue;
    const all = [...known, ...got];
    if ("vignette" in item) {
      if (hintRevealsAnswer(item) || mcqOptionProblems(item).length || giveawayProblems(item).length) continue;
      const key = short(item.vignette, 80).toLowerCase();
      if (all.some((h) => "vignette" in h && short(h.vignette, 80).toLowerCase() === key)) continue;
      const q = rotate(item, all.length + 1, "c");
      got.push({ ...q, clues: exactClues(q) });
    } else {
      const card = item as Card;
      // these cards are made without the diagram list, so a card that needs a picture cannot be shown
      if (card.format === "image" || card.format === "occlusion" || card.hints?.length !== 2 || isDuplicateCard(card, all as Card[])) continue;
      got.push({ ...card, diagramId: undefined, occlude: undefined });
    }
    if (got.length === n) break;
  }
  return { items: got as (K extends "flashcards" ? Card : Case)[], usage: r.usage };
}
