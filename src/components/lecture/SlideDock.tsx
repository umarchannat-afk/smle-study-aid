"use client";
/**
 * Original-slide dock: the lecture's source slide beside (or over) the explanation, in three reading modes.
 *   strip  compact bottom strip (slide and its text side by side on wider screens)
 *   split  right-hand panel; the page content moves aside (resizable; a bottom sheet below 1024px)
 *   modal  large centred dialog over a dimmed page
 * Markup and layout contract: src/app/ui/dock.css.
 */
import { useCallback, useLayoutEffect, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { AlertTriangle, BookOpen, ChevronLeft, ChevronRight, Columns2, FileText, Maximize2, PanelBottom, X } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";

export type DockMode = "strip" | "split" | "modal";

const MODE_KEY = "mn:slide-dock-mode";
const WIDTH_KEY = "mn:slide-dock-w";
const MIN_WIDTH = 360; // narrowest split panel (px)
const MIN_CONTENT = 420; // the explanation always keeps at least this much room (px)
const MAX_SHARE = 0.72; // widest split panel, as a share of the viewport
const KEY_STEP = 32; // px per arrow key press on the resize handle

const isMode = (value: unknown): value is DockMode => value === "strip" || value === "split" || value === "modal";
const isRtl = () => document.documentElement.dir === "rtl";

function readStored(key: string) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function store(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* storage unavailable (private mode): the choice lasts for this visit */ }
}

function initialMode(): DockMode {
  if (typeof window === "undefined") return "strip";
  const saved = readStored(MODE_KEY);
  if (isMode(saved)) return saved;
  return window.innerWidth >= 1280 ? "split" : "strip";
}
function initialWidth(): number | null {
  if (typeof window === "undefined") return null;
  const saved = Number(readStored(WIDTH_KEY));
  return Number.isFinite(saved) && saved > 0 ? saved : null;
}

const viewportWidth = () => document.documentElement.clientWidth || window.innerWidth;
function clampWidth(px: number) {
  const vw = viewportWidth();
  const max = Math.max(MIN_WIDTH, Math.min(vw * MAX_SHARE, vw - MIN_CONTENT));
  return Math.round(Math.min(Math.max(px, MIN_WIDTH), max));
}

function useMediaQuery(query: string) {
  const subscribe = useCallback((onChange: () => void) => {
    const list = window.matchMedia(query);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

/** true when a click landed on the dialog's own ::backdrop (outside its box), not on its content */
function onBackdrop(event: MouseEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return false;
  const box = event.currentTarget.getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
}

export function SlideDock({ n, total, image, text, needsReview, isPublic, onNavigate, onClose, onExplain }: {
  n: number;
  total: number;
  image?: string | null;
  text?: string;
  needsReview?: boolean;
  isPublic?: boolean;
  onNavigate: (page: number) => void;
  onClose: () => void;
  onExplain: () => void;
}) {
  const { t } = useLocale();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<DockMode>(initialMode);
  const [showText, setShowText] = useState(false);
  const [brokenImage, setBrokenImage] = useState<string | null>(null);
  const [desiredWidth, setDesiredWidth] = useState<number | null>(initialWidth); // user-resized split width; null = CSS default
  const [dragging, setDragging] = useState(false);
  const openedAs = useRef<"modal" | "plain" | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const backdropPress = useRef(false);
  const dragFrame = useRef(0);
  const dragWidth = useRef<number | null>(null);
  const wide = useMediaQuery("(min-width: 768px)");

  const slideImage = image && image !== brokenImage ? image : null;
  // strip mode on a wide screen has room for the slide and its text side by side; elsewhere they toggle
  const sideBySide = mode === "strip" && wide && !!slideImage && !!text?.trim();
  const imageVisible = !!slideImage && (sideBySide || !showText);
  const textVisible = !slideImage || sideBySide || showText;

  // mount: remember what had focus (to hand it back on close); unmount: give the page back its layout
  useLayoutEffect(() => {
    const root = document.documentElement;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body && !dialogRef.current?.contains(active)) opener.current = active;
    return () => {
      delete root.dataset.slideDock;
      root.style.removeProperty("--dock-w");
      if (dragFrame.current) cancelAnimationFrame(dragFrame.current);
    };
  }, []);

  // <html data-slide-dock> lets the page make room: content pushed aside (split), bottom padding (strip), floating buttons moved
  useLayoutEffect(() => {
    document.documentElement.dataset.slideDock = mode;
  }, [mode]);

  // modal mode lives in the top layer (showModal: ::backdrop, Escape, inert page); strip and split stay non-modal (show)
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const want = mode === "modal" ? "modal" : "plain";
    if (dialog.open && openedAs.current === want) return; // strip <-> split: same kind of dialog, CSS does the rest
    const firstOpen = openedAs.current === null;
    if (dialog.open) dialog.close(); // its async "close" event is ignored below because the dialog is open again by then
    try {
      if (want === "modal") dialog.showModal(); else dialog.show();
    } catch { return; }
    openedAs.current = want;
    // first open: focus the dock so arrow keys page through slides; after a mode switch: stay on the pressed mode button
    const pressed = firstOpen ? null : dialog.querySelector<HTMLElement>(`[data-dock-mode="${mode}"]`);
    (pressed && pressed.offsetParent !== null ? pressed : dialog).focus({ preventScroll: true });
  }, [mode]);

  // a user-resized split width, re-clamped whenever the window changes size
  useLayoutEffect(() => {
    if (desiredWidth == null) return;
    const apply = () => document.documentElement.style.setProperty("--dock-w", `${clampWidth(desiredWidth)}px`);
    apply();
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, [desiredWidth]);

  // a new slide starts at its top
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [n]);

  // every way of closing goes through here: keyboard users get their place back (or the "Slides" button).
  // One-shot: a native "close" event that arrives after cancel/Escape must not call onClose a second time.
  const closed = useRef(false);
  const close = () => {
    if (closed.current) return;
    closed.current = true;
    if (dialogRef.current?.contains(document.activeElement)) {
      const back = opener.current;
      requestAnimationFrame(() => {
        const target = back?.isConnected ? back : document.querySelector<HTMLElement>('[data-testid="open-slides"]');
        target?.focus({ preventScroll: true });
      });
    }
    onClose();
  };
  const go = (page: number) => {
    if (page >= 1 && page <= total) onNavigate(page);
  };
  const chooseMode = (next: DockMode) => {
    if (next === mode) return;
    store(MODE_KEY, next);
    setMode(next);
  };
  const explain = () => {
    if (mode === "modal") close(); // the page behind a modal is hidden: close first so the explanation is visible
    onExplain();
  };

  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") {
      if (mode === "modal") return; // handled by the dialog's cancel event
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (event.shiftKey || (showText && !!slideImage && !sideBySide)) return; // reading the extracted text
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable='true'], [role='separator']")) return;
    event.preventDefault();
    const forward = (event.key === "ArrowRight") !== isRtl();
    go(n + (forward ? 1 : -1));
  }

  // ---- split-panel resize handle ----
  const currentWidth = () => (desiredWidth != null ? clampWidth(desiredWidth) : dialogRef.current?.getBoundingClientRect().width ?? viewportWidth() / 2);
  function onResizeDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragWidth.current = null;
    setDragging(true);
  }
  function onResizeMove(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    // LTR: the panel hugs the right edge, so its width is the distance from the pointer to that edge; RTL mirrors it
    dragWidth.current = clampWidth(isRtl() ? event.clientX : viewportWidth() - event.clientX);
    if (!dragFrame.current) {
      dragFrame.current = requestAnimationFrame(() => {
        dragFrame.current = 0;
        if (dragWidth.current != null) setDesiredWidth(dragWidth.current);
      });
    }
  }
  function onResizeEnd() {
    setDragging(false);
    if (dragWidth.current != null) {
      setDesiredWidth(dragWidth.current);
      store(WIDTH_KEY, String(dragWidth.current));
      dragWidth.current = null;
    }
  }
  function onResizeKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    event.stopPropagation(); // not a slide change
    // LTR: the handle is the panel's left edge, so moving it left widens the panel; RTL mirrors that
    const wider = (event.key === "ArrowLeft") !== isRtl();
    const next = clampWidth(currentWidth() + (wider ? KEY_STEP : -KEY_STEP));
    setDesiredWidth(next);
    store(WIDTH_KEY, String(next));
  }
  const vw = typeof window === "undefined" ? 1440 : viewportWidth();
  const pct = (px: number) => Math.round((px / vw) * 100);
  const widthNow = desiredWidth != null && typeof window !== "undefined" ? clampWidth(desiredWidth) : vw / 2;
  const widthMax = Math.max(MIN_WIDTH, Math.min(vw * MAX_SHARE, vw - MIN_CONTENT));

  const modes: { id: DockMode; icon: typeof PanelBottom; label: string; hint: string }[] = [
    { id: "strip", icon: PanelBottom, label: t("Strip"), hint: t("Compact strip at the bottom") },
    { id: "split", icon: Columns2, label: t("Split"), hint: t("Side by side with the explanation") },
    { id: "modal", icon: Maximize2, label: t("Full view"), hint: t("Large view over the page") },
  ];

  return (
    <dialog
      ref={dialogRef}
      className="mn-dock"
      data-mode={mode}
      aria-label={t("Source slide viewer")}
      data-testid="slide-viewer"
      tabIndex={-1}
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClose={() => { if (!dialogRef.current?.open) close(); }}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => { backdropPress.current = mode === "modal" && onBackdrop(event); }}
      onClick={(event) => {
        if (mode === "modal" && backdropPress.current && onBackdrop(event)) close();
        backdropPress.current = false;
      }}
    >
      <header className="mn-dock-head">
        <h2 className="mn-dock-title">
          <BookOpen size={18} aria-hidden />
          <span aria-live="polite" aria-atomic="true">{t("Slide")} {n}</span>
          <small>/ {total}</small>
        </h2>
        <div className="mn-dock-modes" role="group" aria-label={t("Slide view")}>
          {modes.map(({ id, icon: Icon, label, hint }) => (
            <button key={id} type="button" data-dock-mode={id} aria-pressed={mode === id} aria-label={label} title={hint} onClick={() => chooseMode(id)}>
              <Icon size={16} aria-hidden />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div className="mn-dock-nav">
          <button type="button" className="mn-icon-btn" onClick={() => go(n - 1)} disabled={n <= 1} aria-label={t("Previous slide")}>
            <ChevronLeft size={19} className="rtl:rotate-180" aria-hidden />
          </button>
          <button type="button" className="mn-icon-btn" onClick={() => go(n + 1)} disabled={n >= total} aria-label={t("Next slide")}>
            <ChevronRight size={19} className="rtl:rotate-180" aria-hidden />
          </button>
          <button type="button" className="mn-icon-btn" onClick={close} aria-label={t("Close slide viewer")}>
            <X size={19} aria-hidden />
          </button>
        </div>
      </header>

      <div ref={bodyRef} className="mn-dock-body">
        {needsReview && <p className="mn-dock-flag"><AlertTriangle size={16} aria-hidden /> {t("Mostly image content — text extraction flagged for review.")}</p>}
        {imageVisible && slideImage && (
          <div className="mn-dock-media">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={slideImage} alt={`Original lecture slide ${n}`} decoding="async" onError={() => setBrokenImage(slideImage)} />
          </div>
        )}
        {textVisible && <div className="mn-dock-text" dir="auto">{text || t("No extracted text for this page.")}</div>}
      </div>

      <footer className="mn-dock-foot">
        {slideImage && !sideBySide && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowText((shown) => !shown)}>
            <FileText size={16} aria-hidden /> {showText ? t("Show slide image") : t("Show extracted text")}
          </button>
        )}
        <button type="button" className="btn btn-primary mn-dock-primary" onClick={explain}>
          <BookOpen size={17} aria-hidden /> {t("Explain this slide")}
        </button>
        <p className="mn-dock-note">{isPublic ? t("Original lecture slide, shown with credit to its source.") : t("Original slide from your uploaded lecture (private to your account).")}</p>
      </footer>

      {mode === "split" && (
        <div
          className="mn-dock-resize"
          role="separator"
          aria-orientation="vertical"
          aria-label={t("Resize slide panel")}
          aria-valuemin={pct(MIN_WIDTH)}
          aria-valuemax={pct(widthMax)}
          aria-valuenow={pct(widthNow)}
          tabIndex={0}
          data-dragging={dragging ? "true" : undefined}
          onPointerDown={onResizeDown}
          onPointerMove={onResizeMove}
          onLostPointerCapture={onResizeEnd}
          onKeyDown={onResizeKey}
        />
      )}
    </dialog>
  );
}
