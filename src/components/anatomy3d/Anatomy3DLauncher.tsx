"use client";

import { Component, lazy, useCallback, Suspense, useMemo, useState, type ReactNode } from "react";
import { Box, Loader2, X } from "lucide-react";
import { matchModel, type AnatomyModel } from "@/lib/anatomy3d/models";

// The viewer chunk (and the 3D library inside it) downloads only after the button is tapped.
const Viewer = lazy(() => import("./Anatomy3DViewer").then((m) => ({ default: m.Anatomy3DViewer })));

// A failed chunk download (flaky Wi-Fi, or a page left open across a redeploy) must not take the study page down.
class ViewerBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function Overlay({ children, onClose, label }: { children: ReactNode; onClose: () => void; label: string }) {
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0f1416] p-6 text-center text-sm text-white" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <button type="button" autoFocus className="absolute end-3 top-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-white/10" onClick={onClose} aria-label={label}><X size={20} /></button>
      {children}
    </div>
  );
}

/** The full-screen viewer with its loading and failure screens. The viewer code downloads on first open. */
export function Anatomy3DModal({ model, models, ar, onClose }: { model: AnatomyModel; models?: AnatomyModel[]; ar: boolean; onClose: () => void }) {
  const T = (en: string, a: string) => (ar ? a : en);
  return (
    <ViewerBoundary fallback={<Overlay onClose={onClose} label={T("Close", "إغلاق")}><p role="alert">{T("The 3D viewer could not be opened. Check your connection and try again.", "تعذر فتح العارض ثلاثي الأبعاد. تحقق من اتصالك وحاول مرة أخرى.")}</p></Overlay>}>
      <Suspense fallback={<Overlay onClose={onClose} label={T("Close", "إغلاق")}><p role="status" className="flex items-center gap-2"><Loader2 size={18} className="animate-spin" />{T("Opening the 3D viewer…", "جارٍ فتح العارض ثلاثي الأبعاد…")}</p></Overlay>}>
        <Viewer model={model} models={models} ar={ar} onClose={onClose} />
      </Suspense>
    </ViewerBoundary>
  );
}

export function Anatomy3DLauncher({ title, keywords, pages, ar }: { title?: string; keywords?: string[]; pages?: string[]; ar: boolean }) {
  const model = useMemo(() => matchModel({ title, keywords, pages }), [title, keywords, pages]);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (!model) return null;
  const T = (en: string, a: string) => (ar ? a : en);
  return (
    <>
      <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-4" data-testid="anatomy3d-launcher">
        <Box size={20} className="text-teal" />
        <p className="min-w-0 flex-1 font-semibold">{T(`Explore the ${model.title.en.toLowerCase()} in 3D`, `استكشف ${model.title.ar} بشكل ثلاثي الأبعاد`)}<span className="block text-xs font-normal text-muted">{T("Rotate it, tap each bone to learn its name and a key fact, then quiz yourself.", "دوّرها والمس كل عظم لتعرف اسمه ومعلومة مهمة عنه، ثم اختبر نفسك.")}</span></p>
        <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>{T("View in 3D", "عرض ثلاثي الأبعاد")}</button>
      </section>
      {open && <Anatomy3DModal model={model} ar={ar} onClose={close} />}
    </>
  );
}
