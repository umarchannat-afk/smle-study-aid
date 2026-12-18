import assert from "node:assert/strict";
import test from "node:test";
import { entityTerms, imageSubject, isRelevant } from "../../src/lib/media/medical-image-query";
import { rankAndFilter } from "../../src/lib/media/trusted-image";

const entities = entityTerms([
  { term: "Helicobacter pylori", category: "organism" }, { term: "Gastritis", category: "disease" }, { term: "Peptic ulcer", category: "disease" },
  { term: "Norovirus (Norwalk virus)", category: "organism" }, { term: "Rotavirus (Reoviruses)", category: "organism" }, { term: "Urea breath test", category: "investigation" },
]);
const culture = imageSubject("5- Culture: H. pylori requires complex media for growth", ["5- Culture", "requires complex media for growth"], { title: "H. pylori Diagnosis: Invasive — Culture media", entities })!;

const page = (title: string, description: string, categories: string) => ({
  rank: 0,
  page: { title: `File:${title}.jpg`, imageinfo: [{ thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/x/${encodeURIComponent(title)}.jpg`, descriptionurl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(title)}.jpg`, mime: "image/jpeg", width: 1200, height: 900,
    extmetadata: { LicenseShortName: { value: "CC BY-SA 4.0" }, LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/4.0" }, Artist: { value: "Someone" }, Credit: { value: "Own work" }, ImageDescription: { value: description }, Categories: { value: categories } } }] },
});

test("the reported Hallstatt results are rejected; H. pylori images pass with attribution", () => {
  const shown = rankAndFilter(culture, [
    page("Hallstatt culture grave goods", "Grave finds of the Hallstatt culture", "Hallstatt culture|Archaeology of Austria"),
    page("Map of Austria Hallstatt", "Map", "Maps of Austria"),
    page("Natural history museum artefacts culture", "Museum objects", "Museums in Austria"),
    page("Bacterial culture plate", "Blood agar culture", "Bacterial cultures"),
    page("Helicobacter pylori colonies on agar", "Culture of H. pylori", "Helicobacter pylori|Bacterial cultures"),
    page("EMpylori", "Electron micrograph of Helicobacter pylori", "Helicobacter pylori|Electron microscopic images"),
  ]);
  assert.deepEqual(shown.map((i) => i.title), ["Helicobacter pylori colonies on agar", "EMpylori"], "only images that name the organism; the culture image ranks first");
  assert.equal(shown[0].license, "CC BY-SA 4.0");
  assert.match(shown[0].pageUrl, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  assert.equal(shown[0].keyword, culture.label);
});

