"use client";
/** Plain setup/consent card for cloud AI: missing-key steps, or the authorisation to send lecture text to the provider. */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Cloud, ShieldCheck, AlertTriangle } from "lucide-react";
import { useViewer } from "../shell/ViewerContext";

export type AiStatus = { provider: string; modelFast: string; modelQuality: string; keyMissing: boolean; keyUrl: string; free: boolean; fallback?: { kind: string; reason: string; at: string } | null; localModel?: string; limited?: { model: string; until: string }[] };
const NAMES: Record<string, string> = { gemini: "Google Gemini", openai: "OpenAI", groq: "Groq", openrouter: "OpenRouter", ollama: "Ollama (local)" };

export function CloudSetup({ ai, onChange }: { ai: AiStatus | null; onChange?: () => void }) {
  const router = useRouter();
  const user = useViewer() as (ReturnType<typeof useViewer> & { profile?: { cloudConsent?: boolean } }) | null;
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!ai || ai.provider === "ollama") return null;
  const name = NAMES[ai.provider] ?? ai.provider;
  if (ai.keyMissing)
    return (
      <div className="rounded-xl border border-saffron/40 bg-saffron-soft px-4 py-3 text-sm" data-testid="no-key-banner">
        <p className="flex items-center gap-2 font-bold"><KeyRound size={16} /> No {name} API key yet — generation is using the slow local model.</p>
        <ol className="mt-1 list-decimal space-y-0.5 pl-5">
          <li>Open <a className="font-bold underline" href={ai.keyUrl} target="_blank" rel="noreferrer">{ai.keyUrl}</a> and create a free API key (no card needed).</li>
          <li>Open <code>.env.local</code> in the app folder and paste it on the line <code>AI_API_KEY=</code> (right after the = sign).</li>
          <li>Save the file and restart the app (close its Terminal window and double-click the launcher again).</li>
        </ol>
      </div>
    );
  const consent = !!user?.profile?.cloudConsent;
  const fb = consent ? ai.fallback : null;
  const fbNote = fb && (
    <div className="mb-2 rounded-xl border border-coral/40 bg-coral-soft px-4 py-3 text-sm" data-testid="fallback-banner">
      <p className="flex items-center gap-2 font-bold"><AlertTriangle size={16} /> {name} is not answering — generation switched to the local model on your Mac ({ai.localModel ?? "Ollama"}, slower).</p>
      <p className="mt-1 text-muted">Reason: {fb.reason}</p>
      {fb.kind === "invalid_key" && <p className="mt-1">Fix: open <a className="font-bold underline" href={ai.keyUrl} target="_blank" rel="noreferrer">{ai.keyUrl}</a>, create a new key, paste it after <code>AI_API_KEY=</code> in <code>.env.local</code>, then restart the app.</p>}
      {fb.kind === "no_credits" && <p className="mt-1">The free daily quota is used up. It resets each day; until then the local model continues.</p>}
    </div>
  );
  const save = async (value: boolean) => {
    setBusy(true);
    await fetch("/api/auth/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ cloudConsent: value }) }).catch(() => undefined);
    setBusy(false);
    onChange?.();
    router.refresh();
  };
  if (consent)
    return (
      <>
      {fbNote}
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted" data-testid="cloud-on">
        <Cloud size={14} /> Fast generation with {name} ({ai.modelFast}{ai.free ? ", free tier" : ""}) is on for your account.
        <button className="underline" disabled={busy} onClick={() => save(false)}>Turn off (use the local model only)</button>
      </p>
      {ai.limited?.filter((l) => l.model !== ai.modelFast).map((l) => (
        <p key={l.model} className="mt-1 text-xs text-muted" data-testid="quality-limited">{l.model} has used its free daily requests; {ai.modelFast} does that work until about {new Date(l.until).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.</p>
      ))}
      </>
    );
  return (
    <div className="rounded-xl border border-line bg-sunken px-4 py-3 text-sm" data-testid="cloud-consent">
      <p className="flex items-center gap-2 font-bold"><ShieldCheck size={16} /> Generation is running on your Mac (private, free, but slow).</p>
      <p className="mt-1 text-muted">For a study guide in minutes, {name} ({ai.modelFast}) can generate it. Your lecture text is then sent to Google. On the free tier Google may use it to improve its products, and it is free only if your Gemini project has <strong>no billing account</strong>.</p>
      <label className="mt-2 flex items-start gap-2">
        <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} data-testid="cloud-consent-check" />
        <span>I confirm my {name} project is on the free tier with no billing, and I agree to send my lecture text to {name} for generation and the AI tutor.</span>
      </label>
      <button className="btn btn-primary btn-sm mt-2" disabled={!agree || busy} onClick={() => save(true)} data-testid="cloud-consent-save">Use {name} for my lectures</button>
    </div>
  );
}
