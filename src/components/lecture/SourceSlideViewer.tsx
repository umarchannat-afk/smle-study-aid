"use client";

import { useEffect, useId, useRef, useState } from "react";
import { BookOpen, ChevronLeft, ChevronRight, Columns2, Download, FileText, Image, LoaderCircle, Maximize2, PanelBottom, X, ZoomIn, ZoomOut } from "lucide-react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { useLocale } from "@/components/i18n/LocaleProvider";

type OriginalKind = "pdf" | "image" | "document";

/** strip = compact bottom strip · split = side panel next to the explanation · modal = large dialog over the page */
type DockMode = "strip" | "split" | "modal";
const MODE_KEY = "mn:slide-dock-mode";
const WIDTH_KEY = "mn:slide-dock-w";
const MIN_DOCK_W = 360;
const MAX_DOCK_SHARE = 0.72;
const MIN_CONTENT_W = 420;
const RESIZE_STEP = 32;

function storedMode(): DockMode {
  try {
    const saved = window.localStorage.getItem(MODE_KEY);
    if (saved === "strip" || saved === "split" || saved === "modal") return saved;
  } catch { /* storage blocked */ }
  return window.innerWidth >= 1280 ? "split" : "strip";
}

/** Width of the app's side rail when it is showing (0 on small screens, in focus mode, or outside the app shell). */
function railWidth() {
  const rail = document.querySelector<HTMLElement>(".mn-rail");
  return rail && rail.offsetParent !== null ? rail.getBoundingClientRect().width : 0;
}

/** Split width in px: at least 360px, at most 72% of the window, and always 420px left for the page content. */
function clampDockWidth(px: number) {
  const viewport = window.innerWidth;
  const max = Math.min(viewport * MAX_DOCK_SHARE, viewport - railWidth() - MIN_CONTENT_W);
  return Math.round(Math.max(MIN_DOCK_W, Math.min(max, px)));
}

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
    {!ready && <p className="mn-dock-status" role="status">
      {!error && <LoaderCircle size={20} className="animate-spin" aria-hidden />}
      {t(error ? "This slide image could not be opened. You can open the original file or read the slide text below." : "Loading original slide…")}
    </p>}
    <canvas ref={canvas} role="img" aria-label={label} data-testid="original-slide-canvas" hidden={!ready} />
  </>;
}

function OriginalImage({ url, label }: { url: string; label: string }) {
  const { t } = useLocale();
  const [failed, setFailed] = useState(false);
  return failed ? <p className="mn-dock-status" role="status">{t("This slide image could not be opened. You can open the original file or read the slide text below.")}</p>
    // eslint-disable-next-line @next/next/no-img-element
    : <img src={url} alt={label} onError={() => setFailed(true)} />;
}

/**
 * The original-slide dock (see src/app/ui/dock.css): a native <dialog> in one of three modes.
 * modal opens with showModal() (top layer, dimmed page); strip and split open with show() so the
 * student can keep reading and scrolling the explanation next to the slide.
 */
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
  const closeButton = useRef<HTMLButtonElement>(null);
  const [showText, setShowText] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [shownPage, setShownPage] = useState(n);
  // null until mounted: the stored mode and the window size are only known in the browser
  const [mode, setMode] = useState<DockMode | null>(null);
  const [windowWidth, setWindowWidth] = useState(0);
  const [splitWidth, setSplitWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const customWidth = useRef<number | null>(null);
  const openedAs = useRef<"modal" | "panel" | null>(null);
  const dismissed = useRef(false);
  const pressOnBackdrop = useRef(false);
  const dragMoved = useRef(false);
  const fileUrl = `/api/lectures/${encodeURIComponent(lectureId)}/source`;
  const imageUrl = preparedImage ?? (kind === "image" && n === 1 ? fileUrl : undefined);
  const visual = !!imageUrl || kind === "pdf";
  const label = `${t("Original lecture slide")} ${n}`;

  // a new slide (from the arrows or from "open original" on the page) starts at the preview, unzoomed
  if (shownPage !== n) {
    setShownPage(n);
    setShowText(false);
    setZoomed(false);
  }
  useEffect(() => { viewport.current?.scrollTo(0, 0); }, [n]);

  // strip on wide screens shows the slide and its text side by side; elsewhere they toggle
  const sideBySide = mode === "strip" && windowWidth >= 768 && !!text && !zoomed;
  const readingText = showText && !sideBySide;

  // mode, saved split width, window size
  useEffect(() => {
    setMode(storedMode());
    const root = document.documentElement;
    try {
      const saved = Number(window.localStorage.getItem(WIDTH_KEY));
      if (Number.isFinite(saved) && saved > 0) customWidth.current = saved;
    } catch { /* storage blocked */ }
    const fit = () => {
      setWindowWidth(window.innerWidth);
      if (customWidth.current !== null) root.style.setProperty("--dock-w", `${clampDockWidth(customWidth.current)}px`);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
      root.style.removeProperty("--dock-w");
    };
  }, []);

  // the page makes room for the dock (html[data-slide-dock] in dock.css)
  useEffect(() => {
    if (!mode) return;
    const root = document.documentElement;
    root.dataset.slideDock = mode;
    return () => { delete root.dataset.slideDock; };
  }, [mode]);

  // open with the right method; switching between modal and non-modal needs a close + reopen
  useEffect(() => {
    const node = dialog.current;
    if (!node || !mode) return;
    const wanted = mode === "modal" ? "modal" : "panel";
    if (node.open && openedAs.current === wanted) return;
    const firstOpen = openedAs.current === null;
    // the "close" event this fires arrives after the reopen below; onClose ignores it because the dialog is open again
    if (node.open) node.close();
    if (wanted === "modal") node.showModal();
    else node.show();
    openedAs.current = wanted;
    // keyboard focus: the close button on first open, the chosen mode button after a switch
    const target = firstOpen ? closeButton.current : node.querySelector<HTMLElement>(`[data-dock-mode="${mode}"]`);
    target?.focus({ preventScroll: true });
  }, [mode]);

  // current split width, for the resize handle's aria-valuenow
  useEffect(() => {
    const node = dialog.current;
    if (mode !== "split" || !node) return;
    const measure = () => setSplitWidth(Math.round(node.getBoundingClientRect().width));
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(node);
    return () => observer?.disconnect();
  }, [mode]);

  function chooseMode(next: DockMode) {
    setMode(next);
    try { window.localStorage.setItem(MODE_KEY, next); } catch { /* storage blocked */ }
  }

  function navigate(page: number) {
    if (page < 1 || page > total) return;
    onNavigate(page);
  }

  function dismiss(action = onClose) {
    // idempotent: an Escape that reaches both onKeyDown and a cancel event must not close the page twice
    if (dismissed.current) return;
    dismissed.current = true;
    dialog.current?.close();
    action();
  }

  function resizeTo(px: number, persist: boolean) {
    const width = clampDockWidth(px);
    customWidth.current = width;
    document.documentElement.style.setProperty("--dock-w", `${width}px`);
    if (persist) {
      try { window.localStorage.setItem(WIDTH_KEY, String(width)); } catch { /* storage blocked */ }
    }
  }

  const percent = (px: number) => (windowWidth ? Math.round((px / windowWidth) * 100) : 50);
  const modes = [
    { id: "strip", Icon: PanelBottom, label: t("Strip"), hint: t("Compact strip at the bottom") },
    { id: "split", Icon: Columns2, label: t("Split"), hint: t("Side by side with the explanation") },
    { id: "modal", Icon: Maximize2, label: t("Full view"), hint: t("Large view over the page") },
  ] as const;

  return (
    <dialog ref={dialog} className="mn-dock" data-mode={mode ?? undefined} aria-labelledby={title} data-testid="slide-viewer"
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      onClose={() => {
        // ignore our own closes (a mode switch reopens it at once; dismiss() already told the page)
        if (dialog.current?.open || dismissed.current) return;
        // the browser closed it on its own (e.g. a repeated Escape): keep the page in step
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && mode !== "modal") {
          event.preventDefault();
          dismiss();
          return;
        }
        if (zoomed || readingText || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
        const next = (event.key === "ArrowRight") !== (document.documentElement.dir === "rtl");
        event.preventDefault();
        navigate(n + (next ? 1 : -1));
      }}
      onPointerDown={(event) => { pressOnBackdrop.current = mode === "modal" && event.target === event.currentTarget; }}
      onClick={(event) => {
        // in modal mode a click on the dimmed backdrop lands on the <dialog> itself
        const onBackdrop = pressOnBackdrop.current && event.target === event.currentTarget;
        pressOnBackdrop.current = false;
        if (mode === "modal" && onBackdrop) dismiss();
      }}>
      <header className="mn-dock-head">
        <h2 id={title} className="mn-dock-title">
          <Image size={20} aria-hidden />
          <span className="sr-only">{t("Original lecture slide")} · </span>
          <span aria-live="polite">{t("Slide")} {n} <small><span aria-hidden>/ </span><span className="sr-only">{t("of")} </span>{total}</small></span>
        </h2>
        <div className="mn-dock-modes" role="group" aria-label={t("Slide view")}>
          {modes.map(({ id, Icon, label: modeLabel, hint }) => (
            <button key={id} type="button" data-dock-mode={id} aria-pressed={mode === id} aria-label={modeLabel} title={hint} onClick={() => chooseMode(id)}>
              <Icon size={17} aria-hidden /><span>{modeLabel}</span>
            </button>
          ))}
        </div>
        <div className="mn-dock-nav" role="group" aria-label={t("Slide navigation")}>
          <button type="button" className="mn-icon-btn" onClick={() => navigate(n - 1)} disabled={n <= 1} aria-label={t("Previous slide")} title={t("Previous slide")}>
            <ChevronLeft size={20} className="rtl:rotate-180" aria-hidden />
          </button>
          <button type="button" className="mn-icon-btn" onClick={() => navigate(n + 1)} disabled={n >= total} aria-label={t("Next slide")} title={t("Next slide")}>
            <ChevronRight size={20} className="rtl:rotate-180" aria-hidden />
          </button>
        </div>
        <button ref={closeButton} type="button" className="mn-icon-btn" onClick={() => dismiss()} aria-label={t("Close slide viewer")} title={t("Close slide viewer")}>
          <X size={20} aria-hidden />
        </button>
      </header>

      <div ref={viewport} className="mn-dock-body" data-zoom={zoomed && !readingText}>
        <div className="mn-dock-media" hidden={readingText}>
          {imageUrl ? <OriginalImage key={imageUrl} url={imageUrl} label={label} />
            : kind === "pdf" ? <PdfSlide key={fileUrl} url={fileUrl} n={n} label={label} />
              : <p className="mn-dock-status">{t(kind === "document"
                ? "This file format has no slide preview. Download the original file or read the slide text below."
                : "No original image is saved for this slide. You can read its extracted text below.")}</p>}
        </div>
        {(readingText || sideBySide) && <div className="mn-dock-text" dir="auto">{text || t("No extracted text for this page.")}</div>}
      </div>

      <footer className="mn-dock-foot">
        {!sideBySide && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowText((shown) => !shown)} aria-pressed={showText}>
          <FileText size={17} aria-hidden />{t(showText ? "Back to slide preview" : "Read slide text")}
        </button>}
        {visual && !readingText && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setZoomed((shown) => !shown)} aria-pressed={zoomed}>
          {zoomed ? <ZoomOut size={17} aria-hidden /> : <ZoomIn size={17} aria-hidden />}{t(zoomed ? "Fit to window" : "Zoom in")}
        </button>}
        {kind && <a className="btn btn-ghost btn-sm" href={fileUrl} target="_blank" rel="noreferrer"><Download size={17} aria-hidden />{t(kind === "document" ? "Download original file" : "Open original file")}</a>}
        <button type="button" className="btn btn-primary mn-dock-primary" onClick={() => dismiss(onExplain)}><BookOpen size={18} aria-hidden />{t("Study this slide")}</button>
      </footer>

      {mode === "split" && (
        <div className="mn-dock-resize" role="separator" aria-orientation="vertical" aria-label={t("Resize slide panel")} tabIndex={0}
          aria-valuemin={percent(MIN_DOCK_W)} aria-valuemax={Math.round(MAX_DOCK_SHARE * 100)} aria-valuenow={percent(splitWidth)}
          data-dragging={dragging}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            dragMoved.current = false;
            setDragging(true);
          }}
          onPointerMove={(event) => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
            const rtl = document.documentElement.dir === "rtl";
            dragMoved.current = true;
            resizeTo(rtl ? event.clientX : document.documentElement.clientWidth - event.clientX, false);
          }}
          onLostPointerCapture={() => {
            setDragging(false);
            if (dragMoved.current && customWidth.current !== null) resizeTo(customWidth.current, true);
            dragMoved.current = false;
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            // the handle is on the inner edge: moving it toward the page widens the panel
            event.preventDefault();
            event.stopPropagation();
            const wider = (event.key === "ArrowLeft") !== (document.documentElement.dir === "rtl");
            const current = dialog.current?.getBoundingClientRect().width ?? window.innerWidth / 2;
            resizeTo(current + (wider ? RESIZE_STEP : -RESIZE_STEP), true);
          }} />
      )}
    </dialog>
  );
}
