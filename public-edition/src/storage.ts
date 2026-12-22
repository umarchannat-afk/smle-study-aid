/**
 * The student's library inside their own browser. The shared code works with files and reads them at once (node:fs),
 * which a browser database cannot do. So the files live in memory, and every change is copied to IndexedDB a moment
 * later. "Cold" files (working files of a guide, slide pictures, original PDFs) stay in the database until needed.
 */
type Data = string | Blob;
type Entry = { data?: Data; size: number; mtimeMs: number; cold: boolean };
type StorageProblem = { full: boolean; message: string };

const NAME = "med-nexus";
const HOT = "files", COLD = "large-files", INFO = "large-files-info";
export const isCold = (p: string) => /\/stages\/|\/images\.json$|\/source\.\w+$/.test(p);
const isSource = (p: string) => /\/source\.\w+$/.test(p);
/** Never stored: half-written files, the server's hourly copies and its process lock. Built-in files come with the app. */
const inMemoryOnly = (p: string) => p.endsWith(".tmp") || p.includes("/backups/") || p.endsWith("/worker.lock") || p.startsWith("/med-nexus/content/");

const files = new Map<string, Entry>();
const folders = new Map<string, Set<string>>([["/", new Set()]]);
let db: IDBDatabase | null = null;
let clock = 0;
/** Always newer than the last one: the app notices a changed file by its time. */
const now = () => (clock = Math.max(Date.now(), clock + 0.001));
const missing = (what: string, p: string) => Object.assign(new Error(`ENOENT: no such file or directory, ${what} '${p}'`), { code: "ENOENT" });
const parent = (p: string) => p.slice(0, p.lastIndexOf("/")) || "/";
const leaf = (p: string) => p.slice(p.lastIndexOf("/") + 1);

function addFolder(p: string) {
  if (folders.has(p)) return;
  folders.set(p, new Set());
  addFolder(parent(p));
  folders.get(parent(p))!.add(leaf(p));
}
function place(p: string, e: Entry) {
  addFolder(parent(p));
  folders.get(parent(p))!.add(leaf(p));
  files.set(p, e);
}
function drop(p: string) {
  files.delete(p);
  folders.get(parent(p))?.delete(leaf(p));
}
const inside = (dir: string) => [...files.keys()].filter((p) => p.startsWith(`${dir}/`));

/* ------------------------------ saving to IndexedDB ------------------------------ */
let dirty = new Set<string>();
let moves: [string, string][] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let saving: Promise<void> = Promise.resolve();
let stopped = false;
const problems = new Set<(p: StorageProblem | null) => void>();
export const onStorageProblem = (f: (p: StorageProblem | null) => void) => { problems.add(f); return () => void problems.delete(f); };

function changed(p: string) {
  if (inMemoryOnly(p)) return;
  dirty.add(p);
  timer ??= setTimeout(() => void flush(), 60);
}
/** Writes every waiting change. One transaction, so a crash leaves either all of it or none of it. */
export function flush(): Promise<void> {
  clearTimeout(timer);
  timer = undefined;
  if (stopped || !db || (!dirty.size && !moves.length)) return saving;
  const batch = dirty, moving = moves;
  dirty = new Set();
  moves = [];
  saving = new Promise<void>((done) => {
    const tx = db!.transaction([HOT, COLD, INFO], "readwrite");
    const hot = tx.objectStore(HOT), cold = tx.objectStore(COLD), info = tx.objectStore(INFO);
    for (const [from, to] of moving) { const r = cold.get(from); r.onsuccess = () => { if (r.result !== undefined && files.has(to)) cold.put(r.result, to); }; }
    for (const p of batch) {
      const e = files.get(p);
      if (!e) { hot.delete(p); cold.delete(p); info.delete(p); }
      else if (e.cold) { if (e.data !== undefined) cold.put(e.data, p); info.put({ size: e.size, mtimeMs: e.mtimeMs }, p); }
      else hot.put({ data: e.data, mtimeMs: e.mtimeMs }, p);
    }
    tx.oncomplete = () => { problems.forEach((f) => f(null)); done(); };
    const failed = () => {
      const err = tx.error;
      batch.forEach((p) => dirty.add(p)); // kept in memory and tried again with the next change
      moves = [...moving, ...moves];
      problems.forEach((f) => f({ full: err?.name === "QuotaExceededError", message: err?.message ?? "The browser could not save." }));
      done();
    };
    tx.onabort = failed;
  });
  return saving;
}
/** Another tab works with the library now: never write again from here. */
export function stopSaving() {
  stopped = true;
  db?.close();
  db = null;
}
/** Writes what is left, then leaves the library to another tab. */
export async function handOver() {
  await flush();
  stopSaving();
}

const ask = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function openStorage() {
  db = await new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => { for (const s of [HOT, COLD, INFO]) r.result.createObjectStore(s); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.onblocked = () => no(new Error("blocked"));
  });
  const tx = db.transaction([HOT, INFO]);
  const hot = tx.objectStore(HOT), info = tx.objectStore(INFO);
  const [names, values, largeNames, large] = await Promise.all([ask(hot.getAllKeys()), ask(hot.getAll()), ask(info.getAllKeys()), ask(info.getAll())]);
  names.forEach((p, i) => { const v = values[i] as { data: string; mtimeMs: number }; place(String(p), { data: v.data, size: v.data.length, mtimeMs: v.mtimeMs, cold: false }); });
  largeNames.forEach((p, i) => { const v = large[i] as { size: number; mtimeMs: number }; place(String(p), { size: v.size, mtimeMs: v.mtimeMs, cold: true }); });
  for (const e of files.values()) clock = Math.max(clock, e.mtimeMs);
  const save = () => void flush();
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
  window.addEventListener("pagehide", save);
}

/* ------------------------------ large files ------------------------------ */
const users = new Map<string, number>();
async function load(names: string[]) {
  const need = names.filter((p) => files.get(p)?.cold && files.get(p)!.data === undefined);
  if (!need.length || !db) return;
  await flush();
  const store = db.transaction(COLD).objectStore(COLD);
  const got = await Promise.all(need.map((p) => ask(store.get(p) as IDBRequest<Data | undefined>)));
  need.forEach((p, i) => { const e = files.get(p); if (e && e.data === undefined) e.data = got[i]; });
}
/** Brings a lecture's working files into memory before its guide is written. */
export async function hydrate(dir: string) {
  users.set(dir, (users.get(dir) ?? 0) + 1);
  await load(inside(dir).filter((p) => !isSource(p)));
}
export function dehydrate(dir: string) {
  const left = (users.get(dir) ?? 1) - 1;
  users.set(dir, left);
  if (left > 0) return;
  users.delete(dir);
  void flush().then(() => { if (!users.has(dir)) for (const p of inside(dir)) { const e = files.get(p)!; if (e.cold && !dirty.has(p)) e.data = undefined; } });
}
/** The original PDF goes straight to the database; it is never kept in memory. */
export async function putSource(p: string, blob: Blob) {
  place(p, { data: blob, size: blob.size, mtimeMs: now(), cold: true });
  changed(p);
  await flush();
  const e = files.get(p);
  if (e && !dirty.has(p)) e.data = undefined;
  return !dirty.has(p);
}
export async function getSource(p: string): Promise<Blob | null> {
  const e = files.get(p);
  if (!e || !db) return null;
  if (e.data instanceof Blob) return e.data;
  await flush();
  const got = await ask(db.transaction(COLD).objectStore(COLD).get(p) as IDBRequest<Data | undefined>);
  return got instanceof Blob ? got : null;
}

/* ------------------------------ whole library (backup, restore, delete) ------------------------------ */
export const listFiles = () => [...files.keys()].filter((p) => !inMemoryOnly(p));
export const usedBytes = () => [...files].reduce((a, [p, e]) => a + (inMemoryOnly(p) ? 0 : e.size), 0);
/** The text files that `want` picks (never the original PDFs: the student still has them). */
export async function readAll(want: (p: string) => boolean): Promise<Record<string, string>> {
  const names = listFiles().filter((p) => !isSource(p) && want(p));
  const borrowed = names.filter((p) => files.get(p)!.data === undefined);
  await load(borrowed);
  const all = Object.fromEntries(names.map((p) => [p, files.get(p)?.data]).filter((x): x is [string, string] => typeof x[1] === "string"));
  for (const p of borrowed) if (!dirty.has(p) && ![...users.keys()].some((dir) => p.startsWith(`${dir}/`))) { const e = files.get(p); if (e) e.data = undefined; }
  return all;
}
export async function eraseAll() {
  await flush();
  stopped = true;
  files.clear();
  if (!db) return;
  const tx = db.transaction([HOT, COLD, INFO], "readwrite");
  for (const s of [HOT, COLD, INFO]) tx.objectStore(s).clear();
  await new Promise<void>((ok, no) => { tx.oncomplete = () => ok(); tx.onabort = () => no(tx.error); });
}

/* ------------------------------ node:fs, as far as the shared code uses it ------------------------------ */
const fs = {
  existsSync: (p: string) => files.has(p) || folders.has(p),
  mkdirSync: (p: string) => addFolder(p),
  readdirSync(p: string): string[] {
    const f = folders.get(p);
    if (!f) throw missing("scandir", p);
    return [...f].sort();
  },
  statSync(p: string) {
    const e = files.get(p);
    if (!e && !folders.has(p)) throw missing("stat", p);
    return { size: e?.size ?? 0, mtimeMs: e?.mtimeMs ?? 0, isFile: () => !!e, isDirectory: () => !e };
  },
  readFileSync(p: string): string {
    const e = files.get(p);
    if (!e) throw missing("open", p);
    if (typeof e.data !== "string") throw new Error(`'${p}' is not in memory`);
    return e.data;
  },
  writeFileSync(p: string, data: string) {
    place(p, { data, size: data.length, mtimeMs: now(), cold: isCold(p) });
    changed(p);
  },
  appendFileSync(p: string, data: string) {
    const before = files.get(p)?.data;
    fs.writeFileSync(p, (typeof before === "string" ? before : "") + data);
  },
  renameSync(from: string, to: string) {
    const e = files.get(from);
    if (!e) throw missing("rename", from);
    if (e.cold && e.data === undefined) moves.push([from, to]);
    drop(from);
    place(to, { ...e, mtimeMs: now(), cold: isCold(to) });
    changed(from);
    changed(to);
  },
  copyFileSync(from: string, to: string) {
    if (!inMemoryOnly(to)) fs.writeFileSync(to, fs.readFileSync(from));
  },
  unlinkSync(p: string) {
    if (!files.has(p)) throw missing("unlink", p);
    drop(p);
    changed(p);
  },
  rmSync(p: string, o: { recursive?: boolean; force?: boolean } = {}) {
    if (!files.has(p) && !folders.has(p)) { if (o.force) return; throw missing("rm", p); }
    for (const f of [...inside(p), ...(files.has(p) ? [p] : [])]) { drop(f); changed(f); }
    for (const d of [...folders.keys()]) if (d === p || d.startsWith(`${p}/`)) folders.delete(d);
    folders.get(parent(p))?.delete(leaf(p));
  },
  chmodSync() { /* a browser has no file permissions */ },
};
export default fs;
