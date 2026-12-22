"use client";
/** Administrator AI Control Centre: providers, zero-cost status, routing mode, quotas, usage and connection tests. */
import { useEffect, useState } from "react";
import { Cpu, Loader2, RotateCcw, ShieldCheck, Zap } from "lucide-react";
import { FreePool, type PoolModel } from "../lecture/FreePool";

type Prov = { id: string; label: string; configured: boolean; enabled: boolean; eligible: boolean; reason: string; modelFast: string; modelQuality: string; keyEnv: string; keyUrl: string; zeroCost: string; zeroCostCheck: string; privacy: string; down: { kind: string; reason: string; until: number } | null; limited: { model: string; until: string }[]; pool?: PoolModel[] };
type Quota = { provider: string; model: string; requests: number; inputTokens: number; outputTokens: number; retries: number; errors: number; rpd?: number; rpdSource?: string; remainingToday?: number; resetAt: string; resetEstimated: boolean; lastOkAt?: string; lastError?: { at: string; kind: string; message: string }; remaining?: { requests?: number; tokens?: number } };
type Data = {
  status: { providers: Prov[]; fallback: { reason: string } | null; route: { provider?: string; to?: string; reason: string } | null; localModel: string };
  settings: { mode: string; manual?: string; freeConfirmed: Record<string, string> };
  modes: { id: string; label: string; detail: string }[];
  models: Record<string, { id: string; free: string; vision: boolean; speed: string; rpd?: number; rpm?: number; tpm?: number; preview?: boolean; notes?: string }[]>;
  quota: Quota[];
  downs: { provider: string; model: string; kind: string; reason: string; until: string }[];
  usageToday: { provider: string; model: string; requests: number; inputTokens: number; outputTokens: number; costUsd: number }[];
  activeJobs: { id: string; status: string; mode?: string; model?: string }[];
  ollama: { reachable: boolean; installed: { name: string; sizeGb: number | null }[]; loaded: string[] };
  requireFree: boolean;
};
const t = (iso?: string) => (iso ? new Date(iso).toLocaleString([], { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }) : "—");

export function AIControlCentre() {
  const [d, setD] = useState<Data | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const load = async () => {
    const r = await fetch("/api/owner/ai-control", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setD(await r.json());
  };
  useEffect(() => { void load(); }, []);
  const act = async (body: Record<string, unknown>, label: string) => {
    setBusy(label);
    setMsg("");
    const r = await fetch("/api/owner/ai-control", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : { error: "Server not reachable" };
    setMsg(j.error ?? j.message ?? (j.ok === true ? `${label}: OK${j.model ? ` (${j.model}, ${j.ms} ms)` : ""}` : j.ok === false ? `${label} failed: ${j.error}` : "Done"));
    setBusy("");
    void load();
  };
  if (!d) return <section id="ai-control" className="card p-5"><Loader2 className="animate-spin" size={16} /> Loading AI Control Centre…</section>;
  const total = d.usageToday.reduce((a, u) => ({ req: a.req + u.requests, inT: a.inT + u.inputTokens, outT: a.outT + u.outputTokens, cost: a.cost + u.costUsd }), { req: 0, inT: 0, outT: 0, cost: 0 });
  return (
    <section id="ai-control" className="card scroll-mt-20 p-5 sm:p-6" data-testid="ai-control">
      <p className="card-tab"><Cpu size={14} className="mr-1 inline" /> Administrator</p>
      <h2 className="mt-1 text-2xl font-bold">AI Control Centre</h2>
      <p className="mt-1 text-sm text-muted">Zero-cost mode is <strong>{d.requireFree ? "on (fail-closed)" : "OFF — paid models allowed"}</strong>. Keys live only in <code>.env.local</code> and are never shown here. Counts marked “est.” are this app&apos;s own; “provider” values were reported by the provider.</p>

      <h3 className="mt-4 font-semibold">Routing</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        {d.modes.map((m) => <button key={m.id} title={m.detail} className={`btn btn-sm ${d.settings.mode === m.id ? "btn-primary" : "btn-ghost"}`} disabled={!!busy} onClick={() => act({ action: "mode", mode: m.id, manual: m.id === "manual" ? d.settings.manual ?? "gemini" : undefined }, "Mode")} data-testid={`mode-${m.id}`}>{m.label}</button>)}
        {d.settings.mode === "manual" && <select className="input !w-auto" value={d.settings.manual ?? "gemini"} onChange={(e) => act({ action: "mode", mode: "manual", manual: e.target.value }, "Manual provider")}>{d.status.providers.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>}
      </div>
      {d.status.fallback && <p className="mt-2 text-sm text-bad">Last local fallback: {d.status.fallback.reason}</p>}
      {d.status.route && <p className="mt-1 text-sm text-muted">Last switch: {d.status.route.provider} → {d.status.route.to} ({d.status.route.reason.slice(0, 120)})</p>}

      <h3 className="mt-5 font-semibold">Providers</h3>
      <ul className="mt-2 space-y-3">
        {d.status.providers.map((p) => {
          const q = d.quota.filter((x) => x.provider === p.id);
          return (
            <li key={p.id} className="rounded-xl border border-line p-3 text-sm" data-testid={`prov-${p.id}`}>
              <div className="flex flex-wrap items-center gap-2">
                <strong>{p.label}</strong>
                <span className={`chip ${p.configured ? "chip-teal" : ""}`}>{p.configured ? "key configured" : `no ${p.keyEnv}`}</span>
                <span className={`chip ${p.eligible ? "chip-teal" : "chip-coral"}`}>{p.eligible ? "zero-cost eligible" : "not eligible"}</span>
                {p.down && <span className="chip chip-coral">cooldown until {t(new Date(p.down.until).toISOString())}</span>}
                <label className="ml-auto flex items-center gap-1"><input type="checkbox" checked={p.enabled} disabled={!!busy || p.zeroCostCheck === "never"} onChange={(e) => act({ action: "enable", provider: p.id, enabled: e.target.checked }, `${p.label} ${e.target.checked ? "enabled" : "disabled"}`)} /> enabled</label>
                <button className="btn btn-ghost btn-sm" disabled={!!busy || !p.configured} onClick={() => act({ action: "test", provider: p.id }, `Test ${p.label}`)} data-testid={`test-${p.id}`}>{busy === `Test ${p.label}` ? <Loader2 size={13} className="animate-spin" /> : <Zap size={13} />} Test</button>
              </div>
              <p className="mt-1 text-xs text-muted">{p.reason}. {p.zeroCost}</p>
              {p.down && <p className="mt-1 text-xs text-bad">{p.down.reason}</p>}
              {p.zeroCostCheck === "confirm" && p.configured && (
                <label className="mt-1 flex items-start gap-2 text-xs">
                  <input type="checkbox" className="mt-0.5" checked={!!d.settings.freeConfirmed[p.id]} disabled={!!busy} onChange={(e) => act({ action: "confirmFree", provider: p.id, confirmed: e.target.checked }, `${p.label} free-plan confirmation`)} data-testid={`confirm-${p.id}`} />
                  I confirm my {p.label} account is on a free plan with no payment method, so it cannot be charged. {d.settings.freeConfirmed[p.id] && <span className="text-muted">(confirmed {t(d.settings.freeConfirmed[p.id])})</span>}
                </label>
              )}
              {p.configured && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span>Fast</span>
                  <select className="input !w-auto !py-1" value={p.modelFast} onChange={(e) => act({ action: "models", provider: p.id, fast: e.target.value, quality: p.modelQuality }, "Model")}>{[...new Set([p.modelFast, ...(d.models[p.id] ?? []).filter((m) => m.free !== "paid").map((m) => m.id)])].map((id) => <option key={id}>{id}</option>)}</select>
                  <span>Quality</span>
                  <select className="input !w-auto !py-1" value={p.modelQuality} onChange={(e) => act({ action: "models", provider: p.id, fast: p.modelFast, quality: e.target.value }, "Model")}>{[...new Set([p.modelQuality, ...(d.models[p.id] ?? []).filter((m) => m.free !== "paid").map((m) => m.id)])].map((id) => <option key={id}>{id}</option>)}</select>
                </div>
              )}
              {p.configured && <FreePool pool={p.pool} />}
              {q.length > 0 && (
                <table className="mt-2 w-full text-xs">
                  <thead><tr className="text-left text-muted"><th>Model</th><th>Requests today</th><th>Remaining</th><th>Tokens in/out</th><th>Retries</th><th>Resets</th><th>Last OK</th><th>Last error</th></tr></thead>
                  <tbody>{q.map((x) => (
                    <tr key={x.model} className="align-top">
                      <td className="font-mono">{x.model}</td>
                      <td>{x.requests} (est.)</td>
                      <td>{x.remainingToday != null ? `${x.remainingToday} of ${x.rpd ?? "?"} (${x.rpdSource === "provider" ? "provider" : "est."})` : x.remaining?.requests != null ? `${x.remaining.requests} (provider)` : "unknown"}</td>
                      <td>{x.inputTokens.toLocaleString()} / {x.outputTokens.toLocaleString()}</td>
                      <td>{x.retries}</td>
                      <td>{t(x.resetAt)}{x.resetEstimated ? " (est.)" : ""}</td>
                      <td>{t(x.lastOkAt)}</td>
                      <td className="max-w-[16rem] break-words">{x.lastError ? `${x.lastError.kind}: ${x.lastError.message.slice(0, 90)}` : "—"}</td>
                    </tr>
                  ))}</tbody>
                </table>
              )}
              {!p.configured && p.keyUrl && <p className="mt-1 text-xs text-muted">To add: create a free key at <a className="underline" href={p.keyUrl} target="_blank" rel="noreferrer">{p.keyUrl}</a>, add <code>{p.keyEnv}=…</code> to <code>.env.local</code> (never paste it in chat or commit it), then restart the app.</p>}
            </li>
          );
        })}
        <li className="rounded-xl border border-line p-3 text-sm" data-testid="prov-ollama">
          <div className="flex flex-wrap items-center gap-2"><strong>Ollama (this Mac)</strong><span className={`chip ${d.ollama.reachable ? "chip-teal" : "chip-coral"}`}>{d.ollama.reachable ? "running" : "not running"}</span><span className="chip">local fallback · $0</span>
            <button className="btn btn-ghost btn-sm ml-auto" disabled={!!busy || !d.ollama.reachable} onClick={() => act({ action: "test", provider: "ollama" }, "Test Ollama")}><Zap size={13} /> Test</button></div>
          <p className="mt-1 text-xs text-muted">Installed: {d.ollama.installed.map((m) => `${m.name}${m.sizeGb ? ` (${m.sizeGb} GB)` : ""}`).join(", ") || "none"} · loaded now: {d.ollama.loaded.join(", ") || "none"} · default {d.status.localModel}</p>
        </li>
      </ul>

      <h3 className="mt-5 font-semibold">Usage today</h3>
      <p className="text-sm">{total.req} successful AI requests · {total.inT.toLocaleString()} input / {total.outT.toLocaleString()} output tokens · actual external cost <strong>${total.cost.toFixed(2)}</strong> · {d.activeJobs.length} generation job(s) running</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => act({ action: "reset" }, "Reset cooldowns")}><RotateCcw size={13} /> Reset cooldowns</button>
        <span className="text-xs text-muted"><ShieldCheck size={12} className="mr-1 inline" />Use after fixing a key. A cooldown caused by a used-up daily quota will return if the quota is still used up.</span>
      </div>
      {msg && <p role="status" className="mt-2 text-sm" data-testid="ai-control-msg">{msg}</p>}
    </section>
  );
}
