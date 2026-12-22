/** The browser stand-ins of the open edition (public-edition/src) behave like the Node modules they replace. */
import test from "node:test";
import assert from "node:assert/strict";
import nodeCrypto from "node:crypto";
import nodePath from "node:path";
import { createHash, randomBytes } from "../../public-edition/src/shims/crypto";
import path from "../../public-edition/src/shims/path";
import fs, { isCold, listFiles, readAll } from "../../public-edition/src/storage";

test("hashes are the same as Node's, so saved files keep their names", () => {
  for (const name of ["sha1", "sha256"])
    for (const text of ["", "abc", "x".repeat(55), "x".repeat(56), "x".repeat(64), "y".repeat(5000), "الأنيميا المنجلية 🩸"])
      assert.equal(createHash(name).update(text).digest("hex"), nodeCrypto.createHash(name).update(text).digest("hex"), `${name} of ${text.length} characters`);
  assert.equal(createHash("sha1").update("a").update("b").digest("hex"), nodeCrypto.createHash("sha1").update("ab").digest("hex"));
  assert.match(randomBytes(4).toString("hex"), /^[0-9a-f]{8}$/);
  assert.throws(() => createHash("md5").update("a").digest("hex"), /not available/);
});

test("paths are built the same way as Node's, and cannot leave a folder unnoticed", () => {
  const { posix } = nodePath;
  for (const parts of [["/a", "b", "c.json"], ["/a/b/", "../c"], ["/a", "", "b"], ["a", "./b"], ["/a", "../../.."]]) {
    assert.equal(path.join(...parts), posix.join(...parts), parts.join(" "));
    assert.equal(path.resolve("/x", ...parts), posix.resolve("/x", ...parts), parts.join(" "));
  }
  for (const p of ["/a/b/c.json", "/c", "c.tar.gz", "/a/.env"]) {
    assert.equal(path.basename(p), posix.basename(p));
    assert.equal(path.extname(p), posix.extname(p));
    assert.equal(path.dirname(p), posix.dirname(p));
  }
});

test("the file system in the browser: write, list, rename, delete", async () => {
  const dir = "/med-nexus/.data/user-lectures/me/u-iron-000001";
  assert.equal(fs.existsSync(dir), false);
  fs.writeFileSync(`${dir}/meta.json.tmp`, '{"a":1}');
  fs.renameSync(`${dir}/meta.json.tmp`, `${dir}/meta.json`);
  fs.writeFileSync(`${dir}/stages/overview.json`, "{}");
  assert.equal(fs.readFileSync(`${dir}/meta.json`), '{"a":1}');
  assert.deepEqual(fs.readdirSync(dir), ["meta.json", "stages"]);
  assert.ok(fs.statSync(`${dir}/stages`).isDirectory());
  const before = fs.statSync(`${dir}/meta.json`).mtimeMs;
  fs.writeFileSync(`${dir}/meta.json`, '{"a":2}');
  assert.ok(fs.statSync(`${dir}/meta.json`).mtimeMs > before, "a changed file is always newer");
  assert.ok(isCold(`${dir}/stages/overview.json`) && isCold(`${dir}/images.json`) && isCold(`${dir}/source.pdf`) && !isCold(`${dir}/study-core.json`));
  assert.deepEqual(Object.keys(await readAll((p) => !isCold(p))), [`${dir}/meta.json`], "a backup of a finished guide leaves its working files out");
  assert.throws(() => fs.readFileSync(`${dir}/nothing.json`), (e: Error & { code?: string }) => e.code === "ENOENT");
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(fs.existsSync(`${dir}/meta.json`), false);
  assert.deepEqual(listFiles(), []);
});
