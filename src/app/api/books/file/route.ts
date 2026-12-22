import fs from "node:fs";
import { Readable } from "node:stream";
import { gate, err } from "@/lib/api";
import { bookFile } from "@/lib/books";
import { OPEN_EDITION } from "@/lib/edition";

/** Sends a book, or only the asked part of it, so one page of a 500 MB book opens quickly. */
export async function GET(req: Request) {
  if (OPEN_EDITION) return err(404, "Not available in this edition.");
  const g = await gate(undefined, { admin: true });
  if ("res" in g) return g.res;
  const file = bookFile(new URL(req.url).searchParams.get("id") ?? "");
  if (!file) return err(404, "Book not found");
  const size = fs.statSync(file).size;
  const base = { "content-type": "application/pdf", "accept-ranges": "bytes", "cache-control": "private, no-store", "content-disposition": "inline" };
  const send = (start: number, end: number) => Readable.toWeb(fs.createReadStream(file, { start, end })) as unknown as ReadableStream;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (!m || (!m[1] && !m[2])) return new Response(send(0, size - 1), { headers: { ...base, "content-length": String(size) } });
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
  return new Response(send(start, end), { status: 206, headers: { ...base, "content-length": String(end - start + 1), "content-range": `bytes ${start}-${end}/${size}` } });
}
