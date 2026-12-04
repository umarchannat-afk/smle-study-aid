const normalized = (s: string) => s.toLowerCase().replace(/['’]s\b/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const TOKEN = /[\p{L}\p{N}]+/gu;

/** Words that describe the lecture/card rather than the medical point. */
const GENERIC = new Set(("about after also among and approach are because block causes checklist clinical complication complications diagnosis disease diseases disorder disorders during each esophageal esophag esophagus explanations features findings for from general genome histology how in including introduction laboratory lecture management medical medicine microscopic morphology mucosa notes of on organ overview part pathogenesis pathophysiology pathology patient patients physiology problem properties replication review slide slides smle structure study summary tear the their them there these they this those through tissue to treatment types what when where which why with your group specific part section chapter type types classification mechanism").split(" "));

/** Broad headings like "Lacerations" must not outrank a specific lesion named in the sentence. */
const HEADING_CATEGORIES = new Set(["laceration", "lacerations", "lesion", "lesions", "ulcer", "ulcers", "tumor", "tumors", "cancer", "cancers", "infection", "infections", "inflammation", "obstruction", "bleeding", "hemorrhage", "injury", "injuries", "abnormality", "abnormalities", "defect", "defects"]);

/** A visual finding too broad to search alone ("rash"); pair it with the page disease. */
const GENERIC_VISUAL = new Set(["rash", "fever", "cough", "vesicles", "giant cells", "multinucleated giant cells"]);

/** Curated medical noun phrases. Longer phrases are matched first, so a specific lesion beats a generic structure. */
const CONCEPTS = [
  "barrett esophagus", "intestinal metaplasia", "gastric intestinal metaplasia", "squamous metaplasia", "columnar metaplasia",
  "metaplastic mucosa", "goblet cells", "squamous epithelium", "columnar epithelium", "gastroesophageal junction",
  "esophagogastric junction", "lower esophageal sphincter", "upper esophageal sphincter", "esophageal mucosa", "gastric mucosa",
  "squamous mucosa", "columnar mucosa", "esophageal varices", "mallory weiss", "mallory-weiss tear", "eosinophilic esophagitis",
  "reflux esophagitis", "candida esophagitis", "herpes esophagitis", "cytomegalovirus esophagitis", "infectious esophagitis",
  "achalasia", "zenker diverticulum", "hiatal hernia", "esophageal web", "plummer vinson", "esophageal atresia",
  "tracheoesophageal fistula", "esophageal cancer", "esophageal adenocarcinoma", "squamous cell carcinoma", "dysphagia",
  "odynophagia", "hematemesis", "melena", "heartburn", "regurgitation", "globus", "pneumonia", "norovirus", "oral rehydration",
  "cherry red spot", "cherry-red spot", "cotton wool spot", "koplik spot", "koplik spots", "bitot spot", "rose spot",
  "janeway lesion", "osler node", "roth spot", "splinter hemorrhage", "butterfly rash", "malar rash", "heliotrope rash",
  "target lesion", "erythema migrans", "xanthoma", "xanthelasma", "kayser fleischer ring", "arcus senilis", "pitting edema",
  "clubbing", "cyanosis", "jaundice", "pallor", "purpura", "petechiae", "goiter", "nystagmus", "strabismus", "ptosis",
  "papilledema", "retinopathy", "alveoli", "glomerulus", "nephron", "synapse", "myelin", "axon", "ventricle", "atrium",
  "aorta", "coronary artery", "pulmonary artery", "bronchi", "hepatic", "pancreas", "thyroid", "adrenal", "pituitary",
  "hypothalamus", "cerebellum", "hippocampus", "cortex", "receptor", "enzyme", "channel", "transporter", "hormone",
  "antibody", "antigen", "inflammation", "fibrosis", "necrosis", "apoptosis", "ischemia", "infarction", "edema",
  "pneumonia", "bronchopneumonia", "otitis media", "encephalitis", "meningitis", "myocarditis", "pericarditis",
  "pleurodynia", "herpangina", "hand foot mouth", "hand foot and mouth", "maculopapular rash", "koplik spots",
  "conjunctivitis", "coryza", "vesicles", "dorsal root ganglia",
  "subacute sclerosing panencephalitis", "sspe", "stillbirth", "paralysis", "rash", "cough", "fever",
  "kawasaki disease", "erythema infectiosum", "fifth disease", "scarlet fever", "roseola infantum",
  "rubella", "varicella", "mumps", "measles", "hand foot mouth disease", "pleurodynia", "herpangina",
  "measles virus", "paramyxovirus", "herpesvirus", "herpesviruses", "varicella zoster virus", "coxsackie virus",
  "enterovirus", "cytomegalovirus", "epstein barr virus", "cell culture", "polymerase chain reaction", "pcr",
  "serology", "antibody titer", "cytopathic effect", "cytopathic effects",
].sort((a, b) => b.length - a.length);

/** Blocks Commons noise and organisms that this particular slide did not mention. */
const NON_MEDICAL = ["cello", "violin", "guitar", "composer", "orchestra", "sheet music", "stock photo", "watermark", "shutterstock", "getty images"];
const ORGANISMS = ["helicobacter", "pylori", "candida", "herpes", "herpesviruses", "cytomegalovirus", "hiv", "tuberculosis", "zika", "covid", "ebola", "influenza", "malaria", "syphilis", "toxoplasmosis", "dengue", "chikungunya", "listeria", "rubella", "varicella", "mumps"];

/** Virus-family names are the best topic for structure/genome sentences. */
// Family/genus names (paramyxovirus, herpesvirus, enterovirus) are not
// separate diseases; only specific disease viruses count for an overview.
const DISEASE_VIRUSES = new Set(["measles virus", "varicella zoster virus", "coxsackie virus", "cytomegalovirus", "epstein barr virus"]);
const VIRUS_TERMS = new Set(["measles virus", "paramyxovirus", "herpesvirus", "herpesviruses", "varicella zoster virus", "coxsackie virus", "enterovirus", "cytomegalovirus", "epstein barr virus"]);
const EXFOLIATIVE = ["exfoliation", "exfoliative"];

const MED = /\b[a-z]+(?:itis|osis|emia|aemia|onia|lysis|oma|pathy|plasia|virus|viruses|bacter\w*|coccus|cocci|ectomy|algia|uria|penia|cytosis|megaly|trophy|rrhea|rrhoea)\b/;
const STRUCT = /\b([a-z]+ (?:cells?|junctions?|glands?|villi|epithelium|mucosa|layer|ducts?|arter(?:y|ies)|veins?|nerves?|muscles?|membranes?|crypts?|lymphocytes?|receptors?))\b/g;

const tokens = (text: string) => (text.toLowerCase().match(TOKEN) ?? []);
const distinct = (list: string[]) => [...new Set(list.filter(Boolean))];

/** Light stemming: enough to match Barrett/Barretts and metaplasia/metaplastic without a dictionary. */
const stem = (word: string) => (word.length >= 7 ? word.slice(0, 7) : word);
const sameWord = (a: string, b: string) => a === b || a + "s" === b || b + "s" === a || (a.length >= 4 && b.length >= 4 && stem(a) === stem(b)) || (a.length >= 5 && b.length >= 5 && (b.startsWith(a) || a.startsWith(b)));

function includesPhrase(text: string, phrase: string): boolean {
  const hay = tokens(text);
  const needle = tokens(phrase);
  if (!needle.length || needle.length > hay.length) return false;
  for (let i = 0; i <= hay.length - needle.length; i++) {
    if (needle.every((word, j) => sameWord(word, hay[i + j]))) return true;
  }
  return false;
}

function specificTokens(text: string): string[] {
  return distinct(tokens(text).filter((word) => word.length >= 3 && !GENERIC.has(word)));
}

/** The page heading is useful only when it names a specific disease/lesion, not "Diseases of Esophagus Overview". */
export function contextPhrase(context: string): string {
  const clean = normalized(context)
    .replace(/^(?:the )?(?:diseases?|disorders?|conditions?) (?:of|in) /, "")
    .replace(/^\s*\d+[\s.:)-]+/, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(?:complications?|clinical findings?|pathogenesis|pathophysiology|diagnosis|laboratory diagnosis|treatment|management|summary|overview|introduction|notes?|case problem|specific diseases?|properties|immunity|structure|morphology|replication|classification|genome|characteristics|mechanism)\b/g, " ")
    .replace(/^\s*\d+[\s.:)-]+/, "")
    .replace(/\b(?:and|of|the|to)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean || clean.split(" ").length > 6) return "";
  return specificTokens(clean).length ? clean : "";
}

function syndrome(text: string): string {
  const has = (root: string) => text.includes(root);
  if (includesPhrase(text, "barrett")) return "barrett esophagus";
  if (has("metaplast") && has("squamous") && (has("columnar") || has("gastric")) && (has("esophag") || has("junction"))) return "barrett esophagus";
  if (has("eosinophil") && has("esophag")) return "eosinophilic esophagitis";
  if (has("mallory") || includesPhrase(text, "mucosal tear") || includesPhrase(text, "esophageal tear")) return "mallory-weiss tear";
  if ((has("varices") || has("varix")) && has("esophag")) return "esophageal varices";
  if (has("achalasia")) return "achalasia";
  if (has("zenker")) return "zenker diverticulum";
  if (has("hiatal") && has("hernia")) return "hiatal hernia";
  if (has("plummer") && has("vinson")) return "plummer-vinson syndrome";
  if (has("esophag") && has("atresia")) return "esophageal atresia";
  if (has("esophag") && has("candida")) return "candida esophagitis";
  if (has("esophag") && (has("herpes") || has("cytomegalovirus") || has("cmv"))) return "infectious esophagitis";
  return "";
}

/** A concise, slide-specific caption. Curated disease phrases beat generic anatomy. */
export function imageTopic(source: string, emphasis: string[], context = ""): string {
  const text = normalized(source);
  const heading = contextPhrase(context);
  const named = syndrome(text);
  if (named) return named;

  // Zoster/shingles images usually say "herpes zoster"; do not let the generic
  // "herpes" block discard them.
  if (text.includes("shingles") || (text.includes("zoster") && !text.includes("varicella"))) return "herpes zoster";
  if (/\btzanck\b/i.test(text)) return "tzanck smear";
  if (/\bmultinucleated giant cells?\b/i.test(text)) return "multinucleated giant cells";

  // Diagnostic tests are specific images, not pictures of the virus replicating.
  if (/\bpcr\b|polymerase chain reaction/i.test(text)) return "polymerase chain reaction";
  if (/\bcell culture|virus isolation/i.test(text)) return "cell culture";
  if (/\bcytopathic effect/i.test(text)) return "cytopathic effects";
  if (/antibody titer/i.test(text)) return "antibody titer";
  if (/\bserology\b/i.test(text)) return "serology";

  // A structure/genome sentence needs a diagram or electron micrograph, not a
  // random clinical photo of the same virus.
  if (/\b(?:structur|genome|polymerase|icosahedral|capsid|nucleocapsid|envelope|tegument|virion|replication)\w*/i.test(text)) {
    const virus = includesPhrase(text, "herpes") || includesPhrase(heading, "herpes")
      ? "herpesvirus"
      : includesPhrase(text, "measles") || includesPhrase(heading, "measles")
        ? "measles virus"
        : includesPhrase(text, "coxsackie") || includesPhrase(heading, "coxsackie")
          ? "coxsackie virus"
          : includesPhrase(text, "enterovirus") || includesPhrase(heading, "enterovirus")
            ? "enterovirus"
            : includesPhrase(text, "varicella") ? "varicella zoster virus" : "";
    if (virus) {
      if (/\bgenome\b|rna genome|positive polarity rna/i.test(text)) return `${virus} genome`;
      if (/polymerase|replication|replicate/i.test(text)) return `${virus} replication`;
      return `${virus} structure`;
    }
  }

  // A summary sentence that names several viruses is an overview, not a
  // request for one virus's portrait.
  const namedViruses = [...DISEASE_VIRUSES].filter((virus) => includesPhrase(text, virus));
  if (namedViruses.length >= 2) return heading || "viral exanthems";

  // A visual finding in the sentence beats a broad page heading like
  // "Measles complications": search for pneumonia/otitis media, not the title.
  // Curated concepts outrank keyword phrases (which can be long and over-specific).
  const found: { phrase: string; priority: number }[] = [];
  for (const phrase of CONCEPTS) if (includesPhrase(text, phrase)) found.push({ phrase: normalized(phrase), priority: VIRUS_TERMS.has(normalized(phrase)) ? 3 : 2 });
  for (const term of emphasis) {
    const n = normalized(term);
    if (n && n.split(" ").length <= 3 && includesPhrase(text, n)) found.push({ phrase: n, priority: 1 });
  }
  if (found.length) {
    const best = found.sort((a, b) => b.priority - a.priority || b.phrase.split(" ").length - a.phrase.split(" ").length || b.phrase.length - a.phrase.length)[0].phrase;
    if (GENERIC_VISUAL.has(best) && heading) return `${heading} ${best}`;
    return best;
  }

  if (heading.includes("shingles") || (heading.includes("zoster") && !heading.includes("varicella"))) return "herpes zoster";
  if (heading && !HEADING_CATEGORIES.has(heading)) return heading;

  // A disease/finding suffix can still identify the topic when it is not in the curated list.
  const word = MED.exec(text)?.[0];
  if (word) return word;

  // A short emphasized phrase (1-4 words) is the slide's own key term.
  return distinct(emphasis.map(normalized).filter((e) => e.length >= 4 && e.split(" ").length <= 4)).sort((a, b) => b.length - a.length)[0] ?? "";
}

export type ImageSearchPlan = {
  display: string;
  queries: string[];
  required: string[];
  minRequired: number;
  preferred: string[];
  blocked: string[];
};

/** Build the complete search plan once so every query uses the same relevance rules. */
export function imageSearchPlan(source: string, emphasis: string[], context = ""): ImageSearchPlan {
  const text = normalized(source);
  const display = imageTopic(source, emphasis, context);
  const heading = contextPhrase(context);
  const structural = tokens(display).filter((word) => ["structure", "genome", "replication", "histology", "micrograph", "electron"].includes(word));
  const required = distinct([...specificTokens(display), ...structural]).slice(0, 3);
  const minRequired = required.length <= 1 ? required.length : Math.max(2, Math.ceil(required.length * 0.6));

  const queries: string[] = [];
  // The specific point must be searched before the broad slide heading; otherwise
  // "PCR assay" returns a generic measles portrait and "genome" returns a virus photo.
  if (display && display !== heading) queries.push(display);
  if (heading && !HEADING_CATEGORIES.has(heading)) queries.push(heading);

  // A histological view is often the most useful image for a mucosa/cell/tissue point.
  if (display && /esophag|gastric|barrett|metaplas|epithel|mucosa|cells|junction/i.test(display) && !/histolog/i.test(display)) queries.push(display + " histology");

  // Structural points need diagrams/electron micrographs; spell out common
  // aliases so Commons does not return a clinical photo of the same virus.
  if (/\b(?:structure|genome|replication)$/.test(display)) {
    queries.push(`${display} diagram`, `${display} electron micrograph`);
    if (display.startsWith("herpesvirus")) queries.push("herpes simplex virus structure", "herpes simplex virus electron micrograph");
    if (display.startsWith("measles virus")) queries.push("measles virus electron micrograph");
  }
  if (display === "coxsackie virus") queries.push("coxsackievirus", "hand foot and mouth disease");
  if (display === "varicella zoster virus") queries.push("varicella zoster", "chickenpox");
  if (display === "measles virus") queries.push("measles virus", "measles");

  for (const phrase of CONCEPTS) if (includesPhrase(text, phrase)) queries.push(normalized(phrase));
  for (const term of emphasis) { const n = normalized(term); if (n && (includesPhrase(text, n) || includesPhrase(context, n))) queries.push(n); }
  for (const match of text.matchAll(STRUCT)) queries.push(match[1]);

  // If the heading names a lesion but not its site, add the site from the sentence (e.g. "lacerations esophagus").
  if (heading) {
    const site = ["esophagus", "stomach", "duodenum", "jejunum", "ileum", "colon", "rectum", "gastroesophageal junction"].find((word) => includesPhrase(text, word));
    if (site && !includesPhrase(heading, site)) queries.push(heading + " " + site);
  }

  const preferred = distinct([...tokens(display), ...tokens(heading), ...specificTokens(text)])
    .filter((word) => word.length >= 3 && !GENERIC.has(word))
    .slice(0, 18);
  const blocked = new Set(NON_MEDICAL);
  for (const organism of ORGANISMS) if (!includesPhrase(text, organism) && !includesPhrase(context, organism)) blocked.add(organism);
  for (const word of EXFOLIATIVE) if (!includesPhrase(text, word) && !includesPhrase(context, word)) blocked.add(word);
  // Shingles and Tzanck smears are herpes-family topics; the generic herpes
  // block would remove the correct images.
  if (/\b(?:shingles|zoster)\b/i.test(text + " " + context)) for (const term of ["herpes", "herpesviruses", "varicella"]) blocked.delete(term);
  if (/\btzanck\b|multinucleated giant cells/i.test(text + " " + context)) for (const term of ["herpes", "herpesviruses", "varicella"]) blocked.delete(term);

  return {
    display,
    queries: distinct(queries.filter((query) => query.length >= 4)).slice(0, 6),
    required,
    minRequired,
    preferred,
    blocked: [...blocked],
  };
}

/** Up to six distinct, specific search terms from one sentence/heading. */
export function imageQueries(source: string, emphasis: string[], context = ""): string[] {
  return imageSearchPlan(source, emphasis, context).queries;
}
