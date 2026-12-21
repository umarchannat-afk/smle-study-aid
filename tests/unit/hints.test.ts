/**
 * Hint quality: shared validator, leak detection, display filtering, saved lectures, and targeted repair with a fake
 * provider (no network, no credits). These checks are structural; they cannot prove medical correctness.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "smle-hints-"));
process.env.SMLE_DATA_DIR = TMP;
let H: typeof import("../../src/lib/hints");
before(async () => { H = await import("../../src/lib/hints"); });

const g6p = {
  stem: "A 6-month-old has fasting hypoglycemia, hepatomegaly, lactic acidosis and hyperuricemia. Which enzyme is deficient?",
  options: ["Glucose-6-phosphatase", "Debranching enzyme", "Muscle glycogen phosphorylase", "Lysosomal acid maltase"],
  answer: 0,
  explanation: "Glucose-6-phosphatase releases free glucose in the last step of glycogenolysis and gluconeogenesis.",
  hints: [
    "Fasting hypoglycemia means the liver cannot release free glucose into the blood during fasting.",
    "Look for the final enzyme shared by glycogenolysis and gluconeogenesis; a debranching defect would spare gluconeogenesis and lactate stays normal.",
  ],
};
const crohn = {
  vignette: "A 24-year-old man has chronic diarrhoea, right lower quadrant pain and weight loss. Colonoscopy shows patchy ulcers with normal mucosa between lesions, and biopsy shows transmural inflammation with non-caseating granulomas.",
  stem: "What is the most likely diagnosis?",
  options: ["Crohn disease", "Ulcerative colitis", "Celiac disease", "Infectious colitis"],
  answer: 0,
  explanation: "Skip lesions, transmural inflammation and granulomas are typical of Crohn disease.",
  hints: [
    "The discontinuous pattern with normal mucosa between lesions points to a transmural inflammatory bowel process.",
    "Compare continuous disease starting in the rectum with patchy disease that reaches the terminal ileum, forms granulomas and can cause fistulas.",
  ],
};

test("valid progressive hints pass, including medical terminology", () => {
  assert.deepEqual(H.hintProblems(g6p), []);
  assert.deepEqual(H.hintProblems(crohn), []);
  assert.deepEqual(H.displayableHints(g6p), g6p.hints);
});

test("missing, empty and extra hints are rejected", () => {
  assert.match(H.hintProblems({ ...g6p, hints: [g6p.hints[0]] }).join(), /exactly 2/);
  assert.match(H.hintProblems({ ...g6p, hints: [g6p.hints[0], ""] }).join(), /hint 2 is empty/);
  assert.match(H.hintProblems({ ...g6p, hints: [...g6p.hints, "third"] }).join(), /exactly 2/);
  assert.deepEqual(H.displayableHints({ ...g6p, hints: [] }), [], "no generic substitute is invented");
});

test("generic coaching sentences are rejected and never displayed", () => {
  for (const generic of ["How would you answer this before looking at the options?", "Think carefully about the question.", "Review the relevant concept from the lecture.", "Cover the choices and predict the answer first."]) {
    assert.ok(H.isGenericHint(generic), generic);
    assert.match(H.hintProblems({ ...g6p, hints: [generic, g6p.hints[1]] }).join(), /generic/);
  }
  assert.deepEqual(H.displayableHints({ ...g6p, hints: ["Think carefully about the question.", g6p.hints[1]] }), []);
});

test("duplicate hints and a hint 2 that adds nothing are rejected", () => {
  assert.match(H.hintProblems({ ...g6p, hints: [g6p.hints[0], g6p.hints[0]] }).join(), /duplicates/);
  assert.match(H.hintProblems({ ...g6p, hints: [g6p.hints[0], "Fasting hypoglycemia: the liver cannot release free glucose."] }).join(), /duplicates|adds no new/);
  assert.deepEqual(H.displayableHints({ ...g6p, hints: [g6p.hints[0], g6p.hints[0]] }), [g6p.hints[0]]);
});

test("answer leaks are caught; shared terminology is allowed", () => {
  assert.ok(H.hintLeaksAnswer("The answer is the first option.", g6p));
  assert.ok(H.hintLeaksAnswer("Think of glucose-6-phosphatase in the liver.", g6p), "full answer text");
  assert.ok(H.hintLeaksAnswer("Choose option A.", g6p));
  assert.ok(H.hintLeaksAnswer("Patchy disease like Crohn is typical here.", crohn), "distinctive answer word");
  assert.ok(!H.hintLeaksAnswer("Glucose release from the liver fails during fasting.", g6p), "words shared with the stem/options are fine");
  assert.ok(!H.hintLeaksAnswer("Compare colitis that is continuous with patchy disease.", crohn), "'colitis' appears in other options");
  assert.match(H.hintProblems({ ...crohn, hints: ["Skip lesions and granulomas suggest Crohn disease rather than other IBD.", crohn.hints[1]] }).join(), /reveals the answer/);
  assert.deepEqual(H.displayableHints({ ...crohn, hints: ["Patchy lesions mean Crohn disease.", crohn.hints[1]] }), [], "a leaking hint 1 hides both");
});

test("schema hintRevealsAnswer delegates to the shared leak rule", async () => {
  const { hintRevealsAnswer } = await import("../../src/lib/schema/lecture");
  assert.equal(hintRevealsAnswer(g6p), false);
  assert.equal(hintRevealsAnswer({ ...g6p, hints: ["Select glucose-6-phosphatase.", "x"] }), true);
});

test("hints unrelated to the question or too short are rejected", () => {
  assert.match(H.hintProblems({ ...g6p, hints: ["Bacteria divide by binary fission in favourable media.", g6p.hints[1]] }).join(), /not tied/);
  assert.match(H.hintProblems({ ...g6p, hints: ["Liver.", g6p.hints[1]] }).join(), /too short/);
});

test("Arabic hints: normalisation, generic detection and leak detection", () => {
  assert.equal(H.normalizeHintText("الإجابةُ"), H.normalizeHintText("الاجابه"));
  assert.ok(H.isGenericHint("فكّر جيداً في السؤال"));
  const ar = {
    stem: "رضيع لديه نقص سكر الدم أثناء الصيام وتضخم الكبد. ما الإنزيم الناقص؟",
    options: ["غلوكوز-6-فوسفاتاز", "الإنزيم المزيل للتفرع", "فسفوريلاز العضلات", "مالتاز الحمضي"],
    answer: 0,
    hints: ["نقص سكر الدم أثناء الصيام يعني أن الكبد لا يستطيع إطلاق الغلوكوز الحر إلى الدم.", "ابحث عن الإنزيم الأخير المشترك بين تحلل الغليكوجين واستحداث السكر؛ نقص الإنزيم المزيل للتفرع لا يمنع استحداث السكر."],
  };
  assert.deepEqual(H.hintProblems(ar), []);
  assert.ok(H.hintLeaksAnswer("الإجابة الصحيحة هي الخيار الأول", ar));
});

test("previously saved bundled questions keep their real hints (no generic fallback)", () => {
  const root = path.join(process.cwd(), "content", "lectures");
  let shown = 0, total = 0;
  for (const id of fs.readdirSync(root)) {
    const f = path.join(root, id, "questions.json");
    if (!fs.existsSync(f)) continue;
    const q = JSON.parse(fs.readFileSync(f, "utf8")) as { mcqs?: Parameters<typeof H.displayableHints>[0][]; clinical?: Parameters<typeof H.displayableHints>[0][] };
    for (const item of [...(q.mcqs ?? []), ...(q.clinical ?? [])]) {
      total++;
      const d = H.displayableHints(item);
      d.forEach((h) => { assert.ok(item.hints.includes(h), "only stored text is shown"); assert.ok(!H.isGenericHint(h)); });
      if (d.length) shown++;
    }
  }
  assert.ok(total > 0 && shown / total > 0.8, `${shown}/${total} saved questions show their own hints`);
});

// ---------- targeted repair through the real pipeline, fake provider ----------
function fakeProvider(reply: (prompt: string) => string, log: string[]) {
  return { name: "gemini", model: "fake", complete: async (o: { content: unknown }) => { const t = String(o.content); log.push(t); return { text: reply(t), stop: "end", usage: { model: "fake", inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 } }; } };
}
const body = (topic: string) => `${topic} `.repeat(30);
const extraction = (hash: string) => ({
  lectureId: "u-hints", sourceFile: "t.pdf", fileHash: hash, pageCount: 4, extractor: "test",
  pages: [body("Inflammatory bowel disease overview"), body("Crohn disease skip lesions transmural granulomas"), body("Ulcerative colitis continuous rectal mucosal disease"), body("Celiac disease villous atrophy")].map((text, i) => ({ n: i + 1, text, emphasis: [], imageCount: 0, needsReview: false })),
});
const caseItem = (i: number, hints: string[]) => ({
  id: `c${i}`, ...crohn, vignette: crohn.vignette.replace("24-year-old", `${20 + i}-year-old`), difficulty: "medium", topic: "Inflammatory bowel disease", hints,
  whyWrong: ["", "Ulcerative colitis is continuous from the rectum and mucosal only.", "Celiac disease causes villous atrophy, not transmural ulcers.", "Infectious colitis is acute and lacks granulomas or skip lesions."],
  takeaway: "Skip lesions with transmural inflammation suggest Crohn disease.", pages: [2], reasoning: ["Patchy ulcers with normal mucosa between them", "Transmural inflammation with granulomas"], clues: ["patchy ulcers", "transmural inflammation"], pearl: "Skip lesions and granulomas are exam keywords.",
});
const GENERIC = ["How would you answer this before looking at the options?", "Think carefully about the question."];

async function runClinical(hash: string, guard: (est: number) => void, repairReply: (ids: string[]) => string) {
  const { runPipeline } = await import("../../src/lib/ai/pipeline");
  const dir = path.join(TMP, hash);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "meta.json"), "{}");
  const log: string[] = [];
  const provider = fakeProvider((t) => {
    if (t.includes("rewrite ONLY the two hints")) return repairReply([...t.matchAll(/"id":"(h\d+)"/g)].map((m) => m[1]));
    const n = Number(/return (\d+) case/.exec(t)?.[1] ?? 2);
    return JSON.stringify({ clinical: Array.from({ length: n }, (_, i) => caseItem(i + 1, i === 0 ? crohn.hints : GENERIC)) });
  }, log);
  await runPipeline(provider as never, { dir, extraction: extraction(hash) as never, model: "fake", includePremium: true, mode: "custom", sections: ["clinical"] }, { onStage: () => {}, onUsage: () => {}, guard });
  const saved = JSON.parse(fs.readFileSync(path.join(dir, "questions.json"), "utf8")) as { clinical: { hints: string[] }[] };
  return { saved, log, dir };
}

test("targeted repair rewrites only invalid hints and keeps valid ones", async () => {
  const good = ["The discontinuous pattern with normal mucosa between lesions points to a transmural inflammatory bowel process.", "Compare continuous rectal disease with patchy ileal disease that forms granulomas and fistulas."];
  const { saved, log } = await runClinical("repair-ok", () => {}, (ids) => JSON.stringify({ hints: ids.map((id) => ({ id, hints: good })) }));
  const repairs = log.filter((t) => t.includes("rewrite ONLY the two hints"));
  assert.equal(repairs.length, 1, "one batched repair call");
  assert.ok(!repairs[0].includes('"id":"h0"'), "the item with valid hints is not sent for repair");
  assert.ok(saved.clinical.length >= 2);
  for (const c of saved.clinical) assert.deepEqual(H.hintProblems(c as never), [], "every saved case now has valid hints");
  assert.ok(saved.clinical.some((c) => c.hints[0] === crohn.hints[0]), "original valid hints kept");
});

test("an invalid repair reply is discarded (original hints stay, never generic substitutes)", async () => {
  const { saved } = await runClinical("repair-bad", () => {}, (ids) => JSON.stringify({ hints: ids.map((id) => ({ id, hints: ["Patchy lesions mean Crohn disease.", "Choose Crohn disease."] })) }));
  assert.ok(saved.clinical.some((c) => c.hints[0] === GENERIC[0]), "leaking replacement rejected; stored hints unchanged (the player hides them)");
});

test("repair respects the spending guard: a budget stop sends no repair call", async () => {
  let n = 0;
  const { saved, log } = await runClinical("repair-budget", () => { if (++n > 1) throw new Error("Job cost cap reached"); }, () => { throw new Error("should not be called"); });
  assert.equal(log.filter((t) => t.includes("rewrite ONLY the two hints")).length, 0);
  assert.ok(saved.clinical.length >= 2, "questions still saved with their original hints");
});

test("repair results are checkpointed: a retry does not pay for the same repair twice", async () => {
  const good = ["The discontinuous pattern with normal mucosa between lesions points to a transmural inflammatory bowel process.", "Compare continuous rectal disease with patchy ileal disease that forms granulomas and fistulas."];
  const reply = (ids: string[]) => JSON.stringify({ hints: ids.map((id) => ({ id, hints: good })) });
  await runClinical("repair-cache", () => {}, reply);
  const again = await runClinical("repair-cache", () => {}, reply);
  assert.equal(again.log.length, 0, "cached generation and cached repair: no model calls on retry");
});
