"use client";
/**
 * #20 Fill-in-the-blank — complete each lecture sentence. Either tap a word chip (it
 * drops into the blank) or switch to "Type it" and type the term, with auto-complete
 * suggestions from the lecture vocabulary. One attempt per sentence.
 *
 * TEST CONTRACT:
 *  - chips (choose mode, default): [data-testid="fb-opt-<k>"], the right one has data-correct="true".
 *  - correct: click the [data-correct="true"] chip -> score +1; then [data-testid="fb-next"].
 *  - wrong:   click a fb-opt-* chip without data-correct -> feedback kind "wrong".
 *  - type mode: [data-testid="fb-mode-type"], [data-testid="fb-input"], [data-testid="fb-submit"].
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Keyboard, MousePointerClick, Send } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { useLecture } from "../../lecture/context";
import { shuffle, useActivityApi } from "../engine";

type A = ActivityOf<"fillBlank">;
export const total = (a: A) => a.items.length;

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function lev(x: string, y: string) {
  const d = Array.from({ length: x.length + 1 }, (_, i) => [i, ...Array(y.length).fill(0)]);
  for (let j = 1; j <= y.length; j++) d[0][j] = j;
  for (let i = 1; i <= x.length; i++)
    for (let j = 1; j <= y.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
  return d[x.length][y.length];
}

function uniqueBy(list: string[]) {
  const seen = new Set<string>();
  return list.filter((s) => {
    const k = norm(s);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export default function FillBlank({ a }: { a: A }) {
  const api = useActivityApi();
  const { keywords } = useLecture();
  const [i, setI] = useState(0);
  const item = a.items[i];
  const choices = useMemo(() => shuffle(uniqueBy([...item.options, item.answer]), api.round * 13 + i + 3), [item, api.round, i]);
  const vocab = useMemo(() => uniqueBy([...a.items.flatMap((x) => [...x.options, x.answer]), ...keywords.map((k) => k.term)]), [a.items, keywords]);
  const [mode, setMode] = useState<"choose" | "type">("choose");
  const [typed, setTyped] = useState("");
  const [given, setGiven] = useState<string | null>(null);
  const [status, setStatus] = useState<"ask" | "correct" | "wrong">("ask");
  const [results, setResults] = useState<boolean[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const last = i === a.items.length - 1;
  const full = item.sentence.replace(/_{3,}/g, item.answer);

  useEffect(() => {
    if (status !== "ask") nextRef.current?.focus({ preventScroll: true });
  }, [status]);

  const suggestions = useMemo(() => {
    const t = norm(typed);
    if (!t || status !== "ask") return [];
    return vocab
      .filter((v) => norm(v).includes(t) && norm(v) !== t)
      .sort((x, y) => Number(!norm(y).startsWith(t)) - Number(!norm(x).startsWith(t)) || x.length - y.length)
      .slice(0, 6);
  }, [typed, vocab, status]);

  const submit = (value: string) => {
    if (status !== "ask" || !value.trim()) return;
    const v = norm(value);
    const ans = norm(item.answer);
    const exact = v === ans;
    const close = !exact && ans.length >= 6 && lev(v, ans) <= 1;
    const ok = exact || close;
    setGiven(value.trim());
    setStatus(ok ? "correct" : "wrong");
    const res = [...results, ok];
    setResults(res);
    if (ok) api.correct(`${close ? `Close enough — it's spelled “${item.answer}”. ` : ""}“${full}”`);
    else api.wrong(`“${value.trim()}” doesn't fit here. The missing term is “${item.answer}”: “${full}”`);
    api.step(res.length);
    if (last) api.complete();
  };

  const next = () => {
    if (status === "ask" || last) return;
    setI(i + 1);
    setTyped("");
    setGiven(null);
    setStatus("ask");
  };

  const parts = item.sentence.split(/_{3,}/);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="chip chip-saffron">
          Sentence {i + 1} of {a.items.length}
        </span>
        <div className="ml-auto inline-flex rounded-xl border border-line p-0.5" role="group" aria-label="Answer mode">
          <button
            type="button"
            className={`btn !min-h-[44px] !rounded-[10px] !px-3 ${mode === "choose" ? "bg-sunken" : "bg-transparent text-muted"}`}
            aria-pressed={mode === "choose"}
            onClick={() => setMode("choose")}
            data-testid="fb-mode-choose"
          >
            <MousePointerClick size={15} aria-hidden /> Choose
          </button>
          <button
            type="button"
            className={`btn !min-h-[44px] !rounded-[10px] !px-3 ${mode === "type" ? "bg-sunken" : "bg-transparent text-muted"}`}
            aria-pressed={mode === "type"}
            onClick={() => {
              setMode("type");
              setTimeout(() => inputRef.current?.focus(), 0);
            }}
            data-testid="fb-mode-type"
          >
            <Keyboard size={15} aria-hidden /> Type it
          </button>
        </div>
      </div>

      <p className="rounded-2xl border border-line bg-surface p-4 text-[17px] leading-loose break-words" data-testid="fb-sentence">
        {parts.map((p, k) => (
          <span key={k}>
            {p}
            {k < parts.length - 1 && (
              <span
                data-testid="fb-blank"
                className={`mx-1 inline-flex min-h-[2rem] min-w-[6rem] max-w-full flex-wrap items-center justify-center gap-1 rounded-lg border-2 px-2 align-middle font-bold leading-snug ${
                  status === "ask"
                    ? "border-dashed border-saffron bg-saffron-soft/50 text-muted"
                    : status === "correct"
                      ? "anim-pop border-ok bg-[color-mix(in_oklab,var(--ok)_14%,var(--surface))] text-ok"
                      : "anim-pop border-bad bg-coral-soft"
                }`}
              >
                {status === "ask" ? (
                  mode === "type" && typed ? <span className="text-ink">{typed}</span> : "?"
                ) : status === "correct" ? (
                  item.answer
                ) : (
                  <>
                    <span className="text-bad line-through">{given}</span>
                    <span className="text-ok">{item.answer}</span>
                  </>
                )}
              </span>
            )}
          </span>
        ))}
      </p>

      {status === "ask" && mode === "choose" && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Word choices">
          {choices.map((c, k) => (
            <button
              key={c}
              type="button"
              className="tile max-w-full break-words"
              onClick={() => submit(c)}
              data-testid={`fb-opt-${k}`}
              data-correct={norm(c) === norm(item.answer) ? "true" : undefined}
              aria-label={`Fill the blank with ${c}`}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {status === "ask" && mode === "type" && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit(typed);
          }}
        >
          <label htmlFor={`${a.id}-fb-input`} className="sr-only">
            Type the missing term
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              ref={inputRef}
              id={`${a.id}-fb-input`}
              className="input min-w-0 flex-1 basis-48"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Type the missing term…"
              autoComplete="off"
              spellCheck={false}
              data-testid="fb-input"
              aria-autocomplete="list"
              aria-controls={`${a.id}-fb-sugg`}
            />
            <button type="submit" className="btn btn-primary" disabled={!typed.trim()} data-testid="fb-submit">
              <Send size={16} aria-hidden /> Submit
            </button>
          </div>
          {suggestions.length > 0 && (
            <ul id={`${a.id}-fb-sugg`} className="flex flex-wrap gap-1.5" aria-label="Suggestions">
              {suggestions.map((s, k) => (
                <li key={s}>
                  <button
                    type="button"
                    className="tile !min-h-[44px] text-sm"
                    onClick={() => {
                      setTyped(s);
                      inputRef.current?.focus();
                    }}
                    data-testid={`fb-sugg-${k}`}
                  >
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>
      )}

      {status !== "ask" && (
        <div className="anim-rise flex flex-wrap items-center gap-3">
          {!last ? (
            <button ref={nextRef} type="button" className="btn btn-primary" onClick={next} data-testid="fb-next">
              Next sentence <ArrowRight size={16} aria-hidden />
            </button>
          ) : (
            <p className="font-semibold" data-testid="fb-summary">
              {results.filter(Boolean).length} of {a.items.length} sentences completed correctly.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
