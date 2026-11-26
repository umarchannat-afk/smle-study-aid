"use client";
/**
 * #21 Misconception hunter — a stack of statement cards. Decide True or False with the
 * buttons, by swiping the card (right = True, left = False) or with the keyboard
 * (T / F or → / ←). Every card then explains why; false statements are misconceptions
 * to bust.
 *
 * TEST CONTRACT:
 *  - [data-testid="tf-true"] and [data-testid="tf-false"]; the right one carries data-correct="true".
 *  - correct: click the enabled button with data-correct="true" -> score +1; then [data-testid="tf-next"].
 *  - wrong:   click the enabled tf-true/tf-false button without data-correct -> feedback kind "wrong".
 *  - the card is [data-testid="tf-card"] (swipe with pointer events; keys T/F while it has focus).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, ShieldCheck, X } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi } from "../engine";

type A = ActivityOf<"trueFalse">;
export const total = (a: A) => a.statements.length;

const SWIPE = 80;
const reducedMotion = () =>
  typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduce");

export default function TrueFalse({ a }: { a: A }) {
  const api = useActivityApi();
  const order = useMemo(() => shuffle(a.statements.map((_, i) => i), api.round + 21), [a.statements, api.round]);
  const [pos, setPos] = useState(0);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [results, setResults] = useState<{ i: number; ok: boolean; said: boolean }[]>([]);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState<0 | 1 | -1>(0);
  const [snap, setSnap] = useState(false);
  const drag = useRef<{ id: number; x: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const s = a.statements[order[pos]];
  const answered = answer !== null;
  const last = pos === order.length - 1;
  const falseCount = a.statements.filter((x) => !x.isTrue).length;
  const busted = results.filter((r) => r.ok && !a.statements[r.i].isTrue).length;

  useEffect(() => {
    if (answered) nextRef.current?.focus({ preventScroll: true });
    else if (pos > 0) cardRef.current?.focus({ preventScroll: true });
  }, [answered, pos]);

  const decide = (v: boolean) => {
    if (answered || leaving) return;
    setAnswer(v);
    setDx(0);
    const ok = v === s.isTrue;
    const res = [...results, { i: order[pos], ok, said: v }];
    setResults(res);
    if (ok) api.correct(s.isTrue ? `Correct — this one is TRUE. ${s.why}` : `Misconception busted! This is FALSE. ${s.why}`);
    else api.wrong(s.isTrue ? `Careful — this statement is actually TRUE. ${s.why}` : `That's the misconception — the statement is FALSE. ${s.why}`);
    api.step(res.length);
    if (last) api.complete();
  };

  const advance = () => {
    // jump the (now off-screen) card back to the centre without animating it across
    setSnap(true);
    setPos((p) => p + 1);
    setAnswer(null);
    setLeaving(0);
    setDx(0);
    requestAnimationFrame(() => requestAnimationFrame(() => setSnap(false)));
  };
  const next = () => {
    if (!answered || last || leaving) return;
    if (reducedMotion()) return advance();
    setLeaving(answer ? 1 : -1);
    setTimeout(advance, 260);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (!answered && (k === "t" || e.key === "ArrowRight")) {
      e.preventDefault();
      decide(true);
    } else if (!answered && (k === "f" || e.key === "ArrowLeft")) {
      e.preventDefault();
      decide(false);
    } else if (answered && (k === "n" || (e.key === "Enter" && e.target === cardRef.current))) {
      e.preventDefault();
      next();
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (answered || leaving || (e.pointerType === "mouse" && e.button !== 0)) return;
    drag.current = { id: e.pointerId, x: e.clientX };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.id !== e.pointerId) return;
    setDx(e.clientX - drag.current.x);
  };
  const endDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    if (!drag.current || drag.current.id !== e.pointerId) return;
    const d = e.clientX - drag.current.x;
    drag.current = null;
    setDragging(false);
    if (!cancelled && Math.abs(d) > SWIPE) decide(d > 0);
    else setDx(0);
  };

  const tilt = Math.max(-1, Math.min(1, dx / 120));
  const transform = leaving ? `translateX(${leaving * 130}%) rotate(${leaving * 16}deg)` : `translateX(${dx}px) rotate(${dx / 16}deg)`;
  const remaining = order.length - pos - 1;

  return (
    <div className="space-y-4" onKeyDown={onKey}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="chip chip-teal">
          Card {pos + 1} of {order.length}
        </span>
        <span className="chip" data-testid="tf-busted">
          <ShieldCheck size={13} aria-hidden /> Misconceptions busted {busted}/{falseCount}
        </span>
      </div>

      <div className="relative mx-auto w-full max-w-xl overflow-hidden px-1 pb-5 pt-1">
        {/* the rest of the deck */}
        {remaining > 1 && <div className="absolute inset-x-6 bottom-0 top-5 rounded-2xl border border-line bg-sunken" aria-hidden />}
        {remaining > 0 && <div className="absolute inset-x-3 bottom-2.5 top-3 rounded-2xl border border-line bg-surface" aria-hidden />}

        <div
          ref={cardRef}
          tabIndex={0}
          role="group"
          aria-roledescription="statement card"
          aria-label={`Statement ${pos + 1}: ${s.text}. ${answered ? "Answered." : "Press T for true or F for false, or swipe right for true, left for false."}`}
          data-testid="tf-card"
          data-answered={answered}
          className={`relative min-h-[200px] cursor-grab select-none rounded-2xl border-2 bg-surface p-5 shadow-md active:cursor-grabbing ${
            answered ? (answer === s.isTrue ? "border-ok" : "border-bad") : "border-line"
          }`}
          style={{ transform, transition: dragging || snap ? "none" : "transform .26s cubic-bezier(.2,.8,.3,1), border-color .2s", touchAction: "pan-y" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endDrag(e)}
          onPointerCancel={(e) => endDrag(e, true)}
        >
          {!answered && (
            <>
              <span className="pointer-events-none absolute left-3 top-3 rounded-lg border-2 border-bad px-2 py-0.5 font-display text-sm font-bold text-bad" style={{ opacity: Math.max(0, -tilt) }} aria-hidden>
                FALSE
              </span>
              <span className="pointer-events-none absolute right-3 top-3 rounded-lg border-2 border-ok px-2 py-0.5 font-display text-sm font-bold text-ok" style={{ opacity: Math.max(0, tilt) }} aria-hidden>
                TRUE
              </span>
            </>
          )}
          <p key={pos} className="anim-pop pt-6 text-center font-display text-xl font-bold leading-snug break-words">
            {s.text}
          </p>
          {answered && (
            <div className="anim-rise mt-4 space-y-1 rounded-xl bg-sunken p-3 text-[15px]" data-testid="tf-why">
              <p className="font-bold">
                <span className={s.isTrue ? "text-ok" : "text-coral"}>{s.isTrue ? "TRUE" : "FALSE — misconception"}</span>
                <span className="text-muted"> · you said {answer ? "true" : "false"}</span>
              </p>
              <p>{s.why}</p>
            </div>
          )}
          {!answered && <p className="mt-6 text-center text-xs text-muted">← swipe false · swipe true →</p>}
        </div>
      </div>

      {!answered ? (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            className="btn !min-h-[52px] !border-2 !border-bad/50 bg-coral-soft text-bad"
            onClick={() => decide(false)}
            data-testid="tf-false"
            data-correct={!s.isTrue ? "true" : undefined}
            aria-label="False (key F)"
          >
            <X size={18} aria-hidden /> False
          </button>
          <button
            type="button"
            className="btn !min-h-[52px] !border-2 !border-ok/50 bg-[color-mix(in_oklab,var(--ok)_14%,var(--surface))] text-ok"
            onClick={() => decide(true)}
            data-testid="tf-true"
            data-correct={s.isTrue ? "true" : undefined}
            aria-label="True (key T)"
          >
            <Check size={18} aria-hidden /> True
          </button>
        </div>
      ) : !last ? (
        <button ref={nextRef} type="button" className="btn btn-primary w-full sm:w-auto" onClick={next} data-testid="tf-next">
          Next card <ArrowRight size={16} aria-hidden />
        </button>
      ) : (
        <div className="anim-rise rounded-xl bg-sunken p-3" data-testid="tf-summary">
          <p className="mb-2 font-semibold">
            {results.filter((r) => r.ok).length}/{order.length} correct · {busted} of {falseCount} misconceptions busted
          </p>
          <ul className="space-y-1.5 text-sm">
            {results.map((r) => (
              <li key={r.i} className="flex items-start gap-2 break-words">
                {r.ok ? <Check size={15} className="mt-0.5 shrink-0 text-ok" aria-label="correct" /> : <X size={15} className="mt-0.5 shrink-0 text-bad" aria-label="wrong" />}
                <span>
                  <strong>{a.statements[r.i].isTrue ? "True" : "False"}:</strong> {a.statements[r.i].text}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
