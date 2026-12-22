/** Guide files for classmates: what goes out, what comes back in, and that a file from a stranger cannot do harm. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "smle-share-"));
process.env.SMLE_DATA_DIR = TMP;
process.env.SESSION_SECRET ||= "test-secret-test-secret-test-secret-1234";

const SRC = path.join(process.cwd(), "content", "lectures", "biochem-heme-synthesis");
const user = (id: string) => ({ user: { id, email: `${id}@x.local`, name: id, role: "student", createdAt: "" }, sub: {}, plan: { id: "advanced" }, features: new Set() }) as never;
const dirOf = (uid: string, id: string) => path.join(TMP, "user-lectures", uid, id);
/** A finished guide owned by one student, made from the built-in example. */
function lecture(uid: string, id: string) {
  const dir = dirOf(uid, id);
  fs.mkdirSync(path.join(dir, "stages"), { recursive: true });
  for (const f of ["study-pages.json", "study-core.json", "activities.json", "flashcards.json", "questions.json"]) fs.copyFileSync(path.join(SRC, f), path.join(dir, f));
  const meta = JSON.parse(fs.readFileSync(path.join(SRC, "meta.json"), "utf8"));
  fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify({ ...meta, id, title: "Heme / Synthesis: الهيم", generator: { ...meta.generator, generatedAt: "2026-12-20T10:00:00.000Z" } }));
  fs.copyFileSync(path.join(process.cwd(), "content", "extracted", "biochem-heme-synthesis.json"), path.join(dir, "extraction.json"));
  fs.writeFileSync(path.join(dir, "source.pdf"), "%PDF original slides");
  fs.writeFileSync(path.join(dir, "stages", "x.json"), "[]");
  const tm = path.join(TMP, "translations", uid, id, "ar");
  fs.mkdirSync(tm, { recursive: true });
  fs.writeFileSync(path.join(tm, "tm.json"), JSON.stringify({ "0123456789abcdef0123": "الهيم" }));
}

test("a guide travels to a classmate complete, without the slides file, the account or the working files", async () => {
  const { packGuide, openGuide } = await import("../../src/lib/content/share");
  const store = await import("../../src/lib/content/store");
  lecture("umar", "u-heme-1");
  const { name, bytes } = await packGuide("u-heme-1", user("umar"));
  assert.equal(name, "Heme Synthesis الهيم.mednexus");
  const text = gunzipSync(bytes).toString("utf8");
  assert.ok(!text.includes("original slides") && !text.includes("umar") && !text.includes("@x.local"));

  const got = await openGuide(bytes, user("sara"));
  assert.match(got.id, /^u-heme-synthesis-[0-9a-f]{6}$/);
  assert.equal(got.already, false);
  for (const read of ["getStudy", "getActivities", "getFlashcards", "getQuestions"] as const) assert.deepEqual(store[read](got.id, user("sara")), store[read]("u-heme-1", user("umar")), read);
  assert.equal(store.getExtraction(got.id, user("sara"))!.pages.length, store.getExtraction("u-heme-1", user("umar"))!.pages.length);
  assert.equal(store.getMeta(got.id, user("umar")), null, "the copy is private to the classmate");
  assert.ok(fs.existsSync(path.join(TMP, "translations", "sara", got.id, "ar", "tm.json")));
  assert.equal(store.getReport(got.id, user("sara"))!.complete, store.getReport("u-heme-1", user("umar"))!.complete);

  const twice = await openGuide(bytes, user("sara"));
  assert.deepEqual([twice.id, twice.already], [got.id, true], "opening the same file again does not make a second copy");
});

test("an unfinished guide is not shared, and other people's lectures are not found", async () => {
  const { packGuide } = await import("../../src/lib/content/share");
  lecture("umar", "u-half-1");
  fs.writeFileSync(path.join(dirOf("umar", "u-half-1"), "study-core.json"), "{}");
  await assert.rejects(() => packGuide("u-half-1", user("umar")), /not finished/);
  await assert.rejects(() => packGuide("u-heme-1", user("sara")), /not found/);
});

test("a wrong, damaged, oversized or hostile file is refused or cleaned", async () => {
  const { packGuide, openGuide } = await import("../../src/lib/content/share");
  const { bytes } = await packGuide("u-heme-1", user("umar"));
  const guide = JSON.parse(gunzipSync(bytes).toString("utf8"));
  const pack = (g: unknown) => new Uint8Array(gzipSync(JSON.stringify(g)));
  await assert.rejects(() => openGuide(new TextEncoder().encode("%PDF-1.7 a lecture"), user("ali")), /not a Med Nexus guide file/);
  await assert.rejects(() => openGuide(bytes.slice(0, 5000), user("ali")), /not a Med Nexus guide file/);
  await assert.rejects(() => openGuide(pack({ ...guide, version: 99 }), user("ali")), /newer version/);
  await assert.rejects(() => openGuide(pack({ ...guide, study: { ...guide.study, pages: "none" } }), user("ali")), /damaged or incomplete/);
  await assert.rejects(() => openGuide(new Uint8Array(gzipSync(Buffer.alloc(60_000_000, 32))), user("ali")), /too large/);
  assert.ok(!fs.existsSync(path.join(TMP, "user-lectures", "ali")), "a refused file leaves nothing behind");

  // ids that point elsewhere, unknown fields, one broken game, one broken translation key
  const hostile = { ...guide, meta: { ...guide.meta, id: "x-other", title: "../../../etc", public: true, owner: "umar" }, activities: [...guide.activities, { type: "sequence", steps: 5 }], arabic: { "../../x": "y" } };
  const { id } = await openGuide(pack(hostile), user("ali"));
  assert.match(id, /^u-etc-[0-9a-f]{6}$/);
  const meta = JSON.parse(fs.readFileSync(path.join(dirOf("ali", id), "meta.json"), "utf8"));
  assert.deepEqual([meta.id, meta.public, meta.owner], [id, false, undefined]);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dirOf("ali", id), "activities.json"), "utf8")).activities.length, guide.activities.length);
  assert.ok(!fs.existsSync(path.join(TMP, "translations", "ali", id)));
  assert.deepEqual(fs.readdirSync(path.join(TMP, "user-lectures", "ali")), [id]);
});
