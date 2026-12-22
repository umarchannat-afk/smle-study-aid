import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { DATA_DIR } from "./paths";
import type { Book } from "./books-search";

/** The person's own textbook PDFs. They stay in this folder (never in git); only a text index is kept with the app's data. */
export const BOOKS_DIR = process.env.MEDNEXUS_BOOKS_DIR ? path.resolve(process.env.MEDNEXUS_BOOKS_DIR) : path.join(process.cwd(), "Med Nexus Books");
const INDEX = path.join(DATA_DIR, "books-index");
const G = globalThis as unknown as { __books?: Map<string, { at: number; book: Book }>; __booksRun?: boolean };
const loaded = (G.__books ??= new Map());

const pdfs = () => { try { return fs.readdirSync(BOOKS_DIR, { recursive: true }).map(String).filter((f) => /\.pdf$/i.test(f) && !path.basename(f).startsWith(".")); } catch { return []; } };

/** Books whose PDF is still in the folder. */
export function listBooks(): Book[] {
  const here = new Set(pdfs());
  let names: string[] = [];
  try { names = fs.readdirSync(INDEX).filter((f) => /^[0-9a-f]{16}\.json$/.test(f)); } catch { /* nothing read yet */ }
  const newest = new Map<string, { at: number; book: Book }>();
  for (const f of names) {
    const file = path.join(INDEX, f);
    const at = fs.statSync(file).mtimeMs;
    let x = loaded.get(f);
    if (!x || x.at !== at) { try { x = { at, book: JSON.parse(fs.readFileSync(file, "utf8")) as Book }; loaded.set(f, x); } catch { continue; } }
    if (here.has(x.book.file) && (newest.get(x.book.file)?.at ?? 0) < at) newest.set(x.book.file, x); // a replaced PDF is read again under a new id
  }
  return [...newest.values()].map((x) => x.book).sort((a, b) => a.name.localeCompare(b.name));
}

/** Starts reading new books in a separate process, so the app stays quick. Returns the progress. */
export function readNewBooks(): { name?: string; page?: number; of?: number; done?: boolean } | null {
  fs.mkdirSync(BOOKS_DIR, { recursive: true });
  const known = new Set(listBooks().map((b) => b.file));
  if (!G.__booksRun && pdfs().some((f) => !known.has(f))) {
    G.__booksRun = true;
    const child = spawn(process.execPath, [path.join(process.cwd(), "scripts", "index-books.mjs"), BOOKS_DIR, INDEX], { stdio: "ignore" });
    child.on("exit", () => { G.__booksRun = false; });
    child.on("error", () => { G.__booksRun = false; });
  }
  if (!G.__booksRun) return null;
  try { return JSON.parse(fs.readFileSync(path.join(INDEX, "_status.json"), "utf8")); } catch { return {}; }
}

/** Real path of a book's PDF, only when it is inside the books folder. */
export function bookFile(id: string): string | null {
  const b = listBooks().find((x) => x.id === id);
  if (!b) return null;
  const full = path.resolve(BOOKS_DIR, b.file);
  return full.startsWith(BOOKS_DIR + path.sep) && fs.existsSync(full) ? full : null;
}

/** Shows the folder in Finder. */
export function openFolder() {
  fs.mkdirSync(BOOKS_DIR, { recursive: true });
  if (process.platform === "darwin") spawn("open", [BOOKS_DIR], { stdio: "ignore" }).on("error", () => {});
}
