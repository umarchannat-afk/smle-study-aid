"use client";

import { useEffect, useId, useRef, useState } from "react";
import { BookOpen, ChevronLeft, ChevronRight, Download, FileText, Image, LoaderCircle, X, ZoomIn, ZoomOut } from "lucide-react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { useLocale } from "@/components/i18n/LocaleProvider";

type OriginalKind = "pdf" | "image" | "document";

function PdfSlide({ url, n, label }: { url: string; n: number; label: string }) {
  const { t } = useLocale();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [failed, setFailed] = useState(false);
  const [finishedPage, setFinishedPage] = useState<number>();
  const [failedPage, setFailedPage] = useState<number>();

  useEffect(() => {
    let cancelled = false;
    let dispose: (() => Promise<void>) | undefined;
    void (async () => {
      const pdfjs = await import("pdfjs-dist");
      if (cancelled) return;
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const loading = pdfjs.getDocument({ url, isEvalSupported: false });
      dispose = () => loading.destroy();
      const loaded = await loading.promise;
      if (!cancelled) setPdf(loaded);
    })().catch(() => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true;
      void dispose?.().catch(() => {});
    };
  }, [url]);

  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    let task: RenderTask | undefined;
    void (async () => {
      const page = await pdf.getPage(n);
      const element = canvas.current;
      if (cancelled || !element) return;
      const context = element.getContext("2d");
      if (!context) throw new Error("Canvas unavailable");
      const natural = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 2200 / Math.max(natural.width, natural.height) });
      element.width = Math.ceil(viewport.width);
      element.height = Math.ceil(viewport.height);
      task = page.render({ canvasContext: context, viewport });
      await task.promise;
      if (!cancelled) {
        setFailedPage(undefined);
        setFinishedPage(n);
      }
    })().catch(() => { if (!cancelled) setFailedPage(n); });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, n]);

  const error = failed || failedPage === n;
  const ready = !error && finishedPage === n;
  return <>
    {!ready && <p className="mn-source-status" role="status">
      {!error && <LoaderCircle size={20} className="animate-spin" aria-hidden />}
      {t(error ? "This slide image could not be opened. You can open the original file or read the slide text below." : "Loading original slide…")}
    </p>}
    <canvas ref={canvas} role="img" aria-label={label} data-testid="original-slide-canvas" hidden={!ready} />
  </>;
}

function OriginalImage({ url, label }: { url: string; label: string }) {
  const { t } = useLocale();
  const [failed, setFailed] = useState(false);
  return failed ? <p className="mn-source-status" role="status">{t("This slide image could not be opened. You can open the original file or read the slide text below.")}</p>
    // eslint-disable-next-line @next/next/no-img-element
    : <img src={url} alt={label} onError={() => setFailed(true)} />;
}

export function SourceSlideViewer({ lectureId, kind, preparedImage, n, total, text, onNavigate, onClose, onExplain }: {
  lectureId: string;
  kind?: OriginalKind;
  preparedImage?: string | null;
  n: number;
  total: number;
  text?: string;
  onNavigate: (page: number) => void;
  onClose: () => void;
  onExplain: () => void;
}) {
  const { t } = useLocale();
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [showText, setShowText] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const fileUrl = `/api/lectures/${encodeURIComponent(lectureId)}/source`;
  const imageUrl = preparedImage ?? (kind === "image" && n === 1 ? fileUrl : undefined);
  const visual = !!imageUrl || kind === "pdf";
  const label = `${t("Original lecture slide")} ${n}`;

  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) node.showModal();
  }, []);

  function navigate(page: number) {
    if (page < 1 || page > total) return;
    setShowText(false);
    setZoomed(false);
    viewport.current?.scrollTo(0, 0);
    onNavigate(page);
  }

  function dismiss(action = onClose) {
    dialog.current?.close();
    action();
  }

  return (
    <dialog ref={dialog} className="mn-source-dialog" aria-labelledby={title} data-testid="slide-viewer"
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      onKeyDown={(event) => {
        if (zoomed || showText || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
        const next = (event.key === "ArrowRight") !== (document.documentElement.dir === "rtl");
        event.preventDefault();
        navigate(n + (next ? 1 : -1));
      }}>
      <header className="mn-source-header">
        <h2 id={title}><Image size={22} aria-hidden />{t("Original lecture slide")}</h2>
        <button type="button" className="btn btn-ghost" onClick={() => dismiss()} autoFocus><X size={18} aria-hidden />{t("Close")}</button>
      </header>
      <div className="mn-source-navigation" aria-label={t("Slide navigation")}>
        <button type="button" className="btn btn-ghost" onClick={() => navigate(n - 1)} disabled={n <= 1}><ChevronLeft size={19} className="rtl:rotate-180" aria-hidden />{t("Previous slide")}</button>
        <strong aria-live="polite">{t("Slide")} {n} {t("of")} {total}</strong>
        <button type="button" className="btn btn-ghost" onClick={() => navigate(n + 1)} disabled={n >= total}>{t("Next slide")}<ChevronRight size={19} className="rtl:rotate-180" aria-hidden /></button>
      </div>
      <div ref={viewport} className="mn-source-viewport" data-zoom={zoomed && !showText}>
        <div hidden={showText} className="mn-source-visual">
          {imageUrl ? <OriginalImage key={imageUrl} url={imageUrl} label={label} />
            : kind === "pdf" ? <PdfSlide key={fileUrl} url={fileUrl} n={n} label={label} />
              : <p className="mn-source-status">{t(kind === "document"
                ? "This file format has no slide preview. Download the original file or read the slide text below."
                : "No original image is saved for this slide. You can read its extracted text below.")}</p>}
        </div>
        {showText && <div className="mn-source-text" dir="auto">{text || t("No extracted text for this page.")}</div>}
      </div>
      <footer className="mn-source-actions">
        <button type="button" className="btn btn-ghost" onClick={() => setShowText((shown) => !shown)} aria-pressed={showText}><FileText size={18} aria-hidden />{t(showText ? "Back to slide preview" : "Read slide text")}</button>
        {visual && !showText && <button type="button" className="btn btn-ghost" onClick={() => setZoomed((shown) => !shown)} aria-pressed={zoomed}>
          {zoomed ? <ZoomOut size={18} aria-hidden /> : <ZoomIn size={18} aria-hidden />}{t(zoomed ? "Fit to window" : "Zoom in")}
        </button>}
        {kind && <a className="btn btn-ghost" href={fileUrl} target="_blank" rel="noreferrer"><Download size={18} aria-hidden />{t(kind === "document" ? "Download original file" : "Open original file")}</a>}
        <button type="button" className="btn btn-primary" onClick={() => dismiss(onExplain)}><BookOpen size={18} aria-hidden />{t("Study this slide")}</button>
      </footer>
    </dialog>
  );
}
