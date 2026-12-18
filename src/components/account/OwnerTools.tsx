"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, KeyRound, Loader2, ShieldCheck, Zap } from "lucide-react";

type State = { providers: { id: string; configured: boolean }[]; provider: string; model: string; baseUrl: string; configured: boolean; hasKey: boolean; isDevelopment: boolean; preview: string };
const labels: Record<string, string> = { gemini: "Google Gemini (free tier)", groq: "Groq", openrouter: "OpenRouter", openai: "OpenAI", ollama: "Local Ollama" };
export function OwnerTools() {
  const router = useRouter();
  const [state, setState] = useState<State | null>(null);
  const [provider, setProvider] = useState("ollama");
  const [model, setModel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [key, setKey] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { void fetch("/api/owner/settings", { cache: "no-store" }).then((r) => r.json()).then((d) => { if (!d.error) { setState(d); setProvider(d.provider); setModel(d.model); setBaseUrl(d.baseUrl); } }); }, []);
  async function send(body: unknown, label: string) {
    setBusy(label); setError(""); setMessage("");
    try {
      const r = await fetch("/api/owner/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json(); if (!r.ok) throw new Error(d.error ?? "Settings could not be saved.");
      setMessage(d.message ?? "Saved."); if (body && (body as { action?: string }).action === "save") setKey("");
      router.refresh();
      const s = await fetch("/api/owner/settings", { cache: "no-store" }).then((x) => x.json()); if (!s.error) setState(s);
    } catch (e) { setError(e instanceof Error ? e.message : "Request failed."); }
    finally { setBusy(""); }
  }
  async function test() {
    setBusy("test"); setError(""); setMessage("");
    try {
      const r = await fetch("/api/owner/test-ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirmPaid: provider === "ollama" || confirmed }) });
      const d = await r.json(); if (!r.ok) throw new Error(d.error ?? "Connection test failed."); setMessage(d.message);
    } catch (e) { setError(e instanceof Error ? e.message : "Connection test failed."); }
    finally { setBusy(""); }
  }
  return <section id="owner" className="card scroll-mt-20 p-5 sm:p-6" data-testid="owner-tools">
    <p className="card-tab"><ShieldCheck size={14} className="mr-1 inline" /> Owner controls</p>
    <h2 className="mt-1 text-2xl font-bold">Owner access &amp; AI settings</h2>
    <p className="mt-2 text-sm text-muted">This account has free Advanced access. Provider credentials are encrypted on the server and are never returned to this page or saved in browser storage.</p>
    {state?.isDevelopment && <div className="mt-4 rounded-xl border border-line bg-sunken p-4">
      <h3 className="font-semibold">Development plan preview</h3><p className="mt-1 text-sm text-muted">Preview plan restrictions locally; your permanent owner access is retained when preview is cleared.</p>
      <div className="mt-3 flex flex-wrap gap-2">{["none", "basic", "advanced", "lifetime"].map((p) => <button className={`btn btn-sm ${state.preview === p ? "btn-primary" : "btn-ghost"}`} key={p} onClick={() => void send({ action: "preview", plan: p }, `plan-${p}`)} disabled={!!busy}>{busy === `plan-${p}` && <Loader2 size={14} className="animate-spin" />}{p === "none" ? "No plan" : p[0].toUpperCase() + p.slice(1)}</button>)}</div>
    </div>}
    <p className="mt-4 text-sm text-muted">AI providers, models, free-plan confirmations and connection tests are in the <a className="underline" href="#ai-control">AI Control Centre</a>. API keys are read only from <code>.env.local</code>, which is never committed.</p>
    {message && <p role="status" className="mt-3 text-sm text-ok">{message}</p>}{error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}
    <p className="mt-4 text-xs text-muted">Local Ollama needs the Ollama service running and the selected model downloaded. Codex and Claude Code sign-in tokens are not used or copied into the app.</p>
  </section>;
}
