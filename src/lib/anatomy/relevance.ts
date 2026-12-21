import { anatomyFromLecture } from "./lecture-anatomy";

/**
 * Decides whether the 3D anatomy tab is offered. Only the systems this model can actually show
 * (digestive and urinary) count, so a lecture never opens an anatomy view with nothing relevant in
 * it. Kept free of three.js so the lecture shell can decide before loading any 3D code.
 */
const TITLE_TERMS = /\b(anatomy|abdom\w*|digest\w*|gastro\w*|bowel|intestin\w*|colon\w*|rect\w*|stomach|gastric|liver|hepat\w*|biliary|gallbladder|pancrea\w*|spleen|kidney|renal|urinary|bladder|ureter\w*|nephro\w*)\b/i;

const SYSTEM: [string, RegExp][] = [
  ["digestive", /\b(bowel|intestin\w*|colon|colonic|caecum|cecum|rectum|rectal|sigmoid|ileum|ileal|jejunum|jejunal|duodenum|duodenal|villi|villous|coeliac|celiac|crohn|colitis|proctitis|malabsorption|steatorrhoea|steatorrhea|stomach|gastric|gastritis|ulcer|liver|hepatic|hepatitis|cirrhosis|pancrea\w*|gallbladder|biliary|bile|jaundice|spleen|splenomegaly)\b/i],
  ["urinary", /\b(kidney|renal|nephron|glomerul\w*|nephrotic|nephritic|ureter|ureters|bladder|urethra|urinary|cystitis|pyelonephritis)\b/i],
];

/** Which modelled body systems the lecture text talks about. */
export function lectureAnatomySystems(title: string, text: string) {
  const both = `${title} ${text}`;
  return SYSTEM.filter(([, re]) => re.test(both)).map(([name]) => name);
}

/**
 * True when this lecture should offer the 3D anatomy tab: a disease rule fires, the title says it is
 * about a modelled region, or the text keeps returning to modelled organs. A passing mention of the
 * liver in a heme lecture is not enough.
 */
export function lectureHasAnatomy(title: string, text: string) {
  if (anatomyFromLecture(text).hits.length > 0) return true;
  if (TITLE_TERMS.test(title)) return true;
  // a lecture that keeps coming back to an organ is about that organ, whatever else it says
  const mentions = (text.match(new RegExp(SYSTEM.map(([, re]) => re.source).join("|"), "gi")) ?? []).length;
  const words = Math.max(1, text.split(/\s+/).length);
  // gi pathology runs a mention every ~20 words; a heme lecture mentions an organ about once a
  // hundred, usually only to say what haemolysis or iron overload damages
  return mentions >= Math.max(15, Math.round(words * 0.035));
}
