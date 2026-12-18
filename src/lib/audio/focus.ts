"use client";
/**
 * Focus audio: four study soundscapes made live by the browser's Web Audio API.
 * There are no audio files and nothing is downloaded — noise, pads, beats and the heartbeat are all computed here.
 * The engine is a module singleton, so the sound carries on while the student moves between pages.
 */
import { useSyncExternalStore } from "react";

export type FocusMode = "chill" | "study" | "hyper" | "er";
export const FOCUS_MODES: FocusMode[] = ["chill", "study", "hyper", "er"];
export type FocusState = { on: boolean; mode: FocusMode; volume: number; hint: FocusMode | null; blocked: boolean };

const KEY = "mn:focus-audio";
export const FADE_IN = 1.6, FADE_OUT = 1.2; // seconds: long enough that no toggle or switch can click
const SERVER: FocusState = { on: false, mode: "chill", volume: 0.5, hint: null, blocked: false };
let state: FocusState = SERVER;
let loaded = false;
const subs = new Set<() => void>();
const set = (patch: Partial<FocusState>) => { state = { ...state, ...patch }; subs.forEach((f) => f()); };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ mode: state.mode, volume: state.volume })); } catch { /* private mode: the choice lasts until the tab closes */ } };

/** Reads a saved choice, ignoring anything that is not a real mode or a 0–1 volume. */
export function parseSaved(raw: string | null): Pick<FocusState, "mode" | "volume"> {
  const d = { mode: SERVER.mode, volume: SERVER.volume };
  try {
    const j = JSON.parse(raw ?? "null") as { mode?: unknown; volume?: unknown } | null;
    if (FOCUS_MODES.includes(j?.mode as FocusMode)) d.mode = j!.mode as FocusMode;
    if (typeof j?.volume === "number" && j.volume >= 0 && j.volume <= 1) d.volume = j.volume;
  } catch { /* damaged value: use the defaults */ }
  return d;
}
function subscribe(f: () => void) {
  subs.add(f);
  if (!loaded) {
    loaded = true;
    try { state = { ...state, ...parseSaved(localStorage.getItem(KEY)) }; } catch { /* storage blocked */ }
    queueMicrotask(() => subs.forEach((g) => g()));
  }
  return () => { subs.delete(f); };
}
export const useFocusAudio = () => useSyncExternalStore(subscribe, () => state, () => SERVER);

/* ------------------------------- sound building blocks ------------------------------- */
const noiseCache = new WeakMap<BaseAudioContext, Partial<Record<"pink" | "brown" | "heart", AudioBuffer>>>();
const cached = (ctx: BaseAudioContext, k: "pink" | "brown" | "heart", make: () => AudioBuffer) => {
  const c = noiseCache.get(ctx) ?? {};
  noiseCache.set(ctx, c);
  return (c[k] ??= make());
};

/** 8 s of stereo noise whose end is cross-faded into its start, so the loop has no seam. */
function noise(ctx: BaseAudioContext, kind: "pink" | "brown") {
  return cached(ctx, kind, () => {
    const n = Math.floor(ctx.sampleRate * 8), x = Math.floor(ctx.sampleRate * 0.4);
    const buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const raw = new Float32Array(n + x);
      if (kind === "pink") { // Paul Kellet's filter: equal energy per octave
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < raw.length; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
          raw[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16;
        }
      } else { // leaky integrator: deep, soft rumble
        let b = 0;
        for (let i = 0; i < raw.length; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; raw[i] = b * 3.2; }
      }
      const out = buf.getChannelData(ch);
      out.set(raw.subarray(0, n));
      for (let i = 0; i < x; i++) { const a = (i / x) * Math.PI / 2; out[i] = raw[n + i] * Math.cos(a) + raw[i] * Math.sin(a); }
    }
    return buf;
  });
}

/** Four heartbeats (lub-dub) at 64 a minute with a very faint monitor blip; every sound starts and ends at zero. */
function heart(ctx: BaseAudioContext) {
  return cached(ctx, "heart", () => {
    const sr = ctx.sampleRate, beat = 60 / 64, n = Math.round(sr * beat * 4);
    const buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    const add = (at: number, len: number, f: (t: number) => number) => {
      const s = Math.round(at * sr), m = Math.round(len * sr);
      for (let i = 0; i < m && s + i < n; i++) d[s + i] += f(i / sr) * Math.sin((Math.PI * i) / m) ** 2;
    };
    for (let b = 0; b < 4; b++) {
      const t0 = 0.06 + b * beat;
      const thump = (f: number, g: number) => (t: number) => g * (Math.sin(2 * Math.PI * f * t) + 0.55 * Math.sin(4 * Math.PI * f * t) + 0.2 * Math.sin(6 * Math.PI * f * t));
      add(t0, 0.16, thump(52, 0.5));
      add(t0 + 0.3, 0.12, thump(64, 0.32));
      add(t0 + 0.02, 0.09, (t) => 0.022 * Math.sin(2 * Math.PI * 880 * t));
    }
    return buf;
  });
}

export type Voice = { out: GainNode; stop: (at: number) => void };

/** Builds one soundscape into `dest`, starting silent. Exported so tests can render it offline. */
export function buildVoice(ctx: BaseAudioContext, mode: FocusMode, dest: AudioNode, at = ctx.currentTime): Voice {
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(dest);
  const src: AudioScheduledSourceNode[] = [];
  const gain = (v: number, to: AudioNode = out) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (type: BiquadFilterType, f: number, to: AudioNode) => { const q = ctx.createBiquadFilter(); q.type = type; q.frequency.value = f; q.Q.value = 0.5; q.connect(to); return q; };
  const osc = (type: OscillatorType, f: number, to: AudioNode, detune = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(to); src.push(o); return o; };
  const loop = (b: AudioBuffer, to: AudioNode) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); src.push(s); };
  const lfo = (f: number, depth: number, param: AudioParam) => { const g = ctx.createGain(); g.gain.value = depth; g.connect(param); osc("sine", f, g); };
  /** A slightly different tone in each ear; the brain hears the difference as a slow beat (headphones needed). */
  const binaural = (base: number, from: number, to: number, level: number) => {
    const m = ctx.createChannelMerger(2);
    m.connect(gain(level));
    const l = ctx.createGain(), r = ctx.createGain();
    l.connect(m, 0, 0); r.connect(m, 0, 1);
    osc("sine", base, l);
    const right = osc("sine", base + from, r);
    if (to !== from) { right.frequency.setValueAtTime(base + from, at); right.frequency.linearRampToValueAtTime(base + to, at + 240); }
  };

  if (mode === "chill") {
    loop(noise(ctx, "pink"), filter("lowpass", 1400, gain(0.5)));
    const breathe = gain(0.5);
    lfo(0.07, 0.16, breathe.gain);
    const warm = filter("lowpass", 900, breathe);
    lfo(0.045, 260, warm.frequency);
    ([[110, 0.17], [164.81, 0.12], [220, 0.1], [277.18, 0.06], [329.63, 0.05]] as const).forEach(([f, g]) => { const n = gain(g, warm); osc("triangle", f, n, -5); osc("triangle", f, n, 5); });
    binaural(196, 10, 10, 0.07);
  } else if (mode === "study") {
    loop(noise(ctx, "brown"), filter("highpass", 35, filter("lowpass", 1100, gain(0.85))));
    const drone = gain(0.34);
    lfo(0.05, 0.08, drone.gain);
    ([[73.42, 0.4], [110, 0.28], [146.83, 0.18]] as const).forEach(([f, g]) => osc("sine", f, gain(g, drone)));
    binaural(146.83, 14, 14, 0.07);
  } else if (mode === "hyper") {
    binaural(220, 18, 40, 0.2); // glides from 18 to 40 Hz over four minutes
    loop(noise(ctx, "pink"), filter("highpass", 900, gain(0.22)));
    const pulse = gain(0.045); // swells once a second: felt more than heard
    lfo(1, 0.045, pulse.gain);
    osc("triangle", 440, filter("lowpass", 900, pulse));
    osc("sine", 110, gain(0.9, pulse));
  } else {
    loop(heart(ctx), gain(0.62));
    loop(noise(ctx, "pink"), filter("lowpass", 520, gain(0.24)));
    osc("sine", 120, gain(0.012)); // the hum of the equipment
  }
  src.forEach((s) => s.start(at));
  return { out, stop: (t) => src.forEach((s) => { try { s.stop(t); } catch { /* already stopped */ } }) };
}

/** Ramps a level without a jump, even when an earlier ramp is still running. */
function ramp(p: AudioParam, to: number, now: number, secs: number) {
  if (typeof p.cancelAndHoldAtTime === "function") p.cancelAndHoldAtTime(now);
  else { const v = p.value; p.cancelScheduledValues(now); p.setValueAtTime(v, now); }
  p.linearRampToValueAtTime(to, now + secs);
}

/* ------------------------------------- the player ------------------------------------- */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let voice: Voice | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;
export const loudness = (v: number) => v ** 1.6; // ears are not linear: makes the slider feel even

/** iPad and iPhone: play even with the silent switch on, like a music app. */
const session = (type: "playback" | "auto") => { const s = (navigator as { audioSession?: { type: string } }).audioSession; if (s) try { s.type = type; } catch { /* not supported */ } };

function wake() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;
    ctx = new AC({ latencyHint: "playback" });
    const limit = ctx.createDynamicsCompressor(); // safety net only: the mixes sit below it
    limit.threshold.value = -8; limit.ratio.value = 12;
    master = ctx.createGain();
    master.gain.value = loudness(state.volume);
    master.connect(limit).connect(ctx.destination);
    // a phone call or screen lock pauses audio on iPad: carry on when the student comes back
    document.addEventListener("visibilitychange", () => { if (!document.hidden && state.on && ctx && ctx.state !== "running") void ctx.resume().catch(() => undefined); });
  }
  session("playback");
  void ctx.resume().catch(() => undefined);
  return true;
}
function fadeOut() {
  if (!ctx || !voice) return;
  const now = ctx.currentTime, old = voice;
  ramp(old.out.gain, 0, now, FADE_OUT);
  old.stop(now + FADE_OUT + 0.05);
  setTimeout(() => old.out.disconnect(), (FADE_OUT + 0.4) * 1000);
  voice = null;
}
function play(mode: FocusMode) {
  clearTimeout(idle);
  if (!wake()) { set({ blocked: true }); return; }
  fadeOut();
  voice = buildVoice(ctx!, mode, master!);
  voice.out.gain.setValueAtTime(0, ctx!.currentTime);
  voice.out.gain.linearRampToValueAtTime(1, ctx!.currentTime + FADE_IN);
  set({ on: true, mode, blocked: false, hint: state.hint === mode ? null : state.hint });
}
/** Call these from a tap or click: browsers only allow sound to start that way. */
export function toggleFocus() {
  if (!state.on) return play(state.mode);
  fadeOut();
  set({ on: false });
  clearTimeout(idle);
  idle = setTimeout(() => { if (!state.on) { void ctx?.suspend().catch(() => undefined); session("auto"); } }, (FADE_OUT + 0.6) * 1000); // saves battery
}
export function pickFocus(mode: FocusMode) {
  if (state.on && state.mode === mode) return;
  play(mode);
  save();
}
export function setFocusVolume(volume: number) {
  set({ volume: Math.min(1, Math.max(0, volume)) });
  if (ctx && master) master.gain.setTargetAtTime(loudness(state.volume), ctx.currentTime, 0.06);
  save();
}
/** Softly suggests a mode (ER simulator, a timed exam). It never starts sound by itself. Returns a function that withdraws it. */
export function suggestFocus(mode: FocusMode) {
  if (!(state.on && state.mode === mode)) set({ hint: mode });
  return () => { if (state.hint === mode) set({ hint: null }); };
}
