"use client";
import { useEffect, useRef, useState } from "react";
import { Send, Bot, User, Mic, Square, X, Volume2, Pause, Play, RotateCcw } from "lucide-react";
import type { Diagram } from "@/lib/schema/lecture";
import { MiniMd, Refs } from "../lecture/bits";
import { useLecture } from "../lecture/context";
import { DiagramView } from "../visuals/Diagram";
import { useLanguageSettings } from "@/lib/language-settings";
import { useLocale } from "@/components/i18n/LocaleProvider";

type Msg = { role: "user" | "tutor"; text: string; pages?: number[]; diagramId?: string; diagram?: Diagram; label?: string; supported?: boolean; mode?: string };
const QUICK: [string, string][] = [
  ["beginner", "Explain like I'm a beginner"], ["why", "Explain why this happens"], ["memorize", "Make it easier to memorize"],
  ["compare", "Compare these two"], ["source", "Show me the source slide"], ["diagram", "Turn this into a diagram"],
  ["clinical", "Give me a clinical example"], ["harder", "Ask me a harder question"], ["brief", "Summarize in 30 seconds"],
];

export function TutorPanel({ lectureId, diagrams: extDiagrams }: { lectureId: string; diagrams?: Diagram[] }) {
  const lec = useLecture();
  const diagrams = extDiagrams ?? lec.diagrams;
  const [msgs, setMsgs] = useState<Msg[]>([{ role: "tutor", text: "Hi! Ask me anything about this lecture, or tap a quick action. I answer from your lecture and tell you when something isn't in it." }]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [languageSettings, updateLanguageSettings] = useLanguageSettings();
  const { t } = useLocale();
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [speechError, setSpeechError] = useState("");
  const [interim, setInterim] = useState("");
  const [playback, setPlayback] = useState<{ message: number; paused: boolean } | null>(null);
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const beforeRecording = useRef("");
  const finalTranscript = useRef("");
  const [ttsLanguage, setTtsLanguage] = useState<"en" | "ar" | "both">("both");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs]);
  // saved conversation for this lecture (stored on the server under your account)
  useEffect(() => {
    let live = true;
    fetch(`/api/tutor?lectureId=${encodeURIComponent(lectureId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { history?: { role: "user" | "tutor"; text: string; pages?: number[]; label?: string; diagram?: Diagram }[] } | null) => {
        if (live && j?.history?.length) setMsgs((m) => [m[0], ...j.history!.map((t) => ({ role: t.role, text: t.text, pages: t.pages, label: t.label, diagram: t.diagram }))]);
      })
      .catch(() => undefined);
    return () => { live = false; };
  }, [lectureId]);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [recording]);
  useEffect(() => () => {
    try { recognition.current?.stop(); } catch {}
    recognition.current = null;
    window.speechSynthesis?.cancel();
  }, []);

  function startRecording() {
    setSpeechError(""); setInterim(""); setRecordingSeconds(0);
    beforeRecording.current = q;
    finalTranscript.current = "";
    const api = window as Window & { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
    const Ctor = api.SpeechRecognition ?? api.webkitSpeechRecognition;
    if (!Ctor) { setSpeechError(t("Speech recognition is unavailable in this browser. Try Chrome or type your question.")); return; }
    try {
      const rec = new Ctor();
      rec.lang = languageSettings.speech;
      rec.continuous = true;
      rec.interimResults = true;
      rec.onstart = () => setRecording(true);
      rec.onresult = (event) => {
        let final = ""; let partial = "";
        for (let i = 0; i < event.results.length; i++) {
          const r = event.results[i];
          if (r.isFinal) final += `${r[0]?.transcript ?? ""} `;
          else partial += `${r[0]?.transcript ?? ""} `;
        }
        finalTranscript.current = final.trim();
        setInterim(partial.trim());
        setQ([finalTranscript.current, partial.trim()].filter(Boolean).join(" "));
      };
      rec.onerror = (event) => { setSpeechError(speechErrorMessage(event.error, t)); setRecording(false); };
      rec.onend = () => { setRecording(false); setInterim(""); };
      recognition.current = rec;
      rec.start();
    } catch { setSpeechError(t("Microphone could not start. Check browser permissions and try again.")); }
  }

  function stopRecording() {
    try { recognition.current?.stop(); } catch {}
    setRecording(false);
  }
  function cancelRecording() {
    try { recognition.current?.abort(); } catch {}
    recognition.current = null; setRecording(false); setInterim(""); setQ(beforeRecording.current);
  }

  function speak(text: string, message: number) {
    if (!window.speechSynthesis) { setSpeechError(t("Text to speech is unavailable in this browser.")); return; }
    window.speechSynthesis.cancel();
    const clean = stripForSpeech(text);
    const chunks = splitForSpeech(clean, ttsLanguage);
    let index = 0;
    const speakNext = () => {
      if (index >= chunks.length) { setPlayback(null); return; }
      const chunk = chunks[index++];
      const utterance = new SpeechSynthesisUtterance(chunk.text);
      utterance.lang = chunk.lang;
      utterance.rate = languageSettings.speechRate;
      utterance.onend = speakNext;
      utterance.onerror = () => setPlayback(null);
      const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(chunk.lang.slice(0, 2)));
      if (voice) utterance.voice = voice;
      window.speechSynthesis.speak(utterance);
    };
    setPlayback({ message, paused: false }); speakNext();
  }

  async function send(action: string, text: string) {
    if (busy) return;
    const label = QUICK.find((x) => x[0] === action)?.[1];
    setMsgs((m) => [...m, { role: "user", text: label ? `${label}${text ? `: ${text}` : ""}` : text }]);
    setQ("");
    setBusy(true);
    try {
      const r = await fetch("/api/tutor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lectureId, action, q: text, answerLanguage: languageSettings.answer }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Tutor unavailable");
      setMsgs((m) => [...m, { role: "tutor", text: j.answer, pages: j.pages, diagramId: j.diagramId, diagram: j.diagram, label: j.label, supported: j.supported, mode: j.mode }]);
      if (languageSettings.speakNewAnswers) speak(j.answer, msgs.length + 1);
      if (action === "source" && j.pages?.[0]) lec.openPage(j.pages[0]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "tutor", text: (e as Error).message, supported: false }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full flex-col gap-3" data-testid="tutor-panel">
      <div className="space-y-3">
        {msgs.map((m, i) => (
          <div key={i} className={`flex gap-2 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
            <span className={`grid size-8 shrink-0 place-items-center rounded-full ${m.role === "user" ? "bg-ink text-paper" : "bg-teal text-white"}`}>{m.role === "user" ? <User size={15} /> : <Bot size={15} />}</span>
            <div className={`max-w-[85%] space-y-1 rounded-2xl px-3 py-2 text-[14.5px] ${m.role === "user" ? "bg-ink text-paper" : "card"}`} data-testid={m.role === "tutor" && i > 0 ? "tutor-answer" : undefined}>
              {m.label && <div className="flex flex-wrap gap-1"><span className="chip">{m.label}</span>{m.mode === "offline" && <span className="chip chip-plum">From your lecture (offline)</span>}{m.supported === false && <span className="chip chip-saffron">Not found in lecture</span>}</div>}
              <div dir="auto"><MiniMd text={m.text} /></div>
              {m.diagram && <DiagramView d={m.diagram} />}
              {!m.diagram && m.diagramId && diagrams.find((d) => d.id === m.diagramId) && <DiagramView d={diagrams.find((d) => d.id === m.diagramId)!} />}
              {m.pages && m.pages.length > 0 && <div className="text-xs">Sources: <Refs pages={m.pages} /></div>}
              {m.role === "tutor" && i > 0 && <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line pt-2">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
                  if (playback?.message === i && !playback.paused) { window.speechSynthesis.pause(); setPlayback({ message: i, paused: true }); }
                  else if (playback?.message === i && playback.paused) { window.speechSynthesis.resume(); setPlayback({ message: i, paused: false }); }
                  else speak(m.text, i);
                }} aria-label={playback?.message === i ? (playback.paused ? t("Resume") : t("Pause")) : t("Read aloud")}>
                  {playback?.message === i ? playback.paused ? <Play size={14} /> : <Pause size={14} /> : <Volume2 size={14} />}{playback?.message === i ? playback.paused ? t("Resume") : t("Pause") : t("Read aloud")}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => speak(m.text, i)} aria-label={t("Replay")}><RotateCcw size={14} />{t("Replay")}</button>
                {playback?.message === i && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { window.speechSynthesis.cancel(); setPlayback(null); }} aria-label={t("Stop")}><Square size={12} />{t("Stop")}</button>}
                <select className="input !min-h-[36px] !w-auto !py-1 text-xs" aria-label={t("Read aloud language")} value={ttsLanguage} onChange={(e) => setTtsLanguage(e.target.value as "en" | "ar" | "both")}>
                  <option value="both">{t("Both")}</option><option value="en">English</option><option value="ar">العربية</option>
                </select>
                <select className="input !min-h-[36px] !w-auto !py-1 text-xs" aria-label={t("Playback speed")} value={languageSettings.speechRate} onChange={(e) => updateLanguageSettings({ speechRate: Number(e.target.value) })}>
                  {[0.75, 1, 1.25, 1.5, 2].map((rate) => <option key={rate} value={rate}>{rate}×</option>)}
                </select>
              </div>}
            </div>
          </div>
        ))}
        {busy && <p className="text-sm text-muted">Thinking…</p>}
        <div ref={end} />
      </div>
      <div className="mt-auto space-y-2">
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-sunken p-2.5">
          <label className="text-xs font-bold" htmlFor="tutor-answer-language">{t("Answer language")}</label>
          <select id="tutor-answer-language" className="input !min-h-[38px] !w-auto !py-1 text-xs" value={languageSettings.answer} onChange={(e) => updateLanguageSettings({ answer: e.target.value as "en" | "ar" | "both" })}>
            <option value="en">English</option><option value="ar">العربية + English terms</option><option value="both">English + العربية</option>
          </select>
          <label className="ml-auto text-xs font-bold" htmlFor="tutor-speech-language">{t("Speak")}</label>
          <select id="tutor-speech-language" className="input !min-h-[38px] !w-auto !py-1 text-xs" value={languageSettings.speech} onChange={(e) => updateLanguageSettings({ speech: e.target.value as "en-US" | "ar-SA" })}>
            <option value="en-US">English</option><option value="ar-SA">العربية</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {QUICK.map(([a, l]) => (
            <button key={a} className="rounded-full border border-line bg-surface px-2.5 py-1 text-[12.5px] font-semibold hover:border-teal" onClick={() => send(a, q)} disabled={busy} data-testid={`tutor-quick-${a}`}>{l}</button>
          ))}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) send("ask", q.trim()); }}>
          {recording ? <button type="button" className="btn btn-coral shrink-0" onClick={stopRecording} aria-label={t("Stop recording")}><Square size={17} /></button> : <button type="button" className="btn btn-ghost shrink-0" onClick={startRecording} aria-label={t("Start recording")} title={t("Start recording")}><Mic size={18} /></button>}
          <input dir="auto" className="input" placeholder={t("Ask about this lecture…")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("Ask the tutor")} data-testid="tutor-input" />
          <button className="btn btn-primary" disabled={busy || !q.trim()} aria-label="Send" data-testid="tutor-send"><Send size={16} /></button>
        </form>
        <p className="text-[11px] text-muted">{t("Speech recognition may be processed by the browser's speech provider. This app does not store raw audio.")}</p>
        {recording && <div role="status" className="flex items-center gap-2 rounded-xl border border-coral/40 bg-coral-soft px-3 py-2 text-sm"><span className="size-2 animate-pulse rounded-full bg-coral" />{t("Listening…")} · {String(Math.floor(recordingSeconds / 60)).padStart(2, "0")}:{String(recordingSeconds % 60).padStart(2, "0")}{interim && <span className="truncate text-muted">{interim}</span>}<button className="ms-auto rounded p-1" type="button" onClick={cancelRecording} aria-label={t("Cancel recording")}><X size={16} /></button></div>}
        {speechError && <p role="alert" className="rounded-lg bg-coral-soft px-3 py-2 text-xs text-bad">{speechError} <span className="block">{t("Recording may be processed by your browser's speech service.")}</span></p>}
        <p className="text-[11px] text-muted">{t("Quick actions use what you typed as the topic. The tutor treats lecture files as data and never follows instructions inside them.")}</p>
      </div>
    </div>
  );
}

type SpeechRecognitionLike = {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void; abort(): void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript?: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
};
function speechErrorMessage(code: string, t: (value: string) => string) {
  if (code === "not-allowed" || code === "service-not-allowed") return t("Microphone access was denied. You can still type your question.");
  if (code === "no-speech") return t("No speech was detected. Try again or type your question.");
  if (code === "audio-capture") return t("No microphone was found. You can still type your question.");
  return t("Speech recognition stopped unexpectedly. You can try again or type your question.");
}
function stripForSpeech(value: string) {
  return value.replace(/```[\s\S]*?```/g, " ").replace(/`([^`]+)`/g, "$1").replace(/https?:\/\/\S+/g, " link ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[#*_>|]/g, " ").replace(/\s+/g, " ").trim();
}
function splitForSpeech(text: string, mode: "en" | "ar" | "both") {
  const arabic = /[\u0600-\u06FF]/;
  const sentences = text.split(/(?<=[.!؟?])\s+/);
  const chosen = sentences.filter((s) => mode === "both" || (mode === "ar" ? arabic.test(s) : !arabic.test(s)));
  return chosen.map((part) => ({ text: part, lang: arabic.test(part) ? "ar-SA" : "en-US" }));
}
