"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { Loader2, MailCheck } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const d = (await r.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!r.ok) throw new Error(d.error ?? `Request failed (${r.status})`);
  return d;
}

export function ForgotPasswordForm() {
  const id = useId();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try { setMsg((await post("/api/auth/password/forgot", { email: email.trim() })).message ?? "Check your email."); }
    catch (x) { setError(x instanceof Error ? x.message : String(x)); }
    setBusy(false);
  }
  if (msg) return <p className="rounded-xl bg-teal-soft px-4 py-3 text-[15px]" role="status" data-testid="forgot-sent"><MailCheck size={16} className="me-1 inline" aria-hidden />{msg}</p>;
  return (
    <form onSubmit={submit} className="space-y-4" aria-label="Reset password" data-testid="forgot-form">
      <div>
        <label htmlFor={`${id}-email`} className="mb-1 block text-sm font-semibold">Email</label>
        <input id={`${id}-email`} type="email" required autoComplete="email" maxLength={160} className="input" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="forgot-email" />
      </div>
      {error && <p className="rounded-xl bg-coral-soft px-3 py-2 text-sm" role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary w-full" disabled={busy} data-testid="forgot-submit">{busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null} Send reset link</button>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const id = useId();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== pw2) return setError("The two passwords do not match.");
    setBusy(true); setError(null);
    try { await post("/api/auth/password/reset", { token, password: pw }); setDone(true); }
    catch (x) { setError(x instanceof Error ? x.message : String(x)); }
    setBusy(false);
  }
  if (!token) return <p className="text-[15px]">This reset link is incomplete. <Link href="/forgot-password" className="font-semibold text-teal hover:underline">Request a new one</Link>.</p>;
  if (done) return <p className="rounded-xl bg-teal-soft px-4 py-3 text-[15px]" role="status" data-testid="reset-done">Your password was changed and you were signed out everywhere. <Link href="/login" className="font-semibold text-teal hover:underline">Sign in</Link> with the new password.</p>;
  return (
    <form onSubmit={submit} className="space-y-4" aria-label="Choose a new password" data-testid="reset-form">
      <div>
        <label htmlFor={`${id}-pw`} className="mb-1 block text-sm font-semibold">New password</label>
        <input id={`${id}-pw`} type="password" required minLength={8} maxLength={200} autoComplete="new-password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} data-testid="reset-password" />
      </div>
      <div>
        <label htmlFor={`${id}-pw2`} className="mb-1 block text-sm font-semibold">Repeat new password</label>
        <input id={`${id}-pw2`} type="password" required minLength={8} maxLength={200} autoComplete="new-password" className="input" value={pw2} onChange={(e) => setPw2(e.target.value)} data-testid="reset-password2" />
      </div>
      {error && <p className="rounded-xl bg-coral-soft px-3 py-2 text-sm" role="alert" data-testid="reset-error">{error}</p>}
      <button type="submit" className="btn btn-primary w-full" disabled={busy} data-testid="reset-submit">{busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null} Save new password</button>
    </form>
  );
}

export function VerifyEmailBanner({ email }: { email: string }) {
  const { t } = useLocale();
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  async function resend() {
    setState("busy");
    try { await post("/api/auth/verify/send", {}); setState("sent"); }
    catch (x) { setError(x instanceof Error ? x.message : String(x)); setState("error"); }
  }
  return (
    <div className="mb-4 rounded-xl border border-saffron/50 bg-saffron-soft/40 px-4 py-3 text-[14.5px]" role="status" data-testid="verify-banner">
      <strong>{t("Confirm your email")} · </strong>{t("We sent a link to")} <span className="font-semibold" dir="ltr">{email}</span>. {t("A verified email is needed to claim the free trial and to reset your password.")}{" "}
      {state === "sent" ? <span data-testid="verify-resent">{t("A new link is on its way.")}</span>
        : <button type="button" className="font-semibold text-teal hover:underline" onClick={resend} disabled={state === "busy"} data-testid="verify-resend">{t("Send the link again")}</button>}
      {state === "error" && <span className="ms-2 text-coral">{error}</span>}
    </div>
  );
}
