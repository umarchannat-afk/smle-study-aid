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

function shortGloss(meaning: string): string {
 const first = clean(meaning).split(/[.;]/)[0].trim();
 return first ? first.charAt(0).toLowerCase() + first.slice(1) : "";
}

const DESCRIPTORS: [RegExp, string][] = [
 [/\balternat(?:e|es|ing|ion)\b/i, "**Alternates** means the two types appear in patches next to each other, not as one uniform sheet."],
 [/\bresidual\b/i, "**Residual** means the original tissue is still there in patches; it has not been completely replaced."],
 [/\binterfaces?\b/i, "**Interfaces** means the two tissues meet at a border."],
 [/\bdistally\b/i, "**Distally** means farther down the digestive tract, toward the stomach."],
 [/\bproximally\b/i, "**Proximally** means closer to the mouth."],
 [/\bpale\b/i, "**Pale** means light in color, rather than the deeper pink or brown of columnar mucosa."],
 [/\blight[- ]brown\b/i, "**Light-brown** is the color of columnar (gastric-type) mucosa on endoscopy."],
 [/\bsalmon\b/i, "**Salmon-pink** is the color of columnar mucosa; it contrasts with the paler squamous lining."],
 [/\bsmooth\b/i, "**Smooth** means flat and even, without the texture of gastric folds."],
 [/\bmetaplastic\b/i, "**Metaplastic** means one mature cell type has changed into another."],
 [/\bgoblet\b/i, "**Goblet cells** are mucus-filled cells that mark intestinal-type metaplasia."],
 [/\bcircumferential\b/i, "**Circumferential** means the change goes all the way around the tube, not just one patch."],
];

function closerLook(input: DeepDetailedInput, terms: { term: string; meaning: string }[]): string {
 const source = clean(input.sentence.source);
 const lower = source.toLowerCase();
 const inSentence = terms.filter((item) => contains(source, item.term));
 const notes = DESCRIPTORS.filter(([pattern]) => pattern.test(source)).map(([, note]) => note);
 const contrastMode = /\balternat|\binterfaces?\b|\bwhereas\b|\bcontrast/i.test(source);
 const stainTerm = terms.find((item) => /gram[- ]?(?:negative|positive)/i.test(item.term));
 const shapeTerm = terms.find((item) => /(?:rod|bacillus|coccus|spiral|curved)/i.test(item.term));
 const movementTerm = terms.find((item) => /(?:flagell|motil)/i.test(item.term));
 const morphology = [stainTerm, shapeTerm, movementTerm].filter(Boolean).length >= 2;
 if (!notes.length && !contrastMode && !morphology) return "";
 const title = clean(input.page.title);
 const organism = /(?:bacteri|bacill|cocc|organism|h\. pylori|helicobacter|virus|fung)/i.test(source + " " + title);
 const tissue = /(?:mucosa|mucous|epithel|lining|skin)/i.test(source + " " + title) ? "lining" : "tissue";
 const place = /(?:junction|interface|border|transition)/i.test(source + " " + title) ? "at the junction" : "in this area";
 const parts: string[] = [];
 parts.push(`This point is describing ${organism ? "the organism under the microscope" : `what the ${tissue} looks like ${place}`}, not just naming the condition.`);
 if (contrastMode && inSentence.length >= 2) {
 const mucosal = inSentence.filter((item) => /(?:mucosa|mucous|epithel|lining)/i.test(item.term + " " + item.meaning) && !/metaplas/i.test(item.term));
 const pair = mucosal.length >= 2 ? mucosal.slice(0, 2) : inSentence.slice(0, 2);
 parts.push(`It contrasts **${pair[0].term}** — ${shortGloss(pair[0].meaning)} — with **${pair[1].term}** — ${shortGloss(pair[1].meaning)}.`);
 } else if (inSentence.length === 1) {
 parts.push(`The key term is **${inSentence[0].term}**, which means ${shortGloss(inSentence[0].meaning)}.`);
 }
 if (morphology) {
 const pieces: string[] = [];
 if (stainTerm) pieces.push(`**${stainTerm.term}** is the Gram-stain result`);
 if (shapeTerm) pieces.push(`**${shapeTerm.term}** is the shape`);
 if (movementTerm) pieces.push(`**${movementTerm.term}** is the movement feature`);
 parts.push(`Read the terms together: ${joinList(pieces)}.`);
 }
 if (notes.length) parts.push(notes.join(" "));
 if (/\balternat/i.test(lower) && /\bresidual/i.test(lower) && /\binterfaces?\b/i.test(lower)) {
 parts.push(`Put together, the original ${tissue} is still present in patches, the new ${tissue} has grown into the area, and the two meet at a border. That is why the area looks mixed rather than uniform.`);
 } else if (/\balternat/i.test(lower) && inSentence.length >= 2) {
 parts.push(`Put together, both types are present in the same area, so the ${tissue} looks patchy rather than uniform.`);
 }
 if (/\b(?:pale|light[- ]brown|salmon)/i.test(lower) && inSentence.length >= 2) {
 parts.push("The color difference is the visible clue: the paler areas are the residual squamous lining, while the light-brown or salmon areas are the columnar lining.");
 }
 if (/\bdistally\b/i.test(lower)) {
 parts.push("“Distally” also tells you the columnar lining is continuous with the stomach's lining as it extends upward, which is why the two linings meet at the junction.");
 }
 return parts.join("\n\n");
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

 const closer = closerLook(input, terms);
 if (closer) sections.push(`**A closer look at this point**\n\n${closer}`);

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