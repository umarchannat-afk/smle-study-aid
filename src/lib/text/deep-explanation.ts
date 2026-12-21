/** Deterministic, lecture-grounded deep explanation. No model call, so it costs nothing. */
export type DeepDetailedInput = {
  sentence: { source: string; why?: string };
  page: {
    title: string;
    essentials?: string[];
    terms?: { term: string; meaning: string }[];
    mechanism?: string;
    memoryTip?: string;
    examTrap?: string;
  };
  siblings?: string[];
  emphasized?: string[];
};

const FINDING = /\b(?:see|seen|shows?|shown|appears?|looks?|endoscop\w*|scope|biops\w*|histolog\w*|microscop\w*|mucosa|pink|salmon|pale|brown|red|patch(?:es)?|ulcer\w*|erosion\w*|erythema|nodule\w*|polyp\w*|swelling|edema)\b/i;
const CLINICAL = /\b(?:risk|complication\w*|progress\w*|cancer|adenocarcinoma|bleed\w*|stricture|important|dangerous|can lead|may lead|because|prognosis|mortality|treat\w*|management|survival)\b/i;
const META = /^(?:this (?:lecture|slide|page)|in this (?:lecture|slide|page)|the (?:lecture|slide|page) (?:covers|introduces)|you will|by the end|learning objectives?|objectives?)\b/i;
const GENERIC_TERM = /^(?:viral|bacterial|acute|chronic|disease|syndrome|infection|inflammation|cell|cells|body|normal|clinical|patient|treatment|diagnosis|symptom|sign|type|cause|mechanism)$/i;
const PAGE_REF = /\b(?:pages?|slides?|pp?\.)\s*\d/i;

const clean = (value: string) => value
 .replace(/^\s*(?:title|heading|topic)\s*:\s*/i, "")
  .replace(/<br\s*\/?>/gi, " ")
 .replace(/\s*[-—–]?\s*see\s+(?:pages?|pp?\.)\s*\d+(?:\s*[-–]\s*\d+)?\.?\s*$/i, "")
  .replace(/\[(?:p\.\s*\d+(?:\s*[,\-–]\s*\d+)*|diagram[^\]]*|flowchart[^\]]*)\]/gi, " ")
  .replace(/\*\*/g, "")
  .replace(/\s+/g, " ")
  .replace(/\s+([,.;:!?])/g, "$1")
  .trim();

const norm = (value: string) => clean(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const words = (value: string) => norm(value).split(" ").filter(Boolean);
const asSentence = (value: string) => /[.!?]["')\]]?$/.test(value) ? value : `${value}.`;
const cap = (value: string) => value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
const root = (value: string) => value.length >= 7 ? value.slice(0, 7) : value;
const sameWord = (a: string, b: string) => a === b || a + "s" === b || b + "s" === a || (a.length >= 4 && b.length >= 4 && root(a) === root(b));
const contains = (text: string, phrase: string) => {
  const hay = words(text);
  const needle = words(phrase).filter((word) => word.length > 2);
  return needle.length > 0 && needle.every((needleWord) => hay.some((hayWord) => sameWord(needleWord, hayWord)));
};
const unique = <T,>(items: T[], key: (item: T) => string = (item) => String(item)) => {
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = key(item);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};
const shortWords = (value: string, limit: number) => {
  const list = clean(value).split(" ");
  return list.length <= limit ? clean(value) : `${list.slice(0, limit).join(" ")}…`;
};
const lowerFirst = (value: string) => value ? value.charAt(0).toLowerCase() + value.slice(1) : value;

/** Split one long lecture sentence at its real thought boundaries, not every comma. */
function clausesOf(text: string): string[] {
  return unique(clean(text)
    .replace(/^\s*\d+[.)]\s*/, "")
    .split(/(?<=[.!?])\s+|\s*;\s*/u)
    .flatMap((part) => part.split(/\s+(?=(?:because|since|which|while|whereas|so that|therefore|thus)\b)/i))
    .map((part) => clean(part).replace(/[.,;:]$/, ""))
    .filter((part) => part.length > 8), norm);
}

function explainClause(clause: string, terms: { term: string; meaning: string }[]): string {
  const matched = terms.filter((item) => contains(clause, item.term));
  const notes = matched.length
    ? ` Key terms here: ${matched.map((item) => `**${item.term}** (${lowerFirst(asSentence(item.meaning))})`).join("; ")}.`
    : "";
  const reason = clause.match(/^(?:because|since)\s+(.+)$/i);
  if (reason) {
    const body = clean(reason[1]);
    const nested = body.match(/^(.*?)(?:,?\s+(?:leading to|causing|resulting in|which leads to|which causes)|\s+so that)\s+(.+)$/i);
    if (nested) return `This gives the reason: ${asSentence(lowerFirst(clean(nested[1])))} That leads to ${asSentence(lowerFirst(clean(nested[2])))} In other words, the reason produces the second event.${notes}`;
    return `This gives the reason: ${asSentence(lowerFirst(body))} The result follows from that reason.${notes}`;
  }
  const effect = clause.match(/^(.*?)(?:,?\s+(?:leading to|causing|resulting in|which leads to|which causes)|\s+so that)\s+(.+)$/i);
  if (effect) {
    return `The first part says ${asSentence(lowerFirst(clean(effect[1])))} The second part says ${asSentence(lowerFirst(clean(effect[2])))} In other words, the first event produces the second.${notes}`;
  }
  return `In plain English, ${asSentence(lowerFirst(clause))}${notes}`;
}
const joinList = (items: string[]) => items.length <= 1 ? items[0] ?? "" : items.length === 2 ? `${items[0]} and ${items[1]}` : `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
const relevantSibling = (line: string, input: DeepDetailedInput, terms: { term: string }[]) => {
  const anchors = words([input.page.title, input.sentence.source, ...terms.map((item) => item.term), ...(input.emphasized ?? [])].join(" ")).filter((word) => word.length > 3);
  return words(line).some((word) => word.length > 3 && anchors.some((anchor) => sameWord(word, anchor)));
};
const splitSanely = (text: string) => clean(text).split(/(?<=[.!?])\s+(?=[A-Z0-9(])/u).map(clean).filter((part) => part.length > 3);

function splitChain(text: string): string[] {
  return unique(clean(text)
    .split(/\s*(?:→|->|⟶|⇒)\s*/u)
    .flatMap((part) => splitSanely(part))
    .flatMap((part) => part.split(/\s*;\s*/u))
    .map((part) => clean(part).replace(/[.;:]$/, ""))
    .filter((part) => part.length > 8), norm);
}

function chainOf(input: DeepDetailedInput): string[] {
  const mechanism = splitChain(input.page.mechanism ?? "");
  if (mechanism.length >= 2) return mechanism.slice(0, 5);
  const why = splitChain(input.sentence.why ?? "");
  if (why.length >= 2) return why.slice(0, 5);
  return splitChain(input.sentence.source).slice(0, 5);
}

function keyTerms(input: DeepDetailedInput) {
  const source = input.sentence.source;
  const title = input.page.title;
  const bolded = input.emphasized ?? [];
  return unique((input.page.terms ?? [])
    .map((item, index) => ({ term: clean(item.term), meaning: clean(item.meaning), index }))
    .filter((item) => item.term && item.meaning)
    .map((item) => ({
      ...item,
      rank: contains(source, item.term) ? 0 : contains(title, item.term) ? 1 : bolded.some((phrase) => contains(phrase, item.term)) ? 2 : 3,
    }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index), (item) => norm(item.term)).slice(0, 4);
}

function summaryLine(input: DeepDetailedInput, terms: { term: string; meaning: string }[], steps: string[]): string {
 if (steps.length >= 2) return "The explanation follows a chain: a cause starts the process, each step leads to the next, and the final step is the result.";
 if (terms.length) return "It introduces the key words and then shows how they connect.";
 if (norm(input.sentence.source) === norm(input.page.title)) return "This slide sets the scene: it names the topic and the key words used on the next pages.";
 return `In plain English, ${asSentence(clean(input.sentence.source))}`;
}

function clinicalLine(input: DeepDetailedInput, terms: { term: string }[], used: Set<string>): string | null {
 const candidates = [input.page.examTrap ?? "", ...(input.siblings ?? []).filter((line) => relevantSibling(line, input, terms)), ...(input.page.essentials ?? [])]
 .map(clean)
 .filter((line) => line.length > 25 && !META.test(line) && !PAGE_REF.test(line) && CLINICAL.test(line) && !used.has(norm(line)) && norm(line) !== norm(input.sentence.source));
 return candidates[0] ?? null;
}

function findingLine(input: DeepDetailedInput, terms: { term: string }[], used: Set<string>): string | null {
 const candidates = [...(input.siblings ?? []).filter((line) => relevantSibling(line, input, terms)), ...(input.page.essentials ?? [])]
 .map(clean)
 .filter((line) => line.length > 25 && !META.test(line) && !PAGE_REF.test(line) && FINDING.test(line) && !used.has(norm(line)) && norm(line) !== norm(input.sentence.source));
 return candidates[0] ?? null;
}
function examClue(input: DeepDetailedInput, terms: { term: string }[]): string {
 const title = clean(input.page.title);
 if (META.test(title) || /^(?:title|objectives?|introduction|summary|references?|thank you)$/i.test(title.trim())) return "";
 const names = terms.filter((item) => !GENERIC_TERM.test(clean(item.term))).slice(0, 3).map((item) => `**${clean(item.term)}**`).filter(Boolean);
 if (names.length >= 2) return `A question may test how ${joinList(names)} connect. If those ideas appear together, link them to **${title}**.`;
 if (names.length === 1) return `A question may mention ${names[0]} together with the findings on this slide. Link that clue to **${title}**.`;
 return `A stem may describe “${shortWords(input.sentence.source, 14)}” and ask what it points to. Link that clue to **${title}**.`;
}

/** Builds a multi-section explanation from the slide's own curated fields, never from its short paraphrase cards. */
export function buildDetailedExplanation(input: DeepDetailedInput): string {
  const source = clean(input.sentence.source);
  const title = clean(input.page.title) || "this slide";
  const used = new Set<string>([norm(source)]);
  const sections: string[] = [];

 const opening = `This slide is about **${title}**. ${summaryLine(input, keyTerms(input), chainOf(input))}`;
  sections.push(`**The big picture**\n\n${opening}`);

  const terms = keyTerms(input);
  if (terms.length) {
    sections.push(`**Unpack the words**\n\n${terms.map((item) => `• **${item.term}** — ${asSentence(item.meaning)}`).join("\n")}`);
  }

  const clauses = clausesOf(source);
  if (clauses.length >= 2) {
    sections.push(`**The sentence, piece by piece**\n\n${clauses.map((clause, index) => `${index + 1}. “${clause}” — ${explainClause(clause, terms)}`).join("\n\n")}`);
  }

  const steps = chainOf(input);
  if (steps.length >= 2) {
    sections.push(`**Follow the chain, step by step**\n\n${steps.map((step, index) => `${index + 1}. **${steps.length === 2 ? (index === 0 ? "Start" : "Result") : index === 0 ? "Start" : index === steps.length - 1 ? "Result" : "Next"}:** ${asSentence(cap(step))}`).join("\n")}\n\nNotice the order: each step sets up the next one. That is why the findings appear only after the earlier steps have happened.`);
    for (const step of steps) used.add(norm(step));
  }

  const finding = findingLine(input, terms, used);
  if (finding) {
    used.add(norm(finding));
    sections.push(`**What to look for**\n\nThe slide points to this clue: ${asSentence(finding)}`);
  }

  const clinical = clinicalLine(input, terms, used);
  if (clinical) {
    used.add(norm(clinical));
    sections.push(`**Why this matters**\n\n${asSentence(clinical)}`);
  } else {
    const clue = examClue(input, terms);
    if (clue) sections.push(`**How the exam may ask it**\n\n${clue}`);
 }

 const trap = clean(input.page.examTrap ?? "");
 if (trap && !used.has(norm(trap))) sections.push(`**Exam trap**\n\n${asSentence(trap)}`);

 const sibling = (input.siblings ?? [])
 .map(clean)
 .find((line) => line.length > 30 && !META.test(line) && relevantSibling(line, input, terms) && !used.has(norm(line)));
  if (sibling) {
    sections.push(`**The bigger context on this slide**\n\nAnother point from the same slide helps complete the picture: ${asSentence(sibling)}`);
  }

  return sections.join("\n\n");
}
