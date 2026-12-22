// Reads the text of every PDF in the books folder, page by page, and saves it for searching. No AI, nothing leaves the computer.
// Usage: node scripts/index-books.mjs <books folder> <index folder>   (started by the app; books already read are skipped)
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const [dir, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const status = (s) => fs.writeFileSync(path.join(out, "_status.json"), JSON.stringify({ ...s, pid: process.pid, at: Date.now() }));
const files = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.pdf$/i.test(f) && !path.basename(f).startsWith("."));
for (const file of files) {
  const full = path.join(dir, file);
  const st = fs.statSync(full);
  const id = createHash("sha1").update(`${file}|${st.size}|${Math.round(st.mtimeMs)}`).digest("hex").slice(0, 16);
  const target = path.join(out, `${id}.json`);
  if (fs.existsSync(target)) continue;
  const name = path.basename(file).replace(/\.pdf$/i, "").replace(/[_]+/g, " ");
  const save = (x) => { fs.writeFileSync(`${target}.tmp`, JSON.stringify({ id, name, file, ...x })); fs.renameSync(`${target}.tmp`, target); };
  try {
    status({ name, page: 0, of: 0 });
    // read in pieces, so a 500 MB book does not have to fit in memory
    const doc = await getDocument({ url: full, isEvalSupported: false, useSystemFonts: false, disableFontFace: true, verbosity: 0 }).promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      let text = "";
      try {
        const page = await doc.getPage(n);
        text = (await page.getTextContent()).items.map((i) => (i.str ?? "") + (i.hasEOL ? "\n" : "")).join(" ").replace(/-\s*\n\s*/g, "").replace(/\s+/g, " ").trim().slice(0, 9000);
        page.cleanup();
      } catch { /* one broken page does not stop the book */ }
      pages.push(text);
      if (n % 20 === 0) status({ name, page: n, of: doc.numPages });
    }
    await doc.destroy();
    save({ pages, problem: pages.filter((p) => p.length > 60).length < pages.length * 0.1 ? "scanned" : undefined });
  } catch (e) {
    save({ pages: [], problem: e?.name === "PasswordException" ? "locked" : "unreadable" });
  }
}
status({ done: true });
