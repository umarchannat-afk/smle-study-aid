/** Hand-written ER simulation for the bundled demo lecture (H. pylori → bleeding duodenal ulcer, slide 27). */
export const DEMO_SIM_LECTURE = "micro-gastritis-viral-ge";
import type { PatientSim } from "@/lib/schema/sim";

export const DEMO_SIMS: PatientSim[] = [
  {
    id: "sim-1",
    title: "Black stools and dizziness",
    setting: "Emergency department, Riyadh",
    area: "Medicine",
    patient: "A 52-year-old man has had black, sticky stools for 2 days and feels dizzy when he stands up. He has had burning epigastric pain on and off for months.",
    vitals: { hr: 124, sbp: 88, dbp: 56, rr: 22, spo2: 97, temp: 36.8 },
    stages: [
      {
        title: "First 5 minutes",
        situation: "He is pale and sweaty and vomited a little coffee-ground material at triage.",
        actions: [
          { label: "Send him straight to CT abdomen to find the bleed", verdict: "harmful", result: "He becomes drowsy in the scanner corridor and his blood pressure falls further.", why: "An unstable patient is never moved away from resuscitation for imaging. Airway, breathing and circulation come first.", change: { hr: 12, sbp: -12, dbp: -8, rr: 3 }, pages: [] },
          { label: "Two large-bore IV cannulas, bloods with crossmatch, IV fluid bolus", verdict: "best", result: "After 1 L of fluid his BP is 100/62. Bloods: Hb 7.6 g/dL and a raised urea.", why: "Tachycardia and hypotension mean hypovolaemic shock: secure access and restore volume first. Melena with a raised urea fits an upper GI bleed, like the lecture's bleeding duodenal ulcer case.", change: { hr: -14, sbp: 12, dbp: 6, rr: -2 }, pages: [27] },
          { label: "Oral omeprazole and wait in the waiting area", verdict: "harmful", result: "Thirty minutes later he faints in the waiting area.", why: "He is actively losing blood. Oral treatment and waiting delay resuscitation.", change: { hr: 10, sbp: -10, dbp: -6 }, pages: [] },
          { label: "One small cannula and slow maintenance fluids", verdict: "ok", result: "His blood pressure improves only a little.", why: "Right idea, too little: shock needs two large-bore cannulas and a fluid bolus.", change: { hr: -4, sbp: 4, dbp: 2 }, pages: [] },
        ],
      },
      {
        title: "Results are back",
        situation: "Hb 7.6 g/dL. He admits taking ibuprofen 400 mg three times a day for knee pain. He still passes melena.",
        actions: [
          { label: "Keep the ibuprofen — he needs it for his knee", verdict: "harmful", result: "He passes another large melena and his pulse climbs again.", why: "NSAIDs block protective prostaglandins and keep the ulcer bleeding. Stop them and use paracetamol instead.", change: { hr: 14, sbp: -10, dbp: -6 }, pages: [] },
          { label: "Transfuse 4 units at once to reach Hb 12", verdict: "harmful", result: "Fine crackles appear at both lung bases and his saturation drops.", why: "Over-transfusion causes fluid overload and more re-bleeding. Transfuse restrictively, one unit at a time, to a modest target.", change: { rr: 6, spo2: -5, hr: 4 }, pages: [] },
          { label: "Tranexamic acid infusion", verdict: "wrong", result: "No change in the bleeding.", why: "Not recommended in upper GI bleeding: the large HALT-IT trial showed no survival benefit and more venous clots.", change: {}, pages: [] },
          { label: "High-dose IV PPI and stop the ibuprofen", verdict: "best", result: "No further vomiting; his pulse settles.", why: "Acid suppression stabilises the clot before endoscopy. NSAIDs and H. pylori are the two big causes of peptic ulcer, so the NSAID must stop.", change: { hr: -10, sbp: 6, dbp: 4 }, pages: [6] },
        ],
      },
      {
        title: "Find the bleeding point",
        situation: "Six hours later he is stable after one unit of blood.",
        actions: [
          { label: "Barium meal", verdict: "harmful", result: "Contrast coats the ulcer and delays endoscopy.", why: "Barium has no role in active bleeding and obscures the endoscopist's view.", change: { hr: 6, sbp: -4 }, pages: [] },
          { label: "Upper GI endoscopy within 24 hours", verdict: "best", result: "A duodenal ulcer with a visible vessel is injected and clipped. Antral biopsies are taken.", why: "Endoscopy finds the cause, stops the bleeding and samples the stomach for H. pylori in one procedure.", change: { hr: -6, sbp: 6, dbp: 4 }, pages: [27, 10] },
          { label: "Discharge on oral PPI now that he is stable", verdict: "harmful", result: "He returns two days later with a re-bleed.", why: "A visible vessel has a high re-bleeding risk and must be treated endoscopically before discharge.", change: { hr: 16, sbp: -16, dbp: -8 }, pages: [] },
        ],
      },
      {
        title: "Why did he bleed?",
        situation: "The antral biopsies from endoscopy are in the lab.",
        actions: [
          { label: "Serum IgG antibodies", verdict: "ok", result: "Positive — but he was treated for gastritis years ago.", why: "Serology shows exposure only; it cannot tell past from current infection.", change: {}, pages: [9] },
          { label: "Blood culture for H. pylori", verdict: "wrong", result: "Negative.", why: "H. pylori stays in the gastric mucosa and does not cause bacteraemia.", change: {}, pages: [6] },
          { label: "Rapid urease test and histology on the biopsy", verdict: "best", result: "The urease test turns pink within an hour; histology shows curved Gram-negative rods.", why: "Biopsy-based tests are the invasive route: the rapid urease test is quick and histology is the gold standard.", change: {}, pages: [11, 12] },
        ],
      },
      {
        title: "Follow-up clinic",
        situation: "He finished eradication therapy 4 weeks ago and stopped his PPI 2 weeks ago. He feels well.",
        actions: [
          { label: "Urea breath test", verdict: "best", result: "No labelled CO₂ is detected: eradication confirmed.", why: "The urea breath test detects active infection, and with PPIs stopped for 2 weeks it is a reliable test of cure (stool antigen also works).", change: {}, pages: [7, 9] },
          { label: "Serum IgG to confirm cure", verdict: "wrong", result: "Still positive.", why: "Antibodies persist after eradication, so serology cannot confirm cure.", change: {}, pages: [9] },
          { label: "No test — his symptoms are gone", verdict: "wrong", result: "He is discharged without proof of cure.", why: "After a bleeding ulcer, eradication must be confirmed; feeling well is not proof.", change: {}, pages: [] },
        ],
      },
    ],
    debrief: "Unstable upper GI bleed: resuscitate first (two large-bore cannulas, fluids, crossmatch), then give IV PPI and stop NSAIDs, then endoscopy within 24 hours to treat the bleeding point and take biopsies. Find the cause — H. pylori on rapid urease test and histology — treat it, and confirm cure with a urea breath test or stool antigen, never serology.",
    beyond: "Risk-score with the Glasgow-Blatchford score; transfuse restrictively (usually Hb below 7 g/dL, below 8 with heart disease); choose the eradication regimen from current local guidelines.",
  },
];
