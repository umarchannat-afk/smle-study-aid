import { test } from "node:test";
import assert from "node:assert/strict";
import { searchBooks, type Book } from "@/lib/books-search";

const filler = "The kidney filters plasma and returns water, salt and glucose to the body through the tubules every day. ".repeat(4);
const book: Book = { id: "b", name: "Pathology", file: "p.pdf", pages: [
  "Contents Herpes simplex 3 Iron deficiency anemia 4 Thalassemia 5 Lymph nodes 6",
  filler,
  "Herpes simplex. A Tzanck smear of the vesicle base shows multinucleated giant cells. Figure 7.1 Tzanck smear in herpes simplex. " + filler,
  "Iron deficiency anemia. Ferritin falls first, then red cells become microcytic. " + filler,
  "Thalassemia gives microcytic red cells with normal ferritin. " + filler,
  "Index Tzanck smear 3, 9 Herpes simplex 3, 9, 12 Iron deficiency anemia 4, 5 Ferritin 4, 5",
] };

test("opens the page that explains the topic, not the contents or the index", () => {
  assert.equal(searchBooks([book], "herpes simplex Tzanck smear")[0].page, 3);
  assert.equal(searchBooks([book], "herpes simplex Tzanck smear")[0].diagram, true);
  assert.equal(searchBooks([book], "iron deficiency anemia", "Ferritin is the first test to fall.")[0].page, 4);
});
test("the sentence decides between pages on the same topic", () => {
  assert.equal(searchBooks([book], "microcytic red cells", "In thalassemia the ferritin is normal.")[0].page, 5);
});
test("nothing is opened when the book does not cover the topic", () => {
  assert.deepEqual(searchBooks([book], "glioblastoma", "The kidney filters plasma."), []);
});
