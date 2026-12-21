import type { SaudiLens } from "@/lib/schema/saudi";

export const DEMO_SAUDI_LECTURE = "micro-gastritis-viral-ge";

/** Hand-checked "Saudi Lens" for the demo lecture (Gastritis & Viral Gastroenteritis). Static: the demo never calls an AI. */
export const DEMO_SAUDI: SaudiLens = {
  why: "Both halves of this lecture are everyday work in Saudi Arabia. H. pylori is a common infection here, so dyspepsia clinics test for it and treat it all the time. Viral gastroenteritis fills children's emergency rooms, and crowded places such as Hajj camps let outbreaks spread very fast.",
  points: [
    { tag: "saudi", title: "Test and treat is daily clinic work", text: "Upper tummy pain (dyspepsia) is a frequent complaint in Saudi primary care, and H. pylori is a usual cause to check for. SMLE questions focus on picking the right test and confirming the infection has gone, not on rare complications.", check: false, pages: [6, 7, 9] },
    { tag: "hajj", title: "Hajj and Umrah: outbreaks in shared camps", text: "Pilgrims share tents, food and washrooms for days, which suits norovirus: low infectious dose, spread from person to person and from surfaces. When many people in one camp start vomiting within a day or two, think norovirus. Teach hand washing with soap and water (alcohol gel works less well against norovirus) and early oral fluids, because the heat makes dehydration worse.", check: false, pages: [19, 20] },
    { tag: "ramadan", title: "Ramadan: fitting treatment around the fast", text: "Twice-daily H. pylori treatment, such as standard triple therapy, fits well at suhoor and iftar. Plans taken 3–4 times a day are harder to fit, so agree the timing before Ramadan starts. A patient who is vomiting or getting dehydrated should break the fast: Islam allows the sick not to fast.", check: true, pages: [] },
    { tag: "public", title: "Rotavirus vaccine is on the routine infant schedule", text: "Rotavirus vaccine is part of Saudi Arabia's routine infant vaccinations. For a baby with watery diarrhoea, check the vaccine card. Breast milk also helps: antibodies (IgA) in colostrum protect newborns.", check: true, pages: [24] },
    { tag: "ethics", title: "Consent and a chaperone before endoscopy", text: "Before endoscopy and biopsy, the competent adult patient gives their own informed consent after a plain explanation of the benefits and risks. Offer a chaperone, and respect a request for a doctor of the same gender when you can.", check: true, pages: [] },
  ],
  traps: [
    { tempt: "Use H. pylori antibody (IgG serology) to confirm it has gone", truth: "Use the urea breath test or a stool antigen test", why: "Antibodies stay positive long after cure, so serology only shows past exposure. Test at least 4 weeks after the antibiotics and 2 weeks after stopping the PPI.", pages: [7, 9] },
    { tempt: "Rotavirus caused the sudden vomiting outbreak among adults", truth: "Norovirus", why: "Norovirus is the classic cause of sudden outbreaks in adults in closed, crowded places. Rotavirus mostly affects infants and young children.", pages: [20, 28] },
    { tempt: "Give loperamide or antibiotics to a young child with watery diarrhoea", truth: "Oral rehydration solution (ORS) is the main treatment", why: "Viral gastroenteritis gets better on its own. Antibiotics do not help, and antidiarrhoeal drugs are not used in young children.", pages: [] },
    { tempt: "Start IV fluids for every dehydrated child", truth: "ORS first for mild to moderate dehydration", why: "IV fluids are for severe dehydration, shock, or when ORS fails (for example, constant vomiting).", pages: [] },
  ],
  mcqs: [
    {
      stem: "During Hajj, 14 pilgrims sharing one tent in Mina develop sudden vomiting and watery diarrhoea within 36 hours of each other. There is no blood in the stool, and most feel better after 2 days. What is the most likely cause?",
      options: ["Rotavirus", "Norovirus", "Enteric adenovirus (types 40/41)", "Hepatitis A virus"],
      answer: 1,
      why: "Sudden outbreaks with lots of vomiting in adults in a crowded place, settling in 1–3 days, are classic norovirus. Rotavirus mainly affects young children, and hepatitis A causes jaundice weeks after exposure, not quick diarrhoea.",
      pages: [19, 20],
    },
    {
      stem: "A 38-year-old man in Riyadh finished triple therapy for H. pylori 6 weeks ago. He stopped his PPI 3 weeks ago and feels well. How should you confirm that the infection has gone?",
      options: ["H. pylori IgG serology", "Urea breath test", "Repeat endoscopy with biopsy for every patient", "No test, because his symptoms have settled"],
      answer: 1,
      why: "The urea breath test (or a stool antigen test) shows active infection, and the timing is right: more than 4 weeks after antibiotics and 2 weeks off the PPI. Serology stays positive after cure, so it cannot confirm eradication.",
      pages: [7, 9],
    },
    {
      stem: "A 10-month-old girl in Jeddah has had watery diarrhoea and some vomiting for 2 days. She is alert, her lips are slightly dry and she is still passing urine. Her vaccines are up to date. What is the best first step?",
      options: ["IV normal saline bolus", "Oral rehydration solution in small, frequent sips", "Loperamide syrup", "Oral antibiotics"],
      answer: 1,
      why: "She has mild dehydration, so ORS given little and often is first-line. IV fluids are for severe dehydration or when ORS fails. Antidiarrhoeals and antibiotics are not used for viral gastroenteritis in young children.",
      pages: [],
    },
  ],
};
