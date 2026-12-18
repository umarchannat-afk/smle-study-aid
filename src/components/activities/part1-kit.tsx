"use client";
/**
 * Small shared toolkit for the part-1 activity components (Mechanism, Timeline, Pathway, CauseEffect, ...):
 * reduced-motion detection, a playback hook + control bar (Play/Pause, Step back/forward, Speed 0.5x/1x/2x),
 * unmount-safe timeouts and a couple of tiny text helpers. Engine-agnostic: it does not touch the ActivityShell.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Gauge, Pause, Play, StepBack, StepForward } from "lucide-react";

/** true when the OS asks for reduced motion or the app-level preference is set. Client only. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduce";
  } catch {
    return false;
  }
}

/** Reduced-motion flag resolved after mount (keeps SSR and the first client render identical). */
export function useReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => setR(prefersReducedMotion()), []);
  return r;
}

/** setTimeout that is cleared automatically when the component unmounts (e.g. on activity restart). */
export function useSafeTimeout() {
  const ids = useRef<number[]>([]);
  useEffect(() => {
    const list = ids.current;
    return () => list.forEach((id) => window.clearTimeout(id));
  }, []);
  return useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    ids.current.push(id);
    return id;
  }, []);
}

export const SPEEDS = [0.5, 1, 2] as const;
export type Speed = (typeof SPEEDS)[number];

export type Playback = {
  /** unbounded position (only differs from index when looping) */
  pos: number;
  /** 0..count-1 */
  index: number;
  count: number;
  playing: boolean;
  speed: Speed;
  reduced: boolean;
  atStart: boolean;
  atEnd: boolean;
  blocked: boolean;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  goTo: (i: number) => void;
  setSpeed: (s: Speed) => void;
};

/**
 * Auto-advancing step player. Never auto-plays when reduced motion is requested.
 * `blocked` freezes forward movement (e.g. an unanswered checkpoint) without losing the playing state.
 */
export function usePlayback({
  count,
  baseMs = 2600,
  autoPlay = true,
  loop = false,
  blocked = false,
  blockedAt,
  enabled = true,
}: {
  count: number;
  baseMs?: number;
  autoPlay?: boolean;
  loop?: boolean;
  blocked?: boolean;
  /** per-index block (e.g. the token sits on an unanswered checkpoint) */
  blockedAt?: (index: number) => boolean;
  /** when false the timer never runs (e.g. while a quiz drives the stage) */
  enabled?: boolean;
}): Playback {
  const [pos, setPos] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const [reduced, setReduced] = useState(false);
  const last = Math.max(0, count - 1);
  const index = count ? ((pos % count) + count) % count : 0;
  const isBlocked = blocked || (blockedAt ? blockedAt(index) : false);

  useEffect(() => {
    const r = prefersReducedMotion();
    setReduced(r);
    if (autoPlay && !r) setPlaying(true);
    // mount only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!playing || !enabled || isBlocked) return;
    if (!loop && pos >= last) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setPos((p) => (loop ? p + 1 : Math.min(last, p + 1))), baseMs / speed);
    return () => window.clearTimeout(t);
  }, [playing, enabled, isBlocked, pos, last, loop, baseMs, speed]);

  const next = useCallback(() => {
    if (isBlocked) return;
    setPlaying(false);
    setPos((p) => (loop ? p + 1 : Math.min(last, p + 1)));
  }, [isBlocked, loop, last]);
  const prev = useCallback(() => {
    setPlaying(false);
    setPos((p) => (loop ? p - 1 : Math.max(0, p - 1)));
  }, [loop]);
  const goTo = useCallback(
    (i: number) => {
      setPlaying(false);
      setPos((p) => {
        if (!loop) return Math.max(0, Math.min(last, i));
        const cur = ((p % count) + count) % count;
        return p + (i - cur);
      });
    },
    [loop, last, count],
  );
  const play = useCallback(() => {
    if (!loop && pos >= last) setPos(0);
    setPlaying(true);
  }, [loop, pos, last]);
  const pause = useCallback(() => setPlaying(false), []);
  const toggle = useCallback(() => (playing ? pause() : play()), [playing, pause, play]);

  return {
    pos,
    index,
    count,
    playing,
    speed,
    reduced,
    atStart: !loop && pos <= 0,
    atEnd: !loop && pos >= last,
    blocked: isBlocked,
    play,
    pause,
    toggle,
    next,
    prev,
    goTo,
    setSpeed,
  };
}

/** Play/Pause, Step back/forward and Speed controls. All targets are >= 44px. */
export function PlaybackBar({ pb, prefix, label = "Animation controls" }: { pb: Playback; prefix: string; label?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      <button type="button" className="btn btn-ghost !min-w-[44px] !px-3" onClick={pb.prev} disabled={pb.atStart} aria-label="Step back" data-testid={`${prefix}-prev`}>
        <StepBack size={18} aria-hidden />
      </button>
      <button
        type="button"
        className="btn btn-teal !min-w-[104px]"
        onClick={pb.toggle}
        aria-label={pb.playing ? "Pause animation" : "Play animation"}
        aria-pressed={pb.playing}
        data-testid={`${prefix}-play`}
      >
        {pb.playing ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
        {pb.playing ? "Pause" : "Play"}
      </button>
      <button
        type="button"
        className="btn btn-ghost !min-w-[44px] !px-3"
        onClick={pb.next}
        disabled={pb.atEnd || pb.blocked}
        aria-label="Step forward"
        data-testid={`${prefix}-next`}
      >
        <StepForward size={18} aria-hidden />
      </button>
      <div className="flex items-center gap-0.5 rounded-xl border border-line p-0.5" role="radiogroup" aria-label="Animation speed">
        <Gauge size={16} className="mx-1 text-muted" aria-hidden />
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={pb.speed === s}
            aria-label={`Speed ${s}x`}
            onClick={() => pb.setSpeed(s)}
            data-testid={`${prefix}-speed-${s}`}
            className={`grid min-h-[44px] min-w-[44px] place-items-center rounded-lg px-1.5 font-mono text-sm font-bold transition-colors ${
              pb.speed === s ? "bg-ink text-paper" : "text-muted hover:bg-sunken"
            }`}
          >
            {s}×
          </button>
        ))}
      </div>
      {pb.reduced && <span className="text-xs text-muted">Reduced motion: press Play to animate.</span>}
    </div>
  );
}

/** Hoisted, de-duplicated keyframes used by the part-1 activities (React 19 <style href precedence>). */
const KIT_CSS = `
@keyframes kit-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
.kit-draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: kit-draw .75s ease-out forwards; }
@keyframes kit-fill { from { transform: scaleY(0); } to { transform: scaleY(1); } }
.kit-fill { transform-box: fill-box; transform-origin: bottom; animation: kit-fill 1s ease-out forwards; }
@keyframes kit-bubble { 0% { transform: translateY(0); opacity: 0; } 30% { opacity: .9; } 100% { transform: translateY(-26px); opacity: 0; } }
.kit-bubble { animation: kit-bubble 1.1s ease-in infinite; }
@keyframes kit-pulse { 0% { transform: scale(.85); opacity: .75; } 100% { transform: scale(1.7); opacity: 0; } }
.kit-pulse { transform-box: fill-box; transform-origin: center; animation: kit-pulse 1.6s ease-out infinite; }
@keyframes kit-grow { from { transform: scaleY(0); } to { transform: scaleY(1); } }
.kit-grow { transform-origin: top; animation: kit-grow .6s ease-out forwards; }
`;
export function KitStyles() {
  return (
    <style href="activity-kit-part1" precedence="medium">
      {KIT_CSS}
    </style>
  );
}

/** Truncate for SVG text (which cannot wrap). Full text is always shown in HTML elsewhere. */
export function clip(s: string, n: number) {
  const t = s.trim();
  return t.length > n ? `${t.slice(0, Math.max(1, n - 1)).trimEnd()}…` : t;
}

export const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Sanitised React id usable inside url(#...) references. */
export function cssId(id: string) {
  return id.replace(/[^a-zA-Z0-9_-]/g, "");
}

/** Accent colours for links / connectors, cycling. */
export const ACCENTS = ["var(--teal)", "var(--coral)", "var(--plum)", "var(--saffron)", "var(--ok)", "color-mix(in oklab, var(--teal) 55%, var(--plum))", "color-mix(in oklab, var(--coral) 60%, var(--saffron))", "color-mix(in oklab, var(--plum) 60%, var(--coral))"];
