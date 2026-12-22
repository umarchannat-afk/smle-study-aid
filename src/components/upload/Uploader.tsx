"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { UploadCloud, FileText, Loader2, AlertTriangle, CheckCircle2, RotateCcw, Trash2, Eye, X, Plus, Save, Wand2, ShieldCheck } from "lucide-react";
import { extractFile, ExtractError, MAX_MB, type XResult } from "@/lib/extract/browser";
import { OPEN_EDITION } from "@/lib/edition";

const SUBJECTS = ["Anatomy", "Physiology", "Biochemistry", "Histology", "Microbiology", "Pathology", "Pharmacology", "Immunology", "Parasitology", "Community Medicine", "Clinical", "Other"];
type Item = {
  id: string;
  file: File;
  status: "queued" | "extracting" | "ready" | "error" | "saving" | "saved";
  progress: string;
  pct: number;
  error?: string;
  result?: XResult;
  title: string;
  subject: string;
  module: string;
  year?: number;
  semester?: number;
  lectureId?: string;
  genMsg?: string;
};

export function Uploader() {
  const router = useRouter();
  const [items, setItemsState] = useState<Item[]>([]);
  const ref = useRef<Item[]>([]);
  const setItems = (fn: (xs: Item[]) => Item[]) => {
    ref.current = fn(ref.current);
    setItemsState(ref.current);
  };
  const [preview, setPreview] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const running = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const patch = (id: string, p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)));

  const add = (files: FileList | File[]) => {
    const next = Array.from(files).map<Item>((file) => ({
      id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`,
      file, status: "queued", progress: "Waiting…", pct: 0,
      title: file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim(),
      subject: guessSubject(file.name), module: "",
    }));
    setItems((xs) => [...xs, ...next]);
    void pump();
  };

  // controlled queue: one extraction at a time keeps the browser responsive on iPads
  async function pump() {
    if (running.current) return;
    running.current = true;
    try {
      for (let it = ref.current.find((x) => x.status === "queued"); it; it = ref.current.find((x) => x.status === "queued")) {
        const id = it.id;
        patch(id, { status: "extracting", progress: "Opening file…" });
        try {
          const result = await extractFile(it.file, (d, t, label) => patch(id, { progress: label, pct: t ? Math.round((d / t) * 100) : 0 }));
          patch(id, { status: "ready", result, pct: 100, progress: `${result.pageCount} pages extracted` });
        } catch (e) {
          patch(id, { status: "error", error: e instanceof ExtractError ? e.message : `Unexpected error while reading "${it.file.name}": ${(e as Error).message}` });
        }
      }
    } finally {
      running.current = false;
    }
  }

  async function save(it: Item, generate: boolean, mode: "express" | "complete" = "complete") {
    if (!it.result) return;
    patch(it.id, { status: "saving", genMsg: undefined });
    const r = await fetch("/api/lectures", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: it.title || it.file.name, subject: it.subject, module: it.module || "Not specified", year: it.year, semester: it.semester, extraction: it.result, autoGenerate: generate, mode }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return patch(it.id, { status: "ready", genMsg: j.error || "Could not save lecture" });
    // keep the original file with the lecture (private to this account)
    const ext = (it.file.name.split(".").pop() || "pdf").toLowerCase();
    const original = await fetch(`/api/lectures/${j.id}/source?ext=${encodeURIComponent(ext)}`, { method: "PUT", body: it.file }).catch(() => undefined);
    const g = j.generation as { started: boolean; reason?: string } | undefined;
    patch(it.id, { status: "saved", lectureId: j.id, genMsg: !original?.ok ? "Lecture text saved. The original file could not be stored." : generate ? (g?.started ? `${mode === "express" ? "Express Revision" : "Complete study guide"} generation started automatically — open the lecture to study sections as they finish.` : g?.reason ?? "Generation did not start.") : undefined });
    router.refresh();
  }

  const current = items.find((x) => x.id === preview);
  return (
    <div className="space-y-5" data-testid="uploader">
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
        className={`card flex flex-col items-center gap-3 border-2 border-dashed px-4 py-10 text-center transition-colors ${drag ? "border-teal bg-teal-soft" : ""}`}
      >
        <UploadCloud size={40} className="text-teal" />
        <div>
          <p className="font-display text-xl font-bold">Drop lectures here</p>
          <p className="text-sm text-muted">PDF · PowerPoint (.pptx) · Word (.docx) · slide photos (PNG/JPG/WebP) — several at once, up to {MAX_MB} MB each</p>
        </div>
        <button className="btn btn-primary" onClick={() => input.current?.click()} data-testid="choose-files"><Plus size={16} /> Choose files</button>
        <input ref={input} type="file" multiple hidden accept=".pdf,.pptx,.docx,.ppt,.doc,.png,.jpg,.jpeg,.webp,application/pdf" onChange={(e) => { if (e.target.files) add(e.target.files); e.target.value = ""; }} data-testid="file-input" />
        <p className="flex items-center gap-1.5 text-xs text-muted"><ShieldCheck size={14} className="shrink-0" /> {OPEN_EDITION ? "Your file is read and saved in this browser only. When a guide is written, the lecture's text goes to Google with your own free key. Never upload information that identifies a patient." : "Extraction runs in your browser. Saved lectures are private to your account. AI generation (when enabled) sends extracted text to the AI provider — never upload patient-identifiable information."}</p>
      </div>

      {items.length > 0 && (
        <ul className="space-y-3" aria-label="Upload queue">
          {items.map((it) => (
            <li key={it.id} className="card p-4" data-testid="upload-item" data-status={it.status}>
              <div className="flex flex-wrap items-center gap-3">
                <FileText size={22} className="text-muted" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{it.file.name}</div>
                  <div className="text-xs text-muted">{(it.file.size / 1e6).toFixed(1)} MB · {it.status === "error" ? "failed" : it.progress}</div>
                </div>
                {it.status === "extracting" && <Loader2 className="animate-spin text-teal" size={20} />}
                {(it.status === "ready" || it.status === "saved") && <CheckCircle2 className="text-ok" size={20} />}
                {it.status === "error" && (
                  <button className="btn btn-ghost btn-sm" onClick={() => { patch(it.id, { status: "queued", error: undefined }); void pump(); }} data-testid="retry-extract"><RotateCcw size={14} /> Retry</button>
                )}
                <button className="btn btn-ghost btn-sm" aria-label="Remove from queue" onClick={() => setItems((xs) => xs.filter((x) => x.id !== it.id))}><Trash2 size={14} /></button>
              </div>
              {it.status === "extracting" && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken"><div className="h-full bg-teal transition-all" style={{ width: `${it.pct}%` }} /></div>}
              {it.status === "error" && <p className="mt-2 flex items-start gap-2 rounded-lg bg-coral-soft px-3 py-2 text-sm text-bad" data-testid="upload-error"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {it.error}</p>}
              {it.result && it.status !== "saved" && (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="chip">{it.result.pageCount} pages</span>
                    <span className="chip chip-teal">{new Set(it.result.pages.flatMap((p) => p.emphasis.map((e) => e.text))).size} emphasised phrases</span>
                    {it.result.pages.some((p) => p.needsReview) && <span className="chip chip-coral">{it.result.pages.filter((p) => p.needsReview).length} pages need review</span>}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                    <input className="input lg:col-span-2" value={it.title} onChange={(e) => patch(it.id, { title: e.target.value })} aria-label="Lecture title" placeholder="Lecture title" data-testid="lecture-title" />
                    <select className="input" value={it.subject} onChange={(e) => patch(it.id, { subject: e.target.value })} aria-label="Subject">{SUBJECTS.map((s) => <option key={s}>{s}</option>)}</select>
                    <input className="input" value={it.module} onChange={(e) => patch(it.id, { module: e.target.value })} placeholder="Module / system" aria-label="Module" />
                    <div className="flex gap-2">
                      <select className="input" value={it.year ?? ""} onChange={(e) => patch(it.id, { year: e.target.value ? Number(e.target.value) : undefined })} aria-label="Academic year"><option value="">Year</option>{[1, 2, 3, 4, 5, 6].map((y) => <option key={y} value={y}>Y{y}</option>)}</select>
                      <select className="input" value={it.semester ?? ""} onChange={(e) => patch(it.id, { semester: e.target.value ? Number(e.target.value) : undefined })} aria-label="Semester"><option value="">Sem</option>{[1, 2, 3].map((y) => <option key={y} value={y}>S{y}</option>)}</select>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn btn-ghost btn-sm" onClick={() => setPreview(it.id)} data-testid="open-preview"><Eye size={14} /> Review & correct extraction</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => save(it, false)} disabled={it.status === "saving"} data-testid="save-lecture"><Save size={14} /> Save to library</button>
                    <button className="btn btn-primary btn-sm" onClick={() => save(it, true, "complete")} disabled={it.status === "saving"} data-testid="save-generate"><Wand2 size={14} /> Save & generate complete guide</button>
                    <button className="btn btn-teal btn-sm" onClick={() => save(it, true, "express")} disabled={it.status === "saving"} data-testid="save-express" title="Overview, high-yield keywords, five-minute summary, mechanisms and comparisons, and a first MCQ set. Upgrade to the complete guide later without repeating work."><Wand2 size={14} /> Express Revision (fastest)</button>
                  </div>
                  {it.genMsg && <p className="text-sm text-bad">{it.genMsg}</p>}
                </div>
              )}
              {it.status === "saved" && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-ok">Saved privately to your library.</span>
                  <a className="btn btn-ghost btn-sm" href={`/lectures/${it.lectureId}`} data-testid="open-saved">Open lecture</a>
                  {it.genMsg && <span className="w-full rounded-lg bg-saffron-soft px-3 py-1.5" data-testid="gen-msg">{it.genMsg}</span>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {current?.result && (
        <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Extraction preview">
          <button className="absolute inset-0 bg-black/50" onClick={() => setPreview(null)} aria-label="Close preview" />
          <div className="relative ml-auto flex h-full w-full max-w-3xl flex-col bg-paper">
            <div className="flex items-center gap-2 border-b border-line px-4 py-3">
              <strong className="flex-1 truncate font-display">Extraction preview — {current.file.name}</strong>
              <button className="btn btn-ghost btn-sm" onClick={() => setPreview(null)} aria-label="Close"><X size={16} /></button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4" data-testid="extraction-preview">
              <p className="text-sm text-muted">Fix any text the extractor missed and add or remove keywords. Pages marked “needs review” were mostly images — type their key text here or let live AI vision transcribe them. Nothing is invented for unreadable pages.</p>
              {current.result.pages.map((p, pi) => (
                <PagePreview key={p.n} page={p} image={current.result!.images?.[String(p.n)]} onChange={(np) => {
                  const pages = [...current.result!.pages];
                  pages[pi] = np;
                  patch(current.id, { result: { ...current.result!, pages } });
                }} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PagePreview({ page, image, onChange }: { page: XResult["pages"][number]; image?: string; onChange: (p: XResult["pages"][number]) => void }) {
  const [kw, setKw] = useState("");
  const uniq = [...new Map(page.emphasis.map((e) => [e.text, e])).values()];
  return (
    <section className="card p-3" data-testid={`preview-page-${page.n}`}>
      <div className="mb-2 flex items-center gap-2">
        <strong>Page {page.n}</strong>
        {page.needsReview && <span className="chip chip-coral">needs review</span>}
        <span className="ml-auto text-xs text-muted">{page.imageCount} images</span>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image && <img src={image} alt={`Rendered page ${page.n}`} className="mb-2 max-h-64 rounded-lg border border-line" />}
      <textarea className="input min-h-[110px] font-mono text-[13px]" value={page.text} onChange={(e) => onChange({ ...page, text: e.target.value, needsReview: page.needsReview && e.target.value.trim().length < 25 })} aria-label={`Text of page ${page.n}`} />
      <div className="mt-2 flex flex-wrap gap-1">
        {uniq.map((e) => (
          <span key={e.text} className="chip" title={e.kinds.join(", ")}>
            {e.text}
            <button aria-label={`Remove keyword ${e.text}`} onClick={() => onChange({ ...page, emphasis: page.emphasis.filter((x) => x.text !== e.text) })}><X size={11} /></button>
          </span>
        ))}
      </div>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (kw.trim()) { onChange({ ...page, emphasis: [...page.emphasis, { text: kw.trim(), kinds: ["manual"], color: null }] }); setKw(""); } }}>
        <input className="input !min-h-[36px]" placeholder="Add a missed keyword" value={kw} onChange={(e) => setKw(e.target.value)} data-testid={`add-kw-${page.n}`} />
        <button className="btn btn-ghost btn-sm">Add</button>
      </form>
    </section>
  );
}

function guessSubject(name: string) {
  const n = name.toLowerCase();
  if (/heme|amino|urea|glycogen|eicosan|biochem|metab/.test(n)) return "Biochemistry";
  if (/patholog|malabsorp|inflammatory bowel|neop|cell injury/.test(n)) return "Pathology";
  if (/gastritis|bacterial|viral|infection|microbio|gram|culture|parasit|protozo/.test(n)) return "Microbiology";
  if (/histo/.test(n)) return "Histology";
  if (/vein|arter|anatomy|limb/.test(n)) return "Anatomy";
  if (/heart sound|cardiac cycle|physio/.test(n)) return "Physiology";
  if (/pharma/.test(n)) return "Pharmacology";
  if (/immun|tolerance/.test(n)) return "Immunology";
  return "Other";
}
