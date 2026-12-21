import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { anatomyFromLecture, colonHighlight, highlightedOrgans } from "../../src/lib/anatomy/lecture-anatomy";
import { COLON_REGIONS, ORGANS, ORGAN_BY_KEY, COLON_REGION_LABEL } from "../../src/lib/anatomy/organ-model";
import { lectureAnatomySystems, lectureHasAnatomy } from "../../src/lib/anatomy/relevance";

const UC = "Ulcerative colitis causes continuous mucosal inflammation from the rectum upwards. Bloody diarrhoea. Pancolitis involves the whole colon.";
const CROHN = "Crohn disease shows skip lesions of the terminal ileum and caecum with transmural inflammation.";
const COELIAC = "Coeliac disease causes villous atrophy in the duodenum and jejunum, so malabsorption follows.";
const GASTRIC = "Helicobacter pylori causes gastritis of the stomach mucosa.";
const HEME = "Heme synthesis happens in bone marrow and liver. ALA synthase is the rate-limiting enzyme of the pathway.";

test("ulcerative colitis starts at the rectum and never skips", () => {
  const m = anatomyFromLecture(UC, {});
  assert.equal(m.topic.en, "Ulcerative colitis");
  const regions = colonHighlight(m);
  assert.equal(regions.get("sigmoid"), "inflamed");
  assert.equal(regions.get("descending"), "inflamed");
  assert.equal(regions.get("transverse"), "affected");
  assert.ok(highlightedOrgans(m).includes("rectum"));
});

test("Crohn disease lights the caecum and ileum but not the rectum", () => {
  const m = anatomyFromLecture(CROHN, {});
  assert.equal(m.topic.en, "Crohn disease");
  const organs = highlightedOrgans(m);
  assert.ok(organs.includes("ileum"));
  assert.ok(!organs.includes("rectum"), "Crohn must not light the rectum");
  assert.equal(colonHighlight(m).get("caecum"), "inflamed");
});

test("coeliac marks the small bowel, not the colon", () => {
  const m = anatomyFromLecture(COELIAC, {});
  assert.ok(highlightedOrgans(m).includes("jejunum"));
  assert.ok(!highlightedOrgans(m).includes("colon"));
  assert.equal(colonHighlight(m).size, 0);
});

test("a gastric lecture marks the stomach, which this model does contain", () => {
  const m = anatomyFromLecture(GASTRIC, {});
  assert.ok(highlightedOrgans(m).includes("stomach"));
  assert.ok(!m.outsideModel.some(o => o.en === "stomach"), "the stomach is modelled now");
});

test("anatomy the model lacks is reported instead of invented", () => {
  const m = anatomyFromLecture(HEME, {});
  assert.ok(m.outsideModel.some(o => o.en === "bone marrow"));
  assert.equal(m.hits.length, 0);
});

test("a lecture with no anatomy terms produces no overlay", () => {
  const m = anatomyFromLecture("Krebs cycle produces 2 ATP and 2 NADH per glucose.", {});
  assert.equal(m.topic.en, "");
  assert.equal(m.hits.length, 0);
  assert.deepEqual(m.mentioned, []);
});

test("disabling a rule removes its overlay", () => {
  const m = anatomyFromLecture(UC, { "Ulcerative colitis": false });
  assert.equal(m.topic.en, "");
  assert.equal(m.hits.length, 0);
});

test("the anatomy tab is offered for body lectures and hidden for biochemistry", () => {
  assert.equal(lectureHasAnatomy("Heme Synthesis", HEME), false, "heme synthesis must not show a 3D anatomy tab");
  assert.equal(lectureHasAnatomy("Pathology of Malabsorption & Diarrhoea", UC), true);
  assert.equal(lectureHasAnatomy("Renal Physiology", "Chronic kidney disease lowers GFR."), true);
  assert.ok(lectureAnatomySystems("Renal Physiology", "Chronic kidney disease lowers GFR.").includes("urinary"));
  assert.equal(lectureHasAnatomy("Krebs Cycle", "The citric acid cycle oxidises acetyl-CoA."), false);
});

test("every organ in the registry has a label in both languages", () => {
  for (const organ of ORGANS) {
    assert.ok(organ.label.en.length > 0, organ.key);
    assert.ok(organ.label.ar.length > 0, organ.key);
    assert.match(organ.color, /^#[0-9a-f]{6}$/i);
  }
});

test("the shipped manifest covers every organ the viewer may ask for", () => {
  const manifest = JSON.parse(readFileSync(new URL("../../public/anatomy/manifest.json", import.meta.url), "utf8"));
  for (const organ of ORGANS) assert.ok(manifest.parts[organ.key], `missing mesh for ${organ.key}`);
  assert.equal(manifest.parts.colon.regions, Math.ceil(manifest.parts.colon.vertices / 4) * 4);
  assert.match(manifest.attribution, /BodyParts3D/);
  assert.match(manifest.license, /creativecommons/);
});

test("each bin file matches its manifest entry exactly", () => {
  const manifest = JSON.parse(readFileSync(new URL("../../public/anatomy/manifest.json", import.meta.url), "utf8"));
  for (const organ of ORGANS) {
    const part = manifest.parts[organ.key];
    const bin = readFileSync(new URL(`../../public/anatomy/${organ.key}.bin`, import.meta.url));
    assert.equal(bin.length, part.bytes, organ.key);
    assert.equal(part.vertices * 12 + part.triangles * 12 + (part.regions ?? 0), bin.length, organ.key);
  }
});

test("colon region ids stay inside the palette the viewer knows", () => {
  const manifest = JSON.parse(readFileSync(new URL("../../public/anatomy/manifest.json", import.meta.url), "utf8"));
  const colon = manifest.parts.colon;
  const bin = readFileSync(new URL("../../public/anatomy/colon.bin", import.meta.url));
  const start = colon.vertices * 12 + colon.triangles * 12;
  const ids = new Set<number>();
  for (let i = 0; i < colon.vertices; i++) ids.add(bin[start + i]);
  assert.deepEqual([...ids].sort(), [0, 1, 2, 3, 4]);
  assert.equal(COLON_REGIONS.length, 5);
});

test("every colon region can be named in both languages", () => {
  for (const region of COLON_REGIONS) {
    assert.ok(COLON_REGION_LABEL[region].en.length > 0);
    assert.ok(COLON_REGION_LABEL[region].ar.length > 0);
  }
  assert.equal(ORGAN_BY_KEY.colon.label.en, "Colon");
});
