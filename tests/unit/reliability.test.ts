import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "smle-rel-"));
process.env.SMLE_DATA_DIR = TMP;

test("translation job interrupted by a restart is reported as paused (resumable), never as running or done", async () => {
  const { translationJob } = await import("../../src/lib/translate/engine");
  const dir = path.join(TMP, "translations", "u-1", "lec-1", "ar");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "job.json"), JSON.stringify({ key: "u-1|lec-1", lectureId: "lec-1", userId: "u-1", status: "running", startedAt: "", failures: [], progress: {} }));
  const j = translationJob("u-1", "lec-1");
  assert.equal(j?.status, "paused");
  assert.match(j?.error ?? "", /Resume/);
});

test("partial translation is never complete; original English is kept for untranslated strings", async () => {
  const { assemble, translatableFields } = await import("../../src/lib/translate/engine");
  const crypto = await import("node:crypto");
  const h = (s: string) => crypto.createHash("sha1").update(s.trim()).digest("hex").slice(0, 20);
  const src = { title: "Gastric mucosa", items: ["Parietal cells secrete acid", "Chief cells secrete pepsinogen"], id: "kw1", pages: [3] };
  assert.equal(translatableFields(src).length, 3, "ids and page numbers are not translated");
  const tm = { [h("Gastric mucosa")]: "الغشاء المخاطي المعدي" };
  const a = assemble(src, tm);
  assert.equal(a.translated, 1);
  assert.equal(a.total, 3);
  assert.equal(a.value.items[0], "Parietal cells secrete acid", "untranslated text stays English");
  assert.equal(src.title, "Gastric mucosa", "source is not mutated");
});

test("study targets come from raw slides exactly as the validator counts them (no padding, no shortfall)", async () => {
  const { targetsFor } = await import("../../src/lib/ai/pipeline");
  const pages = [{ text: "Title slide" }, ...Array.from({ length: 6 }, (_, i) => ({ text: `Slide ${i} ${"mechanism of disease ".repeat(10)}` }))];
  const t = targetsFor(pages);
  assert.equal(t.contentPages, 6, "title slide excluded");
  assert.equal(t.mcq, 24);
});
