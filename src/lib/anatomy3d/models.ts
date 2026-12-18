// Open-licence 3D anatomy models. No AI: a lecture is matched to a model by plain keywords.
// Model files live in public/models3d and load only when a student opens the viewer.

export type Bi = { en: string; ar: string };
export type Part = { name: Bi; fact?: Bi; quiz?: boolean };
export type AnatomyModel = {
  id: string;
  src: string;
  title: Bi;
  credit: { text: string; href: string };
  parts: Record<string, Part>;
  /** Terms that alone mark a lecture as about this structure (title or keywords). */
  strong: RegExp[];
  /** Terms counted in slide text; several distinct ones are needed. */
  weak: RegExp[];
};

const R: Bi = { en: "right", ar: "الأيمن" };
const Lf: Bi = { en: "left", ar: "الأيسر" };
const sided = (name: Bi, side: Bi, fact?: Bi, quiz = true): Part => ({ name: { en: `${name.en} (${side.en})`, ar: `${name.ar} ${side.ar}` }, fact, quiz });

const parietal = { en: "Parietal bone", ar: "العظم الجداري" };
const parietalFact = { en: "Meets the frontal bone at the coronal suture and its partner at the sagittal suture. The pterion lies at its anteroinferior corner.", ar: "يلتقي بالعظم الجبهي عند الدرز الإكليلي وبنظيره عند الدرز السهمي، وتقع نقطة التيريون (pterion) عند زاويته الأمامية السفلية." };
const temporal = { en: "Temporal bone", ar: "العظم الصدغي" };
const temporalFact = { en: "Houses the middle and inner ear. The pterion overlies the anterior branch of the middle meningeal artery: a fracture here can cause an epidural haematoma.", ar: "يحتوي الأذن الوسطى والداخلية. تقع نقطة التيريون فوق الفرع الأمامي للشريان السحائي الأوسط، وقد يسبب الكسر هنا ورمًا دمويًا فوق الجافية." };
const zygomatic = { en: "Zygomatic bone", ar: "العظم الوجني" };
const zygomaticFact = { en: "Forms the cheek prominence and part of the lateral orbital wall; with the temporal bone it forms the zygomatic arch.", ar: "يشكّل بروز الوجنة وجزءًا من الجدار الجانبي للحجاج، ويشكّل مع العظم الصدغي القوس الوجني." };
const maxilla = { en: "Maxilla", ar: "عظم الفك العلوي" };
const maxillaFact = { en: "Contains the maxillary sinus, the largest paranasal sinus. Le Fort fractures run through it.", ar: "يحتوي الجيب الفكي، أكبر الجيوب المجاورة للأنف، وتمر كسور لوفور (Le Fort) عبره." };
const nasal = { en: "Nasal bone", ar: "العظم الأنفي" };
const nasalFact = { en: "The most commonly fractured facial bone.", ar: "أكثر عظام الوجه تعرضًا للكسر." };
const lacrimal = { en: "Lacrimal bone", ar: "العظم الدمعي" };
const lacrimalFact = { en: "The smallest facial bone. With the frontal process of the maxilla it forms the fossa for the lacrimal sac in the medial wall of the orbit.", ar: "أصغر عظام الوجه، ويشكّل مع الناتئ الجبهي لعظم الفك العلوي حفرةَ الكيس الدمعي في الجدار الإنسي للحجاج." };
const palatine = { en: "Palatine bone", ar: "العظم الحنكي" };
const palatineFact = { en: "Forms the back of the hard palate and a small part of the orbital floor.", ar: "يشكّل الجزء الخلفي من الحنك الصلب وجزءًا صغيرًا من أرضية الحجاج." };
const concha = { en: "Inferior nasal concha", ar: "القُرين الأنفي السفلي" };
const conchaFact = { en: "A separate bone. The nasolacrimal duct opens into the inferior meatus beneath it.", ar: "عظم مستقل، وتنفتح القناة الأنفية الدمعية في الصماخ السفلي تحته." };

export const SKULL: AnatomyModel = {
  id: "skull",
  src: "/models3d/skull.glb",
  title: { en: "Skull", ar: "الجمجمة" },
  credit: { text: "3D model: BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 JP (simplified for the web)", href: "https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en" },
  parts: {
    frontal: { name: { en: "Frontal bone", ar: "العظم الجبهي" }, fact: { en: "Forms the forehead and most of the roof of each orbit; contains the frontal sinuses.", ar: "يشكّل الجبهة ومعظم سقف كل حجاج، ويحتوي الجيوب الجبهية." }, quiz: true },
    parietalR: sided(parietal, R, parietalFact),
    parietalL: sided(parietal, Lf, parietalFact),
    temporalR: sided(temporal, R, temporalFact),
    temporalL: sided(temporal, Lf, temporalFact),
    occipital: { name: { en: "Occipital bone", ar: "العظم القذالي" }, fact: { en: "Contains the foramen magnum, through which the medulla oblongata passes, and the occipital condyles that articulate with the atlas.", ar: "يحتوي الثقبة العظمى التي يمر منها النخاع المستطيل، واللقمتين القذاليتين اللتين تتمفصلان مع الفهقة (الأطلس)." }, quiz: true },
    sphenoid: { name: { en: "Sphenoid bone", ar: "العظم الوتدي" }, fact: { en: "Its sella turcica holds the pituitary gland. The optic canal, superior orbital fissure and foramina rotundum, ovale and spinosum pass through it.", ar: "يحمل سرجه التركي الغدة النخامية، وتمر عبره القناة البصرية والشق الحجاجي العلوي والثقب المستديرة والبيضوية والشوكية." }, quiz: true },
    ethmoid: { name: { en: "Ethmoid bone", ar: "العظم الغربالي" }, fact: { en: "Its cribriform plate carries the olfactory nerve fibres; a fracture can cause CSF rhinorrhoea and anosmia.", ar: "تمر عبر صفيحته الغربالية ألياف العصب الشمي، وقد يسبب كسرها سيلان السائل الدماغي الشوكي من الأنف وفقدان الشم." } },
    mandible: { name: { en: "Mandible", ar: "الفك السفلي" }, fact: { en: "The only movable bone of the skull; it articulates at the temporomandibular joint. Fractures often occur at two sites.", ar: "العظم المتحرك الوحيد في الجمجمة، ويتمفصل عند المفصل الصدغي الفكي. غالبًا ما تحدث كسوره في موضعين." }, quiz: true },
    maxillaR: sided(maxilla, R, maxillaFact),
    maxillaL: sided(maxilla, Lf, maxillaFact),
    zygomaticR: sided(zygomatic, R, zygomaticFact),
    zygomaticL: sided(zygomatic, Lf, zygomaticFact),
    nasalR: sided(nasal, R, nasalFact),
    nasalL: sided(nasal, Lf, nasalFact),
    lacrimalR: sided(lacrimal, R, lacrimalFact, false),
    lacrimalL: sided(lacrimal, Lf, lacrimalFact, false),
    palatineR: sided(palatine, R, palatineFact, false),
    palatineL: sided(palatine, Lf, palatineFact, false),
    conchaR: sided(concha, R, conchaFact, false),
    conchaL: sided(concha, Lf, conchaFact, false),
    vomer: { name: { en: "Vomer", ar: "الميكعة" }, fact: { en: "Forms the posteroinferior part of the nasal septum.", ar: "يشكّل الجزء الخلفي السفلي من الحاجز الأنفي." } },
    hyoid: { name: { en: "Hyoid bone (neck)", ar: "العظم اللامي (الرقبة)" }, fact: { en: "Does not articulate with any other bone. A fracture strongly suggests manual strangulation (throttling).", ar: "لا يتمفصل مع أي عظم آخر، ويشير كسره بقوة إلى الخنق اليدوي." }, quiz: true },
  },
  // Bone-specific phrases only: "maxillary nerve", "sphenoid sinus", "cranial nerves" or surgical "sutures" must not match.
  strong: [/\bskull\b/i, /\bcrani(?:um|al (?:vault|fossa|fossae|cavity|base))\b/i, /\bcalvari(?:a|um)\b/i, /\b(?:neuro|viscero)cranium\b/i, /\bpterion\b/i, /\bforamen magnum\b/i, /\bsella turcica\b/i, /\bfacial (?:bones|skeleton)\b/i, /\bosteology of (?:the )?(?:head|skull)\b/i, /\ble ?fort\b/i, /جمجم/, /عظام القحف|قاع القحف|قبوة القحف|قبة القحف|الحفرة القحفية/],
  weak: [/\bmandible\b/i, /\bmaxillae?\b/i, /\bzygomatic (?:bone|arch)\b/i, /\bsphenoid bone\b|\b(?:greater|lesser) wings? of (?:the )?sphenoid\b/i, /\bethmoid bone\b/i, /\boccipital bone\b/i, /\bparietal bone\b/i, /\bfrontal bone\b/i, /\btemporal bone\b/i, /\btemporomandibular joint\b/i, /\bhyoid bone\b/i, /\bvomer\b/i, /\bfontanell?es?\b/i, /\b(?:coronal|sagittal|lambdoid|squamous) sutures?\b/i, /\borbital (?:floor|wall)s?\b|\bblow-?out fracture/i, /\bnasal bones?\b/i, /\bmastoid process\b/i],
};

export const MODELS: AnatomyModel[] = [SKULL];

/**
 * Pick the 3D model for a lecture, or null. Only the lecture title is trusted alone on a strong term.
 * AI keyword terms and slide text are weaker evidence: a strong term there needs one more term,
 * otherwise three distinct bone terms are needed, so a passing mention ("no skull fracture") does not trigger it.
 */
export function matchModel(input: { title?: string; keywords?: string[]; pages?: string[] }): AnatomyModel | null {
  const title = input.title ?? "";
  const rest = [...(input.keywords ?? []), ...(input.pages ?? [])].join(" \n ");
  let best: { m: AnatomyModel; score: number } | null = null;
  for (const m of MODELS) {
    const titleStrong = m.strong.some((r) => r.test(title));
    const restStrong = m.strong.filter((r) => r.test(rest)).length;
    const weak = m.weak.filter((r) => r.test(title) || r.test(rest)).length;
    const ok = titleStrong || (restStrong >= 1 && restStrong + weak >= 2) || weak >= 3;
    if (!ok) continue;
    const score = (titleStrong ? 10 : 0) + restStrong * 2 + weak;
    if (!best || score > best.score) best = { m, score };
  }
  return best?.m ?? null;
}
