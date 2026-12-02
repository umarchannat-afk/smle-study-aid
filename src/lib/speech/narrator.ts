"use client";
/**
 * One narrator for the whole app (Web Speech API, with the Mac's own voices through /api/tts as fallback).
 * Fixes the failure modes of the previous per-component code:
 *  - speak() right after cancel() is dropped by Chrome → a short delay after cancelling;
 *  - utterances garbage-collected mid-speech (onend never fires) → the current utterance is kept referenced;
 *  - getVoices() empty until "voiceschanged" → voices are awaited;
 *  - Arabic text read by an English voice → refused with instructions to add an Arabic voice (or the Mac fallback);
 *  - pause()/resume() unreliable in Chrome → pause/resume work per segment (sentence);
 *  - silent failures → onerror and a start watchdog report the real reason; "playing" only after onstart fires.
 */
import { pushAccountPrefs } from "../account-prefs";
import { cleanMath } from "../text/math";
export type Lang = "en" | "ar";
export type Segment = { text: string; lang: Lang; ref?: string };
export type NarratorState = {
  owner: string | null;
  status: "idle" | "loading" | "playing" | "paused" | "error";
  index: number;
  total: number;
  ref?: string;
  error?: string;
  engine: "browser" | "mac" | null;
  rate: number;
};
type Prefs = { rate: number; voice: Partial<Record<Lang, string>>; engine: "auto" | "browser" | "mac" };
const PREFS_KEY = "sa:voice-prefs";
const RATES = [0.75, 1, 1.25, 1.5, 2];

function readPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    return { rate: RATES.includes(p.rate) ? p.rate : 1, voice: p.voice ?? {}, engine: ["browser", "mac"].includes(p.engine) ? p.engine : "auto" };
  } catch {
    return { rate: 1, voice: {}, engine: "auto" };
  }
}

/** Plain speakable text: Markdown, URLs and bracketed notes removed. */
export function speakable(s: string) {
  return cleanMath(s).replace(/\*\*|__|`|#+\s/g, "").replace(/https?:\/\/\S+/g, "").replace(/\[(transcribed from image[^\]]*)\]/gi, "").replace(/[•▪◦]/g, ". ").replace(/\s+/g, " ").trim();
}
const isArabic = (s: string) => /[؀-ۿ]/.test(s);
/** Split text into sentence-sized segments (long utterances stop early in Chrome). */
export function segmentsOf(texts: (string | undefined | null)[], lang?: Lang, ref?: string): Segment[] {
  const out: Segment[] = [];
  for (const raw of texts) {
    if (!raw) continue;
    const t = speakable(raw);
    if (!t) continue;
    const l: Lang = lang ?? (isArabic(t) ? "ar" : "en");
    for (const part of t.split(/(?<=[.!?؟؛:])\s+/)) {
      let rest = part.trim();
      while (rest.length > 220) {
        const cut = rest.lastIndexOf(" ", 200);
        out.push({ text: rest.slice(0, cut > 60 ? cut : 200), lang: l, ref });
        rest = rest.slice(cut > 60 ? cut + 1 : 200);
      }
      if (rest) out.push({ text: rest, lang: l, ref });
    }
  }
  return out;
}

class Narrator {
  state: NarratorState = { owner: null, status: "idle", index: 0, total: 0, engine: null, rate: 1 };
  private listeners = new Set<() => void>();
  private segments: Segment[] = [];
  private current: SpeechSynthesisUtterance | null = null; // kept referenced (Chrome GC bug)
  private audio: HTMLAudioElement | null = null;
  private token = 0;
  private watchdog: ReturnType<typeof setTimeout> | undefined;
  private onSegment?: (s: Segment, i: number) => void;
  voices: SpeechSynthesisVoice[] = [];
  lastError = "";
  macVoices: { en: boolean; ar: boolean } | null = null;

  constructor() {
    if (typeof window === "undefined") return;
    this.state.rate = readPrefs().rate;
    window.addEventListener("sa:prefs-sync", () => this.set({ rate: readPrefs().rate }));
    const load = () => { this.voices = window.speechSynthesis?.getVoices() ?? []; this.emit(); };
    if ("speechSynthesis" in window) {
      load();
      window.speechSynthesis.addEventListener?.("voiceschanged", load);
    }
  }
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getState = () => this.state;
  private set(p: Partial<NarratorState>) { this.state = { ...this.state, ...p }; this.emit(); }
  private emit() { this.listeners.forEach((l) => l()); }

  get supported() { return typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window; }
  async ready(timeout = 1500) {
    if (!this.supported) return [];
    if (this.voices.length) return this.voices;
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, timeout);
      const done = () => { clearTimeout(t); resolve(); };
      window.speechSynthesis.addEventListener?.("voiceschanged", done, { once: true });
      this.voices = window.speechSynthesis.getVoices();
      if (this.voices.length) done();
    });
    this.voices = window.speechSynthesis.getVoices();
    return this.voices;
  }
  /** Natural voices for a language (macOS novelty voices such as "Albert" or "Bubbles" are left out). */
  voicesFor(lang: Lang) {
    const novelty = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Fred|Kathy|Deranged|Hysterical|Pipe Organ)\b/i;
    return this.voices.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith(lang) && !novelty.test(v.name));
  }
  /** The saved voice for a language, else the best available one (Saudi Arabic / US English first). */
  pickVoice(lang: Lang): SpeechSynthesisVoice | null {
    const list = this.voicesFor(lang);
    if (!list.length) return null;
    const saved = readPrefs().voice[lang];
    const pref = lang === "ar" ? ["ar-sa", "ar-001", "ar"] : ["en-us", "en-gb", "en"];
    const good = /^(Samantha|Google US English|Google UK English Female|Alex|Ava|Allison|Susan|Daniel|Karen|Moira|Serena|Tom|Majed|Maged|Tarik|Laila|Mariam|Microsoft)/i;
    return list.find((v) => v.voiceURI === saved) ?? list.find((v) => good.test(v.name) && pref.some((p) => v.lang.toLowerCase().replace("_", "-").startsWith(p))) ?? pref.map((p) => list.find((v) => v.lang.toLowerCase().replace("_", "-") === p && v.localService)).find(Boolean) ?? pref.map((p) => list.find((v) => v.lang.toLowerCase().replace("_", "-").startsWith(p))).find(Boolean) ?? list[0];
  }
  setVoice(lang: Lang, voiceURI: string) {
    const p = readPrefs();
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ ...p, voice: { ...p.voice, [lang]: voiceURI } })); } catch { /* per-device preference */ }
    pushAccountPrefs({ voices: { [lang]: voiceURI } });
    this.emit();
  }
  setEngine(engine: Prefs["engine"]) {
    const p = readPrefs();
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ ...p, engine })); } catch { /* per-device preference */ }
    pushAccountPrefs({ engine });
    this.emit();
  }
  get enginePref() { return readPrefs().engine; }
  setRate(rate: number) {
    const p = readPrefs();
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ ...p, rate })); } catch { /* per-device preference */ }
    pushAccountPrefs({ voiceRate: rate });
    this.set({ rate });
    if (this.state.status === "playing") this.speakAt(this.state.index); // apply to the current sentence
  }

  /** Start narrating segments for one player (owner). Must be called from a click/tap. */
  async play(owner: string, segments: Segment[], opts: { startAt?: number; onSegment?: (s: Segment, i: number) => void } = {}) {
    this.stop(false);
    if (!segments.length) return this.fail(owner, "There is no text to read here yet.");
    this.segments = segments;
    this.onSegment = opts.onSegment;
    this.set({ owner, status: "loading", index: opts.startAt ?? 0, total: segments.length, error: undefined, ref: segments[opts.startAt ?? 0]?.ref });
    this.unlockAudio(); // still inside the click: lets later audio play on Safari/iPad
    this.prefetched.clear();
    await Promise.all([this.ready(), this.macAvailable()]);
    this.speakAt(opts.startAt ?? 0);
  }
  private fail(owner: string | null, msg: string) {
    this.lastError = msg;
    this.set({ owner, status: "error", error: msg });
  }
  /**
   * Auto: Arabic is read with the Mac's own voice whenever this Mac has one — browser speech with macOS Arabic
   * voices (Chrome) can stop after the first word. English uses the browser voice. Either falls back to the other.
   */
  /** languages whose browser voice failed on this device during this session (iPad Safari, Chrome Arabic) */
  private browserFailed = new Set<Lang>();
  engineFor(lang: Lang): "browser" | "mac" {
    const pref = readPrefs().engine;
    const mac = !!this.macVoices?.[lang];
    if (pref !== "browser" && mac && this.browserFailed.has(lang)) return "mac";
    if (pref === "mac") return "mac";
    if (pref === "browser") return "browser";
    if (lang === "ar" && mac) return "mac";
    return this.supported && this.pickVoice(lang) ? "browser" : mac ? "mac" : "browser";
  }
  private useMac(lang: Lang) { return this.engineFor(lang) === "mac"; }
  private speakAt(i: number) {
    const token = ++this.token;
    clearTimeout(this.watchdog);
    if (i < 0 || i >= this.segments.length) { this.set({ status: "idle", index: 0, ref: undefined }); return; }
    const seg = this.segments[i];
    this.set({ index: i, ref: seg.ref });
    this.onSegment?.(seg, i);
    if (this.useMac(seg.lang)) return void this.speakMac(seg, i, token);
    if (!this.supported) return this.fail(this.state.owner, "Read-aloud is not supported in this browser. Try Safari, Chrome or Edge.");
    const synth = window.speechSynthesis;
    const wasBusy = synth.speaking || synth.pending;
    if (wasBusy) synth.cancel();
    const start = () => {
      if (token !== this.token) return;
      const u = new SpeechSynthesisUtterance(seg.text);
      const voice = this.pickVoice(seg.lang);
      if (!voice) {
        return this.fail(this.state.owner, seg.lang === "ar"
          ? `No Arabic voice is installed in this browser. Mac: System Settings → Accessibility → Spoken Content → System voice → Manage Voices → add Arabic (Majed), then reload. iPad/iPhone: Settings → Accessibility → Spoken Content → Voices → Arabic.'${this.macVoices?.ar ? " Or choose “Mac voices” in Settings → Voice." : ""}`
          : "No English voice is available in this browser.");
      }
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = this.state.rate;
      u.onstart = () => { if (token === this.token) { clearTimeout(this.watchdog); this.set({ status: "playing", engine: "browser", error: undefined }); this.mediaSession(); } };
      u.onend = () => { if (token === this.token) this.speakAt(i + 1); };
      u.onerror = (e) => {
        if (token !== this.token || e.error === "interrupted" || e.error === "canceled") return;
        if (this.fallbackToMac(seg, i, token)) return;
        this.fail(this.state.owner, e.error === "not-allowed" ? "The browser blocked speech: press Play again (speech must start from a click or tap)." : `Speech failed (${e.error}). Try another voice or the Mac voices in Settings → Voice.`);
      };
      this.current = u;
      synth.resume(); // a previously paused engine would otherwise stay silent
      synth.speak(u);
      // honest status: if the browser never starts speaking, say so instead of showing "playing"
      this.watchdog = setTimeout(() => {
        if (token === this.token && this.state.status === "loading" && this.fallbackToMac(seg, i, token)) return;
        if (token === this.token && this.state.status === "loading") this.fail(this.state.owner, "The browser did not start speaking. Check the device volume and that a voice is installed, then press Play again — or use the Mac voices in Settings → Voice.");
      }, 4000);
    };
    if (wasBusy) setTimeout(start, 120); // Chrome drops speak() issued in the same tick as cancel()
    else start();
  }
  /** Browser speech failed: read this sentence (and the rest of the session in this language) with the Mac voice. */
  private fallbackToMac(seg: Segment, i: number, token: number) {
    if (readPrefs().engine === "browser" || !this.macVoices?.[seg.lang]) return false;
    this.browserFailed.add(seg.lang);
    if (this.supported) window.speechSynthesis.cancel();
    void this.speakMac(seg, i, token);
    return true;
  }
  /** Lock-screen / headphone controls where the browser supports Media Session. */
  private mediaSession() {
    const ms = typeof navigator !== "undefined" ? navigator.mediaSession : undefined;
    if (!ms) return;
    try {
      ms.metadata = new MediaMetadata({ title: this.segments[this.state.index]?.text.slice(0, 80) ?? "Med Nexus SMLE Aid", artist: "Med Nexus SMLE Aid" });
      ms.setActionHandler("play", () => this.resume());
      ms.setActionHandler("pause", () => this.pause());
      ms.setActionHandler("nexttrack", () => this.next());
      ms.setActionHandler("previoustrack", () => this.prev());
    } catch { /* partial support */ }
  }
  private prefetched = new Map<string, Promise<string>>();
  private macKey = (seg: Segment) => `${seg.lang}|${this.state.rate}|${seg.text}`;
  /** Audio for one segment from /api/tts (blob URL), shared between prefetch and playback. */
  private macAudio(seg: Segment): Promise<string> {
    const k = this.macKey(seg);
    let p = this.prefetched.get(k);
    if (!p) {
      p = fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: seg.text, lang: seg.lang, rate: this.state.rate }) }).then(async (r) => {
        if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? `Mac voice unavailable (${r.status}).`);
        return URL.createObjectURL(await r.blob());
      });
      p.catch(() => this.prefetched.delete(k));
      this.prefetched.set(k, p);
    }
    return p;
  }
  private unlockAudio() {
    try {
      const a = (this.audio ??= new Audio());
      a.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
      void a.play().catch(() => undefined);
    } catch { /* not needed on browsers without autoplay limits */ }
  }
  private async speakMac(seg: Segment, i: number, token: number) {
    try {
      if (this.supported) window.speechSynthesis.cancel();
      const url = await this.macAudio(seg);
      if (token !== this.token) return;
      // fetch the next sentence while this one plays, so narration has no gaps
      const next = this.segments[i + 1];
      if (next && this.useMac(next.lang)) void this.macAudio(next).catch(() => undefined);
      const a = (this.audio ??= new Audio());
      a.src = url;
      a.onplaying = () => { if (token === this.token) { this.set({ status: "playing", engine: "mac", error: undefined }); this.mediaSession(); } };
      // iPadOS pauses audio for calls, other apps or the lock screen: show that honestly (Resume continues)
      a.onpause = () => { if (token === this.token && !a.ended && this.state.status === "playing") { this.token++; this.set({ status: "paused" }); } };
      a.onended = () => { this.prefetched.delete(this.macKey(seg)); URL.revokeObjectURL(url); if (token === this.token) this.speakAt(i + 1); };
      a.onerror = () => { if (token === this.token) this.fail(this.state.owner, "The audio could not be played."); };
      await a.play();
    } catch (e) {
      // Safari can refuse play() after a slow network request: offer an explicit tap instead of pretending
      if (token === this.token && (e as Error).name === "NotAllowedError") return this.fail(this.state.owner, "Safari needs one more tap to start audio — press Listen again.");
      if (token === this.token) this.fail(this.state.owner, `Mac voice failed: ${(e as Error).message}`);
    }
  }
  /** Pause after the current sentence point (segment-based: reliable in every browser). */
  pause() {
    if (this.state.status !== "playing" && this.state.status !== "loading") return;
    this.token++;
    clearTimeout(this.watchdog);
    if (this.supported) window.speechSynthesis.cancel();
    this.audio?.pause();
    this.set({ status: "paused" });
  }
  resume() { if (this.state.status === "paused") { this.set({ status: "loading" }); this.speakAt(this.state.index); } }
  next() { if (this.state.owner) { this.set({ status: "loading" }); this.speakAt(Math.min(this.state.index + 1, this.segments.length - 1)); } }
  prev() { if (this.state.owner) { this.set({ status: "loading" }); this.speakAt(Math.max(this.state.index - 1, 0)); } }
  /** Jump to the first segment with another ref (e.g. the next slide). */
  skip(dir: 1 | -1) {
    if (!this.state.owner) return;
    const cur = this.segments[this.state.index]?.ref;
    let i = this.state.index;
    while (i + dir >= 0 && i + dir < this.segments.length && this.segments[i + dir].ref === cur) i += dir;
    i += dir;
    if (dir < 0) { const r = this.segments[i]?.ref; while (i > 0 && this.segments[i - 1].ref === r) i--; }
    this.set({ status: "loading" });
    this.speakAt(Math.max(0, Math.min(i, this.segments.length - 1)));
  }
  replay() { if (this.state.owner) { this.set({ status: "loading" }); this.speakAt(0); } }
  stop(emit = true) {
    this.token++;
    clearTimeout(this.watchdog);
    if (this.supported) window.speechSynthesis.cancel();
    if (this.audio) { this.audio.pause(); this.audio.src = ""; }
    this.current = null;
    if (emit) this.set({ owner: null, status: "idle", index: 0, total: 0, ref: undefined, error: undefined });
  }
  async macAvailable() {
    if (this.macVoices) return this.macVoices;
    const r = await fetch("/api/tts", { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return { en: false, ar: false }; // not signed in / server unreachable: ask again next time
    this.macVoices = (await r.json()) as { en: boolean; ar: boolean };
    this.emit();
    return this.macVoices;
  }
}

let instance: Narrator | null = null;
export function narrator(): Narrator {
  if (!instance) instance = new Narrator();
  return instance;
}
