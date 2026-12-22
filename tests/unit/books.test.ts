import { test } from "node:test";
import assert from "node:assert/strict";
import { searchBooks, type Book } from "@/lib/books-search";
import { slideSubject } from "@/lib/content/slide-subject";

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

test("a slide on one organism never opens a lab table about another", () => {
  const micro: Book = { id: "m", name: "Micro", file: "m.pdf", pages: [
    "Laboratory diagnosis. Neisseria is oxidase positive on chocolate agar. Laboratory diagnosis oxidase positive. " + filler,
    "Cholera. Vibrio cholerae is a curved rod found in water. Culture grows on TCBS. " + filler,
  ] };
  assert.equal(searchBooks([micro], "Laboratory Diagnosis of Vibrio cholerae oxidase positive", "3. Oxidase-positive", 8, "Vibrio cholerae")[0].page, 2);
});
test("the heading repeated on neighbouring slides is the subject", () => {
  const pages = [{ n: 1, text: "Transmission\nVibrio cholerae" }, { n: 2, text: "Clinical Findings\n\u2022 Watery stool\nPathogenesis\nVibrio cholerae" }];
  assert.equal(slideSubject(pages, 2, "Clinical Findings and Pathogenesis"), "Vibrio cholerae");
});
