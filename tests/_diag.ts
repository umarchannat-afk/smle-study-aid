import { imageTopic, imageQueries } from "../src/lib/media/image-topic";
import { referenceMatchScore } from "../src/lib/media/trusted-image";
const cases: [string, string[], string][] = [
  ["HEME SYNTHESIS", [], "Title: Heme Synthesis"],
  ["Heme is the prosthetic group of hemoproteins e.g hemoglobin, myoglobin", [], "Heme structure"],
  ["ALA Synthase is the committed step of the heme synthesis", [], "Regulation (1): ALA synthase and its two isoforms"],
  ["Most common porphyria", [], "Porphyria cutanea tarda (PCT)"],
  ["Sideroblastic anemia is a form of anemia in which there is iron overload", [], "Sideroblastic anemias"],
  ["Helicobacter pylori", [], "Topics of the lecture"],
  ["Gram-negative rods with comma, S-shaped or spiral-shaped forms", [], "H. pylori: Important properties & Transmission"],
  ["Nonsegmented, single-stranded, positive polarity RNA virus", [], "Norovirus (Norwalk virus): Important properties"],
  ["The jejunum is the main site affected in coeliac disease", [], "Pathology of Malabsorption"],
  ["Villous atrophy flattens the mucosa in the duodenum", [], "Coeliac disease"],
];
for (const [s, e, c] of cases) {
  const q = imageQueries(s, e, "", c);
  console.log(JSON.stringify({ topic: imageTopic(s, e, c), queries: q, s: s.slice(0, 42) }));
}
