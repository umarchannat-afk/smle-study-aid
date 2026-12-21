/**
 * Naming the medical concept of a slide point, so the image search asks for the right thing.
 *
 * Wikimedia Commons matches text literally, so a search phrase has to be short and medical
 * ("gram stain"), never a slide heading ("H. pylori Diagnosis: Invasive - Gram-stained smear").
 * The heading is still useful evidence, so it is mined for concepts and kept as a fallback.
 */

const normalized = (s: string) => s.toLowerCase().replace(/['’]s\b/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const TOKEN = /[\p{L}\p{N}]+/gu;

const tokens = (text: string) => (text.toLowerCase().match(TOKEN) ?? []);
const distinct = (list: string[]) => [...new Set(list.filter(Boolean))];

/** Words that describe the slide, never the medical point ("diagnosis", "invasive", "pathogenesis"). */
const FURNITURE = new Set((
  "analysis application applications approach case cases chart characteristic characteristics clinical " +
  "comparison definition definitions diagnosis diagnoses difference differences example examples " +
  "finding findings importance important introduction laboratory lecture management manifestation " +
  "manifestations method methods note notes objective objectives outline overview page pages problem " +
  "problems property properties relevance result results role sample samples section significance site " +
  "slides summary symptom symptoms therapy treatment type types specimen specimens " +
  "etiology aetiology pathogenesis pathophysiology transmission detail details point points " +
  "advances advance updates update focus focuspoints"
).split(" "));

/** Words that describe the kind of picture wanted, not the subject ("structure", "histology"). */
const MODIFIERS = new Set((
  "structure structures histology histological micrograph microscopy electron genome replication diagram " +
  "schematic pathology physiological biochemical mechanism mechanisms process synthesis biosynthesis " +
  "formation pathway pathways testing test assay tests staining stained biochemistry approach"
).split(" "));

/** Adjectives that only narrow a disease; the disease noun alone is what Commons knows. */
const NARROWING = new Set((
  "acute chronic severe mild benign malignant primary secondary idiopathic essential inherited acquired " +
  "early late infectious inflammatory neoplastic gastrointestinal intestinal duodenal gastric colonic " +
  "esophageal extraintestinal systemic local diffuse familial hereditary epidemic endemic nosocomial"
).split(" "));

/** Glue words that carry no meaning of their own. */
const STOPWORDS = new Set((
  "of the a an and or to in on at by for from with without into onto over under about after before " +
  "between during through within across against among as is are was were be been being do does did done " +
  "have has had having will would shall should can could may might must it its this that these those " +
  "their his her they them we us you your our their there here then than when where which who whom whose " +
  "what why how all any both each more most other others some such no not only own same so very just also " +
  "because since while yet if but whereas thus therefore hence however moreover furthermore respectively"
).split(" "));

/** Words that can never anchor a search on their own. */
const WEAK = new Set((
  "disease syndrome infection inflammation lesion lesions sign signs symptom symptoms finding findings " +
  "process mechanism effect effects factor factors role roles feature features character characteristic " +
  "condition conditions status result results case cases problem problems patient patients clinical " +
  "diagnosis treatment therapy management formation structure analysis assay test cell cells tissue tissues"
).split(" "));

const MED_SUFFIX = /(?:itis|osis|emia|aemia|onia|lysis|oma|pathy|plasia|virus|viruses|bacter\w*|coccus|cocci|ectomy|algia|uria|penia|cytosis|megaly|trophy|rrhea|rrhoea)$/;

/** Enzymes end in -ase, but so do "case", "phase" and "disease". */
const ENZYME_SUFFIX = /^(?!case$|phase$|disease$|base$|purchase$|chase$)[a-z]{4,}ase$/;

/** Curated medical noun phrases. Longer phrases match first, so a specific lesion beats a generic structure. */
const CURATED = [
  // Heme synthesis and porphyrias
  "heme synthesis", "heme biosynthesis", "heme structure", "aminolevulinic acid", "delta aminolevulinic acid",
  "porphobilinogen", "uroporphyrinogen", "coproporphyrinogen", "protoporphyrinogen", "protoporphyrin ix",
  "hydroxymethylbilane", "tetrapyrrole", "pyrrole ring", "methenyl bridge", "ala synthase", "ala dehydratase",
  "pbg synthase", "pbg deaminase", "ferrochelatase", "heme oxygenase", "uroporphyrinogen decarboxylase",
  "uroporphyrinogen synthase", "coproporphyrinogen oxidase", "protoporphyrinogen oxidase", "cytochrome p450",
  "sideroblastic anemia", "porphyria cutanea tarda", "acute intermittent porphyria", "erythropoietic protoporphyria",
  "congenital erythropoietic porphyria", "variegate porphyria", "hepatic porphyria", "porphyria",
  "hemoglobin", "myoglobin", "cytochrome", "catalase", "peroxidase", "bilirubin", "jaundice",
  // Gastritis and viral gastroenteritis
  "helicobacter pylori", "h pylori", "gastritis", "peptic ulcer", "gastric ulcer", "duodenal ulcer",
  "gastroenteritis", "viral gastroenteritis", "norovirus", "norwalk virus", "calicivirus",
  "gram stain", "giemsa stain", "warthin starry stain", "histopathology", "histology", "biopsy",
  "endoscopy", "gastroscopy", "colonoscopy", "urease test", "urea breath test", "rapid urease test",
  "stool antigen test", "antigen test", "serology", "immunohistochemistry", "immunohistological",
  "western blot", "flow cytometry", "chemiluminescence", "polymerase chain reaction", "cell culture",
  "cytopathic effect", "antibody titer", "culture media", "culture medium", "chocolate agar",
  "gram negative", "gram positive", "microaerophile", "urease", "catalase", "oxidase",
  // Malabsorption
  "coeliac disease", "celiac disease", "gluten", "gliadin", "tropical sprue", "malabsorption",
  "villous atrophy", "crypt hyperplasia", "intestinal biopsy", "duodenal biopsy", "jejunal biopsy",
  "irritable bowel syndrome", "inflammatory bowel disease", "ulcerative colitis", "crohn disease",
  "lactase deficiency", "bile acid malabsorption", "d-xylitol", "fecal fat", "steatorrhea",
  // General medicine that shows up in these lectures
  "pneumonia", "bronchopneumonia", "otitis media", "encephalitis", "meningitis", "myocarditis",
  "pericarditis", "acute renal failure", "chronic kidney disease", "nephrotic syndrome",
  "nephritic syndrome", "glomerulonephritis", "heart failure", "myocardial infarction", "diabetes mellitus",
  "oral rehydration", "norovirus infection", "barrett esophagus", "intestinal metaplasia", "goblet cells",
  "squamous epithelium", "columnar epithelium", "esophageal varices", "achalasia", "hiatal hernia",
  "reflux esophagitis", "candida esophagitis", "infectious esophagitis", "thyroid", "adrenal", "pituitary",
  "kidney", "liver", "spleen", "bone marrow", "lung", "alveoli", "glomerulus", "nephron", "synapse",
  "myelin", "axon", "ventricle", "atrium", "aorta", "coronary artery", "pulmonary artery", "bronchi",
  "pancreas", "thyroid gland", "pituitary gland", "hypothalamus", "cerebellum", "hippocampus",
  "receptor", "enzyme", "hormone", "antibody", "antigen", "fever", "rash", "papule", "pustule",
  "vesicle", "bulla", "nodule", "polyp", "ulcer", "abscess", "edema", "cyanosis", "clubbing", "pallor",
  "xanthoma", "xanthelasma", "arcus senilis", "jaundice", "petechiae", "purpura", "goiter", "nystagmus",
  "strabismus", "ptosis", "papilledema", "retinopathy", "kayser fleischer ring",
  // Viruses
  "measles virus", "paramyxovirus", "herpesvirus", "herpes simplex virus", "varicella zoster virus",
  "coxsackie virus", "enterovirus", "cytomegalovirus", "epstein barr virus", "varicella", "rubella",
  "mumps", "measles", "chickenpox", "shingles", "herpes zoster", "hand foot mouth disease",
  "herpangina", "konjunctivitis", "conjunctivitis", "coryza", "koplik spots", "rose spot",
  "cherry red spot", "cotton wool spot", "bitot spot", "janeway lesion", "osler node", "roth spot",
  "butterfly rash", "malar rash", "heliotrope rash", "target lesion", "erythema migrans",
  "dorsal root ganglia", "tzanck smear", "multinucleated giant cells", "subacute sclerosing panencephalitis",
].sort((a, b) => b.length - a.length);

/** Organisms that must not appear unless the slide mentions them. */
const ORGANISMS = [
  "helicobacter", "pylori", "candida", "herpes", "herpesviruses", "cytomegalovirus", "hiv", "tuberculosis",
  "zika", "covid", "ebola", "influenza", "malaria", "syphilis", "toxoplasmosis", "dengue", "chikungunya",
  "listeria", "rubella", "varicella", "mumps", "norovirus", "coxsackie", "measles",
];

/** Commons noise: everyday pictures that share a word with a medical topic. */
const NON_MEDICAL = [
  "cello", "violin", "guitar", "composer", "orchestra", "sheet music", "stock photo", "watermark",
  "shutterstock", "getty images", "screenshot", "screen shot", "software", "step by step", "tutorial",
  "cow", "cattle", "giving birth", "orthopedic cast", "wedding", "recipe", "cooking", "fashion",
  "poster", "album cover", "movie poster", "cartoon", "meme", "graph", "graphique", "statistic",
  "census", "atlas", "infographic", "timeline", "map", "monument", "memorial", "cemetery", "grave",
];

/** Curated diseases that carry a specific name; used when a slide names one. */
const DISEASE_VIRUSES = new Set(["measles virus", "varicella zoster virus", "coxsackie virus", "cytomegalovirus", "epstein barr virus"]);
const VIRUS_TERMS = new Set(["measles virus", "paramyxovirus", "herpesvirus", "herpesviruses", "varicella zoster virus", "coxsackie virus", "enterovirus", "cytomegalovirus", "epstein barr virus"]);

/** Light stemming: enough to match Barrett/Barretts and metaplasia/metaplastic without a dictionary. */
const stem = (word: string) => (word.length >= 7 ? word.slice(0, 7) : word);
const sameWord = (a: string, b: string) =>
  a === b || a + "s" === b || b + "s" === a ||
  (a.length >= 4 && b.length >= 4 && stem(a) === stem(b)) ||
  (a.length >= 5 && b.length >= 5 && (b.startsWith(a) || a.startsWith(b)));

function includesPhrase(text: string, phrase: string): boolean {
  const hay = tokens(text);
  const needle = tokens(phrase);
  if (!needle.length || needle.length > hay.length) return false;
  for (let i = 0; i <= hay.length - needle.length; i++) {
    if (needle.every((word, j) => sameWord(word, hay[i + j]))) return true;
  }
  return false;
}

const specificTokens = (text: string) => distinct(tokens(text).filter((word) => word.length >= 3 && !FURNITURE.has(word) && !WEAK.has(word)));

/** Named organisms with a canonical spelling Commons actually knows. */
const ORGANISM_ALIAS: Record<string, string> = {
  "h pylori": "helicobacter pylori",
  "hpylori": "helicobacter pylori",
  "coeliac disease": "coeliac disease",
  "celiac disease": "coeliac disease",
};

/** Clean a raw phrase into something searchable: drop brackets, glue words, furniture and modifiers. */
function cleanPhrase(raw: string): string {
  const text = raw.replace(/\([^)]*\)/g, " ").replace(/\[[^\]]*\]/g, " ").replace(/["“”]/g, " ");
  let words = normalized(text).split(" ").filter(Boolean);
  if (!words.length) return "";
  // A leading "H." or "A." style initial is noise, not a word.
  words = words.filter((w) => !(w.length === 1 && w !== "a"));
  words = words.filter((w) => !STOPWORDS.has(w) && !FURNITURE.has(w));
  if (!words.length) return "";
  const alias = Object.keys(ORGANISM_ALIAS).find((key) => words.slice(0, key.split(" ").length).join(" ") === key);
  if (alias) words = [...ORGANISM_ALIAS[alias].split(" "), ...words.slice(alias.split(" ").length)];
  return words.join(" ");
}

/** The named product of a reaction in the sentence ("...to form porphobilinogen" -> "porphobilinogen"). */
function productPhrase(source: string): string {
  const m = source.match(/\b(?:to form|formation of|synthesis of|produces?|producing|generating|generates?|generated from|made of|composed of|consists? of)\s+([^.,;:\n]+)/i);
  if (!m) return "";
  const cut = m[1].split(/\s+(?:by|which|that|through|via|releasing|linked)\b/i)[0];
  const phrase = cleanPhrase(cut).split(" ").slice(0, 4).join(" ");
  return phrase && anchorsOf(phrase).length ? phrase : "";
}

/** A named enzyme in the sentence ("catalyzed by ALA dehydratase" -> "ala dehydratase"). */
function enzymePhrase(source: string): string {
  const m = source.match(/\b((?:[A-Z]{2,}|[A-Z][a-z]+)(?:\s+(?:[A-Z][A-Za-z0-9\-]*|[a-z]+)){0,2}\s+(?:[Ss]ynthase|[Ss]ynthetase|[Dd]ehydrogenase|[Dd]ecarboxylase|[Cc]arboxylase|[Kk]inase|[Pp]hosphatase|[Tt]ransferase|[Rr]eductase|[Oo]xidase|[Hh]ydrolase|[Ii]somerase|[Mm]utase|[Ll]igase|[Dd]ehydratase|[Pp]olymerase|[Tt]ranscriptase|[Pp]rotease|[Nn]uclease|[Hh]elicase))\b/);
  if (!m) return "";
  const phrase = cleanPhrase(m[1]);
  return phrase && anchorsOf(phrase).length ? phrase : "";
}

/**
 * The words a file title must carry for the picture to be about this concept.
 * Furniture and picture-kind words never count: "heme structure" is anchored on "heme".
 */
function anchorsOf(phrase: string): string[] {
  return distinct(tokens(phrase).filter((w) => w.length >= 4 && !FURNITURE.has(w) && !MODIFIERS.has(w) && !WEAK.has(w)))
    .slice(0, 3);
}

/** A concept is worth searching when at least one of its words is specific. */
function isUsableConcept(phrase: string): boolean {
  if (!phrase || phrase.split(" ").length > 4) return false;
  const anchors = anchorsOf(phrase);
  if (!anchors.length) return false;
  return anchors.some((w) => w.length >= 5 || MED_SUFFIX.test(w) || ENZYME_SUFFIX.test(w) || CURATED.includes(phrase));
}

/** Rank concepts: the one the sentence itself names beats the one the heading names. */
function rankConcepts(candidates: { phrase: string; from: "sentence" | "heading" }[], sentence: string): string[] {
  const text = normalized(sentence);
  const scored = candidates.map(({ phrase, from }) => {
    const anchors = anchorsOf(phrase);
    let score = anchors.length * 2;
    if (CURATED.includes(phrase)) score += 4;
    if (includesPhrase(text, phrase)) score += 5;
    else score += anchors.filter((a) => includesPhrase(text, a)).length * 2;
    if (from === "sentence") score += 1;
    if (MED_SUFFIX.test(phrase.split(" ").pop() ?? "") || ENZYME_SUFFIX.test(phrase.split(" ").pop() ?? "")) score += 2;
    return { phrase, score };
  });
  const seen = new Set<string>();
  return scored.sort((a, b) => b.score - a.score || b.phrase.length - a.phrase.length)
    .map((c) => c.phrase)
    .filter((p) => { if (seen.has(p)) return false; seen.add(p); return true; });
}

/** Concepts named by the sentence itself. */
function sentenceConcepts(source: string, emphasis: string[]): string[] {
  const text = normalized(source);
  const out: { phrase: string; from: "sentence" | "heading" }[] = [];
  const product = productPhrase(source);
  if (product) out.push({ phrase: product, from: "sentence" });
  const enzyme = enzymePhrase(source);
  if (enzyme) out.push({ phrase: enzyme, from: "sentence" });
  for (const phrase of CURATED) if (includesPhrase(text, phrase)) out.push({ phrase: normalized(phrase), from: "sentence" });
  for (const term of emphasis) {
    const phrase = cleanPhrase(term);
    if (phrase && phrase.split(" ").length <= 3 && includesPhrase(text, phrase)) out.push({ phrase, from: "sentence" });
  }
  for (const word of text.match(/[a-z][a-z]{2,}\b/g) ?? []) {
    if (MED_SUFFIX.test(word) && !WEAK.has(word) && !FURNITURE.has(word)) out.push({ phrase: word, from: "sentence" });
  }
  return rankConcepts(out, source);
}

/** Concepts named by the slide heading. */
function headingConcepts(context: string): string[] {
  if (!context) return [];
  const segments = context.split(/[:：|]|[—–]|\s[-–—]\s/).map((s) => s.trim()).filter(Boolean);
  const out: { phrase: string; from: "sentence" | "heading" }[] = [];
  for (const segment of segments) {
    const phrase = cleanPhrase(segment);
    if (phrase && phrase.split(" ").length <= 4 && isUsableConcept(phrase)) out.push({ phrase, from: "heading" });
  }
  return rankConcepts(out, context);
}

/** A disease named in the sentence wins over a generic structure word. */
function namedSyndrome(text: string): string {
  if (includesPhrase(text, "barrett")) return "barrett esophagus";
  if (includesPhrase(text, "mallory") || includesPhrase(text, "mucosal tear")) return "mallory weiss tear";
  if (includesPhrase(text, "achalas")) return "achalasia";
  if (includesPhrase(text, "zenker")) return "zenker diverticulum";
  if (includesPhrase(text, "hiatal hernia")) return "hiatal hernia";
  if (includesPhrase(text, "coeliac") || includesPhrase(text, "celiac")) return "coeliac disease";
  if (includesPhrase(text, "norwalk")) return "norovirus";
  return "";
}

/**
 * The single concept this point is about.
 * The sentence's own words come first; the slide heading is the fallback for meta sentences
 * ("This is the first step of heme synthesis" -> the slide's product, not the word "step").
 */
export function imageTopic(source: string, emphasis: string[], context = ""): string {
  const text = normalized(source);
  const heading = headingConcepts(context);
  const sentence = sentenceConcepts(source, emphasis);

  const syndrome = namedSyndrome(text);
  if (syndrome) return syndrome;
  if (text.includes("shingles") || (text.includes("zoster") && !text.includes("varicella"))) return "herpes zoster";
  if (/\btzanck\b/i.test(text)) return "tzanck smear";
  if (/\bmultinucleated giant cells?\b/i.test(text)) return "multinucleated giant cells";
  if (/\bpolymerase chain reaction\b|\bpcr\b/i.test(text)) return "polymerase chain reaction";
  if (/\bcell culture\b|virus isolation/i.test(text)) return "cell culture";
  if (/\bcytopathic effect/i.test(text)) return "cytopathic effect";
  if (/antibody titer/i.test(text)) return "antibody titer";
  if (/\bserology\b/i.test(text)) return "serology";

  // A structure or genome sentence needs a diagram, not a portrait of the same disease.
  if (/\b(?:structur|genome|polymerase|icosahedral|capsid|nucleocapsid|envelope|tegument|virion|replication)\w*/i.test(text)) {
    const virus = includesPhrase(text, "measles") || includesPhrase(text, "paramyxovirus") ? "measles virus"
      : includesPhrase(text, "coxsackie") ? "coxsackie virus"
        : includesPhrase(text, "enterovirus") ? "enterovirus"
          : includesPhrase(text, "varicella") ? "varicella zoster virus"
            : includesPhrase(text, "herpes") ? "herpes simplex virus" : "";
    if (virus) {
      if (/\bgenome\b/i.test(text)) return `${virus} genome`;
      if (/replicat/i.test(text)) return `${virus} replication`;
      return `${virus} structure`;
    }
  }

  // A summary sentence naming several viruses is an overview, not a portrait of one of them.
  const namedViruses = [...DISEASE_VIRUSES].filter((virus) => includesPhrase(text, virus));
  if (namedViruses.length >= 2) return heading[0] ?? "viral exanthem";

  const ranked = [...sentence, ...heading].filter((p, i, all) => all.indexOf(p) === i);
  return ranked[0] ?? "";
}

/** Widened variants of a concept: "acute intermittent porphyria" also answers to "porphyria". */
function widenings(phrase: string): string[] {
  const out: string[] = [];
  const words = phrase.split(" ");
  const withoutNarrowing = words.filter((w) => !NARROWING.has(w)).join(" ");
  if (withoutNarrowing && withoutNarrowing !== phrase) out.push(withoutNarrowing);
  const head = words[words.length - 1];
  if (words.length > 1 && head && !WEAK.has(head) && head.length >= 5 && isSpecificWord(head)) out.push(head);
  return out;
}

/** A single word that is safe to search alone: a disease, organism, enzyme or drug-like term, not "propria" or "layer". */
export function isSpecificWord(word: string): boolean {
  const w = word.toLowerCase();
  return MED_SUFFIX.test(w) || ENZYME_SUFFIX.test(w) || ORGANISMS.includes(w) || CURATED.includes(w);
}

/** Sentences about what a stain or microscope shows: the right picture is a micrograph of THIS disease. */
export const HISTO = /\b(?:hematoxylin|haematoxylin|eosin|h\s*&\s*e|h and e|periodic acid|pas|stain(?:s|ed|ing)?|microscop\w*|micrograph\w*|biops\w*|histolog\w*|lamina propria|infiltrat\w*|granulom\w*|villi|villous|crypts?|foamy|endoscop\w*)\b/i;
const DISEASE = /\b((?:[a-z]+(?:'s)?\s+){0,2}?(?:disease|syndrome|colitis|enteritis|gastritis|hepatitis|esophagitis|oesophagitis|sprue|carcinoma|lymphoma|adenoma|anemia|anaemia|ulcer|[a-z]{3,}(?:itis|osis|emia|aemia|oma|pathy)))\b/i;
const NOT_DISEASE_LEAD = /^(?:the|a|an|of|and|in|with|morphology|pathogenesis|clinical|features|summary|causes?|types?|overview|introduction|diagnosis|treatment)\s+/i;

/** The disease a slide is about ("Whipple Disease Morphology" -> "whipple disease"), from its heading first, then the sentence. */
export function slideDisease(context: string, sentence: string): string {
  for (const text of [context, sentence]) {
    const m = text.replace(/[:|—–-]/g, " ").match(DISEASE);
    if (!m) continue;
    let d = m[1].toLowerCase().replace(/'s\b/g, "").replace(/\s+/g, " ").trim();
    while (NOT_DISEASE_LEAD.test(d)) d = d.replace(NOT_DISEASE_LEAD, "");
    if (d.length >= 5 && !/^(?:disease|syndrome|ulcer)$/.test(d)) return d;
  }
  return "";
}

export type ImageConcept = {
  /** Exact searches for this concept; default: phrase, phrase histology, phrase diagram. */
  queries?: string[];
  /** The phrase Commons is asked for. */
  phrase: string;
  /** Words a file title must carry for the picture to be about this concept. */
  anchors: string[];
  /** True when this concept widens the point rather than being the point. */
  related: boolean;
};

export type ImageSearchPlan = {
  /** The concept the point is about. */
  display: string;
  /** Search phrases, most specific first. */
  queries: string[];
  /** Anchors of the display concept. */
  required: string[];
  /** How many anchors a candidate must carry. */
  minRequired: number;
  /** Words that make a candidate more likely to be the right picture. */
  preferred: string[];
  /** Words that disqualify a candidate. */
  blocked: string[];
  /** The sentence this plan came from, used to judge what kind of picture fits it. */
  evidence?: string;
  /** Every concept to try, widest last. */
  concepts: ImageConcept[];
  /** True when the point describes a stain / microscope / biopsy finding. */
  histo?: boolean;
};

/** Build the complete search plan once, so every query uses the same relevance rules. */
export function imageSearchPlan(source: string, emphasis: string[], context = ""): ImageSearchPlan {
  const text = normalized(source);
  const display = imageTopic(source, emphasis, context);
  const sentence = sentenceConcepts(source, emphasis);
  const heading = headingConcepts(context);

  const concepts: ImageConcept[] = [];
  const addConcept = (phrase: string, related: boolean) => {
    if (!phrase || concepts.some((c) => c.phrase === phrase)) return;
    const anchors = anchorsOf(phrase);
    if (!anchors.length) return;
    concepts.push({ phrase, anchors, related });
  };
  // Microscope/stain sentences: search for micrographs of the slide's own disease first
  // ("H&E shows sheets of macrophages" on a Whipple slide -> "whipple disease histology", "whipple disease PAS").
  const histo = HISTO.test(source);
  const disease = histo ? slideDisease(context, source) : "";
  if (disease && anchorsOf(disease).length) {
    const feature = /periodic acid|\bpas\b/i.test(source) ? "PAS" : /electron micro/i.test(source) ? "electron micrograph" : /endoscop/i.test(source) ? "endoscopy" : /hematoxylin|haematoxylin|eosin|h\s*&\s*e/i.test(source) ? "H&E" : "histology";
    const cell = text.match(/\b(macrophages?|neutrophils?|lymphocytes?|plasma cells?|granulomas?|giant cells?|eosinophils?|villi|crypts?|bacilli)\b/)?.[1];
    const queries = [`${disease} ${feature}`, `${disease} histology`, `${disease} micrograph`, cell ? `${disease} ${cell}` : "", `${disease} pathology`, disease]
      .filter((q, i, all) => q && all.indexOf(q) === i);
    concepts.push({ phrase: disease, anchors: anchorsOf(disease), related: false, queries });
  }
  if (display) addConcept(display, false);
  for (const phrase of sentence) if (phrase !== display) addConcept(phrase, true);
  for (const phrase of heading) if (phrase !== display) addConcept(phrase, true);
  for (const phrase of widenings(display)) addConcept(phrase, true);

  const required = display ? anchorsOf(display) : [];
  const minRequired = required.length <= 1 ? required.length : Math.max(1, Math.ceil(required.length * 0.6));

  const queries: string[] = [];
  for (const concept of concepts) {
    for (const query of [concept.phrase, `${concept.phrase} histology`, `${concept.phrase} diagram`]) {
      if (query.length >= 4 && !queries.includes(query)) queries.push(query);
    }
  }

  const preferred = distinct([...tokens(display), ...tokens(context), ...specificTokens(text)])
    .filter((word) => word.length >= 3 && !FURNITURE.has(word))
    .slice(0, 18);

  const blocked = new Set(NON_MEDICAL);
  for (const organism of ORGANISMS) if (!includesPhrase(text, organism) && !includesPhrase(context, organism)) blocked.add(organism);

  return {
    display,
    queries: queries.slice(0, 8),
    required,
    minRequired,
    preferred,
    blocked: [...blocked],
    evidence: text,
    concepts: concepts.slice(0, 6),
    histo,
  };
}

/** Up to eight distinct, specific search terms from one sentence and its slide heading. */
export function imageQueries(source: string, emphasis: string[], mechanism = "", context = ""): string[] {
  return imageSearchPlan(source, emphasis, context).queries;
}
