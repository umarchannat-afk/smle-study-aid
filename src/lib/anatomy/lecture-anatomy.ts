import { COLON_REGIONS, type ColonRegion, type OrganKey } from "./organ-model";

/**
 * Lecture text → the organs the lecture talks about. Hand-written on purpose: anatomy must not be
 * invented by the model, so every rule is a plain keyword match over slide text and the same lecture
 * always lights the same structures.
 */
export type HighlightKind = "inflamed" | "affected" | "normal";
export type Bilingual = { en: string; ar: string };

export type OrganHit = {
  organ: OrganKey;
  /** Set when only part of the colon is involved. */
  colonRegions?: ColonRegion[];
  kind: HighlightKind;
  note: Bilingual;
};

export type AnatomyMatch = {
  topic: Bilingual;
  systems: ("digestive" | "urinary")[];
  hits: OrganHit[];
  /** Organs the lecture names without describing disease in them. */
  mentioned: OrganKey[];
  /** Terms the model does not contain, so the UI can say so instead of pretending. */
  outsideModel: Bilingual[];
};

type Rule = {
  topic: Bilingual;
  systems: ("digestive" | "urinary")[];
  /** The disease as it is written. */
  test: RegExp;
  /** Set when the disease must open the sentence, not just appear somewhere in the slide. */
  subject?: boolean;
  hits: OrganHit[];
};

const RULES: Rule[] = [
  {
    topic: { en: "Ulcerative colitis", ar: "التهاب القولون التقرحي" },
    systems: ["digestive"],
    test: /ulcerative colitis|pancolitis|proctocolitis/i,
    hits: [
      { organ: "rectum", kind: "inflamed", note: { en: "Always involved; inflammation starts here.", ar: "تُصاب دائمًا؛ يبدأ الالتهاب من هنا." } },
      { organ: "colon", colonRegions: ["sigmoid", "descending"], kind: "inflamed", note: { en: "Continuous inflammation spreading proximally from the rectum.", ar: "التهاب متصل ينتشر صعودًا من المستقيم." } },
      { organ: "colon", colonRegions: ["transverse"], kind: "affected", note: { en: "Reached only in extensive or pancolitis disease.", ar: "يصل إليه المرض في الحالات الواسعة أو الشاملة فقط." } },
    ],
  },
  {
    topic: { en: "Crohn disease", ar: "داء كرون" },
    systems: ["digestive"],
    test: /crohn/i,
    hits: [
      { organ: "colon", colonRegions: ["caecum"], kind: "inflamed", note: { en: "Skip lesions; the terminal ileum and caecum are the commonest site.", ar: "آفات متخطية؛ اللفائفي الانتهائي والأعور هما الموقع الأكثر شيوعًا." } },
      { organ: "ileum", kind: "inflamed", note: { en: "Terminal ileitis is typical, with normal bowel in between.", ar: "التهاب اللفائفي الانتهائي نموذجي، مع أمعاء سليمة بين الآفات." } },
    ],
  },
  {
    topic: { en: "Coeliac disease", ar: "الداء البطني" },
    systems: ["digestive"],
    test: /coeliac|celiac|gluten/i,
    hits: [{ organ: "jejunum", kind: "affected", note: { en: "Proximal small bowel: villous atrophy and crypt hyperplasia.", ar: "الأمعاء الدقيقة الدانية: ضمور الزغابات وتضخم الخبايا." } }],
  },
  {
    topic: { en: "Malabsorption", ar: "سوء الامتصاص" },
    systems: ["digestive"],
    test: /malabsorption|steatorrhoea|steatorrhea|fat malabsorb/i, subject: true,
    hits: [{ organ: "jejunum", kind: "affected", note: { en: "The surface area for absorption is lost in the small bowel.", ar: "تُفقد مساحة سطح الامتصاص في الأمعاء الدقيقة." } }],
  },
  {
    // "A peptic ulcer" starts a sentence, yet it is still the subject of one
    topic: { en: "Peptic ulcer disease", ar: "قرحة المعدة" },
    systems: ["digestive"],
    test: /peptic ulcer|gastric ulcer|duodenal ulcer|gastritis|helicobacter|h\. pylori/i,
    hits: [
      { organ: "stomach", kind: "inflamed", note: { en: "Gastric mucosal injury; H. pylori is the commonest cause.", ar: "إصابة الغشاء المخاطي للمعدة؛ الملوية البوابية هي السبب الأكثر شيوعًا." } },
      { organ: "duodenum", kind: "affected", note: { en: "Duodenal ulcers outnumber gastric ulcers.", ar: "قرحات الاثنا عشر أكثر من قرحات المعدة." } },
    ],
  },
  {
    topic: { en: "Liver disease", ar: "أمراض الكبد" },
    systems: ["digestive"],
    test: /hepatitis|cirrhosis|hepatic failure|liver failure|liver disease/i, subject: true,
    hits: [{ organ: "liver", kind: "inflamed", note: { en: "Inflammation and fibrosis here impair synthesis and detoxification.", ar: "الالتهاب والتليف هنا يُضعفان التصنيع وإزالة السموم." } }],
  },
  {
    topic: { en: "Gallstones", ar: "حصى المرارة" },
    systems: ["digestive"],
    test: /gallstone|cholecystitis|cholangitis|biliary colic/i,
    hits: [{ organ: "gallbladder", kind: "inflamed", note: { en: "Stone impaction in the cystic duct causes biliary colic and cholecystitis.", ar: "احتباس الحصوة في القناة المرارية يسبب المغص المراري والتهاب المرارة." } }],
  },
  {
    topic: { en: "Pancreatitis", ar: "التهاب البنكرياس" },
    systems: ["digestive"],
    test: /pancreatitis/i,
    hits: [{ organ: "pancreas", kind: "inflamed", note: { en: "Enzyme autodigestion; gallstones and alcohol are the commonest causes.", ar: "هضم ذاتي بالإنزيمات؛ الحصى والكحول هما السببان الأكثر شيوعًا." } }],
  },
  {
    topic: { en: "Renal disease", ar: "أمراض الكلى" },
    systems: ["urinary"],
    test: /renal failure|kidney failure|kidney disease|nephrotic|nephritic|glomerulonephritis|renal disease/i, subject: true,
    hits: [{ organ: "leftKidney", kind: "affected", note: { en: "Glomerular filtration falls; the model shows only the left kidney.", ar: "ينخفض الترشيح الكبيبي؛ يعرض النموذج الكلية اليسرى فقط." } }],
  },
  {
    topic: { en: "Urinary tract infection", ar: "التهاب المسالك البولية" },
    systems: ["urinary"],
    test: /urinary tract infection|cystitis|pyelonephritis/i, subject: true,
    hits: [
      { organ: "bladder", kind: "inflamed", note: { en: "Cystitis: infection of the bladder wall.", ar: "التهاب المثانة: عدوى في جدار المثانة." } },
      { organ: "leftUreter", kind: "affected", note: { en: "Ascending infection reaches the kidney through the ureter.", ar: "تصعد العدوى إلى الكلى عبر الحالب." } },
    ],
  },
];

/**
 * A rule only fires when the disease is what the sentence is talking about, not whenever a slide
 * happens to contain the word: a heme lecture lists "chronic kidney disease" as a late complication
 * and mentions "hepatitis" as a trigger, but it does not teach either organ.
 */
/**
 * True when the disease named by `pattern` starts the sentence, give or take an article. A heme
 * lecture that lists "chronic kidney disease" among late complications is talking about heme, not
 * about the kidney, so it must not light the organ.
 */
function statesSubject(text: string, pattern: RegExp) {
  const re = new RegExp(`\\b(?:${pattern.source})`, "gi");
  for (const match of text.matchAll(re)) {
    if (match.index === undefined) continue;
    const open = text.slice(Math.max(0, match.index - 60), match.index);
    const knew = Math.max(0, match.index - 60) === 0;
    const cut = Math.max(-1, ...[". ", "! ", "? ", ": ", "; ", "\n"].map(mark => open.lastIndexOf(mark) + mark.length));
    // the sentence so far, or an empty string when the disease opens the text
    const tail = open.slice(cut).trim();
    const words = tail.split(/\s+/).filter(word => /[a-z]/i.test(word));
    // "Chronic kidney disease lowers GFR." opens the text with a qualifier, which is still a subject
    if (!words.length && (cut <= 0 || knew)) return true;
    if (words.length > 3) continue;
    // "Treatment of kidney failure" is about the treatment; "Chronic kidney disease" is the subject
    const opener = words.slice(0, -1).join(" ");
    const qualifier = /^(?:(?:a|an|the|this|that|these|those)\s+)?(?:chronic|acute|severe|untreated|late|early|recurrent|bilateral|active)$/i;
    if (opener && !qualifier.test(opener)) continue;
    const heading = open.slice(0, cut).trim();
    if (/\b(?:complications?|screen|screening|monitor|monitoring|prevent|prevention|risk|for|of|with|in|to|and|or|include\w*|follow\w*|develop\w*|causes?)\b/i.test(heading) && !qualifier.test(heading)) continue;
    return true;
  }
  return false;
}

/** Organs the lecture names but does not describe disease in. */
const MENTION: [OrganKey, RegExp][] = [
  ["colon", /colon|colonic/i],
  ["rectum", /rectum|rectal/i],
  ["jejunum", /jejunum|jejunal|small bowel|small intestine/i],
  ["ileum", /ileum|ileal/i],
  ["duodenum", /duodenum|duodenal/i],
  ["stomach", /stomach|gastric/i],
  ["liver", /liver|hepatic/i],
  ["pancreas", /pancrea\w*/i],
  ["gallbladder", /gallbladder|biliary|gall stone|gallstone/i],
  ["spleen", /spleen|splenic|splenomegaly/i],
  ["leftKidney", /kidney|renal/i],
  ["bladder", /bladder|urinary/i],
];

/** Anatomy the lecture talks about that this model does not contain. */
const OUTSIDE: [Bilingual, RegExp][] = [
  [{ en: "oesophagus", ar: "المريء" }, /oesophag\w*|esophag\w*/i],
  [{ en: "heart", ar: "القلب" }, /\bheart|cardiac|myocard\w*/i],
  [{ en: "lung", ar: "الرئة" }, /\blung|pulmonary|bronch\w*/i],
  [{ en: "brain", ar: "الدماغ" }, /\bbrain|cerebr\w*|cerebell\w*/i],
  [{ en: "bone marrow", ar: "نخاع العظم" }, /bone marrow/i],
  [{ en: "skin", ar: "الجلد" }, /\bskin\b|cutaneous/i],
];

/** Reads a whole lecture (all slide text) and returns the anatomy overlay for it. */
export function anatomyFromLecture(text: string, enabled: Record<string, boolean> = {}): AnatomyMatch {
  const hits: OrganHit[] = [];
  const topics: Bilingual[] = [];
  const systems = new Set<"digestive" | "urinary">();
  for (const rule of RULES) {
    const fires = rule.subject ? statesSubject(text, rule.test) : rule.test.test(text);
    if (!fires) continue;
    if (enabled[rule.topic.en] === false) continue;
    topics.push(rule.topic);
    rule.systems.forEach(s => systems.add(s));
    hits.push(...rule.hits);
  }
  const mentioned = MENTION.filter(([, re]) => re.test(text)).map(([organ]) => organ);
  const outside = OUTSIDE.filter(([, re]) => re.test(text)).map(([term]) => term);
  return {
    topic: { en: topics.map(t => t.en).join(" · "), ar: topics.map(t => t.ar).join(" · ") },
    systems: [...systems],
    hits,
    mentioned,
    outsideModel: outside,
  };
}

/** Every organ the overlay touches, so the viewer can frame them. */
export function highlightedOrgans(match: AnatomyMatch): OrganKey[] {
  return [...new Set(match.hits.map(h => h.organ))];
}

/** Colon regions to paint, or all of them when the whole colon is involved. */
export function colonHighlight(match: AnatomyMatch): Map<ColonRegion, HighlightKind> {
  const out = new Map<ColonRegion, HighlightKind>();
  for (const hit of match.hits) {
    if (hit.organ !== "colon") continue;
    const kind: HighlightKind = hit.kind === "normal" ? "normal" : hit.kind;
    if (!hit.colonRegions) COLON_REGIONS.forEach(r => out.set(r, kind));
    else hit.colonRegions.forEach(r => out.set(r, kind));
  }
  return out;
}

const RECALL: Record<OrganKey, { q: Bilingual; a: Bilingual }> = {
  colon: { q: { en: "Which parts of the colon lie on the right side of the abdomen?", ar: "أي أجزاء القولون تقع في الجانب الأيمن من البطن؟" }, a: { en: "The caecum and the ascending colon, up to the hepatic flexure.", ar: "الأعور والقولون الصاعد حتى الثنية الكبدية." } },
  rectum: { q: { en: "Where does the rectum start and end?", ar: "من أين يبدأ المستقيم وأين ينتهي؟" }, a: { en: "From the rectosigmoid junction to the anal canal at the pelvic floor.", ar: "من الوصل المستقيمي السيني إلى القناة الشرجية عند قاع الحوض." } },
  jejunum: { q: { en: "Which three parts form the small bowel, in order?", ar: "ما الأجزاء الثلاثة التي تكوّن الأمعاء الدقيقة بالترتيب؟" }, a: { en: "Duodenum → jejunum → ileum.", ar: "الاثنا عشر ← الصائم ← اللفائفي." } },
  ileum: { q: { en: "Where does the small bowel join the large bowel?", ar: "أين تتصل الأمعاء الدقيقة بالأمعاء الغليظة؟" }, a: { en: "The terminal ileum enters the caecum at the ileocaecal valve.", ar: "يدخل اللفائفي الانتهائي الأعور عبر الصمام اللفائفي الأعوري." } },
  duodenum: { q: { en: "Which part of the small bowel receives the bile and pancreatic ducts?", ar: "أي جزء من الأمعاء الدقيقة يستقبل القناتين الصفراوية والبنكرياسية؟" }, a: { en: "The duodenum, at the major duodenal papilla.", ar: "الاثنا عشر، عند الحُلَمة الاثنا عشرية الكبرى." } },
  stomach: { q: { en: "Which parts of the stomach are there, in order from the oesophagus?", ar: "ما أجزاء المعدة بالترتيب من المريء؟" }, a: { en: "Cardia → fundus → body → pylorus.", ar: "القلب ← القاع ← الجسم ← البواب." } },
  liver: { q: { en: "Which two blood supplies does the liver receive?", ar: "ما مصدرا الدم اللذان يتلقاهما الكبد؟" }, a: { en: "Hepatic artery (oxygen) and portal vein (nutrients).", ar: "الشريان الكبدي (الأكسجين) والوريد البابي (المغذيات)." } },
  pancreas: { q: { en: "What two jobs does the pancreas do?", ar: "ما الوظيفتان اللتان يقوم بهما البنكرياس؟" }, a: { en: "Exocrine digestion enzymes and endocrine insulin/glucagon.", ar: "إنزيمات هضم خارجية وإفراز هرموني (إنسولين/جلوكاجون)." } },
  gallbladder: { q: { en: "What does the gallbladder do, and what triggers it?", ar: "ما وظيفة المرارة، وما الذي يحفزها؟" }, a: { en: "Stores and concentrates bile; cholecystokinin releases it after fat.", ar: "تخزّن الصفراء وتركّزها؛ يحرّرها كوليسيستوكينين بعد الدهون." } },
  spleen: { q: { en: "Which side is the spleen on, and what is its main job?", ar: "في أي جانب يقع الطحال، وما وظيفته الأساسية؟" }, a: { en: "Left upper quadrant; filters blood and mounts immune responses.", ar: "الربع العلوي الأيسر؛ يرشّح الدم ويقود الاستجابة المناعية." } },
  leftKidney: { q: { en: "What does the kidney do first to the blood it receives?", ar: "ما أول ما تفعله الكلية بالدم الذي يصلها؟" }, a: { en: "Filters it at the glomerulus into a tubule.", ar: "ترشّحه في الكبيبة إلى النبيب." } },
  rightUreter: { q: { en: "What carries urine from the kidney to the bladder?", ar: "ما الذي يحمل البول من الكلية إلى المثانة؟" }, a: { en: "The ureter, by peristalsis.", ar: "الحالب، بالحركة الدودية." } },
  leftUreter: { q: { en: "What carries urine from the kidney to the bladder?", ar: "ما الذي يحمل البول من الكلية إلى المثانة؟" }, a: { en: "The ureter, by peristalsis.", ar: "الحالب، بالحركة الدودية." } },
  bladder: { q: { en: "Which muscle contracts to empty the bladder?", ar: "أي عضلة تنقبض لتفريغ المثانة؟" }, a: { en: "The detrusor muscle.", ar: "العضلة المثانية (الدتروسور)." } },
};

export function organRecall(organ: OrganKey, ar = false) {
  const item = RECALL[organ];
  return { q: ar ? item.q.ar : item.q.en, a: ar ? item.a.ar : item.a.en };
}
