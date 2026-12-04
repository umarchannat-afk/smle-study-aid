import type { Flashcard } from "../schema/lecture";

/**
 * Two progressive hints for every flashcard.
 *
 * Hints are deliberately indirect: the first gives orientation (what kind of thinking
 * the card needs), the second narrows one step using safe context from the lecture.
 * The answer itself is never quoted. AI-generated pairs are used when they pass the
 * same safety check; older single-hint cards get a new first hint without losing the
 * hint their author already wrote.
 */

const STOP = new Set("a an the to of at by for and or is are be as in on with from your you do does did would could can if this that these those each both which what why how when where first next last step change changes changed cause causes caused effect result happens happen before after earlier later compare two more most less least very into over under between within about also only just then than there their its it".split(" "));
const DIRECT = /\b(?:the answer is|correct answer|answer:|option [a-d]|choose|select|pick|go with)\b|(?:الإجابة|الجواب)\s+(?:الصحيحة?\s+)?(?:هي|هو)|الخيار\s+[أ-د]|اختر\s+الإجابة/i;
const GENERIC = /^(?:cell|body|process|function|structure|disease|patient|lecture|topic|step|type|form|thing|part|feature)$/i;
const ARABIC = /[\u0600-\u06FF]/;

const clean = (value: string) => value.normalize("NFKC").replace(/\s+/g, " ").trim();
export const hintWords = (value: string) => (clean(value).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
const normalized = (value: string) => hintWords(value).join(" ");

/** True when a hint contains the answer or too much of its defining wording. */
export function hintRevealsBack(hint: string, card: { back: string }): boolean {
  const h = normalized(hint);
  const b = normalized(card.back);
  if (!h || !b) return false;
  if (b.length >= 5 && h.includes(b)) return true;
  const answer = new Set(hintWords(card.back).filter((word) => word.length >= 4 && !STOP.has(word)));
  const words = new Set(hintWords(hint));
  const shared = [...answer].filter((word) => words.has(word));
  if (answer.size <= 2) return shared.length > 0;
  return shared.length >= Math.max(3, Math.ceil(answer.size * 0.7));
}

function usable(hint: unknown, card: { front?: string; back: string }): string {
  if (typeof hint !== "string") return "";
  const value = clean(hint).slice(0, 280);
  if (value.length < 8 || DIRECT.test(value) || hintRevealsBack(value, card)) return "";
  // A card presented in Arabic should not fall back to English hints when a translation is missing.
  if ((ARABIC.test(card.front ?? "") || ARABIC.test(card.back)) && !ARABIC.test(value)) return "";
  return value;
}

type HintCard = Pick<Flashcard, "front" | "back" | "explanation" | "terms" | "topic" | "format" | "clinical" | "hints" | "hint" | "memory">;

function thinkingType(card: HintCard): "compare" | "number" | "lab" | "image" | "mechanism" | "cloze" | "term" | "clinical" | "qa" {
  const front = card.front.toLowerCase();
  if (card.format === "compare" || /\b(?:difference|different|versus|vs|compare|distinguish|contrast)\b/.test(front)) return "compare";
  if (card.format === "number" || /\b(?:normal range|range|value|dose|percent|how many|how much|threshold|number)\b/.test(front)) return "number";
  if (card.format === "lab" || /\b(?:lab|laboratory|test|investigation|finding|level|result)\b/.test(front)) return "lab";
  if (card.format === "image" || card.format === "occlusion") return "image";
  if (card.format === "mechanism" || /\b(?:mechanism|pathway|leads|causes|why|because|step|process)\b/.test(front)) return "mechanism";
  if (card.format === "cloze") return "cloze";
  if (card.format === "term") return "term";
  if (card.clinical || card.format === "clue") return "clinical";
  return "qa";
}

const BROAD: Record<ReturnType<typeof thinkingType>, string> = {
  compare: "Which single feature is most likely to move in opposite directions for the two things being compared?",
  number: "First pin down the unit and the expected direction of the value. Which end of the scale is the question testing?",
  lab: "Separate the lab result from the diagnosis. Which change in the result is the question pointing to?",
  image: "Name the visible structures and their positions before naming the label. Which level of the diagram is highlighted?",
  mechanism: "Find the trigger, then follow one step at a time. Which step produces the change the question asks about?",
  cloze: "Read the whole sentence and decide what kind of word the blank needs (a structure, process, enzyme, or number). Say the sentence aloud with your guess.",
  term: "This is a definition card. Which larger process or category does the term belong to, and what job does it do there?",
  clinical: "Separate the finding that changes management from the background details. Which clue in the case is doing the most work?",
  qa: "Restate the question in your own words, then name the relationship it is testing (cause, sequence, difference, or function).",
};

const NARROW: Record<ReturnType<typeof thinkingType>, string> = {
  compare: "For each side, write one feature that would be true only if that side were the answer. Which feature actually separates them?",
  number: "Try to rule out one value using its unit or order of magnitude. Does that leave a high value, a low value, or a normal value?",
  lab: "Ask what the result would look like if the opposite process were happening. Which direction matches this case?",
  image: "Cover the label and describe what the highlighted structure is connected to. What job would it need to do there?",
  mechanism: "Ask what must happen immediately before and immediately after the step in the question. Which link is missing?",
  cloze: "Cover the blank and predict the missing word from the sentence around it. Does your word fit both the grammar and the mechanism?",
  term: "Think of one example and one non-example. What must be true for the term to apply, and what is merely associated with it?",
  clinical: "Compare your two likeliest explanations. What would each predict about the next finding, and which prediction fits the stem better?",
  qa: "Ask what would change if your leading idea were correct. Check that prediction against the exact wording of the question.",
};

function focusOf(card: HintCard): string {
  let value = clean(card.front).replace(/^(?:what|which|where|when|why|how|who)\s+(?:is|are|was|were|does|do|did|would|could|should|can)?\s*/i, "");
  value = value.replace(/^(?:the|a|an)\s+/i, "").replace(/[?.:!]+$/, "");
  if (ARABIC.test(value)) value = value.replace(/^(?:ما|ماذا|أي|أيّ|كيف|لماذا|متى|أين|من|هل)\s+(?:هو|هي|يكون|تكون)?\s*/u, "");
  if (value.length > 105) value = `${value.slice(0, 102).replace(/\s+\S*$/, "")}…`;
  return value;
}

const FOCUS: Record<ReturnType<typeof thinkingType>, (focus: string) => string> = {
  compare: (focus) => `The comparison turns on “${focus}”. Which single feature would move in opposite directions for the two sides?`,
  number: (focus) => `The value in “${focus}” needs its unit and scale first. What would a normal value look like?`,
  lab: (focus) => `The result in “${focus}” is only one clue. Which direction of change fits the rest of the case?`,
  image: (focus) => `The prompt asks about “${focus}”. Name the visible structures and their connections before the label.`,
  mechanism: (focus) => `Trace the process in “${focus}”. What must happen immediately before and immediately after the step being asked about?`,
  cloze: (focus) => `The blank sits in “${focus}”. Decide what kind of word fits (a structure, process, enzyme, or number) before choosing.`,
  term: (focus) => `For “${focus}”, name the category first, then the job it does in the lecture.`,
  clinical: (focus) => `The stem mentions “${focus}”. Which finding there changes the next step?`,
  qa: (focus) => `Focus on “${focus}”. Which mechanism, property, or relationship in the lecture explains it?`,
};

const BROAD_AR: Record<ReturnType<typeof thinkingType>, string> = {
  compare: "أي سمة واحدة يُتوقع أن تتحرك في اتجاهين متعاكسين للشيئين المقارنين؟",
  number: "حدّد أولًا الوحدة والاتجاه المتوقع للقيمة. أي طرف من المقياس يختبره السؤال؟",
  lab: "افصل نتيجة التحليل عن التشخيص. أي تغيير في النتيجة يشير إليه السؤال؟",
  image: "سمِّ التراكيب الظاهرة ومواضعها قبل تسمية المسمّى. أي مستوى من الرسم مظلل؟",
  mechanism: "ابدأ بالمحفّز ثم تتبّع خطوة واحدة كل مرة. أي خطوة تُنتج التغيّر الذي يسأل عنه السؤال؟",
  cloze: "اقرأ الجملة كاملة وحدّد نوع الكلمة الناقصة (تركيب أو عملية أو إنزيم أو رقم). قل الجملة بصوتك مع تخمينك.",
  term: "هذه بطاقة تعريف. إلى أي عملية أو فئة أكبر ينتمي المصطلح، وما وظيفته فيها؟",
  clinical: "افصل المعطى الذي يغيّر التدبير عن التفاصيل الخلفية. أي دليل في الحالة يلعب الدور الأكبر؟",
  qa: "أعد صياغة السؤال بكلماتك، ثم سمِّ العلاقة التي يختبرها (سبب أو تسلسل أو فرق أو وظيفة).",
};

const NARROW_AR: Record<ReturnType<typeof thinkingType>, string> = {
  compare: "لكل طرف، اكتب سمة تكون صحيحة فقط إذا كان ذلك الطرف هو الإجابة. أي سمة تفصل بينهما فعلًا؟",
  number: "حاول استبعاد قيمة واحدة باستخدام الوحدة أو رتبة المقدار. هل يتبقى قيمة مرتفعة أم منخفضة أم طبيعية؟",
  lab: "اسأل كيف ستكون النتيجة لو حدثت العملية المعاكسة. أي اتجاه يطابق هذه الحالة؟",
  image: "غطِّ المسمّى وصِف ما يتصل به التركيب المظلل. أي وظيفة يحتاج أن يؤديها هناك؟",
  mechanism: "اسأل عمّا يجب أن يحدث مباشرة قبل الخطوة في السؤال وبعده. أي حلقة مفقودة؟",
  cloze: "غطِّ الفراغ وتوقّع الكلمة الناقصة من الجملة المحيطة. هل تناسب كلمتك القواعد والآلية معًا؟",
  term: "فكّر في مثال ومثال مضاد. ما الذي يجب أن يكون صحيحًا لينطبق المصطلح، وما المرتبط به فقط؟",
  clinical: "قارن بين تفسيريك الأكثر ترجيحًا. ماذا يتوقع كل منهما في المعطى التالي، وأي التوقعين يوافق الحالة؟",
  qa: "اسأل ما الذي سيتغيّر لو كانت فكرتك الأساسية صحيحة. تحقق من هذا التوقع مقابل صياغة السؤال الدقيقة.",
};

const FOCUS_AR: Record<ReturnType<typeof thinkingType>, (focus: string) => string> = {
  compare: (focus) => `المقارنة تدور حول «${focus}». أي سمة واحدة تتحرك في اتجاهين متعاكسين للطرفين؟`,
  number: (focus) => `القيمة في «${focus}» تحتاج أولًا إلى وحدتها ومقياسها. كيف تبدو القيمة الطبيعية؟`,
  lab: (focus) => `النتيجة في «${focus}» دليل واحد فقط. أي اتجاه للتغيّر يوافق بقية الحالة؟`,
  image: (focus) => `يسأل النص عن «${focus}». سمِّ التراكيب الظاهرة وارتباطاتها قبل المسمّى.`,
  mechanism: (focus) => `تتبّع العملية في «${focus}». ما الذي يجب أن يحدث مباشرة قبل الخطوة المسؤول عنها وبعدها؟`,
  cloze: (focus) => `الفراغ في «${focus}». حدّد نوع الكلمة المناسبة (تركيب أو عملية أو إنزيم أو رقم) قبل الاختيار.`,
  term: (focus) => `بالنسبة إلى «${focus}»، سمِّ الفئة أولًا ثم الوظيفة في المحاضرة.`,
  clinical: (focus) => `تذكر الحالة «${focus}». أي معطى هناك يغيّر الخطوة التالية؟`,
  qa: (focus) => `ركّز على «${focus}». أي آلية أو سمة أو علاقة في المحاضرة تفسرها؟`,
};

function safeTerms(card: HintCard): string[] {
  const front = normalized(card.front);
  const out: string[] = [];
  for (const term of card.terms) {
    const value = clean(term);
    const n = normalized(value);
    if (n.length < 4 || GENERIC.test(value) || front.includes(n) || hintRevealsBack(value, card)) continue;
    if (!out.some((seen) => normalized(seen) === n)) out.push(value);
    if (out.length === 2) break;
  }
  return out;
}

function safeExplanation(card: HintCard): string {
  const arabic = ARABIC.test(card.front) || ARABIC.test(card.back);
  for (const sentence of clean(card.explanation).split(/(?<=[.!?])\s+/)) {
    if (sentence.length < 35 || sentence.length > 165) continue;
    if (DIRECT.test(sentence) || hintRevealsBack(sentence, card)) continue;
    if (arabic && !ARABIC.test(sentence)) continue;
    return sentence.replace(/[.!?]+$/, "");
  }
  return "";
}

function fallbackHints(card: HintCard): [string, string] {
  const type = thinkingType(card);
  const arabic = ARABIC.test(card.front) || ARABIC.test(card.back);
  const focus = focusOf(card);
  const broad = arabic ? BROAD_AR[type] : BROAD[type];
  const narrow = arabic ? NARROW_AR[type] : NARROW[type];
  const first = focus ? (arabic ? FOCUS_AR[type](focus) : FOCUS[type](focus)) : broad;
  const terms = safeTerms(card);
  const sentence = safeExplanation(card);
  const topic = clean(card.topic);
  const memory = clean(card.memory ?? "");
  const safeTopic = topic.length >= 3 && !hintRevealsBack(topic, card) && (!arabic || ARABIC.test(topic)) ? topic : "";
  const safeMemory = memory.length >= 20 && memory.length <= 165 && !hintRevealsBack(memory, card) && (!arabic || ARABIC.test(memory)) ? memory : "";
  let second = narrow;
  if (sentence) second = arabic ? `تشرح المحاضرة: «${sentence}». أي تفصيل في هذا الشرح يشير إلى الإجابة؟` : `The lecture explains: “${sentence}.” Which detail in that explanation points to the answer?`;
  else if (terms.length) second = arabic ? `تربط المحاضرة هذا بـ ${terms.join(" و")}. أي جزء من هذه العلاقة يناسب السؤال؟` : `The lecture connects this to ${terms.join(" and ")}. Which part of that relationship fits the question?`;
  else if (safeMemory) second = arabic ? `الذاكرة المساعدة في المحاضرة: «${safeMemory}». أي جزء منها يشير إلى الإجابة؟` : `The lecture's memory hook is “${safeMemory}”. Which part of it points to the answer?`;
  else if (safeTopic) second = arabic ? `يقع هذا تحت «${safeTopic}» في المحاضرة. تذكّر العملية الرئيسية في ذلك القسم ثم استبعد احتمالًا واحدًا.` : `This sits under “${safeTopic}” in the lecture. Recall the main process in that section, then rule out one possibility.`;
  return [usable(first, card) || broad, usable(second, card) || narrow];
}

function dedupe(values: string[]): string[] {
  const seen = new Set<string>();
  return values.filter((value) => { const n = normalized(value); if (!n || seen.has(n)) return false; seen.add(n); return true; });
}

/** Always returns exactly two distinct, indirect hints. */
export function flashcardHints(card: HintCard): [string, string] {
  const given = dedupe([...(card.hints ?? []), ...(card.hint ? [card.hint] : [])].map((hint) => usable(hint, card)).filter(Boolean));
  const fallback = fallbackHints(card);
  if (given.length >= 2) return [given[0], given[1]];
  if (given.length === 1) {
    const first = dedupe([fallback[0], fallback[1]]).find((hint) => normalized(hint) !== normalized(given[0])) ?? fallback[0];
    return [first, given[0]];
  }
  return dedupe(fallback).length >= 2 ? [fallback[0], fallback[1]] : [fallback[0], NARROW.qa];
}

/** Problems with an AI-generated pair; used by the generation pipeline. */
export function flashcardHintProblems(card: { back: string; hints?: string[]; hint?: string }): string[] {
  const source = Array.isArray(card.hints) ? card.hints : card.hint ? [card.hint] : [];
  if (source.length !== 2) return [`expected exactly 2 hints, got ${source.length}`];
  const problems: string[] = [];
  const seen = new Set<string>();
  source.forEach((hint, index) => {
    const value = usable(hint, card);
    if (!value) problems.push(`hint ${index + 1} is empty, direct, or reveals the answer`);
    else if (seen.has(normalized(value))) problems.push(`hint ${index + 1} repeats an earlier hint`);
    else seen.add(normalized(value));
  });
  return problems;
}
