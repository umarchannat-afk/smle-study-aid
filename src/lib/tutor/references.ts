/**
 * Reference lookup for the AI tutor: pulls free, authoritative medical evidence so the
 * tutor can answer beyond one lecture — NLM MedlinePlus (patient summaries written by
 * NIH), PubMed abstracts for reviews/guidelines, and textbook pages a student uploads.
 * Every source keeps its own citation so the answer can point at the real document.
 */
import "server-only";
import { createHash } from "node:crypto";

export type ReferenceSource = {
  id: string;
  kind: "medlineplus" | "pubmed" | "textbook";
  title: string;
  url: string;
  /** Journal or publisher, or the uploaded file's name. */
  publisher: string;
  year?: string;
  text: string;
};

export type ReferenceLibrary = {
  /** Text block with every source quoted and numbered, ready to put in a prompt. */
  block: string;
  sources: ReferenceSource[];
};

const UA = "MedNexusStudyAid/1.0 (educational; tutor reference lookup)";
const COMMON = new Set("the a an of and or to in on for with is are was were be by as at from that this these those which what why how does do did can could should would may might will it its into about than then there their they you your our we not no nor but if so such also more most less least very much many some any all each other others during between within without across over under after before while when where who whom whose only just even still yet both either neither another same different new old first second third high low large small increase increased decreases decreased patient patients disease diseases disorder disorders syndrome syndromes cause causes caused risk factor factors sign signs symptom symptoms treatment treatments management clinical clinically study studies trial trials review reviews case cases report reports result results effect effects role roles versus vs compare comparison difference differs type types form forms level levels value values normal abnormal due because leading related associated association associations involving involve involves including include includes especially commonly common classical classic typical atypical presenting presentation features feature findings finding diagnosis diagnostic therapy therapeutic drug drugs medicine medications dose doses".split(" "));

const GENERIC = new Set("beginner simple simply basics basic easier easiest beginner-friendly simpler clarify summarized summarize summary short brief briefly memorized memorize mnemonics mnemonic hmm really kind kindof mechanism mechanisms formation formed formation explain explaining pathway pathways process processes severe mild moderate origin origins prominent prominentat usually often commonly uncommon less more most main major minor general generally patients history exam question explain means meaning describe tell say said shown shows given give find found look looks need want help please lecture slide sentence figure following condition conditions state states true false correct incorrectly wrong right".split(" "));

export function conceptWords(text: string): string[] {
  const words = (text.toLowerCase().match(/[\p{L}\p{N}\u0600-\u06FF-]+/gu) ?? []).filter((w) => w.length >= 4 && !COMMON.has(w) && !GENERIC.has(w));
  return [...new Set(words)].slice(0, 12);
}

// Cutting a word at seven letters merges plurals and derivations, but it also mangles eponyms and drug
// names ("hirschsprung" → "hirschs"), so those stay whole — long medical names rarely have a plural.
const stem = (word: string) => (word.length >= 7 && !MEDICAL_NAME.test(word) ? word.slice(0, 7) : word);
const MEDICAL_NAME = /(?:[aeiouy]{3}|aceae|itis|osis|oma|emia|aemia|pathy|plasty|ectomy|plasia|trophy|schs|rung|sprung|enburg|burger|hausen|zellweger|hodgkin|wilms|addison|graves|cushing)$/i;
const tokens = (text: string) => new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map(stem));

/** Word overlap with light plural/derivation tolerance ("vessel" ~ "vessels" ~ "vascular"). */
function overlaps(a: string, b: string) {
  const x = stem(a); const y = stem(b);
  return x === y || (x.length >= 5 && y.length >= 5 && (x.startsWith(y.slice(0, 5)) || y.startsWith(x.slice(0, 5))));
}
const hitsOf = (set: Set<string>, wanted: string[]) => wanted.filter((word) => [...set].some((token) => overlaps(token, word))).length;

const decode = (value: string) => {
  const entities = value.replace(/&amp;|&#38;/g, "&").replace(/&quot;|&#34;/g, '"').replace(/&#39;|&apos;/g, "'");
  return entities
    .replace(/&nbsp;|&#160;/g, " ").replace(/&lt;|&#60;/g, "<").replace(/&gt;|&#62;/g, ">")
    .replace(/<[^>]*>/g, " ").replace(/\s+/g, " ")
    .trim();
};

/** MedlinePlus summaries are HTML inside escaped XML content nodes. */
const plainParagraphs = (html: string) => decode(decode(html))
  .replace(/\s*([.!?])\s*/g, "$1 ")
  .trim();

/** Drop the page furniture (who funds it, how to cite it) and keep the teaching text. */
function teaching(body: string, limit: number) {
  const cut = body.replace(/\b(References?|Cite this page|Review Date|Learn how to cite|Additional Information|Multimedia|Encyclopedia)\b.*$/i, "").trim();
  const text = (cut.length > 60 ? cut : body).slice(0, limit);
  return text;
}

async function getJson(url: string, ms = 6000): Promise<unknown> {
  const response = await fetch(url, { headers: { accept: "application/json", "user-agent": UA }, signal: AbortSignal.timeout(ms) });
  if (!response.ok) throw new Error(`Reference lookup returned ${response.status}`);
  return response.json();
}

async function getText(url: string, ms = 8000): Promise<string> {
  const response = await fetch(url, { headers: { accept: "text/xml", "user-agent": UA }, signal: AbortSignal.timeout(ms) });
  if (!response.ok) throw new Error(`Reference lookup returned ${response.status}`);
  return response.text();
}

async function medlineplus(query: string, wanted: string[]): Promise<ReferenceSource[]> {
  if (!query) return [];
  const response = await fetch(`https://wsearch.nlm.nih.gov/ws/query?db=healthTopics&term=${encodeURIComponent(query)}&retmax=6&rettype=brief`, { headers: { accept: "application/xml", "user-agent": UA }, signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error(`MedlinePlus returned ${response.status}`);
  const xml = await response.text();
  const out: ReferenceSource[] = [];
  for (const doc of xml.split("<document ").slice(1)) {
    const url = doc.match(/url="([^"]+)"/)?.[1] ?? "";
    const title = decode(doc.match(/content name="title">([\s\S]*?)<\/content>/)?.[1] ?? "");
    const summary = plainParagraphs(doc.match(/content name="FullSummary">([\s\S]*?)<\/content>/)?.[1] ?? (doc.match(/content name="snippet">([\s\S]*?)<\/content>/)?.[1] ?? ""));
    if (!title || !summary) continue;
    // NLM's ranking is the search engine's verdict, so the first results are on-topic even when the
    // wording differs from the question ("ischemic bowel" → "Colonic Diseases", "Intestinal Ischemia");
    // later results must still prove the match with real word overlap.
    if (out.length >= 2) {
      const hay = tokens(`${title} ${summary} ${doc.match(/content name="altTitle">([\s\S]*?)<\/content>/g)?.join(" ") ?? ""}`);
      if (wanted.length && hitsOf(hay, wanted) < Math.min(2, wanted.length)) continue;
    }
    out.push({ id: `mp-${createHash("sha1").update(url).digest("hex").slice(0, 8)}`, kind: "medlineplus", title, url, publisher: "MedlinePlus (U.S. National Library of Medicine)", text: teaching(summary, 1500) });
  }
  return out;
}

type PubmedSummary = { uid: string; title?: string; pubdate?: string; source?: string; authors?: Array<{ name?: string }>; fulljournalname?: string };

async function pubmed(query: string, wanted: string[], question = ""): Promise<ReferenceSource[]> {
  if (!query) return [];
  // Reviews, guidelines and meta-analyses only: they are the most reliable summary of evidence. NLM's own
  // relevance order is kept, because it is what puts "Ischemic bowel disease in 2021" first for that topic.
  const asked = ` ${wanted.join(" ")} ${question} `.toLowerCase();
  const phrase = query.split(" AND ")[0].replace(/\)+$/, "");
  const intent = ["guideline", "screening", "treatment", "diagnosis", "prevention"].filter((word) => new RegExp(`\\b${word}s?\\b`).test(asked));
  const nudged = intent.length ? ` OR ${phrase} ${intent.slice(0, 2).join(" AND ")}` : "";
  const search = `(${phrase}${nudged}) AND (review[pt] OR guideline[pt] OR meta-analysis[pt])`;
  const searched = await getJson(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmax=20&retmode=json&term=${encodeURIComponent(search)}`) as { esearchresult?: { idlist?: string[] } };
  const ids = (searched.esearchresult?.idlist ?? []).filter((id) => /^\d+$/.test(id));
  if (!ids.length) return [];
  const summary = await getJson(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(",")}`) as { result?: Record<string, PubmedSummary> };
  // NLM relevance often puts a case report first, so titles that carry the topic words win; when no title
  // really names the topic (a general "colorectal cancer" query), NLM's own order is kept.
  const scored = ids.map((id, order) => {
    const title = summary.result?.[id]?.title ?? "";
    const topical = hitsOf(tokens(title), wanted);
    const onIntent = intent.filter((word) => new RegExp(`\\b${word}s?\\b`, "i").test(title)).length;
    return { id, order, score: topical * 2 + onIntent };
  });
  const best = Math.max(...scored.map((x) => x.score));
  const titled = (best >= Math.min(2, wanted.length) ? scored.sort((a, b) => b.score - a.score || a.order - b.order) : scored)
    .slice(0, 8).map((x) => x.id);
  const abstractText = await getText(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&retmode=xml&id=${titled.join(",")}`, 8000).then((xml) => String(xml)).catch(() => "");
  const abstracts = new Map<string, string>();
  if (abstractText) {
    for (const chunk of abstractText.split("<PubmedArticle>").slice(1)) {
      const pmid = chunk.match(/<PMID[^>]*>(\d+)<\/PMID>/)?.[1] ?? "";
      const body = [...chunk.matchAll(/<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/g)].map((m) => decode(m[1])).join(" ");
      if (pmid && body) abstracts.set(pmid, body);
    }
  }
  const out: ReferenceSource[] = [];
  for (const id of titled) {
    const meta = summary.result?.[id];
    const body = abstracts.get(id) ?? "";
    if (!meta?.title || !body) continue;
    // An abstract that names the topic in its own title is about that topic; one that only happens to use
    // the words somewhere in a long text (an intussusception paper for an ischemia question) is not.
    const titleText = tokens(meta.title);
    const inTitle = wanted.filter((word) => titleText.has(word)).length;
    const hits = hitsOf(tokens(`${meta.title} ${body}`), wanted);
    const needed = Math.min(2, wanted.length);
    if (wanted.length && inTitle === 0 && hits < needed + 1) continue;
    out.push({
      id: `pm-${id}`, kind: "pubmed", title: decode(meta.title),
      url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
      publisher: [meta.fulljournalname || meta.source, meta.authors?.[0]?.name ? `${meta.authors[0].name} et al.` : ""].filter(Boolean).join(", "),
      year: (meta.pubdate ?? "").match(/\d{4}/)?.[0],
      text: body.slice(0, 1200),
    });
  }
  return out;
}

const MAX_TEXTBOOK_CHARS = 22000;

/** Split an uploaded textbook/document into readable passages, each labelled with its file. */
function textbookPassages(corpus: string): Array<{ file: string; text: string }> {
  if (!corpus.trim()) return [];
  const passages: Array<{ file: string; text: string }> = [];
  const parts = corpus.split(/^==\s*(.+?)\s*==$/m);
  for (let i = 0; i < parts.length; i++) {
    const file = i % 2 === 1 ? parts[i].trim() : "Textbook";
    const body = (i % 2 === 1 ? parts[i + 1] ?? "" : parts[i]).replace(/\s+/g, " ").trim();
    if (!body) continue;
    for (const chunk of body.split(/(?<=[.!?])\s+/).reduce<string[]>((acc, sentence) => { if (acc[acc.length - 1] && acc[acc.length - 1].length + sentence.length < 1200) acc[acc.length - 1] += " " + sentence; else acc.push(sentence); return acc; }, [])) passages.push({ file, text: chunk });
  }
  return passages;
}

/**
 * The student's own uploaded lecture text, ranked by topic overlap. It is a QUOTABLE source, never a
 * bibliography item: the tutor may take facts from it, but the visible reference list stays external.
 */
function textbooks(corpus: string, question: string): ReferenceSource[] {
  const passages = textbookPassages(corpus.slice(0, MAX_TEXTBOOK_CHARS)).filter((p) => p.text.length > 160 && /\./.test(p.text));
  if (!passages.length) return [];
  const wanted = topicWords(question);
  // Real teaching text: skip cover slides, learning-outcome lists and reference pages, and never quote
  // a page twice — a slide-heavy PDF repeats one passage into several chunks.
  const prose = (text: string) => text.length > 220 && !/by the end of this lecture|learning outcomes?|objectives?\b|^references?\b|thank you/i.test(text.slice(0, 160));
  const seen = new Set<string>();
  return (wanted.length ? passages
    .map((p) => ({ p, score: hitsOf(tokens(p.text), wanted) }))
    .filter((x) => x.score > 0 && prose(x.p.text) && !seen.has(x.p.text.slice(0, 120)) && seen.add(x.p.text.slice(0, 120)))
    .sort((a, b) => b.score - a.score) : [])
    .slice(0, 3)
    .map((x, i) => ({ id: `tb-${i}`, kind: "textbook" as const, title: x.p.file, url: "", publisher: "Your uploaded lecture", text: x.p.text, year: x.p.file.match(/\d+/)?.[0] }));
}

const CLASSIFY = /^(classif\w*|types?|categor\w*|grading|graded|stages?|staged|divid\w*|class\w*|types? of|differ from|difference between)$/i;

const MEDICAL_WORD = /(?:itis|osis|oma|aemia|emia|pathy|ectomy|plasty|plasia|trophy|genic|pathic|therapy|cyte|bacter|virus|fung|disease|syndrome|disorder|infection|inflammat|immune|neoplas|carcin|tumou?r|lesion|fracture|gland|arter|ven|hepat|nephr|cardi|pulmon|gastr|intestin|colon|bowel|appendi|herni|jaundice|glycogen|protein|enzyme|hormon|vitamin|antibioti|analges|diabet|hypertens|a?emi|oedema|edema|shock|sepsis|stress|pain|fever|cough|rash|ulcer)/i;

/** Requests about the lecture or the exam itself — the medical databases have nothing to say about those. */
const META = /\b(topics?|cover|covers|covered|summar\w*|outline|exam|exams|revise|revision|study plan|focus|important|high.?yield|most likely|past paper|memoriz\w*|flashcard\w*|how many (slides|pages|questions)|which (slides|pages))\b/i;

/** A question about how something is classified/types/grades should retrieve that, not the raw phrasing. */
function classificationQuery(question: string, words: string[]) {
  const grading = CLASSIFY.test(words[0] ?? "") || /\b(classif\w*|types?|categor\w*|grading|staging|stages?)\b/i.test(question);
  if (!grading) return words;
  const rest = words.filter((word) => !CLASSIFY.test(word));
  return [rest[0] ?? words[0] ?? "", "classification", ...rest.slice(1)];
}

const GENERIC_CARRIERS = new Set("latest current recent new update updates guidelines guideline management screening diagnosis treatment evidence research studies study review reviews approaches options role roles association associations impact impacts effect effects systematic meta analysis beginner beginners simple simply".split(" "));

/**
 * The medical topic inside a question: drop the request framing ("what are the latest guidelines for …")
 * but keep genuinely medical qualifiers ("colorectal cancer screening", "jaundice in newborns").
 */
function topicWords(question: string, limit = 5) {
  const words = conceptWords(question).filter((word) => !GENERIC.has(word) && word !== "beginner");
  const medical = words.filter((word) => !GENERIC_CARRIERS.has(word) && !CLASSIFY.test(word));
  return classificationQuery(question, medical.length >= 2 ? medical : words).slice(0, limit);
}

/**
 * Search terms for one question. NLM's MedlinePlus and PubMed both want short topic phrases
 * ("ischemic bowel", "mesenteric ischemia"), never whole questions with their request framing.
 */
export function referenceQuery(question: string, lectureContext = ""): { plain: string; pubmed: string; topic: string[] } {
  const medical = topicWords(question);
  const topic = medical.length ? medical : conceptWords(question).slice(0, 4);
  // An Arabic question often writes the English term the sources actually index
  // ("علاج داء هيرشسبرونغ (Hirschsprung disease)"), so English terms lead the NLM query.
  const carriers = new Set([...COMMON, ...GENERIC, ...GENERIC_CARRIERS]);
  const clinical = [...question.matchAll(/[A-Za-z][A-Za-z-]{3,}/g)].map((m) => m[0].toLowerCase()).filter((word) => !carriers.has(word) && !CLASSIFY.test(word));
  const plain = [...new Set([...clinical, ...topic])].slice(0, 6).join(" ");
  // PubMed only indexes Latin script, so it is searched with the English topic words alone.
  const latin = [...new Set(clinical.length ? [...clinical, ...topic] : topic)].filter((word) => /^[\x20-\x7F]+$/.test(word));
  const phrase = latin.length >= 2 ? `"${latin[0]} ${latin[1]}"` : latin[0] ?? "";
  const pubmed = [phrase, ...latin.slice(2, 4)].filter(Boolean).join(" AND ");
  return { plain, pubmed, topic };
}

type CacheEntry = { until: number; value: Promise<ReferenceLibrary> };
const cache = new Map<string, CacheEntry>();

/**
 * Options for the answer cache: the tutoring action, and whether the tutor currently answers at all.
 * When it does not (provider outage), only an empty library is remembered briefly, so a recovered
 * tutor retrieves its real references inside a minute instead of inheriting a six-hour empty cache.
 */
export type LookupOptions = { action?: string; live?: boolean };

/**
 * The text that identifies a lookup: only the student's own words. A previous tutor answer is ignored on
 * purpose — repeating a question after a "not covered" reply must search again, not compound the refusal.
 */
const ECHO = /\b(the provided|lecture snippets|reference sources|do not contain|not covered|not mentioned in|no information (?:about|on)|cannot find|i could not build)\b/i;

/** Words that belong to how an answer was phrased, never to the medicine being asked about. */
const ECHO_WORDS = new Set(["provided", "snippets", "snippet", "reference", "references", "sources", "source", "lecture", "lectures", "answer", "answers", "information", "contain", "contains", "contained", "cover", "covers", "covered", "mention", "mentions", "mentioned", "available", "found", "find", "relevant", "details", "detail", "sorry", "unfortunately"]);

export function retrievalAnchor(question: string) {
  const plain = question.replace(/<conversation_so_far>[\s\S]*$/i, " ").replace(/Tutor:[\s\S]*$/i, " ");
  return plain.split("\n").filter((line) => !ECHO.test(line)).join(" ")
    .split(/\s+/).filter((word) => !ECHO_WORDS.has(word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""))).join(" ")
    .trim().slice(0, 900);
}

function cacheKey(question: string, lectureContext: string, corpus: string, opts: LookupOptions) {
  const { plain, pubmed: pubmedQuery, topic } = referenceQuery(question, lectureContext);
  // The action is a cache dimension only: "beginner"/"why" are never medical search terms.
  const wanted = [...new Set([...topic, ...conceptWords(lectureContext)])].filter((word) => word !== opts.action);
  // Sorted terms make the key stable for retries, which reuse the same cache slot.
  const stable = [...wanted].sort().join(",");
  // The terms decide what is fetched; the anchor only matters when a follow-up needs the previous question.
  const anchor = retrievalAnchor(question).length;
  return { key: createHash("sha1").update(`${plain}|${pubmedQuery}|${stable}|${corpus.length}|${anchor}|${opts.action ?? ""}`).digest("hex"), plain, pubmedQuery, wanted };
}

/** Up to ~8 authoritative references for one question, or an empty library when offline. */
export function lookupReferences(question: string, lectureContext = "", corpus = "", opts: LookupOptions = {}): Promise<ReferenceLibrary> {
  // Search with the student's own words only: a quoted tutor reply, a pasted paragraph or the app's own
  // "not covered" wording must never become a search term.
  question = retrievalAnchor(question);
  const { key, plain, pubmedQuery, wanted } = cacheKey(question, lectureContext, corpus, opts);
  // "Which topics does this lecture cover?" is answered from the lecture, not from PubMed; but a real
  // medical question that happens to say "exam" still gets its evidence.
  const meta = META.test(question) && [...topicWords(question)].every((word) => !MEDICAL_WORD.test(word));
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value;

  const value = (async () => {
    // MedlinePlus only matches English/Latin-script terms; an Arabic question is searched with its
    // English terms (plain already leads with them) and never with the Arabic words themselves.
    const nlmQuery = (plain.split(" ").filter((word) => /^[\x20-\x7F]+$/.test(word)).join(" ") || plain);
    // PubMed ids first: a name misspelt in the student's own words (Arabic, Arabizi, a typo) still gets
    // pinned to an abstract, and the abstract's title supplies the spelling NLM's patient pages index.
    const pm = meta ? [] : await pubmed(pubmedQuery, wanted, question).catch(() => [] as ReferenceSource[]);
    const spelled = [...new Set(pm.flatMap((source) => topicWords(source.title)))].slice(0, 3).join(" ");
    const mp = meta ? [] : await medlineplus(nlmQuery, wanted)
      .then((found) => (found.length ? found : spelled ? medlineplus(spelled, wanted) : found))
      .catch(() => [] as ReferenceSource[]);
    // Uploaded lecture text is quoted separately from the bibliography: it is the student's own material.
    const local = textbooks(corpus, `${question} ${lectureContext}`);
    // PubMed abstracts carry the mechanism and management facts; NLM patient pages carry definitions and
    // symptoms. PubMed gets the larger share when the question is pathological rather than anatomical.
    const sources = [...mp.slice(0, 2), ...pm.slice(0, 4)].slice(0, 6);
    const block = [sources.map((s, i) => [`[${i + 1}] ${s.title}${s.kind === "pubmed" && s.year ? ` (${s.year})` : ""}`, `${s.publisher} · ${s.url}`, s.text].join("\n")).join("\n\n"),
      // The slide number is part of the label: the tutor cites lecture text as [p.11], never as "(T1)".
      local.length ? [`<your_lecture_text>`, ...local.map((s) => `[p.${s.year}] ${s.text}`), "</your_lecture_text>"].join("\n") : ""].filter(Boolean).join("\n\n");
    return { block, sources };
  })().catch(() => ({ block: "", sources: [] }));

  if (cache.size >= 100) cache.delete(cache.keys().next().value!);
  // a dead tutor must not pin its empty result for hours
  const ttl = opts.live === false ? 60 * 1000 : corpus.length > 0 ? 30 * 60 * 1000 : 6 * 3600000;
  cache.set(key, { until: Date.now() + ttl, value });
  return value;
}

/**
 * Which references actually appear in an answer: the ones the tutor declared, plus any whose facts the
 * answer demonstrably reuses. Deterministic, so a source is never shown merely because it was fetched.
 */
export function usedReferences(answer: string, sources: ReferenceSource[], declared: number[]): number[] {
  const written = tokens(answer);
  const supported = sources.map((source, index) => {
    if (declared.includes(index + 1)) return true;
    const taught = [...tokens(source.text)].filter((token) => token.length >= 4);
    if (taught.length < 6) return false;
    const overlap = taught.filter((token) => written.has(token)).length / taught.length;
    return overlap >= 0.18;
  });
  return sources.flatMap((_, index) => (supported[index] ? [index + 1] : []));
}

/** Forget a cached lookup (the tutor reported that it could not use it). */
export function forgetReferences(question: string, lectureContext = "", corpus = "", opts: LookupOptions = {}): void {
  cache.delete(cacheKey(question, lectureContext, corpus, opts).key);
}



/** One-line citation strings for the answer's Sources footer. */
export function citationLine(source: ReferenceSource, index: number, number = index + 1) {
  return `${number}. ${source.title} — ${source.publisher}${source.year && source.kind === "pubmed" ? `, ${source.year}` : ""}${source.url ? ` (${source.url})` : ""}`;
}
