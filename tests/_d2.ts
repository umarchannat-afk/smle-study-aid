import { findTrustedMedicalImages } from "../src/lib/media/trusted-image";
async function main() {
  const imgs = await findTrustedMedicalImages(
    "Natural habitat: human stomach & probably acquired by ingestion.", [], 8, "",
    "H. pylori: Important properties & Transmission",
    ["Gram-negative rods with comma, S-shaped or spiral-shaped", "Multiple flagella at one pole & motile", "Microaerophile", "Oxidase, catalase & urease positive", "Gram stain of Helicobacter pylori grown on Thayer-Martin medium."],
  );
  for (const i of imgs) console.log((i.related ?? "POINT").padEnd(22), "|", i.keyword.padEnd(20), "|", i.title.slice(0, 60));
}
void main();
