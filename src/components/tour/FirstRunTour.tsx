"use client";
/** First-run onboarding: opens the shared feature tour once per device; "Replay the feature tour" reopens it. */
import { useCallback, useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { FeatureTour, useBi } from "./FeatureTour";
import { UI } from "./content";

const KEY = "mn:tour-v1";

export function FirstRunTour() {
  const { L } = useBi();
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let seen = true;
    try { seen = !!localStorage.getItem(KEY); } catch { /* storage blocked: do not nag */ }
    setOpen(!seen);
    setReady(true);
  }, []);
  const close = useCallback(() => {
    try { localStorage.setItem(KEY, new Date().toISOString()); } catch { /* ignore */ }
    setOpen(false);
  }, []);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [open, close]);
  if (!ready) return null;
  return <>
    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)} data-testid="replay-tour"><Sparkles size={15} />{L(UI.replay)}</button>
    {open && <div role="dialog" aria-modal="true" aria-label={L(UI.welcome)} className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/40 backdrop-blur-sm sm:items-center sm:p-6" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="mn-up flex h-[100dvh] w-full max-w-2xl flex-col overflow-y-auto bg-paper px-4 pb-0 pt-[max(0.75rem,env(safe-area-inset-top))] sm:h-auto sm:max-h-[92vh] sm:rounded-3xl sm:p-6 sm:shadow-2xl">
        <div className="flex justify-end"><button type="button" aria-label="Close" onClick={close} className="grid size-10 place-items-center rounded-full hover:bg-sunken"><X size={18} /></button></div>
        <FeatureTour mode="steps" signedIn onDone={close} />
      </div>
    </div>}
  </>;
}
