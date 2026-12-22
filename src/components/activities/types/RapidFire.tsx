"use client";
/**
 * #17 Timed rapid-fire — quick-fire questions against a draining timer bar (optional,
 * on by default, pausable). Instant feedback, a streak counter, auto-advance while the
 * timer runs, and a personal best stored in localStorage ('sa:rf:' + activity id).
 * Running out of time counts as wrong.
 *
 * TEST CONTRACT:
 *  - options: [data-testid="rf-opt-<i>"], the right one has data-correct="true"; keys 1-5 also answer.
 *  - correct: click the enabled [data-correct="true"] option -> score +1.
 *  - wrong:   click an enabled rf-opt-* without data-correct -> feedback kind "wrong".
 *  - [data-testid="rf-next"] advances after answering; [data-testid="rf-timer-toggle"] (aria-pressed) turns the
 *    timer off (drivers do this to avoid timeouts / auto-advance); [data-testid="rf-pause"] pauses.
 */
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Flame, Pause, Play, Timer, TimerOff, Trophy } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi } from "../engine";
import { SectionActive } from "@/components/lecture/context";

type A = ActivityOf<"rapidFire">;
export const total = (a: A) => a.questions.length;

const bestKey = (id: string) => `sa:rf:${id}`;
function readBest(id: string): number | null {
  try {
    const v = localStorage.getItem(bestKey(id));
    if (v === null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

type Result = { q: number; choice: number | null; correct: boolean };

export default function RapidFire({ a }: { a: A }) {
  const api = useActivityApi();
  const apiRef = useRef(api);
  apiRef.current = api;
  const seconds = a.seconds ?? 12;
  const order = useMemo(() => shuffle(a.questions.map((_, i) => i), api.round + 17), [a.questions, api.round]);
  const [pos, setPos] = useState(0);
  const [phase, setPhase] = useState<"ask" | "answered" | "done">("ask");
  const [choice, setChoice] = useState<number | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [timerOn, setTimerOn] = useState(true);
  const [paused, setPaused] = useState(false);
  const [left, setLeft] = useState(seconds * 1000);
  const [best, setBest] = useState<number | null>(null);
  const [newBest, setNewBest] = useState(false);
  const qi = order[pos];
  const q = a.questions[qi];
  const score = results.filter((r) => r.correct).length;

  useEffect(() => setBest(readBest(a.id)), [a.id]);

  const finish = useCallback(
    (finalScore: number) => {
      setPhase("done");
      const prev = readBest(a.id);
      if (prev === null || finalScore > prev) {
        try {
          localStorage.setItem(bestKey(a.id), String(finalScore));
        } catch {
          /* storage unavailable */
        }
        setNewBest(prev !== null || finalScore > 0);
        setBest(finalScore);
      }
      apiRef.current.complete();
    },
    [a.id],
  );

  const answer = useCallback(
    (i: number | null) => {
      if (phase !== "ask") return;
      const ok = i === q.answer;
      setChoice(i);
      setPhase("answered");
      const res = [...results, { q: qi, choice: i, correct: ok }];
      setResults(res);
      const right = q.options[q.answer];
      if (ok) {
        const s = streak + 1;
        setStreak(s);
        setBestStreak((b) => Math.max(b, s));
        apiRef.current.correct(`${s >= 3 ? `${s} in a row! ` : ""}${q.explanation}`);
      } else {
        setStreak(0);
        apiRef.current.wrong(i === null ? `Time's up! The answer was "${right}". ${q.explanation}` : `Not "${q.options[i]}" — the answer is "${right}". ${q.explanation}`);
      }
      apiRef.current.step(res.length);
      if (res.length === a.questions.length) finish(res.filter((r) => r.correct).length);
    },
    [phase, q, qi, results, streak, a.questions.length, finish],
  );

  const next = useCallback(() => {
    if (phase !== "answered" || pos + 1 >= order.length) return;
    setPos(pos + 1);
    setChoice(null);
    setPhase("ask");
    setLeft(seconds * 1000);
  }, [phase, pos, order.length, seconds]);

  // draining timer (rests while another section is open)
  const inFront = useContext(SectionActive);
  useEffect(() => {
    if (phase !== "ask" || !timerOn || paused || !inFront) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const d = now - last;
      last = now;
      setLeft((l) => Math.max(0, l - d));
    }, 100);
    return () => clearInterval(id);
  }, [phase, timerOn, paused, pos, inFront]);

  // timeout = wrong
  useEffect(() => {
    if (phase === "ask" && timerOn && left <= 0) answer(null);
  }, [left, phase, timerOn, answer]);

  // auto-advance while the timer is running
  const lastCorrect = results.length ? results[results.length - 1].correct : false;
  useEffect(() => {
    if (phase !== "answered" || !timerOn || paused) return;
    const t = setTimeout(next, lastCorrect ? 1500 : 3200);
    return () => clearTimeout(t);
  }, [phase, timerOn, paused, next, lastCorrect]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    const n = Number(e.key);
    if (phase === "ask" && n >= 1 && n <= q.options.length) {
      e.preventDefault();
      answer(n - 1);
    } else if (phase === "answered" && (e.key === "Enter" || e.key.toLowerCase() === "n")) {
      e.preventDefault();
      next();
    } else if (e.key.toLowerCase() === "p" && timerOn) {
      setPaused((p) => !p);
    }
  };

  // keep keyboard focus inside the game when the focused button disappears or is disabled
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = wrapRef.current;
    const act = document.activeElement as HTMLElement | null;
    if (!el) return;
    if (!act || act === document.body || (el.contains(act) && (act as HTMLButtonElement).disabled)) el.focus({ preventScroll: true });
  }, [phase, pos]);

  const frac = timerOn ? left / (seconds * 1000) : 1;
  const urgent = timerOn && frac < 0.3 && phase === "ask";

  if (phase === "done") {
    const missed = results.filter((r) => !r.correct);
    return (
      <div className="anim-rise space-y-3" data-testid="rf-summary">
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Score" value={`${score}/${a.questions.length}`} />
          <Stat label="Best streak" value={String(bestStreak)} icon={<Flame size={16} className="text-coral" aria-hidden />} />
          <Stat label="Personal best" value={best === null ? "—" : `${best}/${a.questions.length}`} icon={<Trophy size={16} className="text-saffron" aria-hidden />} />
        </div>
        {newBest && (
          <p className="anim-pop rounded-xl bg-saffron-soft px-3 py-2 text-center font-bold text-saffron" data-testid="rf-new-best">
            New personal best!
          </p>
        )}
        {missed.length > 0 && (
          <div className="rounded-xl bg-sunken p-3">
            <h4 className="mb-2 text-sm font-bold">Review the ones you missed</h4>
            <ul className="space-y-2 text-sm">
              {missed.map((r) => {
                const mq = a.questions[r.q];
                return (
                  <li key={r.q} className="break-words">
                    <strong>{mq.q}</strong>
                    <br />
                    <span className="text-ok">✓ {mq.options[mq.answer]}</span>
                    {r.choice === null ? <span className="text-muted"> · timed out</span> : <span className="text-bad"> · you said {mq.options[r.choice]}</span>}
                    <p className="text-muted">{mq.explanation}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3 outline-none" onKeyDown={onKey} ref={wrapRef} tabIndex={-1} aria-label="Rapid-fire round. Keys 1 to 5 answer, Enter goes to the next question, P pauses.">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="chip chip-teal font-mono">
          Q{pos + 1}/{a.questions.length}
        </span>
        <span
          className={`chip font-mono transition-all ${streak >= 3 ? "chip-coral scale-110" : streak > 0 ? "chip-saffron" : ""}`}
          data-testid="rf-streak"
          data-streak={streak}
          aria-label={`Streak ${streak}`}
        >
          <Flame size={13} aria-hidden /> {streak}
        </span>
        <span className="chip" data-testid="rf-best">
          <Trophy size={13} aria-hidden /> Best {best === null ? "—" : `${best}/${a.questions.length}`}
        </span>
        <div className="ml-auto flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-ghost"
            aria-pressed={timerOn}
            onClick={() => {
              setTimerOn((t) => !t);
              setPaused(false);
            }}
            data-testid="rf-timer-toggle"
          >
            {timerOn ? <Timer size={16} aria-hidden /> : <TimerOff size={16} aria-hidden />} Timer {timerOn ? "on" : "off"}
          </button>
          {timerOn && (
            <button type="button" className="btn btn-ghost" aria-pressed={paused} onClick={() => setPaused((p) => !p)} data-testid="rf-pause" aria-label={paused ? "Resume timer" : "Pause timer"}>
              {paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />} {paused ? "Resume" : "Pause"}
            </button>
          )}
        </div>
      </div>

      {timerOn && (
        <div
          className="h-3 w-full overflow-hidden rounded-full bg-sunken"
          role="timer"
          aria-label={`${Math.ceil(left / 1000)} seconds left`}
          data-testid="rf-bar"
          data-left={Math.ceil(left / 1000)}
        >
          <div
            className={`h-full rounded-full ${urgent ? "bg-coral" : "bg-teal"}`}
            style={{ width: `${Math.max(0, Math.min(1, frac)) * 100}%`, transition: phase === "ask" && !paused ? "width 100ms linear, background-color .3s" : "none" }}
          />
        </div>
      )}

      <div className={`relative rounded-2xl border border-line bg-surface p-4 ${paused ? "opacity-60" : ""}`}>
        {paused && (
          <div className="absolute inset-0 z-10 grid place-items-center rounded-2xl bg-surface/80 font-display text-lg font-bold" data-testid="rf-paused">
            Paused
          </div>
        )}
        <p className="mb-3 break-words text-lg font-bold" key={qi}>
          <span className="anim-pop inline-block">{q.q}</span>
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {q.options.map((o, i) => {
            const st = phase === "ask" ? undefined : i === q.answer ? "correct" : i === choice ? "wrong" : "dim";
            return (
              <button
                key={i}
                type="button"
                className="option"
                data-state={st}
                data-testid={`rf-opt-${i}`}
                data-correct={i === q.answer ? "true" : undefined}
                disabled={phase !== "ask" || paused}
                onClick={() => answer(i)}
              >
                <span className="font-mono text-xs font-bold text-muted">{i + 1}</span>
                <span className="min-w-0 break-words">{o}</span>
              </button>
            );
          })}
        </div>
      </div>

      {phase === "answered" && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary" onClick={next} data-testid="rf-next">
            Next <ArrowRight size={16} aria-hidden />
          </button>
          {timerOn && !paused && <span className="text-xs text-muted">Next question coming up…</span>}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-2">
      <div className="flex items-center justify-center gap-1 font-display text-xl font-bold">
        {icon}
        {value}
      </div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}
