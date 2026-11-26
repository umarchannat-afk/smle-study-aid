"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Lock, Sparkles, X, Check } from "lucide-react";

const PERKS = ["30–40 flippable flashcards per lecture with spaced repetition", "35 short MCQs + 8 clinical scenarios per lecture", "Custom timed mock exams and QBank analytics", "SMLE preparation hub"];

/** Shown when a Basic (or no-plan) user opens an Advanced-only feature. */
export function UpgradePanel({ feature = "this feature", compact }: { feature?: string; compact?: boolean }) {
  return (
    <div className={`card relative overflow-hidden ${compact ? "p-5" : "p-6 sm:p-8"}`} data-testid="upgrade-gate">
      <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-saffron-soft blur-2xl" />
      <div className="relative">
        <span className="chip chip-saffron"><Lock size={12} /> Advanced plan</span>
        <h2 className="mt-3 text-2xl font-bold">Unlock the complete medical study experience.</h2>
        <p className="mt-2 max-w-xl text-muted">
          Upgrade to Advanced for 40 flashcards, 35 short MCQs and 8 clinical scenarios from every lecture. {feature !== "this feature" && <>You tried to open <strong className="text-ink">{feature}</strong>.</>}
        </p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {PERKS.map((p) => (
            <li key={p} className="flex items-start gap-2 text-sm"><Check size={16} className="mt-0.5 shrink-0 text-ok" /> {p}</li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/pricing?highlight=advanced" className="btn btn-primary"><Sparkles size={16} /> See Advanced — $20/month</Link>
          <Link href="/dashboard" className="btn btn-ghost">Keep studying with Basic</Link>
        </div>
        <p className="mt-3 text-xs text-muted">Your existing flashcard and QBank progress is kept and comes back when you upgrade.</p>
      </div>
    </div>
  );
}

export function UpgradeModal({ open, onClose, feature }: { open: boolean; onClose: () => void; feature?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(640px,calc(100vw-24px))] rounded-2xl bg-transparent p-0 backdrop:bg-black/50" data-testid="upgrade-modal">
      <div className="relative">
        <button onClick={onClose} className="btn btn-ghost btn-sm absolute right-3 top-3 z-10 bg-surface" aria-label="Close"><X size={16} /></button>
        <UpgradePanel feature={feature} compact />
      </div>
    </dialog>
  );
}
