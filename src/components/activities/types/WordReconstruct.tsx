"use client";
/**
 * #19 Word reconstruction — rebuild the scrambled medical term from its definition by
 * tapping letter tiles (or typing). Backspace / Clear / Hint (reveals the next letter,
 * limited) and Check. A wrong check marks letters that are already in the right place
 * and allows one more try; a second miss reveals the term.
 *
 * TEST CONTRACT:
 *  - current word index: [data-testid="wr-current"] data-index=<i into a.words>.
 *  - tiles: [data-testid="wr-tile-<n>"] with data-letter="<A-Z>" and data-used="true|false".
 *  - correct: for each letter of a.words[i].word.toUpperCase() click an unused tile with that data-letter,
 *    then click [data-testid="wr-check"] -> score +1. Then [data-testid="wr-next"] for the next word.
 *  - wrong:   fill all slots in a wrong order (e.g. tiles in DOM order when that differs from the word) and
 *    click wr-check -> feedback kind "wrong".
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Delete, Eraser, Lightbulb } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi } from "../engine";

type A = ActivityOf<"wordReconstruct">;
export const total = (a: A) => a.words.length;

const MAX_TRIES = 2;

function scramble(word: string, seed: number) {
  const letters = word.split("");
  let order = shuffle(letters.map((_, i) => i), seed);
  for (let t = 1; t < 12 && order.map((i) => letters[i]).join("") === word; t++) order = shuffle(letters.map((_, i) => i), seed + t * 101);
  return order.map((i, n) => ({ id: n, ch: letters[i] }));
}

export default function WordReconstruct({ a }: { a: A }) {
  const api = useActivityApi();
  const [wi, setWi] = useState(0);
  const item = a.words[wi];
  const word = item.word.toUpperCase();
  const tiles = useMemo(() => scramble(word, api.round * 31 + wi * 7 + 5), [word, api.round, wi]);
  const [built, setBuilt] = useState<number[]>([]);
  const [hinted, setHinted] = useState(0);
  const [tries, setTries] = useState(0);
  const [status, setStatus] = useState<"build" | "correct" | "failed">("build");
  const [marks, setMarks] = useState<boolean[] | null>(null);
  const [results, setResults] = useState<boolean[]>([]);
  const wrapRef = useRef<HTMLDivElement>(null);
  const maxHints = Math.max(1, Math.floor(word.length / 3));
  const last = wi === a.words.length - 1;
  const full = built.length === word.length;
  const resolved = status !== "build";

  useEffect(() => {
    const el = wrapRef.current;
    const act = document.activeElement as HTMLElement | null;
    if (el && (!act || act === document.body)) el.focus({ preventScroll: true });
  }, [wi, status]);

  const add = (id: number) => {
    if (resolved || full || built.includes(id)) return;
    setBuilt([...built, id]);
    setMarks(null);
  };
  const removeAt = (p: number) => {
    if (resolved || p < hinted || p >= built.length) return;
    setBuilt(built.filter((_, i) => i !== p));
    setMarks(null);
  };
  const back = () => {
    if (resolved || built.length <= hinted) return;
    setBuilt(built.slice(0, -1));
    setMarks(null);
  };
  const clear = () => {
    if (resolved) return;
    setBuilt(built.slice(0, hinted));
    setMarks(null);
  };
  const hint = () => {
    if (resolved || hinted >= maxHints || hinted >= word.length - 1) return;
    const prefix = built.slice(0, hinted);
    const ch = word[hinted];
    const tile = tiles.find((t) => t.ch === ch && !prefix.includes(t.id));
    if (!tile) return;
    setBuilt([...prefix, tile.id]);
    setHinted(hinted + 1);
    setMarks(null);
    api.info(`Hint: letter ${hinted + 1} is “${ch}”. ${maxHints - hinted - 1} hint${maxHints - hinted - 1 === 1 ? "" : "s"} left for this word.`);
  };

  const resolve = (ok: boolean) => {
    const res = [...results, ok];
    setResults(res);
    setStatus(ok ? "correct" : "failed");
    api.step(res.length);
    if (last) api.complete();
  };

  const check = () => {
    if (resolved || !full) return;
    const guess = built.map((id) => tiles[id].ch).join("");
    if (guess === word) {
      api.correct(`${word} — ${item.definition}`);
      resolve(true);
      return;
    }
    const t = tries + 1;
    setTries(t);
    if (t < MAX_TRIES) {
      const m = built.map((id, i) => tiles[id].ch === word[i]);
      setMarks(m);
      const right = m.filter(Boolean).length;
      api.wrong(`“${guess}” isn't the term. ${right} letter${right === 1 ? " is" : "s are"} already in the right place (green). One more try — re-read the definition.`);
    } else {
      api.wrong(`The term was ${word} — ${item.definition}`);
      resolve(false);
    }
  };

  const next = () => {
    if (!resolved || last) return;
    setWi(wi + 1);
    setBuilt([]);
    setHinted(0);
    setTries(0);
    setMarks(null);
    setStatus("build");
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.length === 1 && /[a-z]/i.test(e.key)) {
      const ch = e.key.toUpperCase();
      const t = tiles.find((x) => x.ch === ch && !built.includes(x.id));
      if (t) {
        e.preventDefault();
        add(t.id);
      }
    } else if (e.key === "Backspace") {
      e.preventDefault();
      back();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (resolved) next();
      else check();
    }
  };

  // when the word is resolved, show the solution in the slots
  const shown: string[] = resolved ? word.split("") : built.map((id) => tiles[id].ch);

  return (
    <div
      ref={wrapRef}
      tabIndex={-1}
      onKeyDown={onKey}
      className="space-y-4 outline-none"
      data-testid="wr-current"
      data-index={wi}
      role="group"
      aria-label="Word reconstruction. Type letters or tap tiles; Backspace removes, Enter checks."
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="chip chip-coral">
          Word {wi + 1} of {a.words.length}
        </span>
        <span className="chip">{word.length} letters</span>
        <span className="ml-auto flex gap-1" aria-label={`${results.filter(Boolean).length} words rebuilt`}>
          {a.words.map((_, i) => (
            <span key={i} className={`size-2.5 rounded-full ${i < results.length ? (results[i] ? "bg-ok" : "bg-bad") : i === wi ? "bg-coral" : "bg-line"}`} aria-hidden />
          ))}
        </span>
      </div>

      <p className="rounded-2xl border border-line bg-surface p-4 text-[17px] font-semibold break-words">
        <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-muted">Definition</span>
        {item.definition}
      </p>

      {/* answer slots */}
      <div className="flex flex-wrap justify-center gap-1.5" aria-label="Your answer" role="group">
        {word.split("").map((_, p) => {
          const ch = shown[p];
          const isHint = p < hinted;
          const ok = resolved ? (status === "correct" ? "true" : undefined) : marks ? String(!!marks[p]) : undefined;
          return (
            <button
              key={p}
              type="button"
              className={`grid size-11 place-items-center rounded-lg border-2 font-display text-xl font-bold uppercase transition-all ${
                status === "failed"
                  ? "border-plum bg-plum-soft text-plum"
                  : ok === "true"
                    ? "border-ok bg-[color-mix(in_oklab,var(--ok)_14%,var(--surface))] text-ok"
                    : ok === "false"
                      ? "border-bad bg-coral-soft text-bad"
                      : isHint
                        ? "border-saffron bg-saffron-soft"
                        : ch
                          ? "border-ink/40 bg-surface"
                          : "border-dashed border-line bg-sunken/50"
              } ${ch ? "anim-pop" : ""}`}
              data-testid={`wr-slot-${p}`}
              data-ok={ok}
              onClick={() => removeAt(p)}
              aria-label={ch ? `Letter ${p + 1}: ${ch}${isHint ? " (hint)" : resolved ? "" : ". Tap to remove."}` : `Empty letter ${p + 1}`}
            >
              {ch ?? ""}
            </button>
          );
        })}
      </div>

      {!resolved && (
        <>
          <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Letter tiles">
            {tiles.map((t) => {
              const used = built.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`grid size-12 place-items-center rounded-xl border-b-4 font-display text-2xl font-bold uppercase shadow-sm transition-all ${
                    used ? "scale-90 border-line bg-sunken text-transparent" : "border-coral/60 bg-coral-soft text-ink active:translate-y-0.5"
                  }`}
                  data-testid={`wr-tile-${t.id}`}
                  data-letter={t.ch}
                  data-used={used ? "true" : "false"}
                  aria-disabled={used || full}
                  aria-label={used ? `${t.ch}, used` : `Letter ${t.ch}`}
                  onClick={() => add(t.id)}
                >
                  {t.ch}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" className="btn btn-ghost" onClick={back} disabled={built.length <= hinted} data-testid="wr-back" aria-label="Remove last letter">
              <Delete size={16} aria-hidden /> Back
            </button>
            <button type="button" className="btn btn-ghost" onClick={clear} disabled={built.length <= hinted} data-testid="wr-clear">
              <Eraser size={16} aria-hidden /> Clear
            </button>
            <button type="button" className="btn btn-ghost" onClick={hint} disabled={hinted >= maxHints || hinted >= word.length - 1} data-testid="wr-hint">
              <Lightbulb size={16} aria-hidden /> Hint ({maxHints - hinted})
            </button>
            <button type="button" className="btn btn-primary" onClick={check} disabled={!full} data-testid="wr-check">
              <Check size={16} aria-hidden /> Check
            </button>
          </div>
          {tries > 0 && <p className="text-center text-xs text-muted">{MAX_TRIES - tries} try left</p>}
        </>
      )}

      {resolved && (
        <div className="anim-rise space-y-2 rounded-xl bg-sunken p-3 text-[15px]" data-testid="wr-result" data-status={status}>
          <p>
            <strong className={status === "correct" ? "text-ok" : "text-plum"}>{status === "correct" ? "Rebuilt: " : "The term: "}</strong>
            <span className="font-display font-bold tracking-wide">{word}</span>
            {hinted > 0 && status === "correct" && <span className="text-muted"> (with {hinted} hint{hinted > 1 ? "s" : ""})</span>}
          </p>
          <p className="text-muted">{item.definition}</p>
          {!last ? (
            <button type="button" className="btn btn-primary" onClick={next} data-testid="wr-next">
              Next word <ArrowRight size={16} aria-hidden />
            </button>
          ) : (
            <p className="font-semibold">
              Rebuilt {results.filter(Boolean).length} of {a.words.length} terms.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
