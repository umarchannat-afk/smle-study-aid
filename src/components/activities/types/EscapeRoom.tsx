"use client";
/**
 * #24 Escape room — a corridor of locked doors. Answer each room's lock question: a
 * right answer swings the door open and reveals that room's code fragment; a wrong
 * answer jams the lock (retry allowed, but the room no longer scores). After the last
 * room, assemble the collected fragments in room order to escape.
 *
 * TEST CONTRACT:
 *  - [data-testid="er-room"] data-index=<room>; options [data-testid="er-opt-<i>"], the right one has data-correct="true".
 *  - correct: click the enabled [data-correct="true"] option -> score +1; then [data-testid="er-next"].
 *  - wrong:   click an enabled er-opt-* without data-correct -> feedback kind "wrong" (the room stays locked).
 *  - finale: fragments [data-testid="er-frag-<k>"] with data-room=<room index>; tap them in room order -> complete.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, DoorClosed, DoorOpen, KeyRound, Lock, LockOpen, Trophy } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi } from "../engine";

type A = ActivityOf<"escapeRoom">;
export const total = (a: A) => a.rooms.length;

type Phase = "locked" | "open" | "assemble" | "escaped";

export default function EscapeRoom({ a }: { a: A }) {
  const api = useActivityApi();
  const [ri, setRi] = useState(0);
  const [phase, setPhase] = useState<Phase>("locked");
  const [wrongs, setWrongs] = useState(0);
  const [elim, setElim] = useState<Set<number>>(() => new Set());
  const [scored, setScored] = useState<boolean[]>([]);
  const [assembled, setAssembled] = useState<number[]>([]);
  const [jam, setJam] = useState<number | null>(null);
  const frags = useMemo(() => shuffle(a.rooms.map((_, i) => i), api.round + 29), [a.rooms, api.round]);
  const room = a.rooms[ri];
  const last = ri === a.rooms.length - 1;
  const code = (i: number) => a.rooms[i].code || "•";
  const nextRef = useRef<HTMLButtonElement>(null);
  const roomRef = useRef<HTMLDivElement>(null);
  const assembleRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (phase === "open") nextRef.current?.focus({ preventScroll: true });
    else if (phase === "locked" && ri > 0) roomRef.current?.focus({ preventScroll: true });
    else if (phase === "assemble") assembleRef.current?.focus({ preventScroll: true });
  }, [phase, ri]);

  const answer = (i: number) => {
    if (phase !== "locked" || elim.has(i)) return;
    if (i === room.answer) {
      const first = wrongs === 0;
      setScored([...scored, first]);
      setPhase("open");
      if (first) api.correct(`Unlocked! ${room.explanation} Code fragment found: “${code(ri)}”.`);
      else api.info(`Unlocked — no point after a wrong try. ${room.explanation} Code fragment: “${code(ri)}”.`);
      api.step(ri + 1);
    } else {
      const w = wrongs + 1;
      setWrongs(w);
      setElim(new Set(elim).add(i));
      api.wrong(
        w === 1
          ? `The lock rejects “${room.options[i]}” — that doesn't answer “${room.q}”. This room no longer scores, but you still need its code: try again.`
          : `Still jammed. Hint: ${room.explanation}`,
      );
      api.step(ri);
    }
  };

  const next = () => {
    if (phase !== "open") return;
    if (last) {
      setPhase("assemble");
      api.info("All doors open! Now assemble the code: tap the fragments in the order you collected them (room 1 first).");
      return;
    }
    setRi(ri + 1);
    setPhase("locked");
    setWrongs(0);
    setElim(new Set());
  };

  const tapFrag = (r: number) => {
    if (phase !== "assemble" || assembled.includes(r)) return;
    const want = assembled.length;
    if (r !== want) {
      setJam(r);
      setTimeout(() => setJam((j) => (j === r ? null : j)), 450);
      api.info(`That fragment came from room ${r + 1} (“${a.rooms[r].title}”). You need room ${want + 1}'s fragment next (“${a.rooms[want].title}”).`);
      return;
    }
    const next = [...assembled, r];
    setAssembled(next);
    if (next.length === a.rooms.length) {
      setPhase("escaped");
      api.info(`Code ${a.rooms.map((_, i) => code(i)).join("-")} accepted — you escaped! ${scored.filter(Boolean).length}/${a.rooms.length} locks opened first time.`);
      api.complete();
    }
  };

  const doorOpen = phase !== "locked";

  return (
    <div className="space-y-4">
      {/* corridor progress */}
      <ol className="flex flex-wrap items-center gap-1.5" aria-label="Rooms">
        {a.rooms.map((r, i) => {
          const done = i < ri || (i === ri && doorOpen);
          return (
            <li
              key={i}
              className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-bold ${
                i === ri && phase === "locked" ? "border-saffron bg-saffron-soft text-saffron" : done ? "border-ok/40 text-ok" : "border-line text-muted"
              }`}
              aria-label={`Room ${i + 1}: ${done ? "unlocked" : i === ri ? "current" : "locked"}`}
            >
              {done ? <DoorOpen size={14} aria-hidden /> : <DoorClosed size={14} aria-hidden />} {i + 1}
            </li>
          );
        })}
      </ol>

      {/* collected code */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-sunken px-3 py-2" aria-label="Collected code fragments" data-testid="er-code">
        <KeyRound size={16} className="text-saffron" aria-hidden />
        {a.rooms.map((_, i) => {
          const have = i < scored.length;
          return (
            <span
              key={i}
              className={`min-w-[2.25rem] rounded-md border px-1.5 py-0.5 text-center font-mono text-sm font-bold ${have ? "anim-pop border-saffron bg-saffron-soft" : "border-dashed border-line text-muted"}`}
            >
              {have ? code(i) : "?"}
            </span>
          );
        })}
      </div>

      {(phase === "locked" || phase === "open") && (
        <div ref={roomRef} tabIndex={-1} className="flex flex-col gap-4 outline-none sm:flex-row sm:items-start" data-testid="er-room" data-index={ri} aria-label={`Room ${ri + 1}: ${room.title}`}>
          <Door key={ri} open={doorOpen} jamKey={wrongs} label={`${ri + 1}`} code={code(ri)} />
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-muted">
                Room {ri + 1} of {a.rooms.length}
              </div>
              <h4 className="font-display text-lg font-bold break-words">{room.title}</h4>
            </div>
            <p className="flex items-start gap-2 rounded-xl border border-line bg-surface p-3 font-semibold break-words">
              {doorOpen ? <LockOpen size={18} className="mt-0.5 shrink-0 text-ok" aria-hidden /> : <Lock size={18} className="mt-0.5 shrink-0 text-saffron" aria-hidden />}
              <span>{room.q}</span>
            </p>
            <div className="grid gap-2">
              {room.options.map((o, i) => {
                const st = phase === "locked" ? (elim.has(i) ? "wrong" : undefined) : i === room.answer ? "correct" : elim.has(i) ? "wrong" : "dim";
                return (
                  <button
                    key={i}
                    type="button"
                    className="option"
                    data-state={st}
                    disabled={phase !== "locked" || elim.has(i)}
                    onClick={() => answer(i)}
                    data-testid={`er-opt-${i}`}
                    data-correct={i === room.answer ? "true" : undefined}
                  >
                    <span className="font-mono text-xs font-bold text-muted">{String.fromCharCode(65 + i)}</span>
                    <span className={`min-w-0 break-words ${elim.has(i) ? "line-through" : ""}`}>{o}</span>
                  </button>
                );
              })}
            </div>
            {phase === "open" && (
              <div className="anim-rise space-y-2 rounded-xl bg-sunken p-3 text-[15px]">
                <p>{room.explanation}</p>
                <button ref={nextRef} type="button" className="btn btn-primary" onClick={next} data-testid="er-next">
                  {last ? "Assemble the code" : "Enter the next room"} <ArrowRight size={16} aria-hidden />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {phase === "assemble" && (
        <div ref={assembleRef} tabIndex={-1} className="anim-rise space-y-3 rounded-2xl border border-saffron/50 bg-saffron-soft/40 p-3 outline-none" data-testid="er-assemble">
          <h4 className="font-display text-lg font-bold">Final door: enter the code</h4>
          <p className="text-sm text-muted">Tap the fragments in the order you found them.</p>
          <ol className="flex flex-wrap gap-2" aria-label="Code being assembled">
            {a.rooms.map((r, i) => (
              <li
                key={i}
                className={`flex min-h-[44px] min-w-[3.5rem] flex-col items-center justify-center rounded-lg border-2 px-2 text-center ${
                  i < assembled.length ? "anim-pop border-ok bg-surface" : "border-dashed border-line"
                }`}
              >
                <span className="text-[10px] font-bold uppercase text-muted">Room {i + 1}</span>
                <span className="font-mono font-bold">{i < assembled.length ? code(i) : "—"}</span>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Code fragments">
            {frags.map((r, k) =>
              assembled.includes(r) ? null : (
                <button
                  key={r}
                  type="button"
                  className="tile font-mono !text-lg"
                  data-testid={`er-frag-${k}`}
                  data-room={r}
                  data-ok={jam === r ? "false" : undefined}
                  onClick={() => tapFrag(r)}
                  aria-label={`Code fragment ${code(r)}`}
                >
                  {code(r)}
                </button>
              ),
            )}
          </div>
        </div>
      )}

      {phase === "escaped" && (
        <div className="anim-rise flex flex-col items-center gap-2 rounded-2xl bg-saffron-soft p-4 text-center" data-testid="er-escaped">
          <Trophy size={32} className="text-saffron" aria-hidden />
          <p className="font-display text-xl font-bold">You escaped!</p>
          <p className="font-mono text-lg font-bold tracking-wider break-all">{a.rooms.map((_, i) => code(i)).join(" · ")}</p>
          <p className="text-sm text-muted">
            {scored.filter(Boolean).length}/{a.rooms.length} locks opened on the first try.
          </p>
        </div>
      )}
    </div>
  );
}

/** A door that swings open in 3D to reveal the room's code fragment; shakes when the lock jams. */
function Door({ open, jamKey, label, code }: { open: boolean; jamKey: number; label: string; code: string }) {
  return (
    <div className="mx-auto w-32 shrink-0 sm:mx-0" aria-hidden>
      <div className="relative aspect-[3/4] w-full" style={{ perspective: "700px" }}>
        {/* the room behind the door */}
        <div className="absolute inset-0 grid place-items-center rounded-t-[45%] border-4 border-saffron/70 bg-[color-mix(in_oklab,var(--ink)_88%,var(--saffron))]">
          <span className={`rounded-md bg-saffron px-2 py-1 font-mono text-sm font-bold text-white transition-opacity duration-500 ${open ? "opacity-100" : "opacity-0"}`}>{code}</span>
        </div>
        {/* the door leaf */}
        <div
          key={jamKey}
          className="absolute inset-[4px] flex flex-col items-center justify-between rounded-t-[45%] border-2 border-[color-mix(in_oklab,var(--saffron)_60%,var(--ink))] bg-[linear-gradient(160deg,color-mix(in_oklab,var(--saffron)_75%,var(--surface)),var(--saffron))] py-4 shadow-lg"
          style={{
            transformOrigin: "left center",
            transform: open ? "rotateY(-80deg)" : "none",
            transition: "transform .8s cubic-bezier(.3,.8,.3,1)",
            animation: !open && jamKey > 0 ? "shake .35s" : undefined,
          }}
        >
          <span className="font-display text-2xl font-bold text-white/90">{label}</span>
          <span className="grid size-8 place-items-center rounded-full bg-white/85 text-saffron">{open ? <LockOpen size={16} /> : <Lock size={16} />}</span>
          <span className="h-1 w-10 rounded bg-white/40" />
        </div>
      </div>
    </div>
  );
}
