import { test } from "node:test";
import assert from "node:assert/strict";
import { generateCrossword, crosswordGrid, normalizeAnswer, type CrosswordResult } from "../../src/lib/crossword";

const MEDICAL = [
  { answer: "Gastritis", clue: "Inflammation of the stomach lining" },
  { answer: "Pylori", clue: "Helicobacter ___, urease-positive spiral bacterium" },
  { answer: "Urease", clue: "Enzyme that splits urea into ammonia" },
  { answer: "Rotavirus", clue: "Leading cause of severe diarrhoea in infants" },
  { answer: "Norovirus", clue: "Cruise-ship gastroenteritis virus" },
  { answer: "Diarrhoea", clue: "Passage of three or more loose stools a day" },
  { answer: "Antigen", clue: "Molecule detected by a stool ___ test" },
  { answer: "Biopsy", clue: "Tissue sample taken at endoscopy" },
  { answer: "Ulcer", clue: "Break in the mucosa deeper than an erosion" },
  { answer: "Metaplasia", clue: "Intestinal ___: one epithelium replaced by another" },
];

/** Independent validity checker. Returns a list of problems (empty = valid). */
function problems(cw: CrosswordResult, entries: { answer: string }[]): string[] {
  const out: string[] = [];
  const cells = new Map<string, { ch: string; across: number; down: number }>();
  for (const p of cw.placed) {
    const n = p.answer.length;
    if (p.row < 0 || p.col < 0) out.push(`${p.answer} starts outside grid`);
    if (p.dir === "across" && p.col + n > cw.width) out.push(`${p.answer} overflows width`);
    if (p.dir === "down" && p.row + n > cw.height) out.push(`${p.answer} overflows height`);
    for (let i = 0; i < n; i++) {
      const r = p.dir === "down" ? p.row + i : p.row;
      const c = p.dir === "across" ? p.col + i : p.col;
      const k = `${r},${c}`;
      const cell = cells.get(k) ?? { ch: p.answer[i], across: 0, down: 0 };
      if (cell.ch !== p.answer[i]) out.push(`conflict at ${k}: ${cell.ch} vs ${p.answer[i]} (${p.answer})`);
      cell[p.dir]++;
      cells.set(k, cell);
    }
  }
  // no cell used twice in the same direction; shared cells are true crossings
  for (const [k, cell] of cells) {
    if (cell.across > 1 || cell.down > 1) out.push(`cell ${k} overlapped in the same direction`);
  }
  // every placed word reads back from the solution grid
  const g = crosswordGrid(cw);
  for (const p of cw.placed) {
    let s = "";
    for (let i = 0; i < p.answer.length; i++) s += p.dir === "down" ? g[p.row + i][p.col] : g[p.row][p.col + i];
    if (s !== p.answer) out.push(`${p.answer} reads back as ${s}`);
  }
  // maximal runs of 2+ letters must be exactly the placed words (no illegal adjacency)
  const runs = (dir: "across" | "down") => {
    const found = new Set<string>();
    const outer = dir === "across" ? cw.height : cw.width;
    const inner = dir === "across" ? cw.width : cw.height;
    for (let o = 0; o < outer; o++) {
      let start = -1;
      for (let i = 0; i <= inner; i++) {
        const ch = i < inner ? (dir === "across" ? g[o][i] : g[i][o]) : "";
        if (ch && start < 0) start = i;
        if (!ch && start >= 0) {
          if (i - start >= 2) found.add(dir === "across" ? `${o},${start},${i - start}` : `${start},${o},${i - start}`);
          start = -1;
        }
      }
    }
    return found;
  };
  for (const dir of ["across", "down"] as const) {
    const expected = new Set(cw.placed.filter((p) => p.dir === dir).map((p) => `${p.row},${p.col},${p.answer.length}`));
    const actual = runs(dir);
    for (const r of actual) if (!expected.has(r)) out.push(`illegal ${dir} letter run at ${r}`);
    for (const r of expected) if (!actual.has(r)) out.push(`${dir} word at ${r} is not a maximal run`);
  }
  // every word is connected to the rest of the puzzle
  if (cw.placed.length > 1) {
    const cellsOf = cw.placed.map((p) =>
      Array.from({ length: p.answer.length }, (_, i) => (p.dir === "down" ? `${p.row + i},${p.col}` : `${p.row},${p.col + i}`)),
    );
    const seen = new Set([0]);
    const stack = [0];
    while (stack.length) {
      const w = stack.pop()!;
      cellsOf.forEach((cs, j) => {
        if (!seen.has(j) && cs.some((c) => cellsOf[w].includes(c))) {
          seen.add(j);
          stack.push(j);
        }
      });
    }
    if (seen.size !== cw.placed.length) out.push("puzzle is not connected");
  }
  // numbering: row-major, shared starts share a number, numbers are 1..k
  const starts = [...new Set(cw.placed.map((p) => `${p.row},${p.col}`))].map((k) => k.split(",").map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  starts.forEach(([r, c], i) => {
    for (const p of cw.placed) if (p.row === r && p.col === c && p.number !== i + 1) out.push(`${p.answer} numbered ${p.number}, expected ${i + 1}`);
  });
  // accounting: every entry is either placed or unplaced, exactly once
  if (cw.placed.length + cw.unplaced.length !== entries.length) out.push("placed + unplaced != entries");
  const used = [...cw.placed.map((p) => p.entry), ...cw.unplacedEntries].sort((a, b) => a - b);
  if (used.join() !== entries.map((_, i) => i).join()) out.push("entry indexes are not a permutation");
  for (const p of cw.placed) if (normalizeAnswer(entries[p.entry].answer) !== p.answer) out.push(`entry mapping wrong for ${p.answer}`);
  return out;
}

test("generates a valid crossword from 10 medical words", () => {
  const cw = generateCrossword(MEDICAL, 1);
  assert.deepEqual(problems(cw, MEDICAL), []);
  assert.ok(cw.placed.length >= 7, `expected most words placed, got ${cw.placed.length}`);
  assert.ok(cw.width > 0 && cw.height > 0);
  for (const p of cw.placed) assert.match(p.answer, /^[A-Z]+$/);
});

test("valid for many seeds and word subsets", () => {
  for (let seed = 0; seed < 40; seed++) {
    const subset = MEDICAL.slice(seed % 4, 6 + (seed % 5));
    const cw = generateCrossword(subset, seed);
    assert.deepEqual(problems(cw, subset), [], `seed ${seed}`);
  }
});

test("is deterministic for a seed", () => {
  assert.deepEqual(generateCrossword(MEDICAL, 5), generateCrossword(MEDICAL, 5));
});

test("leaves words that cannot cross unplaced instead of breaking the grid", () => {
  const entries = [
    { answer: "abcd", clue: "x" },
    { answer: "efgh", clue: "y" },
    { answer: "dxe", clue: "z" },
  ];
  const cw = generateCrossword(entries, 2);
  assert.deepEqual(problems(cw, entries), []);
  // ABCD and EFGH share no letter; DXE bridges them, so all three can be placed
  assert.equal(cw.placed.length, 3);
  const lonely = [
    { answer: "aaaa", clue: "x" },
    { answer: "bbbb", clue: "y" },
  ];
  const cw2 = generateCrossword(lonely, 3);
  assert.deepEqual(problems(cw2, lonely), []);
  assert.equal(cw2.placed.length, 1);
  assert.equal(cw2.unplaced.length, 1);
});

test("crossings share identical letters", () => {
  const cw = generateCrossword(MEDICAL, 9);
  const at = new Map<string, string[]>();
  for (const p of cw.placed)
    for (let i = 0; i < p.answer.length; i++) {
      const k = p.dir === "down" ? `${p.row + i},${p.col}` : `${p.row},${p.col + i}`;
      at.set(k, [...(at.get(k) ?? []), p.answer[i]]);
    }
  const crossings = [...at.values()].filter((v) => v.length > 1);
  assert.ok(crossings.length >= cw.placed.length - 1, "every word after the first adds at least one crossing");
  for (const v of crossings) assert.equal(new Set(v).size, 1);
});
