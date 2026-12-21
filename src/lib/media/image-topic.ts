/**
 * Turning a slide point into the medical concept an image search should use.
 *
 * Wikimedia Commons matches words literally, so the search phrase has to be short and medical
 * ("gram stain"), never a slide heading ("H. pylori Diagnosis: Invasive - Gram-stained smear").
 * The heading still carries evidence, so it is mined for concepts and used as a fallback.
 */

const normalized = (s: string) => s.toLowerCase().replace(/['’]s\b/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const TOKEN = /[\p{L}\p{N}]+/gu;

const tokens = (text: string) => (text.toLowerCase().match(TOKEN) ?? []);
const rawTokens = (text: string) => (text.match(TOKEN) ?? []);
const distinct = (list: string[]) => [...new Set(list.filter(Boolean))];

/** Words that describe the slide, never the medical point ("diagnosis", "invasive", "properties"). */
const FURNITURE = new Set((
  "analysis application applications approach case cases characteristic characteristics clinical " +
  "comparison definition definitions diagnosis diagnoses difference differences example examples " +
  "finding findings importance important introduction laboratory lecture management manifestation " +
  "manifestations method methods note notes objective objectives outline overview page pages problem " +
  "problems property properties relevance result results role sample samples section significance site " +
  "slides summary symptom symptoms specimen specimens etiology aetiology pathogenesis pathophysiology " +
  "transmission detail details point points advance advances update updates focus preview part parts " +
  "topic topics objective objectives"
).split(" "));

/**
 * Words that describe a process or a kind of picture; on their own they never name the subject,
 * so a phrase made only of these can never be an image topic ("rate limiting step", "synthesis").
 */
const PROCESS = new Set((
  "step steps stage stages phase phases rate limiting formation formed forms forming " +
  "synthesis synthesised synthesized biosynthesis pathway pathways process processes mechanism mechanisms " +
  "regulation structure structures genome replication histology histological microscopy micrograph diagram " +
  "examinations examination epidemiology prevention therapy treatment management complication " +
  "complications first second third fourth fifth sixth general specific various several common " +
  "different another other others main major key adequate increased decreased elevated reduced " +
  "occurred occurs occur occurring present presence absence involved associated after before during " +
  "between within without into onto over under about produce produces producing generated"
).split(" "));

/** Words that describe the kind of picture wanted, not the subject ("structure", "histology"). */
const MODIFIERS = new Set((
  "structure structures histological histology micrograph microscopy electron genome replication diagram " +
  "schematic pathology biochemical physiological"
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
  "their his her they them we us you your our there here then than when where which who whom whose " +
  "what why how all any both each more most other others some such no not only own same so very just also " +
  "because since while yet if but whereas thus therefore hence however moreover furthermore"
).split(" "));

/** Words too generic to anchor a search on their own. */
const WEAK = new Set((
  "disease syndrome infection inflammation lesion lesions sign signs symptom symptoms finding findings " +
  "process mechanism effect effects factor factors role roles feature features character characteristics " +
  "condition conditions status result results case cases problem problems patient patients clinical " +
  "diagnosis treatment therapy management formation structure analysis assay test cell cells tissue tissues " +
  "acid amino ring step chain part number level site area"
).split(" "));

const MED_SUFFIX = /(?:itis|osis|emia|aemia|onia|lysis|oma|pathy|plasia|virus|viruses|bacter\w*|coccus|cocci|ectomy|algia|uria|penia|cytosis|megaly|trophy|rrhea|rrhoea|ptosis|sclerosis|stenosis|ectasis)$/;

/** Enzymes end in -ase, but so do "case", "phase" and "disease". */
const ENZYME_SUFFIX = /^(?!case$|phase$|disease$|base$|purchase$|chase$|release$)[a-z]{4,}ase$/;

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
  "gastroenteritis", "viral gastroenteritis", "norovirus", "norwalk virus", "calicivirus", "rotavirus",
  "reovirus", "reoviruses", "adenovirus", "astrovirus",
  "gram stain", "giemsa stain", "warthin starry stain", "histopathology", "histology", "biopsy",
  "endoscopy", "gastroscopy", "colonoscopy", "urease test", "urea breath test", "rapid urease test",
  "stool antigen test", "antigen test", "serology", "immunohistochemistry", "immunohistological",
  "western blot", "flow cytometry", "chemiluminescence", "polymerase chain reaction", "cell culture",
  "cytopathic effect", "antibody titer", "culture media", "culture medium", "chocolate agar",
  "thayer martin agar", "gram negative", "gram positive", "microaerophile", "urease", "oxidase",
  "flagellum", "motility", "spore",
  // Malabsorption
  "coeliac disease", "celiac disease", "gluten", "gliadin", "tropical sprue", "malabsorption",
  "villous atrophy", "crypt hyperplasia", "intestinal biopsy", "duodenal biopsy", "jejunal biopsy",
  "irritable bowel syndrome", "inflammatory bowel disease", "ulcerative colitis", "crohn disease",
  "lactase deficiency", "bile acid malabsorption", "fecal fat", "steatorrhea",
  // Immune system, which several lectures lean on
  "thymus", "thymic epithelium", "bone marrow", "apoptosis", "thymic selection", "central tolerance",
  "self antigen", "major histocompatibility complex", "t cell receptor", "b cell receptor",
  "regulatory t cells", "helper t cells", "cytotoxic t cells", "natural killer cells",
  "antigen presenting cell", "lymph node", "lymphoid follicle", "germinal center", "peripheral tolerance",
  "clonal selection", "immunoglobulin", "antibody class switching", "complement system", "cytokine",
  "chemokine", "interferon", "interleukin", "toll like receptor", "phagocytosis", "opsonization",
  "extravasation", "diapedesis", "granuloma", "abscess", "necrosis", "ischemia", "infarction",
  "edema", "fibrosis", "metaplasia", "dysplasia", "neoplasia", "lymphocyte", "t lymphocyte", "t cell",
  "b lymphocyte", "b cell", "nk cell", "plasma cell", "dendritic cell", "macrophage", "neutrophil",
  "eosinophil", "basophil", "monocyte", "platelet", "red blood cell", "white blood cell",
  // General medicine that shows up in these lectures
  "pneumonia", "bronchopneumonia", "otitis media", "encephalitis", "meningitis", "myocarditis",
  "pericarditis", "acute renal failure", "chronic kidney disease", "nephrotic syndrome",
  "nephritic syndrome", "glomerulonephritis", "heart failure", "myocardial infarction", "diabetes mellitus",
  "oral rehydration", "barrett esophagus", "intestinal metaplasia", "goblet cells", "paneth cells",
  "squamous epithelium", "columnar epithelium", "esophageal varices", "achalasia", "hiatal hernia",
  "reflux esophagitis", "candida esophagitis", "infectious esophagitis", "thyroid", "adrenal", "pituitary",
  "kidney", "liver", "spleen", "lung", "alveoli", "glomerulus", "nephron", "synapse",
  "myelin", "axon", "ventricle", "atrium", "aorta", "coronary artery", "pulmonary artery", "bronchi",
  "pancreas", "thyroid gland", "pituitary gland", "hypothalamus", "cerebellum", "hippocampus",
  "receptor", "enzyme", "hormone", "antibody", "antigen", "fever", "rash", "papule", "pustule",
  "vesicle", "bulla", "nodule", "polyp", "ulcer", "cyanosis", "clubbing", "pallor",
  "petechiae", "purpura", "goiter", "nystagmus", "strabismus", "ptosis", "papilledema", "retinopathy",
  "xanthoma", "xanthelasma", "arcus senilis",
  // Viruses
  "measles virus", "paramyxovirus", "herpesvirus", "herpes simplex virus", "varicella zoster virus",
  "coxsackie virus", "enterovirus", "cytomegalovirus", "epstein barr virus", "varicella", "rubella",
  "mumps", "measles", "chickenpox", "shingles", "herpes zoster", "hand foot mouth disease",
  "herpangina", "conjunctivitis", "coryza", "koplik spots", "rose spot",
  "cherry red spot", "cotton wool spot", "bitot spot", "janeway lesion", "osler node", "roth spot",
  "butterfly rash", "malar rash", "heliotrope rash", "target lesion", "erythema migrans",
  "dorsal root ganglia", "tzanck smear", "multinucleated giant cells", "subacute sclerosing panencephalitis",
].sort((a, b) => b.length - a.length);

/** Acronyms that Commons knows under a spelled-out name. */
const ACRONYM_EXPANSION: Record<string, string> = {
  "tcr": "t cell receptor",
  "bcr": "b cell receptor",
  "mhc": "major histocompatibility complex",
  "hla": "human leukocyte antigen",
  "mhc ii": "mhc class ii",
  "cd4": "cd4 t cell",
  "cd8": "cd8 t cell",
  "cd25": "cd25 interleukin 2 receptor",
  "foxp3": "foxp3",
  "ctla": "ctla-4",
  "il2": "interleukin 2",
  "il10": "interleukin 10",
  "tgf": "transforming growth factor beta",
  "ifn": "interferon",
  "tnf": "tumor necrosis factor",
  "nfkb": "nf kappa b",
  "jak": "jak stat signaling",
  "stat": "stat signaling",
  "pcr": "polymerase chain reaction",
  "rna": "rna",
  "dna": "dna",
  "atp": "atp",
  "nad": "nad",
  "amp": "amp",
  "p53": "p53",
  "ki67": "ki-67",
  "ag": "antigen",
};

/**
 * Organisms that must not appear unless the slide mentions them.
 *
 * Each entry is a group of the ways the same organism is written, so "H. pylori" on the slide
 * still allows a file titled "Helicobacter pylori".
 */
const ORGANISM_GROUPS: string[][] = [
  ["helicobacter", "pylori"],
  ["candida"],
  ["herpes", "herpesviruses"],
  ["cytomegalovirus"],
  ["hiv"],
  ["tuberculosis"],
  ["zika"],
  ["covid"],
  ["ebola"],
  ["influenza"],
  ["malaria"],
  ["syphilis"],
  ["toxoplasmosis"],
  ["dengue"],
  ["chikungunya"],
  ["listeria"],
  ["rubella"],
  ["varicella"],
  ["mumps"],
  ["norovirus", "norwalk"],
  ["coxsackie"],
  ["measles", "paramyxovirus"],
  ["rotavirus"],
  // Other common pathogens: a slide about one bacterium must not show another one's picture.
  ["aeromonas", "salmonella", "vibrio", "campylobacter", "clostridium", "escherichia", "staphylococcus",
    "streptococcus", "enterococcus", "pseudomonas", "klebsiella", "shigella", "giardia", "entamoeba",
    "cryptosporidium", "lactobacillus", "mycobacterium", "leptospira", "treponema", "borrelia",
    "legionella", "brucella", "anthrax", "cholera", "typhoid", "botulinum", "tetanus",
    "herpes simplex", "varicella zoster", "human immunodeficiency", "hepatitis", "influenza",
    "coronavirus", "adenovirus", "respiratory syncytial", "parainfluenza", "mumps", "rubella",
    "papillomavirus", "arbovirus", "dengue", "zika", "chikungunya", "west nile", "yellow fever",
    "rabies", "ebola", "marburg", "lassa", "hantavirus", "hantavirus", "cricetovirus", "poxvirus",
    "mpox", "monkeypox", "smallpox", "bacillus anthracis", "cholerae", "typhimurium", "coli"],
];

/** Commons noise: everyday pictures that share a word with a medical topic. */
const NON_MEDICAL = [
  "cello", "violin", "guitar", "composer", "orchestra", "sheet music", "stock photo", "watermark",
  "shutterstock", "getty images", "screenshot", "screen shot", "software", "step by step", "tutorial",
  "cow", "cattle", "giving birth", "orthopedic cast", "wedding", "recipe", "cooking", "fashion",
  "poster", "album cover", "movie poster", "cartoon", "meme", "graph", "graphique", "statistic",
  "census", "atlas", "infographic", "timeline", "monument", "memorial", "cemetery", "grave",
  "hamburger", "fries", "restaurant", "diner", "cafe", "bathroom sign", "toilet sign",
  "book signing", "title signing", "memoir",
];

/** Named organisms with the spelling Commons actually knows. */
const ORGANISM_ALIAS: Record<string, string> = {
  "h pylori": "helicobacter pylori",
  "hpylori": "helicobacter pylori",
  "coeliac disease": "coeliac disease",
  "celiac disease": "coeliac disease",
};

/**
 * Search-friendly medical nouns. A point whose own concept has no picture on Commons
 * ("anergy", "FOXP3") still gets relevant pictures from the cell, organ or molecule it is about.
 */
const CORE_NOUNS = [
  "lymphocyte", "t cell", "t lymphocyte", "b cell", "b lymphocyte", "nk cell", "plasma cell",
  "dendritic cell", "macrophage", "neutrophil", "eosinophil", "monocyte", "platelet",
  "red blood cell", "white blood cell", "thymus", "bone marrow", "lymph node", "spleen", "liver",
  "kidney", "lung", "heart", "brain", "stomach", "intestine", "mucosa", "epithelium",
  "apoptosis", "necrosis", "inflammation", "antibody", "antigen", "cytokine", "receptor",
  "chromosome", "nucleus", "mitochondria", "ribosome", "membrane", "pathway", "gene", "genome",
];

/** Words that are only ever the tail of a longer name and mean nothing on their own. */
const FRAGMENT = new Set([
  "pylori", "virus", "viruses", "bacterium", "bacillus", "bacilli", "coccus", "cocci", "syndrome",
  "disease", "disorder", "infection", "cell", "cells", "body", "system", "acid", "enzyme", "protein",
  "receptor", "antigen", "antibody", "pathway", "process", "structure", "tissue", "tissues",
]);

/**
 * Every medical word the curated phrases contain.
 *
 * A concept is only worth searching when at least one of its words is a word medicine uses.
 * Without this, a slide that emphasises "clustering of infection" would ask Commons for
 * "clustering" and get pictures of clustered data points.
 */
const MEDICAL_VOCAB = new Set(
  CURATED.flatMap((phrase) => phrase.split(" ")).concat(CORE_NOUNS.flatMap((phrase) => phrase.split(" ")))
    .filter((word) => word.length >= 3 && !WEAK.has(word) && !FURNITURE.has(word)),
);

/** Light stemming: enough to match Barrett/Barretts and metaplasia/metaplastic without a dictionary. */
const stem = (word: string) => (word.length >= 7 ? word.slice(0, 7) : word);
const sameWord = (a: string, b: string) =>
  a === b || a + "s" === b || b + "s" === a ||
  (a.length >= 4 && b.length >= 4 && stem(a) === stem(b)) ||
  (a.length >= 6 && b.length >= 6 && Math.abs(a.length - b.length) <= 3 && (b.startsWith(a) || a.startsWith(b)));

function includesPhrase(text: string, phrase: string): boolean {
  const hay = tokens(text);
  const needle = tokens(phrase);
  if (!needle.length || needle.length > hay.length) return false;
  for (let i = 0; i <= hay.length - needle.length; i++) {
    if (needle.every((word, j) => sameWord(word, hay[i + j]))) return true;
  }
  return false;
}

/**
 * The words a file title has to carry for the picture to be about this concept.
 *
 * Furniture, picture-kind words and everyday words never count: "heme structure" is anchored on
 * "heme", and "aminolevulinic acid" is anchored on "aminolevulinic" rather than on "acid".
 */
function anchorsOf(phrase: string): string[] {
  const content = distinct(tokens(phrase).filter((w) => !FURNITURE.has(w) && !MODIFIERS.has(w) && !WEAK.has(w)));
  const specific = content.filter((w) => w.length >= 5);
  const usable = specific.length ? specific : content.filter((w) => w.length >= 4);
  return usable.slice(0, 3);
}

/** The spelling Commons uses for a named organism ("h pylori" -> "helicobacter pylori"). */
function expandAlias(phrase: string): string {
  const text = normalized(phrase);
  const alias = Object.keys(ORGANISM_ALIAS).find((key) => text === key || text.startsWith(key + " ") || text.endsWith(" " + key));
  if (!alias) return phrase;
  const rest = alias === text ? "" : text.replace(alias, "").trim();
  return [ORGANISM_ALIAS[alias], ...rest.split(" ")].filter(Boolean).join(" ");
}

/** A concept is worth searching when it is a phrase medicine actually uses. */
function isUsableConcept(phrase: string): boolean {
  if (!phrase || phrase.split(" ").length > 4) return false;
  const words = tokens(phrase);
  if (!words.length) return false;
  if (words.every((w) => PROCESS.has(w) || FURNITURE.has(w) || WEAK.has(w))) return false;
  const anchors = anchorsOf(phrase);
  if (!anchors.length) return false;
  if (!anchors.some((w) => w.length >= 5 || MED_SUFFIX.test(w) || ENZYME_SUFFIX.test(w))) return false;
  // The concept must be made of medical words: a curated phrase, a medical ending, or a medical noun.
  const medical = words.some((w) => MEDICAL_VOCAB.has(w) || MED_SUFFIX.test(w) || ENZYME_SUFFIX.test(w));
  return medical;
}

/** Clean a raw phrase into something searchable: drop brackets, glue words and lecture furniture. */
function cleanPhrase(raw: string): string {
  const text = raw.replace(/\([^)]*\)/g, " ").replace(/\[[^\]]*\]/g, " ").replace(/["“”]/g, " ");
  let words = normalized(text).split(" ").filter(Boolean);
  // "H. pylori" is one organism: give it the spelling Commons knows before anything is dropped.
  const alias = Object.keys(ORGANISM_ALIAS).find((key) => {
    const keyWords = key.split(" ");
    return keyWords.every((word, index) => words[index] === word || (keyWords.length === 1 && words[0]?.startsWith(word)));
  });
  if (alias) {
    const aliasWords = ORGANISM_ALIAS[alias].split(" ");
    const consumed = alias.split(" ").length;
    words = [...aliasWords, ...words.slice(consumed)];
  }
  // A single Latin letter is an initial ("H. pylori"), not a word; Greek letters such as δ are not.
  words = words.filter((w) => !(w.length === 1 && /^[a-z]$/.test(w)));
  words = words.filter((w) => !STOPWORDS.has(w) && !FURNITURE.has(w));
  return words.join(" ");
}

/** The named product of a reaction in the sentence ("...to form porphobilinogen" -> "porphobilinogen"). */
function productPhrase(source: string): string {
  const m = source.match(/\b(?:to form|formation of|synthesis of|produces?|producing|generating|generates?|generated from|made of|composed of|consists? of)\s+([^.,;:\n]+)/i);
  if (!m) return "";
  const cut = m[1].split(/\s+(?:by|which|that|through|via|releasing|linked)\b/i)[0];
  const phrase = cleanPhrase(cut).split(" ").slice(0, 4).join(" ");
  return phrase && isUsableConcept(phrase) ? phrase : "";
}

/** A named enzyme in the sentence ("catalyzed by ALA dehydratase" -> "ala dehydratase"). */
function enzymePhrase(source: string): string {
  const m = source.match(/\b((?:[A-Z]{2,}|[A-Z][a-z]+)(?:\s+(?:[A-Z][A-Za-z0-9\-]*|[a-z]+)){0,2}\s+(?:[Ss]ynthase|[Ss]ynthetase|[Dd]ehydrogenase|[Dd]ecarboxylase|[Cc]arboxylase|[Kk]inase|[Pp]hosphatase|[Tt]ransferase|[Rr]eductase|[Oo]xidase|[Hh]ydrolase|[Ii]somerase|[Mm]utase|[Ll]igase|[Dd]ehydratase|[Pp]olymerase|[Tt]ranscriptase|[Pp]rotease|[Nn]uclease|[Hh]elicase))\b/);
  if (!m) return "";
  const phrase = cleanPhrase(m[1]);
  return phrase && isUsableConcept(phrase) ? phrase : "";
}

/** The product a slide heading names ("Formation of porphobilinogen" -> "porphobilinogen"). */
function headingProduct(context: string): string {
  const m = context.replace(/\([^)]*\)/g, " ").match(/\b(?:formation|synthesis|biosynthesis)\s+of\s+([^\n:]+)/i);
  if (!m) return "";
  const phrase = cleanPhrase(m[1]).split(" ").slice(0, 3).join(" ");
  return phrase && isUsableConcept(phrase) ? phrase : "";
}

/** Acronyms are strong search words ("MHC", "TCR", "FOXP3") and Commons has diagrams for them. */
function acronymPhrase(source: string): string {
  const found = distinct(rawTokens(source).filter((word) => /^[A-Z][A-Z0-9]{1,7}$/.test(word) && word.length <= 8));
  const useful = found.filter((word) => !/^(?:I|II|III|IV|VI|VII|VIII|IX|X|AND|OR|THE|A|AN|CD)$/.test(word));
  const pick = useful[0] ?? "";
  if (!pick) return "";
  const lower = pick.toLowerCase();
  return ACRONYM_EXPANSION[lower] ?? lower;
}

/**
 * Curated phrases the context names, earliest mention first.
 *
 * The context is the slide heading followed by the lecture title. A phrase the slide heading
 * names ("H. pylori") describes the point far better than the lecture-wide one ("gastroenteritis"),
 * so the order of the match decides the order of the concepts.
 */
function curatedInContext(context: string): string[] {
  const text = normalized(context);
  const hits: { phrase: string; at: number }[] = [];
  for (const phrase of CURATED) {
    const at = text.indexOf(phrase);
    if (at >= 0) hits.push({ phrase, at });
  }
  hits.sort((a, b) => a.at - b.at || b.phrase.length - a.phrase.length);
  return hits.map((hit) => expandAlias(normalized(hit.phrase)));
}

/**
 * Concepts named by the slide heading.
 *
 * Only medical phrases count: a heading such as "Culture conditions & use" says nothing, while
 * "H. pylori: Diagnosis" names the organism the slide is about.
 */
function headingConcepts(context: string): string[] {
  if (!context) return [];
  const out: string[] = [];
  const product = headingProduct(context);
  if (product) out.push(product);
  for (const phrase of curatedInContext(context)) if (!out.includes(phrase)) out.push(phrase);
  return out;
}

/** Named organisms and viruses, which take priority over the plain wording of a heading. */
function namedSyndrome(text: string): string {
  if (includesPhrase(text, "barrett")) return "barrett esophagus";
  if (includesPhrase(text, "mallory") || includesPhrase(text, "mucosal tear")) return "mallory weiss tear";
  if (includesPhrase(text, "achalas")) return "achalasia";
  if (includesPhrase(text, "zenker")) return "zenker diverticulum";
  if (includesPhrase(text, "hiatal hernia")) return "hiatal hernia";
  if (includesPhrase(text, "coeliac") || includesPhrase(text, "celiac")) return "coeliac disease";
  if (includesPhrase(text, "norwalk")) return "norovirus";
  if (includesPhrase(text, "shingles") || includesPhrase(text, "herpes zoster")) return "herpes zoster";
  return "";
}

export type ImageConcept = {
  /** The phrase Commons is asked for. */
  phrase: string;
  /** Words a file title has to carry for the picture to be about this concept. */
  anchors: string[];
  /** The queries for this concept, most specific first. */
  queries: string[];
  /** True when this concept widens the point rather than being the point itself. */
  related: boolean;
  /** Why this concept was chosen; it sets the order concepts are tried in. */
  kind: "point" | "related";
};

export type ImageSearchPlan = {
  /** The concept the point is about. */
  display: string;
  /** Search phrases, most specific first. */
  queries: string[];
  /** Anchors of the display concept. */
  required: string[];
  /** How many anchors a candidate may miss. */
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

/**
 * The concept this point is about.
 *
 * A sentence that names its own subject ("...to form porphobilinogen") speaks for itself.
 * A meta sentence ("This is the first step", "It occurs in mitochondria") is about the slide's
 * subject, so the heading decides.
 */
export function imageTopic(source: string, emphasis: string[] = [], context = ""): string {
  const text = normalized(source);
  const scope = `${text} ${normalized(context)}`;

  const syndrome = namedSyndrome(scope);
  if (syndrome) return syndrome;
  if (/\btzanck\b/i.test(text)) return "tzanck smear";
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
  if (/\bmultinucleated giant cells?\b/i.test(text)) return "multinucleated giant cells";
  if (/\bpolymerase chain reaction\b|\bpcr\b/i.test(text)) return "polymerase chain reaction";
  if (/\bcell culture\b|virus isolation/i.test(text)) return "cell culture";
  if (/\bcytopathic effect/i.test(text)) return "cytopathic effect";
  if (/antibody titer/i.test(text)) return "antibody titer";

  // A structure or genome sentence needs a diagram of that virus, not a portrait of the disease.
  if (/\b(?:structur|genome|polymerase|icosahedral|capsid|nucleocapsid|envelope|tegument|virion|replication)\w*/i.test(text)) {
    const virus = includesPhrase(scope, "measles") || includesPhrase(scope, "paramyxovirus") ? "measles virus"
      : includesPhrase(scope, "coxsackie") ? "coxsackie virus"
        : includesPhrase(scope, "rotavirus") ? "rotavirus"
          : includesPhrase(scope, "norovirus") || includesPhrase(scope, "norwalk") ? "norovirus"
            : includesPhrase(scope, "enterovirus") ? "enterovirus"
              : includesPhrase(scope, "varicella") ? "varicella zoster virus"
                : includesPhrase(scope, "herpes") ? "herpes simplex virus" : "";
    if (virus) {
      if (/\bgenome\b/i.test(text)) return `${virus} genome`;
      if (/replicat/i.test(text)) return `${virus} replication`;
      return `${virus} structure`;
    }
  }

  // The point names its own product or its own enzyme: that is the most specific thing it says.
  const product = productPhrase(source);
  if (product) return product;

  const enzyme = enzymePhrase(source);
  if (enzyme) return enzyme;

  // The slide's own subject: a "Formation of X" heading names what the slide is about.
  const heading = headingProduct(context);
    histo,
  if (heading) return heading;

  // A curated medical phrase the sentence itself names.
  for (const phrase of CURATED) if (includesPhrase(text, phrase)) return expandAlias(normalized(phrase));

  // An acronym the sentence names.
  const acronym = acronymPhrase(source);
  if (acronym && isUsableConcept(acronym)) return acronym;

  // A medical term the slide emphasised and that the sentence actually mentions.
  for (const term of emphasis) {
    const phrase = cleanPhrase(term);
    if (phrase && isUsableConcept(phrase) && includesPhrase(text, phrase)) return phrase;
  }

  // A disease or finding named in the sentence.
  for (const word of tokens(text)) {
    if (MED_SUFFIX.test(word) && !WEAK.has(word) && !FURNITURE.has(word) && !PROCESS.has(word)) return word;
  }

  // Last resort: a curated phrase the slide heading names.
  const contextPhrases = curatedInContext(context);
  if (contextPhrases.length) return contextPhrases[0];

  return "";
}

/** Widened variants of a concept: "acute intermittent porphyria" also answers to "porphyria". */
function widenings(phrase: string): string[] {
  const out: string[] = [];
  if (!phrase) return out;
  const words = phrase.split(" ");
  const withoutNarrowing = words.filter((w) => !NARROWING.has(w)).join(" ");
  if (withoutNarrowing && withoutNarrowing !== phrase) out.push(withoutNarrowing);
  // The head noun on its own, but never a fragment of a multi-word name ("pylori", "hcv").
  const head = words[words.length - 1];
  if (words.length > 1 && head && !WEAK.has(head) && head.length >= 5 && !FRAGMENT.has(head)) out.push(head);
  return out;
}

/**
 * Search phrases for one concept.
 *
 * Commons has no idea what "δ aminolevulinic acid" is, but it knows "aminolevulinic acid", and it
 * knows nothing about "gastritis viral gastroenteritis" but plenty about "gastroenteritis". So the
 * concept is searched as written, without its Greek letters, and then by its most distinctive word.
 */
export function queryVariants(phrase: string): string[] {
  const out: string[] = [];
  const add = (value: string) => {
    const trimmed = value.replace(/\s+/g, " ").trim();
    if (trimmed.length >= 4 && !out.includes(trimmed)) out.push(trimmed);
  };
  add(phrase);
  const plain = phrase.replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
  const withoutGreek = plain.replace(/[\u0370-\u03ff]+/gu, " ").replace(/\s+/g, " ").trim();
  add(withoutGreek);
  const anchors = anchorsOf(phrase);
  if (anchors.length) add(anchors[0]);
  return out.slice(0, 3);
}

/** Build the complete search plan once, so every query uses the same relevance rules. */
export function imageSearchPlan(source: string, emphasis: string[] = [], context = "", mechanism = "", siblings: string[] = []): ImageSearchPlan {
  const text = normalized(source);
  const display = imageTopic(source, emphasis, context);
  const heading = headingConcepts(context);

  const concepts: ImageConcept[] = [];
  const addConcept = (phrase: string, related: boolean, kind: ImageConcept["kind"]) => {
    if (!phrase || concepts.some((c) => c.phrase === phrase)) return;
    const anchors = anchorsOf(phrase);
    if (!anchors.length) return;
    concepts.push({ phrase, anchors, queries: queryVariants(phrase), related, kind });
  };

  // 1. The point itself.
  addConcept(display, false, "point");
  // 2. The enzyme or product the sentence names.
  const enzyme = enzymePhrase(source);
  if (enzyme) addConcept(enzyme, true, "related");
  const product = productPhrase(source);
  if (product) addConcept(product, true, "related");
  // 3. Other medical phrases the sentence names.
  for (const phrase of CURATED) if (includesPhrase(text, phrase)) addConcept(expandAlias(normalized(phrase)), true, "related");
  for (const term of emphasis) {
    const phrase = cleanPhrase(term);
    if (phrase && isUsableConcept(phrase) && includesPhrase(text, phrase)) addConcept(phrase, true, "related");
  }
  // 4. The slide's own concepts, then the widening of both.
  for (const phrase of heading) addConcept(phrase, true, "related");
  for (const phrase of widenings(display)) addConcept(phrase, true, "related");
  for (const phrase of widenings(headingProduct(context))) addConcept(phrase, true, "related");
  // 5. What the neighbouring points of the same slide are about.
  for (const sibling of siblings) {
    const phrase = imageTopic(sibling, emphasis, context);
    if (phrase) addConcept(phrase, true, "related");
  }
  // 6. Last resort: the cell, organ or molecule this point is actually about.
  for (const noun of CORE_NOUNS) if (includesPhrase(text, noun) || includesPhrase(context, noun)) addConcept(noun, true, "related");

  const required = display ? anchorsOf(display) : [];
  const minRequired = required.length <= 1 ? required.length : Math.max(1, required.length - 1);

  const queries: string[] = [];
  const pushQuery = (query: string) => { if (query.length >= 3 && !queries.includes(query)) queries.push(query); };
  for (const concept of concepts) for (const query of concept.queries) pushQuery(query);
  // A location point ("It occurs in mitochondria") needs the topic pictured in that compartment.
  const location = ["mitochondria", "cytosol", "cytoplasm", "nucleus", "bone marrow", "liver", "spleen", "kidney"]
    .find((word) => includesPhrase(text, word) && !includesPhrase(display, word));
  if (display && location) pushQuery(`${display} ${location}`);

  const preferred = distinct([...tokens(display), ...tokens(context), ...tokens(mechanism)])
    .filter((word) => word.length >= 3 && !FURNITURE.has(word) && !PROCESS.has(word))
    .slice(0, 18);

  const blocked = new Set(NON_MEDICAL);
  // An organism is blocked unless the slide mentions it in any of its spellings.
  for (const group of ORGANISM_GROUPS) {
    if (group.some((organism) => includesPhrase(text, organism) || includesPhrase(context, organism))) continue;
    for (const organism of group) blocked.add(organism);
  }

  return {
    display,
    queries: queries.slice(0, 8),
    required,
    minRequired,
    preferred,
    blocked: [...blocked],
    evidence: text,
    concepts: concepts.slice(0, 8),
  };
}

/** Up to eight distinct, specific search terms from one sentence and its slide heading. */
export function imageQueries(source: string, emphasis: string[] = [], mechanism = "", context = ""): string[] {
  return imageSearchPlan(source, emphasis, context, mechanism).queries;
}
