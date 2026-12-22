"use client";
/** Draws one page of the lecture's original PDF (stored privately with the lecture) in the browser. No AI, no cost. */
import { useEffect, useRef, useState } from "react";
import { asset } from "@/lib/edition";

type Doc = { numPages: number; getPage(n: number): Promise<{ getViewport(o: { scale: number }): { width: number; height: number }; render(o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }): { promise: Promise<void>; cancel(): void } }> };
const docs = new Map<string, Promise<Doc | null>>();

function loadDoc(lectureId: string): Promise<Doc | null> {
  let p = docs.get(lectureId);
  if (!p) {
    p = (async () => {
      const r = await fetch(`/api/lectures/${encodeURIComponent(lectureId)}/source`);
      if (!r.ok) return null;
      const data = new Uint8Array(await r.arrayBuffer());
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = asset("/pdf.worker.min.mjs");
      return (await pdfjs.getDocument({ data, isEvalSupported: false }).promise) as unknown as Doc;
    })().catch(() => null);
    docs.set(lectureId, p);
  }
  return p;
}

export function SourceSlide({ lectureId, n, fallback }: { lectureId: string; n: number; fallback: React.ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "ok" | "none">("loading");
  useEffect(() => {
    let alive = true;
    let task: { cancel(): void } | null = null;
    setState("loading");
    void (async () => {
      const doc = await loadDoc(lectureId);
      if (!alive) return;
      if (!doc || n < 1 || n > doc.numPages || !ref.current) { setState("none"); return; }
      try {
        const page = await doc.getPage(n);
        const canvas = ref.current;
        if (!alive || !canvas) return;
        const base = page.getViewport({ scale: 1 });
        const scale = (Math.min(1400, Math.max(600, canvas.parentElement?.clientWidth ?? 600)) * Math.min(2, window.devicePixelRatio || 1)) / base.width;
        const vp = page.getViewport({ scale });
        canvas.width = vp.width; canvas.height = vp.height;
        const job = page.render({ canvasContext: canvas.getContext("2d")!, viewport: vp });
        task = job;
        await job.promise;
        if (alive) setState("ok");
      } catch { if (alive) setState("none"); }
    })();
    return () => { alive = false; try { task?.cancel(); } catch { /* already finished */ } };
  }, [lectureId, n]);
  if (state === "none") return <>{fallback}</>;
  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-white shadow-[0_12px_32px_-14px_rgba(0,0,0,.6)]">
      {state === "loading" && <div className="absolute inset-0 grid place-items-center bg-sunken text-sm text-muted">Loading slide…</div>}
      <canvas ref={ref} className="block h-auto w-full" aria-label={`Original lecture slide ${n}`} role="img" style={{ minHeight: state === "loading" ? 220 : undefined }} />
    </div>
  );
}
