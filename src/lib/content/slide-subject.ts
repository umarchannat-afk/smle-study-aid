/** What a slide is about ("Vibrio cholerae"), apart from the side of it that is discussed ("Laboratory Diagnosis"). No AI. */
const ASPECT = new Set(("laboratory lab labs diagnosis diagnostic diagnoses clinical finding findings feature features picture manifestation manifestations presentation symptom symptoms sign signs pathogenesis pathogenic pathology pathophysiology " +
  "mechanism mechanisms transmission epidemiology habitat reservoir source sources treatment therapy management prevention control prophylaxis vaccine complication complications prognosis morphology microscopic gross appearance characteristic characteristics " +
  "properties property general important introduction overview summary outline objective objectives content contents reference references classification type types structure cause causes etiology aetiology risk factor factors virulence disease diseases infection infections " +
  "identification culture cultures cultural test tests testing biochemical reaction reactions positive negative antigen antigenic lecture slide part case cases example examples question questions note notes key point points definition continued cont thank you " +
  "virus viruses bacteria bacterial family problem problems amboss histological histology examination " +
  "medical medically importance common other human humans the a an of and or in on at to by for from with its is are vs versus ii iii iv").split(" "));
const words = (s: string) => s.normalize("NFKC").match(/[\p{L}\p{N}][\p{L}\p{N}.'’-]*/gu) ?? [];
export const isAspect = (w: string) => ASPECT.has(w.toLowerCase().replace(/[.'’-]+$/, ""));
/** The heading without its aspect words. */
const core = (s: string) => words(s.replace(/[-–—]/g, " ")).filter((w) => !isAspect(w) && !/^\d+$/.test(w) && !/^\p{L}\.?$/u.test(w)).join(" ");
/** Only a named germ or disease must be on the book page; headings like "Regulation" or a date must not. */
const NAMED = /(?:virus(?:es)?(?:-?\d)?|herpes|bacter|pylori|myces|cocc(?:us|i)|ella|ellae|[a-z]{3,}(?:ia|ii|ium|us|is|ae|itis|osis|emia|oma)|candida|syndrome|disease)$/i;
const named = (s: string) => words(s).some((w) => NAMED.test(w) && !/(?:synthesis|analysis|basis|status|lysis|hypothesis|stimulus|nucleus|criteria|media|versus|focus|process)$/i.test(w));
const key = (s: string) => core(s).toLowerCase();

export function slideSubject(pages: { n: number; text: string }[], n: number, title = ""): string {
  const heads = (text = "") => text.split("\n").map((l) => l.trim()).filter((l) => l && !/^[•\-–*\d(]/.test(l) && !/[.;,:]$/.test(l) && words(l).length <= 6 && named(l) && key(l).length > 3);
  const here = heads(pages.find((p) => p.n === n)?.text);
  const near = pages.filter((p) => p.n !== n && Math.abs(p.n - n) <= 3).map((p) => new Set(heads(p.text).map(key)));
  // the heading that runs over neighbouring slides names the subject even when this slide's own title does not
  let best = "", most = 0;
  for (const line of here) {
    const count = near.filter((set) => set.has(key(line))).length;
    if (count > most) { most = count; best = core(line); }
  }
  return (best || (named(title) ? core(title) : "")).split(" ").slice(0, 5).join(" ");
}
