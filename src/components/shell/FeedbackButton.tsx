"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Check, Loader2, MessageSquareWarning, X } from "lucide-react";

const CATEGORIES = [
  ["explanation", "Incorrect medical explanation"],
  ["mcq", "Incorrect MCQ answer"],
  ["animation", "Broken animation or game"],
  ["missing", "Missing content"],
  ["translation", "Translation problem"],
  ["suggestion", "General suggestion"],
] as const;

/** Floating "Report a problem" button on every app page. Sends the current lecture (if any) and page path. */
export function FeedbackButton() {
  const path = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<string>("explanation");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  const box = useRef<HTMLTextAreaElement | null>(null);
  const lectureId = /^\/lectures\/([\w-]+)/.exec(path)?.[1];

  useEffect(() => {
    if (open) box.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setError("");
    try {
      const r = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ category, message, lectureId, page: path.slice(0, 200) }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? `Could not send (error ${r.status}).`);
      setState("sent");
      setMessage("");
    } catch (x) {
      setState("error");
      setError(x instanceof Error ? x.message : "Could not send.");
    }
  }

  return (
    <>
      <button type="button" onClick={() => { setOpen(true); setState("idle"); }} className="mn-feedback-fab btn btn-ghost btn-sm fixed bottom-4 start-4 z-40 border border-line bg-surface shadow-md print:hidden" data-testid="feedback-open" aria-haspopup="dialog" title="Feedback">
        <MessageSquareWarning size={15} aria-hidden /> <span className="mn-feedback-label">Feedback</span>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-end bg-black/30 p-3 sm:place-items-center" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <form role="dialog" aria-modal="true" aria-labelledby="fb-h" onSubmit={send} className="card w-full max-w-md space-y-3 p-5" data-testid="feedback-dialog">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="fb-h" className="text-lg font-bold">Report a problem</h2>
                <p className="text-[13.5px] text-muted">Goes to the Med Nexus team{lectureId ? " with this lecture attached" : ""}. Don&apos;t include patient information.</p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)} aria-label="Close"><X size={16} aria-hidden /></button>
            </div>
            {state === "sent" ? (
              <p role="status" className="flex items-center gap-2 rounded-xl bg-teal-soft px-3 py-2.5 font-semibold" data-testid="feedback-sent"><Check size={16} className="text-teal" aria-hidden /> Thank you. Your feedback was saved.</p>
            ) : (
              <>
                <fieldset className="grid gap-1.5 sm:grid-cols-2">
                  <legend className="mb-1 text-[13px] font-semibold">What kind of problem?</legend>
                  {CATEGORIES.map(([k, label]) => (
                    <label key={k} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-[13.5px] ${category === k ? "border-teal bg-teal-soft/50" : "border-line"}`}>
                      <input type="radio" name="fb-cat" value={k} checked={category === k} onChange={() => setCategory(k)} className="accent-[var(--teal)]" />
                      {label}
                    </label>
                  ))}
                </fieldset>
                <label className="block text-[13px] font-semibold">
                  Details
                  <textarea ref={box} value={message} onChange={(e) => setMessage(e.target.value)} required minLength={3} maxLength={2000} rows={4} className="input mt-1 w-full" placeholder="Which slide, question or game, and what was wrong?" data-testid="feedback-message" />
                </label>
                {state === "error" && <p role="alert" className="text-[13.5px] font-semibold text-bad">{error}</p>}
                <button type="submit" className="btn btn-primary w-full" disabled={state === "sending" || message.trim().length < 3} data-testid="feedback-send">
                  {state === "sending" ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null} Send feedback
                </button>
              </>
            )}
          </form>
        </div>
      )}
    </>
  );
}
