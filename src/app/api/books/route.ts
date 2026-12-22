import { gate, err, json } from "@/lib/api";
import { listBooks, openFolder, readNewBooks } from "@/lib/books";
import { searchBooks } from "@/lib/books-search";
import { OPEN_EDITION } from "@/lib/edition";

/** The computer owner's own books: only the owner's account may search or open them. */
export async function GET(req: Request) {
  if (OPEN_EDITION) return err(404, "Not available in this edition.");
  const g = await gate(undefined, { admin: true });
  if ("res" in g) return g.res;
  const p = new URL(req.url).searchParams;
  const q = (p.get("q") ?? "").slice(0, 200), s = (p.get("s") ?? "").slice(0, 600), t = (p.get("t") ?? "").slice(0, 80);
  const reading = readNewBooks();
  const books = listBooks();
  return json({ books: books.map((b) => ({ id: b.id, name: b.name, pages: b.pages.length, problem: b.problem })), reading, hits: q || s ? searchBooks(books, q, s, 8, t) : [] });
}

export async function POST() {
  if (OPEN_EDITION) return err(404, "Not available in this edition.");
  const g = await gate(undefined, { admin: true });
  if ("res" in g) return g.res;
  openFolder();
  return json({ ok: true });
}
