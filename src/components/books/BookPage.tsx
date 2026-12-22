"use client";
/** Opens the student's own textbook PDF at the page about a slide's topic, with the topic words marked. */
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, ExternalLink, FolderOpen, ImageIcon } from "lucide-react";
import type { BookHit } from "@/lib/books-search";
import { GoBack, useCameFrom } from "@/components/shell/GoBack";
import { SectionHeader } from "@/components/ui/SectionHeader";

type Info = { books: { id: string; name: string; pages: number; problem?: string }[]; reading: { name?: string; page?: number; of?: number } | null; hits: BookHit[] };
/** Openly licensed books only (Creative Commons), linked to their official pages. */
const FREE = [
  { name: "Microbiology, Pharmacology, and Immunology for Pre-Clinical Students", fits: "bacteria, viruses, hypersensitivity, tolerance (Virginia Tech)", url: "https://vtechworks.lib.vt.edu/items/3c62707a-04a5-4d20-b23e-423a8c772d94" },
  { name: "Cell Biology, Genetics, and Biochemistry for Pre-Clinical Students", fits: "glycogen, amino acids, metabolism (Virginia Tech)", url: "https://doi.org/10.21061/cellbio" },
  { name: "Anatomy & Physiology 2e", fits: "body systems and physiology, many diagrams (OpenStax)", url: "https://openstax.org/details/books/anatomy-and-physiology-2e" },
  { name: "Microbiology", fits: "germs and infections in more detail (OpenStax)", url: "https://openstax.org/details/books/microbiology" },
];
const PROBLEM: Record<string, string> = { scanned: "only pictures of pages, so it cannot be searched", locked: "locked with a password", unreadable: "could not be read" };

export function BookPage({ q, s, t = "" }: { q: string; s: string; t?: string }) {
  const [topic, setTopic] = useState(q);
  const [typed, setTyped] = useState(q);
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState("");
  const [at, setAt] = useState<{ id: string; name: string; page: number; words: string[]; y?: number } | null>(null);
  const [trail, setTrail] = useState<number[]>([]); // pages left through a link inside the book
  const cameFrom = useCameFrom();
  const [diagrams, setDiagrams] = useState(false);
  const chosen = useRef(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/books?q=${encodeURIComponent(topic)}&s=${encodeURIComponent(topic === q ? s : "")}&t=${encodeURIComponent(topic === q ? t : "")}`, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) { setError(j.error ?? "Your books could not be opened."); return; }
      setError(""); setInfo(j);
      const h = (j as Info).hits[0];
      if (h && !chosen.current) setAt({ id: h.bookId, name: h.book, page: h.page, words: h.words });
    } catch { setError("The app did not answer. Is it still running?"); }
  }, [topic, q, s, t]);
  useEffect(() => { chosen.current = false; setAt(null); setTrail([]); void load(); }, [load]);
  // while a new book is being read, or none is there yet, look again now and then
  const waiting = !!info && (!!info.reading || !info.books.length);
  useEffect(() => { if (!waiting) return; const t = setInterval(() => void load(), 3000); return () => clearInterval(t); }, [waiting, load]);

  const hits = (info?.hits ?? []).filter((h) => !diagrams || h.diagram);
  const total = info?.books.find((b) => b.id === at?.id)?.pages ?? 0;
  const turn = (n: number) => { if (at && n >= 1 && n <= total) { chosen.current = true; setAt({ ...at, page: n, y: undefined }); } };
  const follow = useCallback((page: number, y?: number) => { chosen.current = true; setAt((now) => { if (!now) return now; return { ...now, page, y }; }); }, []);
  const jump = (page: number, y?: number) => { if (!at) return; setTrail((all) => [...all.slice(-19), at.page]); follow(page, y); };
  const folder = <button className="btn btn-ghost btn-sm" onClick={() => void fetch("/api/books", { method: "POST" })} data-testid="books-folder"><FolderOpen size={15} /> Open my books folder</button>;

  return (
    <div className="space-y-4" data-testid="book-page">
      <div className="sticky top-14 z-20 -mb-2 flex flex-wrap gap-2 py-1.5"><GoBack from={cameFrom ?? "/lectures"} label={cameFrom ? "Go back to where I was studying" : "Go back to My Lectures"} />
        {trail.length > 0 && <button type="button" className="btn btn-ghost btn-sm bg-surface" data-testid="book-back" onClick={() => { const page = trail.at(-1)!; setTrail(trail.slice(0, -1)); follow(page); }}><ArrowLeft size={15} aria-hidden /> Back to book page {trail.at(-1)}</button>}
      </div>
      <SectionHeader kicker="My books" title={topic || "Find a book page"} />
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setTopic(typed.trim()); }}>
        <input className="input min-w-0 flex-1" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Topic to find in your books" />
        <button className="btn btn-primary">Find page</button>{folder}
      </form>
      {error && <p role="alert" className="rounded-lg bg-saffron-soft px-3 py-2 text-sm text-saffron">{error}</p>}
      {info?.reading && <p role="status" className="card px-4 py-3 text-[15px]">Reading {info.reading.name ?? "your new book"}{info.reading.of ? `: page ${info.reading.page} of ${info.reading.of}` : "…"}. This happens once for each book.</p>}
      {info && !info.books.length && !info.reading && (
        <div className="card space-y-2 p-5 text-[15px]" data-testid="books-empty">
          <p className="font-bold">Add your textbook PDFs once</p>
          <p>Press “Open my books folder” and put your PDFs in it (it is called “Med Nexus Books”, inside the app's own folder). They stay on this computer, and no AI is used.</p>
          <p>From your university library, save the PDF chapters it lets you download.</p>
        </div>
      )}
      {info && !info.reading && (
        <details className="card px-4 py-3 text-[15px]" open={!info.books.length} data-testid="free-books">
          <summary className="cursor-pointer font-bold">Free textbooks for your subjects</summary>
          <p className="mt-2 text-sm text-muted">The publishers give these away. Download the PDF on their page, then move it into your books folder.</p>
          <ul className="mt-2 space-y-1.5">{FREE.map((b) => <li key={b.url}><a className="font-bold text-teal underline" href={b.url} target="_blank" rel="noopener noreferrer">{b.name}</a> <span className="text-sm text-muted">{b.fits}</span></li>)}</ul>
        </details>
      )}
      {info?.books.filter((b) => b.problem).map((b) => <p key={b.id} className="text-sm text-muted">{b.name}: {PROBLEM[b.problem!] ?? "could not be read"}.</p>)}
      {info && info.books.length > 0 && !info.hits.length && !info.reading && <p className="card px-4 py-3">None of your books has a page about this. Try fewer or simpler words.</p>}
      {!!info?.hits.length && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_270px]">
          {at && <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="min-w-0 flex-1 truncate" data-testid="book-at">{at.name} · PDF page {at.page}</strong>
              <button className="btn btn-ghost btn-sm" onClick={() => turn(at.page - 1)} disabled={at.page <= 1} aria-label="Previous page"><ChevronLeft size={16} /></button>
              <button className="btn btn-ghost btn-sm" onClick={() => turn(at.page + 1)} disabled={at.page >= total} aria-label="Next page"><ChevronRight size={16} /></button>
              <a className="btn btn-ghost btn-sm" href={`/api/books/file?id=${at.id}#page=${at.page}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Full PDF</a>
            </div>
            <PdfPage id={at.id} n={at.page} words={at.words} y={at.y} onPage={jump} />
          </div>}
          <aside className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={diagrams} onChange={(e) => setDiagrams(e.target.checked)} /> Only pages with diagrams</label>
            {hits.map((h) => <button key={`${h.bookId}-${h.page}`} onClick={() => { chosen.current = true; setTrail([]); setAt({ id: h.bookId, name: h.book, page: h.page, words: h.words }); }} className={`block w-full rounded-xl border px-3 py-2 text-start text-sm ${at?.id === h.bookId && at.page === h.page ? "border-teal bg-teal-soft" : "border-line hover:bg-sunken"}`} data-testid="book-hit">
              <span className="flex items-center gap-1 font-bold">{h.diagram && <ImageIcon size={14} aria-label="Has a diagram" />} Page {h.page}</span>
              <span className="block truncate text-xs text-muted">{h.book}</span>
              <span className="line-clamp-2 text-xs">{h.preview}</span>
            </button>)}
          </aside>
        </div>
      )}
    </div>
  );
}

type Pdf = Awaited<ReturnType<typeof import("pdfjs-dist")["getDocument"]>["promise"]>;
const docs = new Map<string, Promise<Pdf>>();
function open(id: string) {
  let p = docs.get(id);
  if (!p) {
    p = (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return pdfjs.getDocument({ url: `/api/books/file?id=${id}`, isEvalSupported: false, disableAutoFetch: true, disableStream: true, rangeChunkSize: 262144 }).promise;
    })();
    p.catch(() => docs.delete(id));
    docs.set(id, p);
  }
  return p;
}

type Spot = { left: number; top: number; width: number; height: number; url?: string; page?: number; y?: number };
/** The links printed on a page ("Figure 2.95"), as parts of the page's size, with the page each one leads to. */
async function linksOf(doc: Pdf, page: Awaited<ReturnType<Pdf["getPage"]>>): Promise<Spot[]> {
  const v = page.getViewport({ scale: 1 }), out: Spot[] = [];
  for (const a of await page.getAnnotations()) {
    if (a.subtype !== "Link") continue;
    const [x1, y1, x2, y2] = v.convertToViewportRectangle(a.rect);
    const spot = { left: Math.min(x1, x2) / v.width, top: Math.min(y1, y2) / v.height, width: Math.abs(x2 - x1) / v.width, height: Math.abs(y2 - y1) / v.height };
    if (typeof a.url === "string" && /^https?:/i.test(a.url)) { out.push({ ...spot, url: a.url }); continue; }
    try {
      const to = typeof a.dest === "string" ? await doc.getDestination(a.dest) : a.dest;
      if (!Array.isArray(to)) continue;
      const at = typeof to[0] === "number" ? to[0] : await doc.getPageIndex(to[0]);
      const y = to[1]?.name === "XYZ" && typeof to[3] === "number" ? to[3] : undefined;
      out.push({ ...spot, page: at + 1, y });
    } catch { /* the link leads nowhere */ }
  }
  return out;
}

function PdfPage({ id, n, words, y, onPage }: { id: string; n: number; words: string[]; y?: number; onPage: (page: number, y?: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [links, setLinks] = useState<Spot[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "bad">("loading");
  useEffect(() => {
    let live = true;
    let job: { cancel(): void } | null = null;
    setState("loading"); setLinks([]);
    void (async () => {
      try {
        const doc = await open(id);
        const page = await doc.getPage(n);
        const c = ref.current;
        if (!live || !c) return;
        const width = Math.min(1100, Math.max(600, c.parentElement?.clientWidth ?? 800)) * Math.min(2, window.devicePixelRatio || 1);
        const vp = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
        c.width = vp.width; c.height = vp.height;
        const ctx = c.getContext("2d")!;
        const r = page.render({ canvasContext: ctx, viewport: vp });
        job = r;
        await r.promise;
        const { items } = await page.getTextContent();
        if (!live) return;
        ctx.fillStyle = "rgba(255, 214, 0, .32)";
        for (const it of items) {
          if (!("str" in it) || !it.str || !words.some((w) => it.str.toLowerCase().includes(w))) continue;
          const [x1, y1, x2, y2] = vp.convertToViewportRectangle([it.transform[4], it.transform[5] - it.height * 0.2, it.transform[4] + it.width, it.transform[5] + it.height * 0.9]);
          // mark the word itself, not the whole line
          const low = it.str.toLowerCase(), w = x2 - x1;
          for (const word of words) for (let i = low.indexOf(word); i >= 0; i = low.indexOf(word, i + 1)) ctx.fillRect(x1 + (w * i) / low.length, Math.min(y1, y2), (w * word.length) / low.length, Math.abs(y2 - y1));
        }
        setState("ok");
        // a link leads to a place on the page: bring it into view, with the figure above it
        if (y !== undefined) requestAnimationFrame(() => { const box = c.getBoundingClientRect(); const [, top] = page.getViewport({ scale: 1 }).convertToViewportPoint(0, y); window.scrollTo({ top: Math.max(0, window.scrollY + box.top + (top / page.getViewport({ scale: 1 }).height) * box.height - window.innerHeight / 2), behavior: "smooth" }); });
        const found = await linksOf(doc, page).catch(() => []);
        if (live) setLinks(found);
      } catch { if (live) setState("bad"); }
    })();
    return () => { live = false; try { job?.cancel(); } catch { /* finished */ } };
  }, [id, n, words, y]);
  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-white" data-testid="book-canvas" data-state={state}>
      {state !== "ok" && <p className="absolute inset-0 grid place-items-center bg-sunken text-sm text-muted">{state === "bad" ? "This page could not be shown. Try “Full PDF”." : "Opening the page…"}</p>}
      <canvas ref={ref} className="block h-auto w-full" role="img" aria-label={`Book page ${n}`} style={{ minHeight: state === "ok" ? undefined : 320 }} />
      {state === "ok" && links.map((l, i) => {
        const look = { className: "absolute rounded-sm hover:bg-teal/20 focus-visible:bg-teal/20", style: { left: `${l.left * 100}%`, top: `${l.top * 100}%`, width: `${l.width * 100}%`, height: `${l.height * 100}%` } };
        return l.url ? <a key={i} {...look} href={l.url} target="_blank" rel="noopener noreferrer" aria-label="Open link" title={l.url} />
          : <button key={i} type="button" {...look} onClick={() => onPage(l.page!, l.y)} aria-label={`Go to book page ${l.page}`} title={`Go to page ${l.page}`} data-testid="book-link" />;
      })}
    </div>
  );
}
