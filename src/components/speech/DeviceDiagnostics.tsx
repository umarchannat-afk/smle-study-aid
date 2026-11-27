"use client";
/** Settings → This device: real runtime checks for using the app on an iPad over Wi-Fi. */
import { useEffect, useState } from "react";
import Link from "next/link";

type Row = { label: string; value: string; ok?: boolean };
async function timed(url: string, init?: RequestInit) {
  const t = performance.now();
  const r = await fetch(url, { cache: "no-store", ...init });
  return { r, ms: Math.round(performance.now() - t) };
}

export function DeviceDiagnostics() {
  const [rows, setRows] = useState<Row[]>([]);
  const [msg, setMsg] = useState("");
  const check = async () => {
    const out: Row[] = [{ label: "App address", value: location.origin }, { label: "Network", value: navigator.onLine ? "online" : "offline", ok: navigator.onLine }];
    try {
      const { r, ms } = await timed("/api/auth/me");
      const j = await r.json();
      out.push({ label: "Server connection", value: `reachable (${ms} ms)`, ok: true }, { label: "Signed in", value: j.user ? j.user.email.replace(/^(.).*(@.*)$/, "$1…$2") : "no", ok: !!j.user });
      const g = await fetch("/api/generate", { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      const provs = (g?.ai?.providers ?? []).filter((p: { configured: boolean; eligible: boolean }) => p.configured && p.eligible).map((p: { label: string }) => p.label);
      out.push({ label: "AI providers", value: provs.length ? `${provs.join(", ")} + local Ollama fallback` : "local Ollama only", ok: true });
      const tts = await fetch("/api/tts", { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      out.push({ label: "Mac English audio", value: tts?.en ? "available" : "unavailable", ok: !!tts?.en }, { label: "Mac Arabic audio", value: tts?.ar ? "available" : "unavailable", ok: !!tts?.ar });
    } catch (e) {
      out.push({ label: "Server connection", value: `failed: ${(e as Error).message}`, ok: false });
    }
    out.push({ label: "Browser speech", value: "speechSynthesis" in window ? `supported (${speechSynthesis.getVoices().length} voices)` : "not supported", ok: "speechSynthesis" in window });
    out.push({ label: "Offline downloads", value: window.isSecureContext && "serviceWorker" in navigator ? "possible (secure connection)" : "not available over a plain Wi-Fi address (needs HTTPS) — study online while the Mac is on", ok: window.isSecureContext });
    out.push({ label: "Display", value: `${innerWidth}×${innerHeight} · ${matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone ? "Home Screen app" : "browser tab"} · ${matchMedia("(pointer: coarse)").matches ? "touch" : "mouse"}` });
    setRows(out);
  };
  useEffect(() => { void check(); }, []);
  const testAudio = async () => {
    setMsg("Generating audio on the Mac…");
    try {
      const r = await fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "This sound is coming from your device's speaker.", lang: "en", rate: 1 }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `status ${r.status}`);
      const a = new Audio(URL.createObjectURL(await r.blob()));
      await a.play();
      const t0 = a.currentTime;
      await new Promise((res) => setTimeout(res, 1200));
      setMsg(a.currentTime > t0 ? `Playing on this device (${a.currentTime.toFixed(1)} s of ${a.duration.toFixed(1)} s) — you should hear it now.` : "The audio did not advance — check the volume / silent switch and press again.");
    } catch (e) {
      setMsg(`Audio test failed: ${(e as Error).name === "NotAllowedError" ? "Safari blocked playback — press the button again." : (e as Error).message}`);
    }
  };
  const testAnimation = () => {
    let frames = 0;
    const start = performance.now();
    const tick = () => { frames++; if (performance.now() - start < 1000) requestAnimationFrame(tick); else setMsg(`Animation engine: ${frames} frames in 1 s ${frames > 30 ? "(smooth)" : "(slow — close other tabs or apps)"}`); };
    requestAnimationFrame(tick);
  };
  return (
    <section id="device" className="card scroll-mt-20 p-5 sm:p-6" data-testid="device-diagnostics">
      <h2 className="text-xl font-bold">This device & connection</h2>
      <table className="mt-3 text-sm"><tbody>{rows.map((r) => <tr key={r.label}><td className="pe-3 text-muted">{r.label}</td><td className={r.ok === false ? "text-bad" : ""}>{r.value}</td></tr>)}</tbody></table>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn btn-ghost btn-sm" onClick={() => void check().then(() => setMsg("Checked just now."))} data-testid="test-server">Test server connection</button>
        <button className="btn btn-ghost btn-sm" onClick={() => void testAudio()} data-testid="test-local-audio">Test local audio playback</button>
        <button className="btn btn-ghost btn-sm" onClick={testAnimation} data-testid="test-animation">Test animation</button>
        <Link className="btn btn-primary btn-sm" href="/connect">Open on iPad (QR code)</Link>
      </div>
      {msg && <p className="mt-2 text-sm" role="status" data-testid="device-msg">{msg}</p>}
    </section>
  );
}
