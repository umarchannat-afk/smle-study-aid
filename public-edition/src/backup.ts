/**
 * The whole library in one file, because a browser can lose its data (cleared history, new phone). The backup never
 * holds the AI key or the original PDFs. A guide for a classmate is a different file: see src/lib/content/share.ts.
 */
import path from "node:path";
import { userDir } from "@/lib/content/store";
import { listAllJobs } from "@/lib/ai/jobs";
import { ME } from "./shims/session";
import fs, { flush, isCold, readAll } from "./storage";

const FORMAT = "med-nexus-backup";
const LIBRARY = "/med-nexus/.data/";
/** Settings, progress and saved explanations that the shared code keeps outside the library. */
const OURS = /^(sa|mn|why):(?!google-key)/;
const MAX_TEXT = 500_000_000;

async function gzip(text: string) {
  return new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).blob();
}
async function gunzip(file: Blob) {
  const reader = file.stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const parts: BlobPart[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new Blob(parts).text();
    size += value.byteLength;
    if (size > MAX_TEXT) { await reader.cancel(); throw new Error("too large"); }
    parts.push(value as BlobPart);
  }
}

export async function makeBackup(): Promise<{ name: string; blob: Blob }> {
  // a finished guide does not need its working files (slide pictures, finished AI steps) any more
  const last = new Map(listAllJobs().map((j) => [`${path.join(userDir(ME), j.lectureId)}/`, j.status]));
  const finished = [...last].filter(([, status]) => status === "done").map(([dir]) => dir);
  const files = await readAll((p) => !isCold(p) || !finished.some((dir) => p.startsWith(dir)));
  const settings = Object.fromEntries(Object.keys(localStorage).filter((k) => OURS.test(k)).map((k) => [k, localStorage.getItem(k)]));
  const blob = await gzip(JSON.stringify({ format: FORMAT, version: 1, madeAt: new Date().toISOString(), files, settings }));
  return { name: `Med Nexus backup ${new Date().toLocaleDateString("en-CA")}.mednexus-backup`, blob };
}

/** Puts a backup into this browser. Lectures that are only here stay; the same lecture is replaced by the backup's copy. */
export async function restoreBackup(file: Blob): Promise<{ ok: true; lectures: number } | { ok: false }> {
  try {
    const b = JSON.parse(await gunzip(file)) as { format?: string; version?: number; files?: Record<string, unknown>; settings?: Record<string, unknown> };
    if (b.format !== FORMAT || b.version !== 1 || !b.files) return { ok: false };
    const files = Object.entries(b.files).filter((x): x is [string, string] => x[0].startsWith(LIBRARY) && !x[0].split("/").includes("..") && typeof x[1] === "string");
    if (!files.length) return { ok: false };
    for (const [, text] of files.filter(([p]) => p.endsWith(".json"))) JSON.parse(text); // a damaged file changes nothing
    for (const [p, text] of files) fs.writeFileSync(p, text);
    for (const [k, v] of Object.entries(b.settings ?? {})) if (OURS.test(k) && typeof v === "string") localStorage.setItem(k, v);
    await flush();
    return { ok: true, lectures: files.filter(([p]) => p.endsWith("/meta.json")).length };
  } catch {
    return { ok: false };
  }
}
export function eraseSettings() {
  for (const k of Object.keys(localStorage)) if (/^(sa|mn|why):/.test(k)) localStorage.removeItem(k);
}
