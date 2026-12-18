"use client";
/** Reusable narration player: play / pause / resume / stop / replay / previous / next / speed / voice / position. */
import { useEffect, useId, useMemo, useState, useSyncExternalStore } from "react";
import { Pause, Play, RotateCcw, SkipBack, SkipForward, Square, Volume2, ChevronsLeft, ChevronsRight, Loader2 } from "lucide-react";
import { narrator, segmentsOf, type Lang, type Segment } from "@/lib/speech/narrator";
import { useLocale } from "@/components/i18n/LocaleProvider";

const SERVER_STATE = { owner: null, status: "idle" as const, index: 0, total: 0, engine: null, rate: 1 };
/** The narrator exists only in the browser; components render it after mounting so server and client HTML match. */
export function useNarrator() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const n = mounted ? narrator() : null;
  const state = useSyncExternalStore(n?.subscribe ?? noopSubscribe, n?.getState ?? serverState, serverState);
  return { n, state };
}
const noopSubscribe = () => () => {};
const serverState = () => SERVER_STATE as import("@/lib/speech/narrator").NarratorState;

/**
 * `texts` (or ready `segments`) are read in order. `lang` forces a language; otherwise each text's script decides.
 * `onSegment` lets a page highlight/scroll to what is being read (e.g. the slide card). `skipLabel` enables
 * previous/next-slide buttons when segments carry refs.
 */
export function NarrationPlayer({ texts, segments, lang, label, onSegment, compact, skipRefs, testid, startAt, onStatus }: { texts?: (string | undefined | null)[]; segments?: Segment[]; lang?: Lang; label?: string; onSegment?: (s: Segment, i: number) => void; compact?: boolean; skipRefs?: boolean; testid?: string; startAt?: () => number; onStatus?: (status: string) => void }) {
  const id = useId();
  const { n, state } = useNarrator();
  const { t } = useLocale();
  const segs = useMemo(() => segments ?? segmentsOf(texts ?? [], lang), [segments, texts, lang]);
  const mine = state.owner === id;
  const status = mine ? state.status : "idle";
  useEffect(() => { onStatus?.(status); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!n) return null;
  const start = () => { const at = startAt?.() ?? 0; void n.play(id, segs, { onSegment, startAt: at > 0 && at < segs.length ? at : 0 }); };
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${compact ? "" : "rounded-xl border border-line bg-surface px-2 py-1.5"}`} data-testid={testid ?? "narration-player"} data-status={status}>
      {status === "idle" || status === "error" ? (
        <button type="button" className="btn btn-ghost btn-sm" onClick={start} disabled={!segs.length} aria-label={label ? t(label) : t("Listen")}><Volume2 size={14} />{label ? t(label) : t("Listen")}</button>
      ) : status === "paused" ? (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => n.resume()} aria-label={t("Resume")}><Play size={14} />{t("Resume")}</button>
      ) : (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => n.pause()} aria-label={t("Pause")}>{status === "loading" ? <Loader2 size={14} className="animate-spin" /> : <Pause size={14} />}{status === "loading" ? t("Starting…") : t("Pause")}</button>
      )}
      {mine && status !== "idle" && status !== "error" && (
        <>
          {skipRefs && <button type="button" className="btn btn-ghost btn-sm" onClick={() => n.skip(-1)} aria-label={t("Previous slide")}><ChevronsLeft size={14} /></button>}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => n.prev()} aria-label={t("Previous paragraph")}><SkipBack size={14} /></button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => n.next()} aria-label={t("Next paragraph")}><SkipForward size={14} /></button>
          {skipRefs && <button type="button" className="btn btn-ghost btn-sm" onClick={() => n.skip(1)} aria-label={t("Next slide")}><ChevronsRight size={14} /></button>}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => n.replay()} aria-label={t("Replay")}><RotateCcw size={14} /></button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => n.stop()} aria-label={t("Stop")}><Square size={12} /></button>
          <span className="text-xs text-muted" aria-live="polite">{state.index + 1}/{state.total}{state.engine === "mac" ? " · Mac voice" : ""}</span>
        </>
      )}
      <select className="input !min-h-[32px] !w-auto !py-0.5 text-xs" aria-label={t("Playback speed")} value={state.rate} onChange={(e) => n.setRate(Number(e.target.value))}>
        {[0.75, 1, 1.25, 1.5, 2].map((r) => <option key={r} value={r}>{r}×</option>)}
      </select>
      {mine && status === "error" && <p role="alert" className="w-full text-xs text-bad" data-testid="narration-error">{state.error}</p>}
    </div>
  );
}
