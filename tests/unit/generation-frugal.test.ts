/**
 * A whole lecture through the real pipeline with a pretend model (no network): counts the AI calls, and checks that
 * small slips are repaired, finished work survives a used-up allowance, and games are completed from the guide.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "smle-frugal-"));
process.env.SMLE_DATA_DIR = TMP;
process.env.SESSION_SECRET ||= "test-secret-test-secret-test-secret-1234";

const TERMS = ["Ferritin", "Hepcidin", "Transferrin", "Koilonychia", "Pica", "Microcytosis", "Anisocytosis", "Hypochromia", "Duodenum", "Ferroportin", "Hemosiderin", "Reticulocyte", "Menorrhagia", "Phytates", "Achlorhydria", "Glossitis", "Pencil", "Poikilocytosis", "Haptoglobin", "Ascorbate", "Thalassemia", "Basophilic", "Mentzer", "Erythropoietin", "Pagophagia", "Cheilitis", "Oxalate", "Enterocyte", "Macrophage", "Ceruloplasmin", "Hephaestin", "Siderophore", "Bisphosphonate", "Gastrectomy", "Hookworm", "Angiodysplasia", "Lactoferrin", "Myoglobin", "Spherocyte", "Plummer"];
const pageText = (n: number) => `${TERMS[n - 1]} is discussed on slide ${n}. ${TERMS[n - 1]} changes when iron stores fall and the marrow cannot build hemoglobin. The finding ${TERMS[n - 1]} helps the doctor to recognise iron deficiency anemia early in ordinary patients.`;
const extraction = (pages = 30) => ({ lectureId: "lec", sourceFile: "x.pdf", fileHash: `hash-${pages}`, pageCount: pages, extractor: "test", pages: Array.from({ length: pages }, (_, i) => ({ n: i + 1, text: pageText(i + 1), emphasis: [{ text: TERMS[i], kinds: ["bold"] }], imageCount: 0, needsReview: false })) });

type Ask = { system: string; content: string; schema?: { properties?: Record<string, { maxItems?: number }>; required?: string[] }; quality?: boolean };
const count = (o: Ask, k: string) => o.schema?.properties?.[k]?.maxItems ?? 1;
let serial = 0;
const uid = () => { serial++; let s = ""; for (let v = serial; v > 0; v = Math.floor(v / 26)) s = String.fromCharCode(97 + (v % 26)) + s; return `variant ${s}x`; };
const mcq = (i: number, extra: object = {}) => ({ id: `q${i}`, stem: `Which marker fits patient story number ${i} (${uid()})?`, options: ["Low storage protein", "High copper level", "Raised folate level", "Normal bilirubin level"], answer: 0, difficulty: ["easy", "medium", "hard"][i % 3], topic: `Topic ${i % 9}`, hints: ["Which body store matters here?", "Compare what two of the results would predict."], explanation: "Stores fall first in this condition.", whyWrong: ["", "Copper is a different problem.", "Folate gives large cells.", "Bilirubin is about red cell breakdown."], whenCorrect: ["", "Copper is a different problem.", "If the cells were large with neurological signs absent, folate would be asked.", "If the question asked about hemolysis, bilirubin would be the marker."], takeaway: "Check the stores first.", ...extra });

/** Pretend model: valid answers with the slips seen in real runs. */
function answer(o: Ask, games: "all" | "some" = "all"): string {
  const c = o.content;
  const k = Object.keys(o.schema?.properties ?? {});
  if (k.includes("overview")) return JSON.stringify({ overview: { summary: "Iron deficiency.", objectives: [1, 2, 3].map((p) => ({ text: `Objective ${p}`, pages: [p] })), topics: [1, 2, 3].map((p) => ({ id: `t${p}`, name: `Topic ${p}`, pages: [p] })) } });
  if (k.includes("keywords")) return JSON.stringify({ keywords: Array.from({ length: count(o, "keywords") }, (_, i) => { const t = TERMS.filter((x) => !c.includes(`repeat these terms`) || !c.split("repeat these terms:")[1].includes(x))[i] ?? TERMS[i]; return { id: `k${i}`, term: t, emphasis: ["simplified"], category: i % 2 ? "lab finding" : "sign", definition: `A sign of low iron stores number ${i} that doctors look for (${t}).`, sentence: `${t} changes when iron stores fall.`, clue: `Seen when iron stores fall, clue ${i}`, answer: t, confusedWith: [], difficulty: 1 }; }) }); // no pages, unknown highlight kind
  if (k.includes("master")) return JSON.stringify({ master: [{ heading: "Iron", points: [1, 2, 3, 4].map((p) => ({ text: `${TERMS[p - 1]} changes when iron stores fall.`, pages: [p], priority: "very high", provenance: "lecture" })) }], fiveMinute: Array.from({ length: 8 }, (_, i) => ({ text: `Fact ${i}`, pages: [i + 1] })), sixtySecond: ["a", "b", "c", "d", "e"], slideKeywords: [{ page: 1, keywords: ["iron"] }], triggers: Array.from({ length: 10 }, (_, i) => ({ keyword: TERMS[i], answer: "iron", pages: i ? [i] : [999] })) });
  if (k.includes("pages")) {
    const ns = [...c.matchAll(/--- PAGE (\d+) ---/g)].map((m) => Number(m[1]));
    return JSON.stringify({ pages: ns.map((n) => ({ n, title: `Slide ${n}`, essentials: [`${TERMS[n - 1]} falls or rises with iron stores.`], sentences: [{ id: `p${n}-s1`, source: `Iron stores fall on slide ${n}.`, provenance: "lecture", paraphrases: ["The body has less iron.", "The iron cupboard is nearly empty.", "Less iron means less hemoglobin.", "The patient has low reserves."], why: "The marrow needs iron to build hemoglobin, so low stores show up in the blood." }], terms: [{ term: "Stores", meaning: "Iron kept for later" }], recall: [] })) }); // recall left empty
  }
  if (k.includes("points")) return JSON.stringify({ points: [...c.matchAll(/^\[(\d+\.\d+)\]/gm)].map((m) => ({ id: m[1], ways: ["The finding moves with iron.", "Like a fuel light in a car.", "Less iron leads to this change.", "The patient may feel tired.", "If an exam mentions low iron, think of this."], why: "The marrow has too little iron to build hemoglobin, so this changes early.", q: "Why does this change before the patient feels ill?", a: "Stores empty first" })) });
  if (k.includes("mcqs")) { const n = count(o, "mcqs"); return JSON.stringify({ mcqs: Array.from({ length: n }, (_, i) => mcq(i, { pages: [(i % 20) + 1] })) }); }
  if (k.includes("clinical")) { const n = count(o, "clinical"); return JSON.stringify({ clinical: Array.from({ length: n }, (_, i) => mcq(i, { pages: [i + 1], vignette: `Case ${uid()}: A 3${i}-year-old teacher has been tired for two months. She eats ice every day. Her nails are thin and spoon shaped.`, reasoning: ["Tired and pale", "Ice craving points to low iron"], clues: ["eats ice every day", "thin and spoon shaped"], pearl: "Ask about ice." })) }); }
  if (k.includes("diagrams")) return JSON.stringify({ diagrams: Array.from({ length: 6 }, (_, i) => ({ id: `x${i}`, title: `Iron path ${i}`, kind: "flow", caption: "How iron moves", nodes: [{ id: "a", label: "Gut" }, { id: "b", label: "Blood" }, { id: "c", label: "Marrow" }], edges: [{ from: "a", to: "b" }, { from: "b", to: "zz" }], legend: [], pages: [i + 1] })), loops: Array.from({ length: 12 }, (_, i) => ({ id: `l${i}`, title: `Loop ${i}`, template: "conveyor", stages: ["in", "out"], caption: "c", pages: [i + 1] })) });
  if (k.includes("finalRevision")) return JSON.stringify({ finalRevision: { mustKnow: ["a", "b", "c", "d", "e", "f", "g", "h"], lastMinute: ["a", "b", "c", "d", "e"] } });
  if (k.includes("comparisonTables")) return JSON.stringify({ comparisonTables: [{ title: "Iron deficiency vs thalassemia", columns: ["Feature", "Iron deficiency", "Thalassemia trait"], rows: [["Stores", "Low", "Normal or high"], ["Cause", "Blood loss", "Globin gene change"], ["Cell size", "Small", "Small"], ["Mentzer index", "Above 13", "Below 13"], ["Treatment", "Oral iron", "None needed"]], pages: [2] }], flowcharts: [{ id: "f1", title: "How anemia develops", steps: [{ label: "Blood loss", detail: "Iron leaves the body" }, { label: "Stores fall", detail: "Reserves are used" }, { label: "Marrow starves", detail: "Less hemoglobin" }, { label: "Anemia", detail: "Pale small cells" }], pages: [3] }], mindMap: { center: "Iron", branches: [{ label: "Causes", children: ["Loss", "Diet"] }, { label: "Signs", children: ["Pica", "Nails"] }, { label: "Tests", children: ["Stores", "Film"] }] }, mnemonics: [{ title: "m", mnemonic: "IRON", expansion: ["i"], pages: [1], provenance: "simplified" }], traps: [1, 2, 3, 4].map((p) => ({ trap: `Trap ${p}`, truth: "Truth", pages: [p] })) });
  if (k.includes("concepts")) return JSON.stringify({ concepts: [1, 2, 3].map((p) => ({ id: `c${p}`, concept: `C${p}`, simple: "s", paraphrase: "p", pages: [p] })), interlinks: [["Blood loss", "Low stores"], ["Low stores", "Pale cells"], ["Poor diet", "Slow repair"]].map(([a, b], i) => ({ id: `i${i}`, from: a, to: b, relation: "causes", explanation: `${a} leads to ${b}.`, pages: [i + 1] })) });
  if (k.includes("flashcards")) { const n = count(o, "flashcards"); return JSON.stringify({ flashcards: Array.from({ length: n }, (_, i) => ({ id: `f${i}`, format: ["qa", "term", "clue", "mechanism", "lab", "number", "compare"][i % 7], front: `Card about ${uid()} ${TERMS[(serial + i) % 40]}`, hints: ["Which system does this belong to?", "Compare what two results would predict."], back: `Answer ${uid()} for ${TERMS[(serial * 7 + i) % 40]}`, explanation: `Because ${uid()} matters in ${TERMS[(serial * 3 + i) % 40]}`, topic: "Iron", pages: [(i % 20) + 1] })) }); }
  // games: one object per requested type
  if (games === "some") return JSON.stringify(Object.fromEntries(k.slice(0, 2).map((t) => [t, { bad: true }])));
  return JSON.stringify({ sequence: { id: "x", title: "Order", instructions: "i", concept: "c", pages: [3], steps: ["Blood loss", "Stores fall", "Marrow starves", "Anemia"] } });
}

const label = (o: Ask) => Object.keys(o.schema?.properties ?? {})[0] ?? "?";
function provider(reply: (o: Ask) => string, log: string[]) {
  return { name: "gemini", model: "pretend", complete: async (o: Ask) => { log.push(label(o)); return { text: reply(o), stop: "stop", ms: 1, usage: { model: "pretend", provider: "gemini", inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 } }; } };
}
const hooks = { onStage: () => {}, onUsage: () => {}, guard: () => {} };
const lecture = (name: string) => { const dir = path.join(TMP, name); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify({ title: "Iron deficiency anemia" })); return dir; };
const read = (dir: string, f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));

test("a 30-slide lecture finishes all 11 sections with about 20 AI calls, repairing the usual slips itself", async () => {
  const { runPipeline } = await import("../../src/lib/ai/pipeline");
  const dir = lecture("full");
  const log: string[] = [];
  await runPipeline(provider((o) => answer(o), log) as never, { dir, extraction: extraction() as never, model: "pretend", includePremium: true, mode: "complete" }, hooks);
  const prog = read(dir, "progress.json");
  assert.deepEqual(prog.failures, [], JSON.stringify(prog.failures));
  assert.equal(prog.done, 11, JSON.stringify(prog.sections));
  if (process.env.SHOW_CALLS) console.log(log.length, log.join(", "));
  assert.ok(log.filter((l) => l === "points").length <= 2 && log.length <= 26, `used ${log.length} calls: ${log.join(", ")}`);
  const core = read(dir, "study-core.json");
  assert.ok(core.keywords.length >= 30);
  assert.ok(core.keywords.every((k: { pages: number[]; emphasis: string[] }) => k.pages.length && k.emphasis[0] === "term"), "missing slide numbers are looked up; unknown highlight kinds are neutral");
  assert.deepEqual(core.keywords.find((k: { term: string }) => k.term === "Koilonychia").pages, [4], "the slide that teaches the term");
  assert.ok(core.summaries.master[0].points.every((p: { priority: string }) => p.priority === "medium"));
  assert.ok(core.summaries.triggers.every((t: { pages: number[] }) => t.pages.every((n) => n <= 30)), "no citation outside the lecture");
  assert.ok(core.diagrams.every((d: { edges: unknown[] }) => d.edges.length === 1), "arrows to missing boxes are dropped");
  const q = read(dir, "questions.json");
  assert.equal(q.mcqs.length, 35);
  assert.equal(q.clinical.length, 8);
  assert.ok(q.mcqs.every((m: { whenCorrect: string[] }) => m.whenCorrect.length === 4));
  const { pointCount } = await import("../../src/lib/content/slide-points");
  const { smartRecall } = await import("../../src/lib/content/smart-recall");
  const pages = read(dir, "study-pages.json").pages;
  assert.equal(pointCount(pages, extraction().pages.slice(1)).missing.size, 0, "no slide counts as done with only one of its points explained");
  assert.ok(pages.every((p: never) => smartRecall(p, { concepts: [], interlinks: [], ...core }).length >= 3), "every slide has recall questions");
  const games = read(dir, "activities.json").activities;
  assert.ok(games.length >= 22, `${games.length} games`);
  const { Activity } = await import("../../src/lib/schema/lecture");
  assert.ok(games.every((g: unknown) => Activity.safeParse(g).success));
});

test("allowance used up in the middle: finished parts are kept, the rest is paused with a time, and the next run only does the rest", async () => {
  const { runPipeline } = await import("../../src/lib/ai/pipeline");
  const { AIError } = await import("../../src/lib/ai/provider");
  const dir = lecture("paused");
  const log: string[] = [];
  let left = 9;
  const at = Date.now() + 5 * 3600_000;
  const limited = provider((o) => { if (left-- <= 0) { const e = new AIError("no_credits", "used up"); e.resumeAt = at; throw e; } return answer(o); }, log);
  await runPipeline(limited as never, { dir, extraction: extraction() as never, model: "pretend", includePremium: true, mode: "complete" }, hooks);
  const prog = read(dir, "progress.json");
  assert.ok(prog.paused.length > 0);
  assert.equal(prog.failures.length, 0, `a used-up allowance is not an error: ${prog.failures.join("; ")}`);
  assert.equal(prog.pauseKind, "quota");
  assert.equal(Date.parse(prog.resumeAt), at);
  const first = prog.done;
  const second: string[] = [];
  await runPipeline(provider((o) => answer(o), second) as never, { dir, extraction: extraction() as never, model: "pretend", includePremium: true, mode: "complete" }, hooks);
  const after = read(dir, "progress.json");
  assert.equal(after.done, 11, JSON.stringify([after.sections, after.detail]));
  assert.ok(first < 11 && second.length <= 22 - 6, `second run used ${second.length} calls`);
  assert.equal(read(dir, "questions.json").mcqs.length, 35);
});

test("wherever the allowance runs out, nothing is reported as an error and the next run finishes", async () => {
  const { runPipeline } = await import("../../src/lib/ai/pipeline");
  const { AIError } = await import("../../src/lib/ai/provider");
  for (const allowed of (process.env.SWEEP ? Array.from({ length: 26 }, (_, i) => i) : [2, 13, 19])) {
    const dir = lecture(`cut-${allowed}`);
    let left = allowed;
    const cut = provider((o) => { if (left-- <= 0) { const e = new AIError("no_credits", "used up"); e.resumeAt = Date.now() + 3600_000; throw e; } return answer(o, "some"); }, []);
    const opts = { dir, extraction: extraction() as never, model: "pretend", includePremium: true, mode: "complete" as const };
    await runPipeline(cut as never, opts, hooks);
    const prog = read(dir, "progress.json");
    assert.deepEqual(prog.failures, [], `after ${allowed} calls: ${prog.failures.join("; ")}`);
    assert.ok(prog.done === 11 || prog.paused.length > 0);
    await runPipeline(provider((o) => answer(o), []) as never, opts, hooks);
    assert.equal(read(dir, "progress.json").done, 11, `second run after ${allowed} calls`);
  }
});

test("a very long deck (240 slides) keeps every whole-lecture prompt small enough for all free models", async () => {
  const { runPipeline } = await import("../../src/lib/ai/pipeline");
  const dir = lecture("long");
  const sizes: number[] = [];
  const log: string[] = [];
  const ex = { ...extraction(30), pageCount: 240, fileHash: "long", pages: Array.from({ length: 240 }, (_, i) => ({ n: i + 1, text: `${pageText((i % 40) + 1)} Extra detail ${i}. `.repeat(3), emphasis: Array.from({ length: 12 }, (_, j) => ({ text: `${TERMS[(i + j) % 40]} detail ${i}-${j}`, kinds: ["bold"] })), imageCount: 0, needsReview: false })) };
  await runPipeline(provider((o) => { sizes.push(o.content.length); return answer(o); }, log) as never, { dir, extraction: ex as never, model: "pretend", includePremium: true, mode: "complete" }, hooks);
  assert.ok(Math.max(...sizes) < 56_000, `largest prompt ${Math.max(...sizes)} characters`);
  if (process.env.SHOW_CALLS) console.log(log.length, log.filter((l) => l !== "pages").join(", "), Math.max(...sizes));
  const other = log.filter((l) => l !== "pages" && l !== "points").length;
  assert.ok(log.filter((l) => l === "points").length <= 12, "up to 20 skipped points share one call");
  assert.ok(other <= 20, `${other} calls besides the slides`);
  assert.equal(log.filter((l) => l === "pages").length, 48, "five slides per call, none repeated");
});

test("job: with every free model used up it waits for the reset, survives a restart and then finishes by itself", async () => {
  Object.assign(process.env, { AI_PROVIDER: "gemini", AI_API_KEY: "job-key", AI_MAX_RPM: "0", AI_REQUIRE_FREE: "true" });
  for (const k of ["AI_FALLBACK", "AI_EXTRA_FREE_MODELS", "AI_MODEL_FAST", "AI_MODEL_QUALITY"]) delete process.env[k];
  const { mutate } = await import("../../src/lib/db/store");
  const { userDir } = await import("../../src/lib/content/store");
  const jobs = await import("../../src/lib/ai/jobs");
  const { resetQuotaForTests, nextReset } = await import("../../src/lib/ai/quota");
  mutate((db) => { db.users.push({ id: "u-wait", email: "wait@test.local", profile: { cloudProviders: ["gemini"] } } as never); });
  const dir = path.join(userDir("u-wait"), "u-lecture-wait");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify({ title: "Iron deficiency anemia" }));
  fs.writeFileSync(path.join(dir, "extraction.json"), JSON.stringify(extraction()));
  const realFetch = globalThis.fetch;
  let open = false;
  let calls = 0;
  globalThis.fetch = (async (_u: string, init: RequestInit) => {
    calls++;
    if (!open) return new Response(JSON.stringify([{ error: { code: 429, message: "quota", details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } }]), { status: 429 });
    const b = JSON.parse(String(init.body));
    const text = answer({ system: "", content: b.messages[1].content, schema: b.response_format?.json_schema?.schema });
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: "stop" }], usage: { prompt_tokens: 9, completion_tokens: 9 } })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } });
  }) as typeof fetch;
  const until = async (ok: () => boolean, ms: number) => { const t = Date.now(); while (!ok() && Date.now() - t < ms) await new Promise((r) => setTimeout(r, 50)); };
  try {
    const job = jobs.enqueue("u-wait", "u-lecture-wait", true, "complete");
    await until(() => job.status !== "queued" && job.status !== "running", 10_000);
    assert.equal(job.status, "waiting", job.error);
    assert.ok(Math.abs(Date.parse(job.resumeAt!) - nextReset("gemini")) < 5 * 60_000, "continues when Google renews the allowance");
    assert.equal(job.error, undefined);
    assert.ok(calls <= 60, `${calls} refused requests`);
    // the app is closed and opened again after the reset
    const file = path.join(TMP, "jobs.json");
    const saved = JSON.parse(fs.readFileSync(file, "utf8")).map((j: { id: string }) => (j.id === job.id ? { ...j, resumeAt: new Date(Date.now() - 1000).toISOString() } : j));
    fs.writeFileSync(file, JSON.stringify(saved));
    const memory = (globalThis as unknown as { __smleJobs: { jobs: unknown; timers: Map<string, ReturnType<typeof setTimeout>> } }).__smleJobs;
    memory.timers.forEach((t) => clearTimeout(t));
    memory.timers.clear();
    memory.jobs = null;
    resetQuotaForTests();
    open = true;
    jobs.resumeInterrupted();
    const now = () => jobs.getJob(job.id, "u-wait")!;
    assert.equal(now().status, "waiting");
    await until(() => !["waiting", "queued", "running"].includes(now().status), 20_000);
    assert.equal(read(dir, "progress.json").done, 11, JSON.stringify(read(dir, "progress.json").sections));
    assert.equal(now().resumeAt, undefined);
  } finally {
    globalThis.fetch = realFetch;
    jobs.releaseWorker();
  }
});

test("Finish all: unfinished guides take turns, the nearly finished ones first; the others wait for the next allowance", async () => {
  Object.assign(process.env, { AI_PROVIDER: "gemini", AI_API_KEY: "batch-key", AI_MAX_RPM: "0", AI_REQUIRE_FREE: "true" });
  const { mutate } = await import("../../src/lib/db/store");
  const { userDir } = await import("../../src/lib/content/store");
  const jobs = await import("../../src/lib/ai/jobs");
  const { resetQuotaForTests } = await import("../../src/lib/ai/quota");
  resetQuotaForTests();
  mutate((db) => { db.users.push({ id: "u-batch", email: "batch@test.local", profile: { cloudProviders: ["gemini"] } } as never); });
  const memory = (globalThis as unknown as { __smleJobs: { jobs: object[]; active: Set<string> } }).__smleJobs;
  jobs.listJobs("u-batch");
  for (const [i, done] of [2, 10, 5, 0].entries()) {
    const dir = path.join(userDir("u-batch"), `u-guide-${i}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify({ title: "Iron deficiency anemia" }));
    fs.writeFileSync(path.join(dir, "extraction.json"), JSON.stringify({ ...extraction(), fileHash: `batch-${i}`, pages: extraction().pages.map((p) => ({ ...p, text: `${p.text} Part ${i}.` })) }));
    fs.writeFileSync(path.join(dir, "progress.json"), JSON.stringify({ mode: "complete", sections: {}, failures: [], done }));
    memory.jobs.push({ id: `job-b${i}`, userId: "u-batch", lectureId: `u-guide-${i}`, status: "incomplete", stages: [], costUsd: 0, inputTokens: 0, outputTokens: 0, createdAt: "2026-12-01T00:00:00.000Z", includePremium: true, mode: "complete" });
  }
  const realFetch = globalThis.fetch;
  let left = 60; // enough for two whole guides and a bit, not for four
  let most = 0;
  globalThis.fetch = (async (_u: string, init: RequestInit) => {
    most = Math.max(most, memory.active.size);
    if (left-- <= 0) return new Response(JSON.stringify([{ error: { code: 429, message: "quota", details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } }]), { status: 429 });
    const b = JSON.parse(String(init.body));
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: answer({ system: "", content: b.messages[1].content, schema: b.response_format?.json_schema?.schema }) }, finish_reason: "stop" }], usage: { prompt_tokens: 9, completion_tokens: 9 } })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } });
  }) as typeof fetch;
  try {
    assert.equal(jobs.unfinished("u-batch").length, 4);
    assert.equal(jobs.finishAll("u-batch"), 4);
    const mine = () => jobs.listJobs("u-batch");
    const t = Date.now();
    while (mine().some((j) => j.status === "queued" || j.status === "running") && Date.now() - t < 30_000) await new Promise((r) => setTimeout(r, 50));
    const done = (i: number) => read(path.join(userDir("u-batch"), `u-guide-${i}`), "progress.json").done;
    assert.ok(most <= 2, `${most} guides at once`);
    assert.deepEqual([done(1), done(2)], [11, 11], "the two that were nearest to the end are finished");
    assert.ok(done(0) < 11 && done(3) < 11, JSON.stringify([0, 1, 2, 3].map(done).concat(left)));
    assert.deepEqual(mine().filter((j) => j.status === "waiting").map((j) => j.lectureId).sort(), ["u-guide-0", "u-guide-3"], JSON.stringify(mine().map((j) => [j.lectureId, j.status, j.error])));
    assert.equal(jobs.stopAll("u-batch"), 2);
    assert.equal(jobs.unfinished("u-batch").length, 2, "stopped guides can be finished later");
  } finally {
    globalThis.fetch = realFetch;
    jobs.releaseWorker();
  }
});
