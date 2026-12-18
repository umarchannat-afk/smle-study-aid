"use client";
import { useId, useState } from "react";
import { Check, Loader2 } from "lucide-react";

/** Student Lifetime waitlist — POST /api/waitlist. Takes no payment. */
export function WaitlistForm({ defaultEmail = "" }: { defaultEmail?: string }) {
  const id = useId();
  const [email, setEmail] = useState(defaultEmail);
  const [proof, setProof] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim(), studentProof: proof.trim() || undefined }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? `Couldn't join the waitlist (error ${r.status}).`);
      setDone(d.message ?? "You're on the waitlist.");
    } catch (x) {
      setError(x instanceof Error ? x.message : "Couldn't join the waitlist. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-xl bg-teal-soft p-3 text-[14.5px] text-ink" role="status" data-testid="waitlist-success">
        <p className="flex items-start gap-2 font-semibold"><Check size={17} className="mt-0.5 shrink-0 text-teal" aria-hidden /> {done}</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3" aria-label="Join the Student Lifetime waitlist" data-testid="waitlist-form">
      <div>
        <label htmlFor={`${id}-email`} className="mb-1 block text-sm font-semibold">Email</label>
        <input
          id={`${id}-email`}
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          maxLength={160}
          className="input"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />
      </div>
      <div>
        <label htmlFor={`${id}-proof`} className="mb-1 block text-sm font-semibold">
          Student note <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea
          id={`${id}-proof`}
          rows={2}
          maxLength={200}
          className="input resize-y"
          value={proof}
          onChange={(e) => setProof(e.target.value)}
          aria-describedby={`${id}-proof-hint`}
          placeholder="e.g. Year 2 MBBS, I can verify with my university email"
        />
        <p id={`${id}-proof-hint`} className="mt-1 text-xs text-muted">
          Helps with student verification later. Please don&apos;t include ID numbers or documents. {proof.length}/200
        </p>
      </div>
      {error && <p className="rounded-lg bg-coral-soft px-3 py-2 text-sm font-semibold text-bad" role="alert">{error}</p>}
      <button type="submit" className="btn btn-ghost w-full" disabled={busy} data-testid="waitlist-submit">
        {busy ? <><Loader2 size={16} className="animate-spin" aria-hidden /> Joining…</> : "Join the waitlist"}
      </button>
      <p className="text-xs text-muted">No payment is taken. We&apos;ll only use your email to tell you when Student Lifetime opens.</p>
    </form>
  );
}
