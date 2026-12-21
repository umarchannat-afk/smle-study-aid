import { imageTopic, imageSearchPlan } from "../src/lib/media/image-topic";
const cases: [string, string[], string][] = [
  ["Natural habitat: human stomach & probably acquired by ingestion.", [], "H. pylori: Important properties & Transmission"],
  ["Person-to-person transmission (clustering of infection within families).", [], "H. pylori: Important properties & Transmission"],
  ["It attaches to mucus-secreting cells of gastric mucosa.", [], "H. pylori: Pathogenesis"],
  ["Colonies appear in 2 to 5 days at 37°C with low levels of oxygen (5-10%) & increased humidity", [], "H. pylori Diagnosis: Invasive - Culture conditions & use"],
  ["Transmission: Fecal-oral route.", [], "Rotavirus: Transmission & Pathogenesis"],
];
for (const [s, e, c] of cases) {
  const p = imageSearchPlan(s, e, c);
  console.log(JSON.stringify(s.slice(0, 55)), "->", JSON.stringify(p.display), "|", p.concepts.map(x => x.phrase).join(" / "));
}
