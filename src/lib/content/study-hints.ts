/**
 * Two progressive hints for a question, shown before an answer is chosen. No AI call.
 * The pair written with the question is used when it does not give the answer away. Otherwise the hints are
 * built from this very case: its own findings first, then one step of its reasoning. Words that belong only
 * to the correct option are never shown.
 */
type Question = { stem: string; vignette?: string; options: string[]; hints: string[]; answer: number; clues?: string[]; reasoning?: string[]; pearl?: string; topic?: string };

const STOP = new Set("about above after also among because been before being below between both cause caused causes could does each finding from have high into less level likely more most only other patient same should such than that their them then there these they this those through type under what when where which while will with would your answer option result increased decreased cell cells tissue blood disease syndrome infection patient protein".split(" "));
const ARABIC = /[\u0600-\u06FF]/;
const DIRECT = /\b(?:the answer is|correct (?:answer|option)|answer:|starts with|rhymes|option [a-d]|choose|select)\b|(?:الإجابة|الجواب)\s+(?:الصحيحة?\s+)?(?:هي|هو)|الخيار\s+[أ-د]/i;
/** Lines that would fit any question, so they do not help with this one. */
const EMPTY = /^(?:which (?:clue|detail|finding) (?:in the (?:case|stem|vignette|question) )?(?:matters|is (?:the )?(?:most|key) (?:important|useful)?)(?: most)?|think (?:carefully|about the lecture)|compare the (?:two )?(?:options|choices)|read the (?:case|question) again)[.?!]*$/i;

const clean = (s: string) => s.normalize("NFKC").replace(/\s+/g, " ").trim();
const words = (s: string) => clean(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
/** Same start = same word ("ulcer" / "ulceration"). */
const stem = (w: string) => (w.length > 6 ? w.slice(0, 6) : w.replace(/s$/, ""));

/** Meaningful words found in the correct option, but not in the question or the other options. */
function secretWords(q: Question): Set<string> {
  const open = new Set([q.stem, q.vignette ?? "", ...q.options.filter((_, i) => i !== q.answer)].flatMap(words).map(stem));
  return new Set(words(q.options[q.answer] ?? "").filter((w) => (w.length >= 4 || /\d/.test(w)) && !STOP.has(w)).map(stem).filter((w) => !open.has(w)));
}

function coachingPair(q: Question): [string, string] {
  const s = q.stem;
  if (/\b(?:medication|drug|exposure)\b/i.test(s) && /caus|trigger|risk|adverse/i.test(s))
    return ["Which came first in the link the question asks about: taking the drug or developing the illness?", "For your two likeliest choices, recall why each came up in the lecture. Which one was mentioned as a possible trigger?"];
  if (/\b(?:dose|range|percent|how many|how much|threshold|value|pH)\b/i.test(s))
    return ["What is being measured? Recall the unit or scale before looking at the numbers.", "Estimate the value first. Which choices are close enough that you need the exact figure to tell them apart?"];
  if (/\b(?:next|initial|first|management|treatment)\b/i.test(s))
    return ["What problem needs attention at this point?", "Compare your two likeliest choices. What would need to happen first for each to make sense?"];
  if (/\b(?:cause|causes|why|mechanism|leads|effect|result|function|role)\b/i.test(s))
    return ["Where does the chain reaction begin, and what unfolds right after that spark?", "Work through your two likeliest choices. Would each unfold to match the change you're being asked to explain?"];
  return ["Cover the choices. How would you answer the question in your own words?", "Compare the two choices you find hardest to separate. What detail from the lecture would help you tell them apart?"];
}

/** What to do with the findings, by what the question asks for. */
function ask(stemText: string, many: boolean): string {
  const s = stemText.toLowerCase();
  if (/\b(?:treat|treatment|therapy|drug|management|next step|initial|prevent|avoid)/.test(s)) return `What problem ${many ? "do they" : "does it"} point to, and what must be dealt with first?`;
  if (/\b(?:test|investigation|smear|biopsy|stain|culture|microscop|imaging|laborator|confirm|show|reveal|expected|finding)/.test(s)) return `First name the condition ${many ? "they suggest" : "it suggests"}. What would that condition change in the cells, blood or tissue?`;
  if (/\b(?:mechanism|why|cause|explain|responsible|pathogen|pathophys|organism|agent|virus|bacteri)/.test(s)) return `What single process would explain ${many ? "them together" : "it"}?`;
  if (/\b(?:complication|risk|prognos|sequel)/.test(s)) return "If this carries on, what gets damaged next?";
  return `Which condition explains ${many ? "them together" : "it best"}?`;
}

function caseHints(q: Question, safe: (s: string) => boolean): [string, string] {
  const arabic = ARABIC.test(q.vignette ?? "");
  const vignette = clean(q.vignette ?? "").replace(/[.!?]+$/, "");
  const fits = (x: string) => x.length >= 6 && x.length <= 110 && safe(x) && (!arabic || ARABIC.test(x));
  const clues = [...new Set((q.clues ?? []).map((c) => clean(c).replace(/[.;,:]+$/, "")))].filter(fits);
  // no usable clue: the last part of the case is where the examination and tests usually are
  const parts = clues.length ? clues : vignette.split(/(?<=[.;!?])\s+/).map((x) => x.replace(/[.;!?]+$/, "")).filter(fits).slice(-2);
  const [a, b] = parts;
  const first = !a ? "" : arabic
    ? (b ? `انظر إلى «${a}» و«${b}» معًا. أي حالة أو عملية واحدة تفسرهما؟` : `انظر إلى «${a}» في الحالة. إلى أي حالة أو عملية يشير؟`)
    : (b ? `Put “${a}” together with “${b}”. ${ask(q.stem, true)}` : `Look at “${a}” in this case. ${ask(q.stem, false)}`);

  // one step of the case's own reasoning that does not hold the answer; early steps come first
  const step = (q.reasoning ?? []).flatMap((r) => clean(r).split(/(?<=[.!?])\s+/)).map((r) => r.replace(/^(?:step\s*)?\d+[.):]\s*/i, "").replace(/[.!?]+$/, ""))
    .find((r) => r.length >= 20 && r.length <= 190 && safe(r) && (!arabic || ARABIC.test(r)) && !vignette.toLowerCase().includes(r.toLowerCase()));
  const third = parts[2] ?? "";
  const topic = clean(q.topic ?? "");
  let second = "";
  if (step) second = arabic ? `خطوة في التفكير: «${step}». ماذا يترتب على ذلك في السؤال؟` : `One step of the reasoning: “${step}.” What follows from that for this question?`;
  else if (third) second = arabic ? `أضف «${third}». أي خيار يبقى مناسبًا للحالة كلها؟` : `Now add “${third}”. Which choices still fit the whole case?`;
  else if (topic.length >= 3 && safe(topic) && (!arabic || ARABIC.test(topic))) second = arabic ? `راجع «${topic}» في المحاضرة. أي خيار يطابق هذه الحالة هناك؟` : `Go back to “${topic}” in the lecture. Which choice was described with findings like “${a ?? "these"}”?`;
  return [first, second];
}

export function studyHints(q: Question): [string, string] {
  const secret = secretWords(q);
  const answer = words(q.options[q.answer] ?? "").join(" ");
  const shown = words(`${q.stem} ${q.vignette ?? ""}`).join(" ");
  const safe = (s: string) => {
    const w = words(s);
    if (DIRECT.test(s) || w.some((x) => secret.has(stem(x)))) return false;
    return !(answer.length >= 4 && !shown.includes(answer) && ` ${w.join(" ")} `.includes(` ${answer} `));
  };
  const arabic = ARABIC.test(q.vignette ?? q.stem);
  const built = q.vignette ? caseHints(q, safe) : (["", ""] as [string, string]);
  const spare = coachingPair(q);
  const used = new Set<string>();
  return [0, 1].map((i) => {
    const given = clean(q.hints?.[i] ?? "");
    const usable = words(given).length >= 5 && given.length <= 280 && safe(given) && !EMPTY.test(given) && (!arabic || ARABIC.test(given));
    const pick = [usable ? given : "", built[i], spare[i]].find((x) => x && !used.has(x)) ?? spare[i];
    used.add(pick);
    return pick;
  }) as [string, string];
}
