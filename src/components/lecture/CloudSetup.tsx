"use client";
import { useLocale } from "@/components/i18n/LocaleProvider";
/** Per-account, per-provider cloud consent + plain setup steps. Without consent everything runs on this Mac. */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Cloud, ShieldCheck, AlertTriangle } from "lucide-react";
import { useViewer } from "../shell/ViewerContext";

export type ProviderStatus = { id: string; label: string; configured: boolean; enabled: boolean; eligible: boolean; reason: string; modelFast: string; keyEnv: string; keyUrl: string; privacy: string; privacyUrl: string; zeroCost: string; zeroCostCheck: string; down: { kind: string; reason: string; until: number } | null; limited: { model: string; until: string }[] };
export type AiStatus = {
  provider: string; modelFast: string; modelQuality: string; keyMissing: boolean; keyUrl: string; free: boolean;
  fallback?: { kind: string; reason: string; at: string } | null; route?: { provider?: string; to?: string; reason: string } | null;
  localModel?: string; limited?: { model: string; until: string }[]; mode?: string; providers?: ProviderStatus[];
};

export function CloudSetup({ ai, onChange }: { ai: AiStatus | null; onChange?: () => void }) {
  const router = useRouter();
  const { t } = useLocale();
  const user = useViewer() as (ReturnType<typeof useViewer> & { profile?: { cloudConsent?: boolean; cloudProviders?: string[] } }) | null;
  const current = user?.profile?.cloudProviders ?? (user?.profile?.cloudConsent ? ["gemini"] : []);
  const [pick, setPick] = useState<string[] | null>(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!ai) return null;
  const usable = (ai.providers ?? []).filter((p) => p.configured && p.enabled && p.zeroCostCheck !== "never");
  if (ai.mode === "local") return <p className="text-xs text-muted" data-testid="local-mode"><ShieldCheck size={13} className="mr-1 inline" />The administrator set AI to <strong>local only</strong>: generation and the tutor run on this Mac.</p>;
  if (!usable.length)
    return (
      <div className="rounded-xl border border-saffron/40 bg-saffron-soft px-4 py-3 text-sm" data-testid="no-key-banner">
        <p className="flex items-center gap-2 font-bold"><KeyRound size={16} /> No free cloud AI key yet. Generation uses the slower local model on this Mac.</p>
        <ol className="mt-1 list-decimal space-y-0.5 pl-5">
          <li>Open <a className="font-bold underline" href={ai.keyUrl} target="_blank" rel="noreferrer">{ai.keyUrl}</a> and create a free API key (no card needed).</li>
          <li>Open <code>.env.local</code> in the app folder and paste it after <code>AI_API_KEY=</code> (Groq: <code>GROQ_API_KEY=</code>).</li>
          <li>Save the file and restart the app (close its Terminal window and double-click the launcher again).</li>
        </ol>
      </div>
    );
  const chosen = pick ?? current;
  const save = async (list: string[]) => {
    setBusy(true);
    await fetch("/api/auth/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ cloudProviders: list }) }).catch(() => undefined);
    setBusy(false);
    setPick(null);
    setAgree(false);
    onChange?.();
    router.refresh();
  };
  const fb = current.length ? ai.fallback : null;
  const dirty = pick !== null && [...pick].sort().join() !== [...current].sort().join();
  const adding = (pick ?? []).some((p) => !current.includes(p));
  return (
    <div className="space-y-2" data-testid="cloud-setup">
      {fb && (
        <div className="rounded-xl border border-coral/40 bg-coral-soft px-4 py-3 text-sm" data-testid="fallback-banner">
          <p className="flex items-center gap-2 font-bold"><AlertTriangle size={16} /> Cloud AI is not answering, so generation switched to the local model on your Mac ({ai.localModel ?? "Ollama"}, slower).</p>
          <p className="mt-1 text-muted">Reason: {fb.reason}</p>
          {fb.kind === "invalid_key" && <p className="mt-1">Fix: create a new key at <a className="font-bold underline" href={ai.keyUrl} target="_blank" rel="noreferrer">{ai.keyUrl}</a>, paste it in <code>.env.local</code>, then restart the app.</p>}
          {fb.kind === "no_credits" && <p className="mt-1">The free daily quota is used up. It resets each day; until then the local model continues.</p>}
        </div>
      )}
      {ai.route && current.length > 0 && <p className="text-xs text-muted" data-testid="route-note">Switched from {ai.route.provider} to {ai.route.to}: {ai.route.reason.slice(0, 140)}</p>}
      <details className="rounded-xl border border-line bg-sunken px-4 py-3 text-sm" open={!current.length} data-testid="cloud-consent">
        <summary className="cursor-pointer font-bold">
          {current.length ? <><Cloud size={15} className="mr-1 inline" /> {t("Free cloud AI on for your lectures:")} {current.map((id) => usable.find((p) => p.id === id)?.label ?? id).join(", ")}</> : <><ShieldCheck size={15} className="mr-1 inline" /> {t("Your lectures are generated on this Mac (private, free, slow). Choose free cloud AI for minutes instead.")}</>}
        </summary>
        <ul className="mt-2 space-y-2">
          {usable.map((p) => (
            <li key={p.id} className="rounded-lg bg-surface px-3 py-2">
              <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-1" checked={chosen.includes(p.id)} disabled={!p.eligible && !chosen.includes(p.id)} onChange={(e) => setPick(e.target.checked ? [...chosen, p.id] : chosen.filter((x) => x !== p.id))} data-testid={`consent-${p.id}`} />
                <span>
                  <strong>{p.label}</strong> <span className="text-muted">({p.modelFast})</span>
                  {!p.eligible && <span className="ml-1 text-bad"> — not available: {p.reason}</span>}
                  {p.limited.map((l) => <span key={l.model} className="block text-xs text-muted">{l.model} used its free daily requests; the fast model does that work until about {new Date(l.until).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.</span>)}
                  <span className="block text-xs text-muted">{p.privacy}{p.privacyUrl && <> <a className="underline" href={p.privacyUrl} target="_blank" rel="noreferrer">Policy</a></>}</span>
                  <span className="block text-xs text-muted">Zero cost: {p.zeroCost}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">Private text goes only to the providers you tick. If they are busy or out of free quota, the app continues on this Mac rather than using a provider you did not choose.</p>
        {adding && (
          <label className="mt-2 flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} data-testid="cloud-consent-check" />
            <span>I confirm these accounts are on free plans with no billing, and I agree to send my lecture text to the providers I ticked for generation and the AI tutor. I will not upload identifiable patient information.</span>
          </label>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {dirty && <button className="btn btn-primary btn-sm" disabled={busy || (adding && !agree)} onClick={() => save(pick ?? [])} data-testid="cloud-consent-save">{t("Save my choice")}</button>}
          {current.length > 0 && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => save([])}>{t("Turn off all cloud AI (local only)")}</button>}
        </div>
      </details>
    </div>
  );
}
