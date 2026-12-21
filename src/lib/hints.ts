/**
 * Shared hint quality rules for every MCQ and clinical case (generation, repair, display, tests). Client-safe, no I/O.
 *
 * History: hints used to be filtered at display time by a rule that rejected any hint containing a medical term not
 * already in the stem, then silently replaced with generic coaching questions ("How would you answer…?"). Prompts also
 * asked for vague questions using only stem words. Both are gone: real hints are kept unless they actually leak the
 * answer, and nothing generic is ever substituted.
 *
 * These checks are deterministic and structural. They cannot prove a hint is medically correct or consistent with the
 * lecture; that needs human review.
 */
export type HintItem = { stem: string; vignette?: string; options: string[]; answer: number; hints: string[]; explanation?: string; topic?: string; takeaway?: string; whyWrong?: string[]; pearl?: string };

const AR_DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;
/** Lower-case, Unicode-normalised text; Arabic diacritics/tatweel removed and letter variants unified. */
export function normalizeHintText(s: string): string {
  return (s ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(AR_DIACRITICS, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const STOP = new Set(("a an the of to in on at by for and or is are was were be been being as with from that this these those which what why how when where who whom whose it its into than then there their they them you your yours he she his her we our not no do does did can could would should may might will shall about over under after before between during most more less very also only such each other both either neither one two first second next most likely following best patient question statement true false following except " +
  "في من على الى إلى عن مع هذا هذه ذلك التي الذي ما ماذا لماذا كيف متى أين هل او أو و ثم لا لم لن قد كان كانت يكون هو هي هم انت أنت").split(/\s+/).map(normalizeHintText));
const tokens = (s: string) => normalizeHintText(s).split(" ").filter(Boolean);
const content = (s: string) => tokens(s).filter((t) => (t.length >= 3 || /\d/.test(t)) && !STOP.has(t));

/** Sentences that carry no question-specific information (English and the Arabic dictionary forms). */
const GENERIC = [
  /how would you answer/, /think (carefully|about the question)/, /review the (relevant )?(concept|lecture|material)/, /consider what you (have )?learn/,
  /cover the choices/, /compare the two choices you find hardest/, /which detail in the case changes how you read/, /pick two possible explanations/,
  /where does the chain reaction begin/, /work through your two likeliest choices/, /what problem needs attention at this point/,
  /compare your two likeliest choices/, /what is being measured\? recall the unit/, /estimate the value first/, /which came first in the link/,
  /recall why each came up in the lecture/, /read the question again/, /use what you know/, /eliminate (the )?(wrong|incorrect) (options|answers)/,
  /^(think|remember|recall|consider)( about)? (it|this)\.?$/, /^hint\s*\d*$/, /^n\/?a$/, /^none$/,
].map((r) => new RegExp(r.source, "i"));
/** Arabic generic placeholders, matched after normalisation. */
const GENERIC_AR = ["كيف تجيب عن السؤال", "فكر جيدا", "راجع المفهوم", "راجع المحاضره", "تذكر ما تعلمته", "غط الخيارات", "قارن بين الخيارين"].map(normalizeHintText);

export function isGenericHint(h: string): boolean {
  const raw = (h ?? "").trim();
  if (!raw) return true;
  if (GENERIC.some((r) => r.test(raw))) return true;
  const n = normalizeHintText(raw);
  return GENERIC_AR.some((g) => n.includes(g));
}

const EXPLICIT = /\b(the (correct )?answer is|correct (answer|option|choice) is|answer:\s|choose|select|pick option|option [a-d]\b|choice [a-d]\b|starts with the letter|rhymes with)\b|الاجابه (الصحيحه )?هي|الخيار الصحيح/i;

/**
 * True only when a hint actually gives the answer away:
 *  - explicit phrases ("the answer is", "choose", "option B"), or
 *  - the full text of the correct option, or
 *  - every distinctive word of the correct option (words not in the stem, the vignette or any other option).
 * Relevant medical terminology that also appears in the question or in other options is allowed.
 */
export function hintLeaksAnswer(hint: string, item: Pick<HintItem, "stem" | "vignette" | "options" | "answer">): boolean {
  const answer = item.options[item.answer];
  if (!hint?.trim() || !answer) return false;
  if (EXPLICIT.test(hint) || EXPLICIT.test(normalizeHintText(hint))) return true;
  const h = ` ${normalizeHintText(hint)} `;
  const a = normalizeHintText(answer);
  if (a.length >= 4 && h.includes(` ${a} `)) return true;
  const known = new Set([...content(item.stem), ...content(item.vignette ?? ""), ...item.options.filter((_, i) => i !== item.answer).flatMap(content)]);
  const distinctive = [...new Set(content(answer))].filter((t) => !known.has(t));
  if (!distinctive.length) return false;
  const ht = new Set(tokens(hint));
  // stems of distinctive words count too (e.g. "phosphatase" vs "phosphatases")
  const has = (t: string) => ht.has(t) || [...ht].some((x) => x.length >= 5 && t.length >= 5 && (x.startsWith(t.slice(0, -1)) || t.startsWith(x.slice(0, -1))));
  return distinctive.every(has);
}

const jaccard = (a: Set<string>, b: Set<string>) => { const inter = [...a].filter((x) => b.has(x)).length; return inter / Math.max(1, new Set([...a, ...b]).size); };

/**
 * Every problem with an item's hints (empty array = acceptable). Deterministic rules:
 * exactly two non-empty hints; no generic placeholder; long enough to carry information; tied to this question
 * (shares a content word with the stem, vignette, options or explanation); not near-duplicates; hint 2 adds new
 * content beyond hint 1; neither leaks the answer.
 */
export function hintProblems(item: HintItem): string[] {
  const p: string[] = [];
  const hs = Array.isArray(item.hints) ? item.hints.map((x) => (x ?? "").trim()) : [];
  if (hs.length !== 2) p.push(`expected exactly 2 hints, found ${hs.length}`);
  const ctx = new Set([item.stem, item.vignette, item.explanation, item.topic, item.takeaway, item.pearl, ...item.options, ...(item.whyWrong ?? [])].flatMap((x) => content(x ?? "")));
  hs.slice(0, 2).forEach((h, i) => {
    const n = i + 1;
    if (!h) { p.push(`hint ${n} is empty`); return; }
    if (isGenericHint(h)) p.push(`hint ${n} is a generic placeholder`);
    if (content(h).length < 4 || h.length < 25) p.push(`hint ${n} is too short to be informative`);
    else if (!content(h).some((t) => ctx.has(t))) p.push(`hint ${n} is not tied to this question`);
    if (hintLeaksAnswer(h, item)) p.push(`hint ${n} reveals the answer`);
  });
  if (hs.length >= 2 && hs[0] && hs[1]) {
    const a = new Set(content(hs[0])), b = new Set(content(hs[1]));
    if (normalizeHintText(hs[0]) === normalizeHintText(hs[1]) || jaccard(a, b) >= 0.75) p.push("hints are duplicates");
    else if ([...b].filter((t) => !a.has(t)).length < 3) p.push("hint 2 adds no new reasoning beyond hint 1");
  }
  return p;
}

/**
 * Hints to show a student, in order. Keeps any stored hint that is non-empty, not generic and does not leak the
 * answer (older saved lectures keep their real hints even if they fail a stricter generation rule). Hint 2 is only
 * offered after a usable hint 1. Never substitutes generic text: an empty result means "no hint available".
 */
export function displayableHints(item: HintItem): string[] {
  const out: string[] = [];
  for (const h of (item.hints ?? []).slice(0, 2)) {
    const t = (h ?? "").trim();
    if (!t || isGenericHint(t) || hintLeaksAnswer(t, item)) break;
    if (out.length && normalizeHintText(out[0]) === normalizeHintText(t)) break;
    out.push(t);
  }
  return out;
}
