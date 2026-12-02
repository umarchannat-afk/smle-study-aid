const normalized = (s: string) => s.toLowerCase().replace(/['’]s\b/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const SPECIFIC: [RegExp, string][] = [
  [/\b(?:(?:perianal|anal|anorectal) fistul(?:a|ae|as)|fistula in ano)\b/, "anal fistula"],
  [/\b(?:bowel|intestinal|colonic|colon) perforations?\b/, "intestinal perforation"],
  [/\b(?:peritoneal|intra abdominal|abdominal) abscess(?:es)?\b/, "abdominal abscess"],
  [/\b(?:colorectal|colon|colonic) (?:cancer|carcinoma|adenocarcinoma)\b/, "colorectal cancer"],
  [/\b(?:crohn|crohns)(?: disease)?\b/, "Crohn disease"],
  [/\bulcerative colitis\b/, "ulcerative colitis"],
  [/\binflammatory bowel disease\b/, "inflammatory bowel disease"],
  [/\b(?:tight|intercellular) junctions?\b/, "tight junction"],
];
const VAGUE = /^(?:(?:the|a|an|and|of|in|with|only|risk|increased|low|high|malignant|malignancy|potential|cancer|tumou?r|neoplasm|disease|lesions?|involvement|conditions?|changes?|findings?|complications?|clinical|features?|signs?|symptoms?|growth|mass|type|diagnosis|treatment|inflammation|cells?|tissue|test|results?|genetic|defect|effects?)\s*)+$/;

/** Free, attributed, openly licensed reference images from Wikimedia Commons. */
export function imageTopic(source: string, emphasis: string[]) {
  const text = normalized(source);
  const specific = SPECIFIC.find(([pattern]) => pattern.test(text));
  if (specific) return specific[1];
  // Curated anatomy/sign/mechanism terms — only these are confident enough for image search.
  const SIGNS = [
    "cherry red spot", "cherry-red spot", "cotton wool spot", "koplik spot", "koplik spots", "bitot spot",
    "rose spot", "janeway lesion", "osler node", "roth spot", "splinter hemorrhage",
    "butterfly rash", "malar rash", "heliotrope rash", "target lesion", "erythema migrans",
    "xanthoma", "xanthelasma", "kayser fleischer ring", "arcus senilis",
    "pitting edema", "clubbing", "cyanosis", "jaundice", "pallor", "purpura", "petechiae",
    "goiter", "nystagmus", "strabismus", "ptosis", "papilledema", "retinopathy",
    "alveoli", "glomerulus", "nephron", "synapse", "myelin", "axon", "ventricle", "atrium",
    "aorta", "coronary artery", "pulmonary artery", "bronchi", "hepatic", "pancreas", "thyroid",
    "adrenal", "pituitary", "hypothalamus", "cerebellum", "hippocampus", "cortex",
    "receptor", "enzyme", "channel", "transporter", "hormone", "antibody", "antigen",
    "inflammation", "fibrosis", "necrosis", "apoptosis", "ischemia", "infarction", "edema",
  ];
  // only terms that actually appear in this sentence (lecture keywords from elsewhere caused off-topic images)
  emphasis = emphasis.filter((e) => { const n = normalized(e); return n.length >= 3 && text.includes(n); });
  const phrases: string[] = [];
  // 1) Sign or anatomy noun explicitly emphasized in the sentence
  for (const e of emphasis) {
    const norm = normalized(e);
    if (norm && SIGNS.some((s) => norm.includes(normalized(s)))) phrases.push(norm);
  }
  // 2) Sign or anatomy noun mentioned directly in the sentence
  for (const s of SIGNS) {
    const norm = normalized(s);
    if (norm && text.includes(norm) && !VAGUE.test(norm)) phrases.push(norm);
  }
  if (phrases.length) {
    // Prefer longer (more specific) match first, then position in the sentence
    return phrases.sort((a, b) => b.length - a.length)[0];
  }
  // 3) A medical term (disease, organism, finding) emphasized or in the sentence
  const MED = /\b[a-z]+(?:itis|osis|emia|aemia|onia|lysis|oma|pathy|plasia|virus|viruses|bacter\w*|coccus|cocci|ectomy|algia|uria|penia|cytosis|megaly|trophy|rrhea|rrhoea)\b/;
  for (const e of [...emphasis.map(normalized), text]) { const m = MED.exec(e); if (m && !VAGUE.test(m[0])) return m[0]; }
  // 4) A short emphasized phrase (1-4 words) is the slide's own key term
  const short = emphasis.map(normalized).filter((e) => e.length >= 4 && e.split(" ").length <= 4 && !VAGUE.test(e)).sort((a, b) => b.length - a.length)[0];
  return short ?? "";
}

/** Up to 3 distinct, specific search terms from one sentence (structures, cells, diseases, emphasized terms). */
export function imageQueries(source: string, emphasis: string[], mechanism = "", context = ""): string[] {
  const text = normalized(source);
  const mechanismText = normalized(mechanism);
  const out = SPECIFIC.filter(([pattern]) => pattern.test(text)).map(([, label]) => label);
  if (!out.length) out.push(imageTopic(source, emphasis));
  out.push(...SPECIFIC.filter(([pattern]) => pattern.test(mechanismText)).map(([, label]) => label));
  const STRUCT = /\b([a-z]+ (?:cells?|junctions?|glands?|villi|epithelium|mucosa|layer|ducts?|arter(?:y|ies)|veins?|nerves?|muscles?|membranes?|crypts?|lymphocytes?|receptors?))\b/g;
  for (const m of text.matchAll(STRUCT)) if (!/^(the|and|of|by|with|from|these|other|many|some)\b/.test(m[1])) out.push(m[1]);
  for (const e of emphasis) { const n = normalized(e); if (n && text.includes(n) && n.split(" ").length <= 4) out.push(n); }
  const contextQuery = SPECIFIC.slice(4, 7).find(([pattern]) => pattern.test(normalized(context)))?.[1];
  const region = /\b(colon|colonic|bowel|intestinal)\b/.test(`${text} ${mechanismText}`);
  const withAnatomy = (q: string) => q === "Crohn disease" && region ? "Crohn disease colon" : q;
  const queries = [...new Set(out.filter((q) => q && q.length >= 4 && !VAGUE.test(normalized(q))).map(withAnatomy))];
  const background = contextQuery && withAnatomy(contextQuery);
  if (background && queries.length && !queries.includes(background) && !queries.some(query => /\b(crohn|colitis)\b/i.test(query))) {
    return [...queries.slice(0, 2), background];
  }
  return queries.slice(0, 3);
}
