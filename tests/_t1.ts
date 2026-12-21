import { findTrustedMedicalImages } from "../src/lib/media/trusted-image";
import { imageSearchPlan } from "../src/lib/media/image-topic";
async function main() {
  const t0 = Date.now();
  const cases: [string, string[], string][] = [
    ["This is the first step of heme synthesis", ["Rate-limiting step"], "Step 1: Formation of δ-aminolevulinic acid (ALA) Heme Synthesis"],
    ["It occurs in mitochondria", [], "Step 1: Formation of δ-aminolevulinic acid (ALA) Heme Synthesis"],
    ["It begins with condensation of glycine & succinyl-CoA to form δ-aminolevulinic acid (ALA).", [], "Step 1: Formation of δ-aminolevulinic acid (ALA) Heme Synthesis"],
  ];
  for (const [src, terms, ctx] of cases) {
    const t = Date.now();
    const plan = imageSearchPlan(src, terms, ctx);
    const imgs = await findTrustedMedicalImages(src, terms, 8, "", ctx);
    console.log(`${((Date.now() - t) / 1000).toFixed(1)}s | "${src.slice(0, 45)}" topic="${plan.display}" -> ${imgs.length}`);
    for (const i of imgs.slice(0, 4)) console.log("      ", i.title.slice(0, 70), "| rel:", i.related ?? "-");
  }
  console.log("total", ((Date.now() - t0) / 1000).toFixed(1), "s");
}
void main();
