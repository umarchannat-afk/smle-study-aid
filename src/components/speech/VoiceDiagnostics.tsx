"use client";
/** Settings → Voice: what this device can actually speak, voice/engine choice, and real audible tests. */
import { useEffect, useState } from "react";
import { Volume2 } from "lucide-react";
import { narrator } from "@/lib/speech/narrator";
import { useNarrator } from "./NarrationPlayer";
import { OPEN_EDITION } from "@/lib/edition";

const EN_TEST = "The liver plays an important role in amino acid metabolism.";
const AR_TEST = "يلعب الكبد دورًا مهمًا في استقلاب الأحماض الأمينية.";

export function VoiceDiagnostics() {
  const { n, state } = useNarrator();
  const [, force] = useState(0);
  const [mac, setMac] = useState<{ en: boolean; ar: boolean } | null>(null);
  useEffect(() => {
    if (!n) return;
    void n.ready(2500).then(() => force((x) => x + 1));
    void n.macAvailable().then(setMac);
  }, [n]);
  if (!n) return null;
  const en = n.voicesFor("en");
  const ar = n.voicesFor("ar");
  const pickEn = n.pickVoice("en");
  const pickAr = n.pickVoice("ar");
  const test = (lang: "en" | "ar") => void n.play(`test-${lang}`, [{ text: lang === "en" ? EN_TEST : AR_TEST, lang }]);
  const row = (k: string, v: React.ReactNode) => <tr><td className="pe-3 text-muted">{k}</td><td>{v}</td></tr>;
  const testing = state.owner?.startsWith("test-") ? state : null;
  return (
    <section id="voice" className="card scroll-mt-20 p-5 sm:p-6" data-testid="voice-diagnostics">
      <h2 className="text-xl font-bold">Voice & read-aloud</h2>
      <table className="mt-3 text-sm"><tbody>
        {row("Browser speech (Web Speech API)", n.supported ? "supported" : "not supported in this browser")}
        {row("Voices detected", `${n.voices.length} (${en.length} English, ${ar.length} Arabic)`)}
        {row("English voice", pickEn ? `${pickEn.name} (${pickEn.lang})` : "none")}
        {row("Arabic voice", pickAr ? `${pickAr.name} (${pickAr.lang})` : OPEN_EDITION ? "none — add one in your device settings (see below)" : "none — add an Arabic voice or use the Mac voices below")}
        {!OPEN_EDITION && row("Mac voices (local fallback)", mac ? `English ${mac.en ? "available" : "missing"}, Arabic ${mac.ar ? "available" : "missing"}` : "checking…")}
        {row("Reads English with", n.engineFor("en") === "mac" ? "Mac voice" : "browser voice")}
        {row("Reads Arabic with", n.engineFor("ar") === "mac" ? "Mac voice (reliable full sentences)" : "browser voice")}
        {row("Engine in use", state.engine === "mac" ? "Mac voices" : state.engine === "browser" ? "Browser speech" : "—")}
        {row("Last error", n.lastError || "none")}
      </tbody></table>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {!OPEN_EDITION && <label className="text-sm font-semibold">Engine
          <select className="input mt-1" value={n.enginePref} onChange={(e) => { n.setEngine(e.target.value as "auto" | "browser" | "mac"); force((x) => x + 1); }} data-testid="voice-engine">
            <option value="auto">Auto (English: browser voice · Arabic: Mac voice)</option>
            <option value="browser">Browser voices only</option>
            <option value="mac">Mac voices (this computer)</option>
          </select>
        </label>}
        <label className="text-sm font-semibold">English voice
          <select className="input mt-1" value={pickEn?.voiceURI ?? ""} onChange={(e) => { n.setVoice("en", e.target.value); force((x) => x + 1); }}>{en.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}</select>
        </label>
        <label className="text-sm font-semibold">Arabic voice
          <select className="input mt-1" value={pickAr?.voiceURI ?? ""} onChange={(e) => { n.setVoice("ar", e.target.value); force((x) => x + 1); }}>{ar.length ? ar.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>) : <option value="">No Arabic voice in this browser</option>}</select>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn btn-primary btn-sm" onClick={() => test("en")} data-testid="test-voice-en"><Volume2 size={14} /> Test English voice</button>
        <button className="btn btn-primary btn-sm" onClick={() => test("ar")} data-testid="test-voice-ar"><Volume2 size={14} /> اختبار الصوت العربي</button>
        <button className="btn btn-ghost btn-sm" onClick={() => n.stop()}>Stop</button>
      </div>
      {testing && <p className="mt-2 text-sm" role="status" data-testid="voice-test-status" data-status={testing.status}>{testing.status === "playing" ? `Speaking now (${testing.engine === "mac" ? "Mac voice" : "browser voice"}) — you should hear it.` : testing.status === "loading" ? "Starting…" : testing.status === "error" ? testing.error : testing.status}</p>}
      <p className="mt-2 text-xs text-muted">Arabic text is only ever read with an Arabic voice. Mac: System Settings → Accessibility → Spoken Content → System voice → Manage Voices → Arabic (Majed). iPad/iPhone: Settings → Accessibility → Spoken Content → Voices → Arabic.</p>
    </section>
  );
}
