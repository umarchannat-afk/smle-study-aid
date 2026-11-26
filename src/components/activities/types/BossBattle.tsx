"use client";
/**
 * #25 Final mastery boss battle — the boss has an HP bar, you have 3 hearts. The boss
 * fights in tiers (waves) of rising difficulty: every tier hits harder (more damage per
 * correct answer) and the arena escalates visually (colour, size, horns, crown, aura).
 * A correct answer strikes the boss; a wrong answer lets the boss strike back (you lose a
 * heart) and the question returns later in the wave as a retry. Only first-try hits
 * score. Clear every question to defeat the boss (victory); lose all hearts and it is
 * game over. Both endings complete the activity.
 *
 * TEST CONTRACT:
 *  - question: [data-testid="bb-question"] with data-retry="true|false"; options [data-testid="bb-opt-<i>"],
 *    the right one has data-correct="true". Keys 1-5 also answer.
 *  - correct: click the enabled [data-correct="true"] option on a data-retry="false" question -> score +1.
 *  - wrong:   click an enabled bb-opt-* without data-correct -> feedback kind "wrong" (lose a heart).
 *  - after answering: [data-testid="bb-next"] continues; after a cleared tier: [data-testid="bb-next-tier"].
 *  - endings: [data-testid="bb-victory"] / [data-testid="bb-defeat"]; boss HP on [data-testid="bb-boss-hp"] (data-hp, data-max),
 *    hearts on [data-testid="bb-lives"] (data-lives).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Flame, Heart, HeartCrack, Shield, Skull, Swords, Trophy, Zap } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi } from "../engine";

type A = ActivityOf<"bossBattle">;
export const total = (a: A) => a.tiers.reduce((n, t) => n + t.questions.length, 0);

const LIVES = 3;
const TONES = ["teal", "saffron", "coral", "plum"] as const;
type Phase = "ask" | "hit" | "miss" | "tierClear" | "victory" | "defeat";
type Miss = { tier: number; qi: number; said: string };

const dmgFor = (tier: number) => tier + 1;
const qKey = (tier: number, qi: number) => `${tier}-${qi}`;

export default function BossBattle({ a }: { a: A }) {
  const api = useActivityApi();
  const nQ = total(a);
  const maxHp = useMemo(() => a.tiers.reduce((n, t, i) => n + t.questions.length * dmgFor(i), 0), [a.tiers]);
  const tierOrder = (t: number) => shuffle(a.tiers[t].questions.map((_, i) => i), api.round * 7 + t * 13 + 5);

  const [tier, setTier] = useState(0);
  /** question (index within the tier) on screen, and the ones still waiting in this tier */
  const [cur, setCur] = useState<number>(() => tierOrder(0)[0]);
  const [queue, setQueue] = useState<number[]>(() => tierOrder(0).slice(1));
  const [misses, setMisses] = useState<Record<string, number>>({});
  const [missLog, setMissLog] = useState<Miss[]>([]);
  const [lives, setLives] = useState(LIVES);
  const [hp, setHp] = useState(maxHp);
  const [phase, setPhase] = useState<Phase>("ask");
  const [choice, setChoice] = useState<number | null>(null);
  const [firstHits, setFirstHits] = useState(0);
  const [cleared, setCleared] = useState(0);
  const [fx, setFx] = useState<{ kind: "hit" | "miss"; n: number; dmg: number } | null>(null);
  const [asked, setAsked] = useState(0); // bumps on every new question; reshuffles options of retries
  const arenaRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  const t = a.tiers[tier];
  const qi = cur;
  const q = t.questions[qi];
  const key = qKey(tier, qi);
  const retry = (misses[key] ?? 0) > 0;
  const tone = TONES[Math.min(tier, TONES.length - 1)];
  const level = a.tiers.length > 1 ? tier / (a.tiers.length - 1) : 1; // 0..1 escalation
  const opts = useMemo(
    () => (q ? shuffle(q.options.map((_, i) => i), api.round * 31 + tier * 101 + qi * 7 + (misses[key] ?? 0) * 3 + 1) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, tier, qi, api.round, asked],
  );
  const over = phase === "victory" || phase === "defeat";

  // focus: Continue after an answer, the arena when a new question appears and focus was lost
  useEffect(() => {
    if (phase === "hit" || phase === "miss" || phase === "tierClear") nextRef.current?.focus({ preventScroll: true });
    else if (phase === "ask") {
      const act = document.activeElement as HTMLButtonElement | null;
      const el = arenaRef.current;
      if (el && (!act || act === document.body || (el.contains(act) && act.disabled))) el.focus({ preventScroll: true });
    }
  }, [phase, asked]);

  const answer = (display: number) => {
    if (phase !== "ask" || !q) return;
    const orig = opts[display];
    setChoice(display);
    const right = q.options[q.answer];
    const n = (fx?.n ?? 0) + 1;
    if (orig === q.answer) {
      const dmg = dmgFor(tier);
      const nextHp = Math.max(0, hp - dmg);
      const nCleared = cleared + 1;
      setHp(nextHp);
      setCleared(nCleared);
      setFx({ kind: "hit", n, dmg });
      if (!retry) {
        setFirstHits((h) => h + 1);
        api.correct(`${tier > 0 ? "Critical hit" : "Direct hit"}! −${dmg} HP. ${q.explanation}`);
      } else {
        api.info(`Hit! −${dmg} HP — no point on a retry, but the boss still takes damage. ${q.explanation}`);
      }
      api.step(nCleared);
      if (queue.length === 0 && tier === a.tiers.length - 1) {
        setHp(0);
        setPhase("victory");
        api.complete();
      } else setPhase(queue.length === 0 ? "tierClear" : "hit");
      return;
    }
    const left = lives - 1;
    setLives(left);
    setMisses((m) => ({ ...m, [key]: (m[key] ?? 0) + 1 }));
    setMissLog((l) => [...l, { tier, qi, said: q.options[orig] }]);
    setFx({ kind: "miss", n, dmg: 0 });
    // the missed question goes to the back of the wave
    setQueue([...queue, qi]);
    if (left <= 0) {
      api.wrong(`The boss blocks “${q.options[orig]}” and lands the final blow. The answer was “${right}”. ${q.explanation}`);
      setPhase("defeat");
      api.complete();
    } else {
      api.wrong(
        `${a.boss} blocks “${q.options[orig]}” and strikes back — you lose a heart (${left} left). The answer is “${right}”: ${q.explanation} This question will return later in the wave.`,
      );
      setPhase("miss");
    }
  };

  const proceed = () => {
    if ((phase === "hit" || phase === "miss") && queue.length) {
      setCur(queue[0]);
      setQueue(queue.slice(1));
      setChoice(null);
      setAsked((x) => x + 1);
      setPhase("ask");
    } else if (phase === "tierClear" && tier < a.tiers.length - 1) {
      const nt = tier + 1;
      const order = tierOrder(nt);
      setTier(nt);
      setCur(order[0]);
      setQueue(order.slice(1));
      setChoice(null);
      setAsked((x) => x + 1);
      setPhase("ask");
      api.info(`${a.tiers[nt].name}: the boss powers up — each hit now deals ${dmgFor(nt)} damage, but mistakes still cost a heart.`);
    }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !q) return;
    const k = Number(e.key);
    if (phase === "ask" && k >= 1 && k <= opts.length) {
      e.preventDefault();
      answer(k - 1);
    }
  };

  const hpPct = maxHp ? (hp / maxHp) * 100 : 0;
  const tierCleared = (i: number) => i < tier || (i === tier && (phase === "tierClear" || phase === "victory"));

  return (
    <div className="space-y-4">
      <style>{BB_CSS}</style>

      {/* tier ladder */}
      <ol className="flex flex-wrap items-center gap-1.5" aria-label="Boss tiers">
        {a.tiers.map((x, i) => {
          const tn = TONES[Math.min(i, TONES.length - 1)];
          const state = tierCleared(i) ? "cleared" : i === tier ? "current" : "upcoming";
          return (
            <li
              key={i}
              className={`chip max-w-full !whitespace-normal break-words ${state === "current" ? `chip-${tn}` : state === "cleared" ? "text-ok" : ""}`}
              data-testid={`bb-tier-${i}`}
              data-state={state}
              aria-label={`${x.name}: ${state}`}
            >
              {state === "cleared" ? <Shield size={12} aria-hidden /> : <Swords size={12} aria-hidden />}
              {x.name}
            </li>
          );
        })}
      </ol>

      {/* arena */}
      <div
        ref={arenaRef}
        tabIndex={-1}
        onKeyDown={onKey}
        data-testid="bb-arena"
        data-tier={tier}
        data-phase={phase}
        aria-label="Boss arena. Keys 1 to 5 answer."
        className={`relative overflow-hidden rounded-2xl border-2 p-3 outline-none sm:p-4 ${fx?.kind === "miss" && (phase === "miss" || phase === "defeat") ? "bb-quake" : ""}`}
        style={{
          borderColor: `var(--${tone})`,
          background: `radial-gradient(120% 90% at 50% 0%, color-mix(in oklab, var(--${tone}) ${12 + Math.round(level * 22)}%, var(--surface)), var(--surface) 70%)`,
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          {/* player */}
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wide text-muted">You</div>
            <div className="flex items-center gap-1" data-testid="bb-lives" data-lives={lives} aria-label={`${lives} of ${LIVES} hearts left`} role="img">
              {Array.from({ length: LIVES }, (_, i) =>
                i < lives ? (
                  <Heart key={i} size={24} className="fill-coral text-coral" aria-hidden />
                ) : (
                  <HeartCrack key={i} size={24} className={`text-line ${i === lives && fx?.kind === "miss" ? "bb-break" : ""}`} aria-hidden />
                ),
              )}
            </div>
          </div>
          {/* boss HP */}
          <div className="min-w-[10rem] flex-1 sm:max-w-sm">
            <div className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wide text-muted">
              <span>Boss HP</span>
              <span className="shrink-0 font-mono">
                {hp}/{maxHp}
              </span>
            </div>
            <div
              className="relative mt-1 h-4 w-full overflow-hidden rounded-full border border-line bg-sunken"
              role="progressbar"
              aria-label="Boss health"
              aria-valuemin={0}
              aria-valuemax={maxHp}
              aria-valuenow={hp}
              data-testid="bb-boss-hp"
              data-hp={hp}
              data-max={maxHp}
            >
              <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${hpPct}%`, background: `var(--${hpPct < 30 ? "bad" : tone})` }} />
              {/* tier segment ticks */}
              {a.tiers.slice(0, -1).map((_, i) => {
                const upto = a.tiers.slice(0, i + 1).reduce((n, x, j) => n + x.questions.length * dmgFor(j), 0);
                return <span key={i} className="absolute inset-y-0 w-px bg-ink/30" style={{ right: `${(upto / maxHp) * 100}%` }} aria-hidden />;
              })}
            </div>
          </div>
        </div>

        {/* the boss */}
        <div className="relative mx-auto mt-1 grid h-40 w-full max-w-[280px] place-items-center sm:h-44" aria-hidden>
          <BossSprite tier={tier} level={level} tone={tone} phase={phase} />
          {fx?.kind === "hit" && phase !== "ask" && (
            <span key={`d${fx.n}`} className="bb-float absolute right-6 top-2 font-display text-2xl font-extrabold text-bad">
              −{fx.dmg}
            </span>
          )}
          {fx?.kind === "miss" && phase !== "ask" && (
            <span key={`s${fx.n}`} className="bb-float absolute left-6 top-2 font-display text-xl font-extrabold text-coral">
              −1 <Heart size={16} className="inline fill-coral align-[-2px]" />
            </span>
          )}
        </div>

        <p className="text-center font-display font-bold break-words">{a.boss}</p>
        <p className="text-center text-xs font-bold uppercase tracking-wide break-words" style={{ color: `var(--${tone})` }}>
          {t.name} · each hit deals {dmgFor(tier)} damage
        </p>

        {/* question */}
        {(phase === "ask" || phase === "hit" || phase === "miss" || phase === "tierClear") && q && (
          <div className="mt-3 space-y-3" data-testid="bb-question" data-retry={retry && phase === "ask" ? "true" : "false"} data-key={key}>
            <p className="break-words rounded-xl border border-line bg-surface/90 p-3 text-[17px] font-bold">
              {retry && phase === "ask" && <span className="chip chip-saffron mb-1 mr-1 align-middle">Retry · no points</span>}
              {q.q}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {opts.map((orig, i) => {
                const st = phase === "ask" ? undefined : orig === q.answer ? "correct" : i === choice ? "wrong" : "dim";
                return (
                  <button
                    key={`${asked}-${i}`}
                    type="button"
                    className="option"
                    data-state={st}
                    data-testid={`bb-opt-${i}`}
                    data-correct={orig === q.answer ? "true" : undefined}
                    disabled={phase !== "ask"}
                    onClick={() => answer(i)}
                  >
                    <span className="font-mono text-xs font-bold text-muted">{i + 1}</span>
                    <span className="min-w-0 break-words">{q.options[orig]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {(phase === "hit" || phase === "miss") && (
          <div className="anim-rise mt-3 flex flex-wrap items-center gap-3">
            <button ref={nextRef} type="button" className="btn btn-primary" onClick={proceed} data-testid="bb-next">
              {phase === "hit" ? <Zap size={16} aria-hidden /> : <Shield size={16} aria-hidden />} {phase === "hit" ? "Keep attacking" : "Get back up"} <ArrowRight size={16} aria-hidden />
            </button>
            <span className="text-xs text-muted">
              {queue.length} question{queue.length === 1 ? "" : "s"} left in this wave
            </span>
          </div>
        )}

        {phase === "tierClear" && (
          <div className="anim-pop mt-3 space-y-2 rounded-xl border-2 border-dashed bg-surface/90 p-3 text-center" style={{ borderColor: `var(--${TONES[Math.min(tier + 1, TONES.length - 1)]})` }} data-testid="bb-tier-clear">
            <p className="font-display text-lg font-bold">{t.name} cleared!</p>
            <p className="text-sm text-muted break-words">
              The boss roars and transforms. Next: <strong className="text-ink">{a.tiers[tier + 1]?.name}</strong> — hits deal {dmgFor(tier + 1)} damage.
            </p>
            <button ref={nextRef} type="button" className="btn btn-teal" onClick={proceed} data-testid="bb-next-tier">
              <Flame size={16} aria-hidden /> Face the next tier
            </button>
          </div>
        )}
      </div>

      {over && (
        <div
          className={`anim-rise space-y-3 rounded-2xl p-4 ${phase === "victory" ? "bg-saffron-soft" : "bg-sunken"}`}
          data-testid={phase === "victory" ? "bb-victory" : "bb-defeat"}
        >
          <div className="flex items-center gap-2 font-display text-xl font-bold">
            {phase === "victory" ? <Trophy size={24} className="text-saffron" aria-hidden /> : <Skull size={24} className="text-bad" aria-hidden />}
            {phase === "victory" ? `${a.boss} is defeated!` : "Game over — the boss wins this round"}
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat label="First-try hits" value={`${firstHits}/${nQ}`} />
            <Stat label="Hearts left" value={`${lives}/${LIVES}`} />
            <Stat label={phase === "victory" ? "Tiers cleared" : "Boss HP left"} value={phase === "victory" ? `${a.tiers.length}/${a.tiers.length}` : `${hp}/${maxHp}`} />
          </div>
          {phase === "defeat" && (
            <p className="text-sm">
              You reached <strong>{t.name}</strong> and cleared {cleared} of {nQ} questions. Review the misses below, then press Play again for a rematch.
            </p>
          )}
          {missLog.length > 0 && (
            <div>
              <h4 className="mb-1 text-sm font-bold">Hits you took — learn these</h4>
              <ul className="space-y-2 text-sm">
                {missLog.map((m, i) => {
                  const mq = a.tiers[m.tier].questions[m.qi];
                  return (
                    <li key={i} className="break-words rounded-xl bg-surface p-2">
                      <strong>{mq.q}</strong>
                      <br />
                      <span className="text-bad">✗ {m.said}</span> · <span className="text-ok">✓ {mq.options[mq.answer]}</span>
                      <p className="text-muted">{mq.explanation}</p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Boss drawn in SVG; it grows, darkens and gains spikes, horns, fangs, an aura and a crown as the tiers rise. */
function BossSprite({ tier, level, tone, phase }: { tier: number; level: number; tone: string; phase: Phase }) {
  const defeated = phase === "victory";
  const hurt = phase === "hit" || phase === "tierClear" || phase === "victory";
  const scale = 0.82 + level * 0.3;
  // the class is removed while a question is asked, so every hit / miss replays its animation
  const anim = hurt ? "bb-hurt" : phase === "miss" || phase === "defeat" ? "bb-lunge" : "";
  return (
    <svg viewBox="0 0 200 168" className="h-full w-auto max-w-full">
      {level > 0.3 && !defeated && <circle cx="100" cy="82" r={58 + level * 12} fill={`var(--${tone})`} opacity={0.1 + level * 0.12} />}
      <g className={anim}>
        <g
          style={{
            transformOrigin: "100px 90px",
            transform: defeated ? `scale(${scale * 0.85}) rotate(-8deg) translateY(14px)` : `scale(${scale})`,
            transition: "transform .6s cubic-bezier(.3,1.4,.5,1), opacity .6s",
            opacity: defeated ? 0.55 : 1,
          }}
        >
          {tier >= 1 && (
            <g fill="var(--ink)" opacity=".85">
              <path d="M62 52 L48 14 L80 44 Z" />
              <path d="M138 52 L152 14 L120 44 Z" />
            </g>
          )}
          <path d={spikyBlob(100, 88, 50, 6 + tier * 3, 4 + level * 10)} fill={`var(--${tone})`} stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" />
          {[-1, 0, 1].map((k) => (
            <path key={k} d={`M${100 + k * 22} 134 q ${k * 10 + 6} 14 ${k * 4} 24`} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" opacity=".7" />
          ))}
          {defeated ? (
            <g stroke="var(--ink)" strokeWidth="4" strokeLinecap="round">
              <path d="M74 76 l12 12 M86 76 l-12 12" />
              <path d="M114 76 l12 12 M126 76 l-12 12" />
            </g>
          ) : (
            <g>
              <ellipse cx="80" cy="82" rx="11" ry={hurt ? 4 : 12} fill="var(--surface)" stroke="var(--ink)" strokeWidth="2.5" />
              <ellipse cx="120" cy="82" rx="11" ry={hurt ? 4 : 12} fill="var(--surface)" stroke="var(--ink)" strokeWidth="2.5" />
              <circle cx="82" cy="84" r="4.5" fill="var(--ink)" />
              <circle cx="118" cy="84" r="4.5" fill="var(--ink)" />
              <path d={`M66 ${66 - level * 4} L92 ${70 + level * 4}`} stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />
              <path d={`M134 ${66 - level * 4} L108 ${70 + level * 4}`} stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />
            </g>
          )}
          <path d={defeated ? "M84 112 q16 -10 32 0" : `M82 106 q18 ${10 + level * 8} 36 0`} fill={defeated ? "none" : "var(--ink)"} stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />
          {!defeated && level > 0.2 && (
            <g fill="var(--surface)">
              <path d="M88 107 l4 7 l4 -6 Z" />
              <path d="M104 108 l4 6 l4 -7 Z" />
            </g>
          )}
          {level >= 0.99 && !defeated && (
            <path d="M80 34 L84 14 L93 26 L100 10 L107 26 L116 14 L120 34 Z" fill="var(--saffron)" stroke="var(--ink)" strokeWidth="2.5" strokeLinejoin="round" />
          )}
        </g>
      </g>
    </svg>
  );
}

function spikyBlob(cx: number, cy: number, r: number, spikes: number, depth: number) {
  const pts: string[] = [];
  const n = spikes * 2;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 === 0 ? r + depth : r - depth * 0.3;
    pts.push(`${(cx + Math.cos(ang) * rr).toFixed(1)} ${(cy + Math.sin(ang) * rr * 0.88).toFixed(1)}`);
  }
  return `M${pts.join(" L")} Z`;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-2">
      <div className="font-display text-lg font-bold">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}

const BB_CSS = `
@keyframes bb-hurt { 0%{filter:none} 15%{filter:brightness(2.2) saturate(.3)} 30%{translate:-6px 0} 50%{translate:6px 0} 70%{translate:-3px 0} 100%{translate:0 0;filter:none} }
@keyframes bb-lunge { 0%{translate:0 0} 35%{translate:0 18px; scale:1.08} 100%{translate:0 0} }
@keyframes bb-float { 0%{opacity:0; transform:translateY(8px) scale(.8)} 20%{opacity:1; transform:translateY(0) scale(1.1)} 100%{opacity:0; transform:translateY(-28px) scale(1)} }
@keyframes bb-quake { 0%,100%{transform:none} 20%{transform:translateX(-6px)} 40%{transform:translateX(5px)} 60%{transform:translateX(-4px)} 80%{transform:translateX(2px)} }
@keyframes bb-break { 0%{transform:scale(1.4); color:var(--coral)} 100%{transform:scale(1)} }
.bb-hurt { animation: bb-hurt .55s ease-out both; }
.bb-lunge { animation: bb-lunge .45s ease-in-out both; }
.bb-float { animation: bb-float 1.1s ease-out both; pointer-events: none; }
.bb-quake { animation: bb-quake .4s ease-in-out both; }
.bb-break { animation: bb-break .5s ease-out both; }
`;
