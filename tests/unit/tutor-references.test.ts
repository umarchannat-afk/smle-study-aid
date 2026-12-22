import { test } from "node:test";
import assert from "node:assert/strict";
import { conceptWords, citationLine, referenceQuery, retrievalAnchor, usedReferences, type ReferenceSource } from "../../src/lib/tutor/references";

test("the tutor searches with medical topic words, not request framing", () => {
  assert.deepEqual(referenceQuery("Explain ischemic bowel disease for a beginner").topic, ["ischemic", "bowel"]);
  assert.equal(referenceQuery("What are the latest guidelines for screening of colorectal cancer?").plain, "colorectal cancer");
  assert.equal(referenceQuery("What is the treatment for Hirschsprung disease?").pubmed, "hirschsprung");
  // a classification question retrieves the classification, not the raw phrasing
  assert.equal(referenceQuery("How is jaundice classified in newborns?").pubmed, '"jaundice newborns" AND classification');
});

test("an Arabic question is searched with the English term it names", () => {
  const bilingual = referenceQuery("ما هو علاج داء هيرشسبرونغ (Hirschsprung disease) وكيف يتم تشخيصه؟");
  assert.ok(bilingual.plain.startsWith("hirschsprung"), "the Latin-script term leads the NLM query");
  assert.equal(bilingual.pubmed, "hirschsprung", "PubMed never receives Arabic words");
});

test("questions and lecture text share one vocabulary", () => {
  assert.ok(conceptWords("Why does severe atherosclerosis at the origin of mesenteric vessels cause ischemia?").includes("atherosclerosis"));
  assert.deepEqual(conceptWords("explain"), []);
});

const sources: ReferenceSource[] = [
  { id: "a", kind: "medlineplus", title: "Colonic Diseases", url: "https://medlineplus.gov/colonicdiseases.html", publisher: "MedlinePlus (U.S. National Library of Medicine)", text: "Ischemic bowel disease happens when blood flow to the intestines is reduced. Symptoms include severe abdominal pain, urgency to use the bathroom and bloody stools in older adults.",
  },
  { id: "b", kind: "pubmed", title: "Hirschsprung review", url: "https://pubmed.ncbi.nlm.nih.gov/123/", publisher: "Journal of Pediatric Surgery, Doe J et al.", year: "2026", text: "Hirschsprung disease is diagnosed by a rectal biopsy showing aganglionosis and treated by surgical pull-through.",
  },
];

test("a reference is shown only when the answer really used it", () => {
  const answer = "Symptoms are sudden severe abdominal pain, urgency to use the bathroom and bloody stools, most often in older adults [p.18].";
  assert.deepEqual(usedReferences(answer, sources, []), [1], "facts reproduced from source 1 cite it");
  assert.deepEqual(usedReferences("Nothing relevant here.", sources, []), [], "fetched but unused sources are never listed");
  assert.deepEqual(usedReferences("A short note.", sources, [2]), [2], "the tutor can declare a source itself");
});

test("a quoted tutor reply or an echo of it never becomes a search term", () => {
  assert.equal(retrievalAnchor("What is the treatment for Hirschsprung disease?"), "What is the treatment for Hirschsprung disease?");
  const echoed = retrievalAnchor("What is the treatment for Hirschsprung disease?\nThe provided lecture snippets and reference sources do not contain information about that topic.");
  assert.equal(echoed, "What is the treatment for Hirschsprung disease?");
  assert.ok(!/provided|snippets|reference|sources|contain/i.test(echoed));
});

test("citation lines carry a real publisher and link", () => {
  assert.match(citationLine(sources[1], 1), /^2\. Hirschsprung review — .+2026 \(https:\/\/pubmed/);
  assert.doesNotMatch(citationLine(sources[0], 0), /undefined/);
});