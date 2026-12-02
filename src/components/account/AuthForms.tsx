"use client";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { ArrowRight, Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";

async function post(url: string, body: unknown) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20_000);
  try {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal });
    const d = (await r.json().catch(() => ({}))) as { error?: string; next?: string };
    if (!r.ok) throw new Error(d.error ?? `Something went wrong (error ${r.status}). Please try again.`);
    return d;
  } catch (e) {
    if (ctl.signal.aborted) throw new Error("The server did not answer within 20 seconds. Check that the app is still running (its Terminal window is open) and try again.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * After signing in, up or out the whole app reloads with the new session. A full page load cannot stall on a
 * stale client router (e.g. after the server restarted or .env.local changed), and it stops every background poll.
 */
export function hardNavigate(url: string, onStuck?: () => void) {
  window.location.assign(url);
  if (onStuck) setTimeout(onStuck, 15_000);
}
const STUCK = "You are signed in, but the next page is slow to open. Reload this page or click the button again.";

const errText = (x: unknown) => (x instanceof Error ? x.message : "Couldn't reach the server. Check your connection and try again.");

function ErrorBox({ msg, testid }: { msg: string | null; testid: string }) {
  if (!msg) return null;
  return (
    <p role="alert" className="rounded-xl border border-bad/30 bg-coral-soft px-3 py-2.5 text-[14.5px] font-semibold text-bad" data-testid={testid}>
      {msg}
    </p>
  );
}

function PasswordField({ id, label, autoComplete, value, onChange, hint, minLength }: { id: string; label: string; autoComplete: string; value: string; onChange: (v: string) => void; hint?: string; minLength?: number }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">{label}</label>
      <div className="relative">
        <input
          id={id}
          name="password"
          type={show ? "text" : "password"}
          required
          minLength={minLength}
          maxLength={200}
          autoComplete={autoComplete}
          className="input pr-12"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={hint ? `${id}-hint` : undefined}
        />
        <button
          type="button"
          className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
        >
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ login */

export function LoginForm({ next }: { next: string }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await post("/api/auth/login", { email: email.trim(), password });
      hardNavigate(next, () => { setBusy(false); setError(STUCK); });
    } catch (x) {
      setError(errText(x));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" aria-label="Sign in" data-testid="login-form">
      <div>
        <label htmlFor={`${id}-email`} className="mb-1 block text-sm font-semibold">Email</label>
        <input id={`${id}-email`} name="email" type="email" required autoComplete="email" inputMode="email" maxLength={160} className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <PasswordField id={`${id}-pw`} label="Password" autoComplete="current-password" value={password} onChange={setPassword} />
      <ErrorBox msg={error} testid="login-error" />
      <button type="submit" className="btn btn-primary w-full" disabled={busy} data-testid="login-submit">
        {busy ? <><Loader2 size={16} className="animate-spin" aria-hidden /> Signing in…</> : <>Sign in <ArrowRight size={16} aria-hidden /></>}
      </button>
    </form>
  );
}

/* ------------------------------------------------------------- demo login */

export type DemoOption = { key: "basic" | "advanced" | "admin" | "free"; title: string; badge: string; tone: string; includes: string };

export function DemoAccounts({ next, options }: { next: string; options: DemoOption[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function go(key: DemoOption["key"]) {
    setBusy(key);
    setError(null);
    try {
      await post("/api/auth/login", { demo: key });
      hardNavigate(next, () => { setBusy(null); setError(STUCK); });
    } catch (x) {
      setError(errText(x));
      setBusy(null);
    }
  }

  return (
    <div>
      <ul className="grid gap-2.5">
        {options.map((o) => (
          <li key={o.key}>
            <button
              type="button"
              onClick={() => go(o.key)}
              disabled={busy !== null}
              data-testid={`demo-${o.key}`}
              aria-label={`Sign in to the ${o.title} demo account. ${o.includes}`}
              className="group flex w-full items-start gap-3 rounded-2xl border-[1.5px] border-line bg-surface p-3.5 text-left transition-colors hover:border-teal disabled:cursor-wait disabled:opacity-60"
            >
              <span className={`chip ${o.tone} mt-0.5 shrink-0`}>{o.badge}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{o.title}</span>
                <span className="mt-0.5 block text-[13.5px] leading-snug text-muted">{o.includes}</span>
              </span>
              <span className="mt-1 shrink-0 text-muted group-hover:text-teal" aria-hidden>
                {busy === o.key ? <Loader2 size={17} className="animate-spin" /> : <ArrowRight size={17} />}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <ErrorBox msg={error} testid="demo-error" />
      <p className="mt-3 text-xs text-muted">Demo accounts are shared and can be reset at any time. Don&apos;t upload anything personal to them.</p>
    </div>
  );
}

/* ----------------------------------------------------------------- signup */

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
export function SignupForm({ next, plan }: { next: string | null; plan: string | null }) {
  const id = useId();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accept, setAccept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [termsError, setTermsError] = useState(false);
  // optional free Cloudflare Turnstile human check (shown only when a site key is configured)
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || document.querySelector("script[data-turnstile]")) return;
    const sc = document.createElement("script");
    sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    sc.async = true; sc.defer = true; sc.dataset.turnstile = "1";
    document.head.appendChild(sc);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const turnstileToken = TURNSTILE_SITE_KEY ? ((e.currentTarget as HTMLFormElement).querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]')?.value || undefined) : undefined;
    if (TURNSTILE_SITE_KEY && !turnstileToken) { setError("Please complete the human check."); return; }
    if (!accept) {
      setTermsError(true);
      setError("Please accept the Terms of use and Privacy notice to create an account.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      const d = await post("/api/auth/signup", { name: name.trim(), email: email.trim(), password, acceptTerms: true, turnstileToken });
      const qs = new URLSearchParams();
      if (plan) qs.set("plan", plan);
      if (next) qs.set("next", next);
      const base = d.next && d.next.startsWith("/") ? d.next : "/onboarding";
      const q = qs.toString();
      hardNavigate(q ? `${base}?${q}` : base, () => { setBusy(false); setError(STUCK); });
    } catch (x) {
      setError(errText(x));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" aria-label="Create an account" data-testid="signup-form">
      <div>
        <label htmlFor={`${id}-name`} className="mb-1 block text-sm font-semibold">Your name</label>
        <input id={`${id}-name`} name="name" required minLength={2} maxLength={80} autoComplete="name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label htmlFor={`${id}-email`} className="mb-1 block text-sm font-semibold">Email</label>
        <input id={`${id}-email`} name="email" type="email" required autoComplete="email" inputMode="email" maxLength={160} className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <PasswordField id={`${id}-pw`} label="Password" autoComplete="new-password" value={password} onChange={setPassword} minLength={8} hint="At least 8 characters. Use one you don't use anywhere else." />

      <div className={`rounded-xl border-[1.5px] p-3 ${termsError && !accept ? "border-bad bg-coral-soft/40" : "border-line bg-sunken/50"}`}>
        <label htmlFor={`${id}-terms`} className="flex cursor-pointer items-start gap-3 text-[14.5px]">
          <input
            id={`${id}-terms`}
            name="acceptTerms"
            type="checkbox"
            className="mt-0.5 size-5 shrink-0 accent-[var(--teal)]"
            checked={accept}
            onChange={(e) => {
              setAccept(e.target.checked);
              if (e.target.checked) setTermsError(false);
            }}
            aria-invalid={termsError && !accept}
            data-testid="accept-terms"
          />
          <span>
            I agree to the draft{" "}
            <Link href="/terms" target="_blank" className="font-semibold text-teal underline-offset-2 hover:underline">Terms of use</Link> and{" "}
            <Link href="/privacy" target="_blank" className="font-semibold text-teal underline-offset-2 hover:underline">Privacy notice</Link>, and I understand this is an educational
            aid. AI content can contain errors and it is not for clinical decisions.
          </span>
        </label>
      </div>

      {TURNSTILE_SITE_KEY && <div className="cf-turnstile" data-sitekey={TURNSTILE_SITE_KEY} />}
      <ErrorBox msg={error} testid="signup-error" />
      <button type="submit" className="btn btn-primary w-full" disabled={busy} data-testid="signup-submit">
        {busy ? <><Loader2 size={16} className="animate-spin" aria-hidden /> Creating your account…</> : <>Create account <ArrowRight size={16} aria-hidden /></>}
      </button>
      <p className="flex items-start gap-2 text-xs text-muted">
        <ShieldCheck size={14} className="mt-0.5 shrink-0" aria-hidden /> Your lectures stay private to your account. No payment details are needed.
      </p>
    </form>
  );
}
