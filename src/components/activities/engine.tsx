"use client";
/**
 * Shared activity engine. Every one of the 25 activity components renders inside
 * <ActivityShell>, which provides: instructions, start control, progress bar, score,
 * aria-live feedback, restart, completion explanation, source references and
 * progress recording. Components get an `api` object to report outcomes.
 *
 * Testing contract (Playwright relies on these):
 *   [data-testid="activity-<type>"] root, data-started / data-complete attrs
 *   [data-testid="act-start"], [data-testid="act-restart"], [data-testid="act-score"] ("3/8"),
 *   [data-testid="act-progress"] (aria-valuenow 0-100), [data-testid="act-feedback"] (data-kind=correct|wrong)
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { Play, RotateCcw, Trophy, CheckCircle2, XCircle, BookOpen } from "lucide-react";
import type { Activity } from "@/lib/schema/lecture";
import { recordActivity } from "@/lib/progress/client";
import { ACTIVITY_META } from "./meta";

export type Feedback = { kind: "correct" | "wrong" | "info"; text: string } | null;

export type ActivityApi = {
  /** register an outcome; total = number of scoreable steps for this activity */
  correct: (msg?: string) => void;
  wrong: (msg?: string) => void;
  info: (msg: string) => void;
  /** mark how many steps have been attempted (for progress bar) */
  step: (attempted: number) => void;
  setTotal: (n: number) => void;
  complete: () => void;
  score: number;
  total: number;
  attempted: number;
  done: boolean;
  /** increments on restart; components key their internal state with it */
  round: number;
};

const Ctx = createContext<ActivityApi | null>(null);
export const useActivityApi = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useActivityApi outside ActivityShell");
  return c;
};

type ShellProps = {
  lectureId: string;
  activity: Activity;
  total: number;
  onPageRef?: (n: number) => void;
  /** activities like the mechanism explorer are exploratory and auto-start */
  autoStart?: boolean;
  children: (api: ActivityApi) => React.ReactNode;
};

export function ActivityShell({ lectureId, activity, total: initialTotal, onPageRef, autoStart, children }: ShellProps) {
  const [started, setStarted] = useState(!!autoStart);
  const { t: tr } = useLocale();
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [attempted, setAttempted] = useState(0);
  const [total, setTotal] = useState(initialTotal);
  const [done, setDone] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const recorded = useRef(false);
  const meta = ACTIVITY_META[activity.type];

  const api = useMemo<ActivityApi>(
    () => ({
      correct: (msg) => {
        setScore((s) => s + 1);
        setAttempted((a) => a + 1);
        setFeedback({ kind: "correct", text: msg || "Correct!" });
      },
      wrong: (msg) => {
        setAttempted((a) => a + 1);
        setFeedback({ kind: "wrong", text: msg || "Not quite — look again." });
      },
      info: (text) => setFeedback({ kind: "info", text }),
      step: (n) => setAttempted(n),
      setTotal,
      complete: () => setDone(true),
      score,
      total,
      attempted,
      done,
      round,
    }),
    [score, total, attempted, done, round],
  );

  useEffect(() => {
    if (done && !recorded.current) {
      recorded.current = true;
      recordActivity(lectureId, activity.id, Math.min(score, total), total, activity.pages, true);
    }
  }, [done, score, total, lectureId, activity.id, activity.pages]);

  const restart = useCallback(() => {
    setRound((r) => r + 1);
    setScore(0);
    setAttempted(0);
    setDone(false);
    setFeedback(null);
    setTotal(initialTotal);
    recorded.current = false;
    setStarted(true);
  }, [initialTotal]);

  const pct = total ? Math.round((Math.min(attempted, total) / total) * 100) : 0;
  const Icon = meta.icon;

  return (
    <section
      data-testid={`activity-${activity.type}`}
      data-started={started}
      data-complete={done}
      className="card overflow-hidden"
      aria-labelledby={`${activity.id}-title`}
    >
      <header className="flex flex-wrap items-start gap-3 border-b border-line px-4 py-3 sm:px-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: `var(--${meta.tone}-soft)`, color: `var(--${meta.tone})` }}>
          <Icon size={20} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="card-tab">
            #{meta.n} · {tr(meta.label)}
          </div>
          <h3 id={`${activity.id}-title`} className="text-lg font-bold">
            {activity.title}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="chip font-mono" data-testid="act-score" aria-label={tr("Score {s} of {t}").replace("{s}", String(score)).replace("{t}", String(total))}>
            {score}/{total}
          </span>
          {started && (
            <button className="btn btn-ghost btn-sm" onClick={restart} data-testid="act-restart" aria-label={tr("Restart activity")}>
              <RotateCcw size={15} /> {tr("Restart")}
            </button>
          )}
        </div>
      </header>

      <div className="h-1.5 w-full bg-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={tr("Activity progress")} data-testid="act-progress">
        <div className="h-full bg-teal transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        <p className="text-[15px] text-muted">
          <strong className="text-ink">{tr("How to play: ")}</strong>
          {activity.instructions}
        </p>

        {!started ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-sunken/50 px-4 py-8 text-center">
            <p className="max-w-md text-sm text-muted">{tr(meta.blurb)}</p>
            <button className="btn btn-teal" onClick={() => setStarted(true)} data-testid="act-start">
              <Play size={16} /> {tr("Start")}
            </button>
          </div>
        ) : (
          <Ctx.Provider value={api}>
            <div key={round}>{children(api)}</div>
          </Ctx.Provider>
        )}

        <div aria-live="polite" className="min-h-[1.5rem]">
          {feedback && (
            <div
              data-testid="act-feedback"
              data-kind={feedback.kind}
              className={`anim-pop flex items-start gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${
                feedback.kind === "correct" ? "bg-[color-mix(in_oklab,var(--ok)_14%,transparent)] text-ok" : feedback.kind === "wrong" ? "bg-coral-soft text-bad" : "bg-sunken text-ink"
              }`}
            >
              {feedback.kind === "correct" ? <CheckCircle2 size={18} className="mt-0.5 shrink-0" /> : feedback.kind === "wrong" ? <XCircle size={18} className="mt-0.5 shrink-0" /> : null}
              <span>{feedback.text}</span>
            </div>
          )}
        </div>

        {done && (
          <div className="anim-rise rounded-2xl border border-line bg-teal-soft/60 p-4" data-testid="act-complete">
            <div className="flex items-center gap-2 font-display text-lg font-bold">
              <Trophy size={20} className="text-saffron" /> {tr("Completed — ")}{score}/{total}
            </div>
            <p className="mt-1 text-[15px]">
              <strong>{tr("What you learned: ")}</strong>
              {activity.concept}
            </p>
            <button className="btn btn-primary btn-sm mt-3" onClick={restart}>
              <RotateCcw size={14} /> {tr("Play again")}
            </button>
          </div>
        )}

        <footer className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <BookOpen size={14} /> {tr("Source slides:")}
          {activity.pages.map((p) => (
            <button key={p} className="page-ref" onClick={() => onPageRef?.(p)} aria-label={tr("Open source slide {p}").replace("{p}", String(p))}>
              p.{p}
            </button>
          ))}
        </footer>
      </div>
    </section>
  );
}

/** Deterministic shuffle (seeded) so SSR/CSR match and restarts reshuffle. */
export function shuffle<T>(arr: readonly T[], seed: number): T[] {
  const a = [...arr];
  let s = (seed * 9301 + 49297) % 233280 || 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Reusable 'pick a tile then tap a target' interaction (touch + mouse + keyboard). Also supports HTML5 drag on desktop. */
export function usePickPlace<T extends string>() {
  const [picked, setPicked] = useState<T | null>(null);
  const dragProps = (id: T) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData("text/plain", id);
      setPicked(id);
    },
  });
  const dropProps = (onDrop: (id: T) => void) => ({
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const id = e.dataTransfer.getData("text/plain") as T;
      if (id) onDrop(id);
    },
  });
  return { picked, setPicked, dragProps, dropProps };
}

/** Standard multiple-choice block used by several activities. */
export function Choices({
  options,
  answer,
  onResult,
  disabled,
  testid = "choice",
  explanation,
}: {
  options: string[];
  answer: number;
  onResult: (correct: boolean, choice: number) => void;
  disabled?: boolean;
  testid?: string;
  explanation?: string;
}) {
  const [choice, setChoice] = useState<number | null>(null);
  const locked = choice !== null || disabled;
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o, i) => {
          const st = choice === null ? undefined : i === answer ? "correct" : i === choice ? "wrong" : "dim";
          return (
            <button
              key={i}
              className="option"
              data-state={st}
              data-testid={`${testid}-${i}`}
              data-correct={i === answer ? "true" : undefined}
              disabled={!!locked}
              onClick={() => {
                setChoice(i);
                onResult(i === answer, i);
              }}
            >
              <span className="font-mono text-xs font-bold text-muted">{String.fromCharCode(65 + i)}</span>
              <span>{o}</span>
            </button>
          );
        })}
      </div>
      {choice !== null && explanation && <p className="anim-rise rounded-xl bg-sunken px-3 py-2 text-sm">{explanation}</p>}
    </div>
  );
}
