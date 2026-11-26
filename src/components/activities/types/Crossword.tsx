"use client";
/**
 * #18 Medical crossword — a real, valid crossword generated from the lecture terms
 * (src/lib/crossword.ts). Type into the grid (auto-advance, arrow keys, backspace,
 * tap the active cell again or press Space to switch Across/Down), or tap a clue to
 * jump to it. "Check" scores every completed word (1 point per word, retries allowed;
 * wrong letters turn red). "Reveal word" fills the active word but scores as wrong.
 * Words that could not be fitted into the grid appear as bonus clues with a text box.
 *
 * TEST CONTRACT:
 *  - clues: [data-testid="cw-clue-<across|down>-<number>"] with data-entry=<index into a.entries> and
 *    data-status="open"|"correct"|"revealed". Clicking a clue focuses its first cell in that direction.
 *  - cells: [data-testid="cw-cell-<row>-<col>"] inputs. Typing letters auto-advances along the active word.
 *  - correct: click an open clue, page.keyboard.type(a.entries[entry].answer.toUpperCase()), click
 *    [data-testid="cw-check"] -> score +1.
 *  - wrong:   click an open clue, type different letters, click cw-check -> feedback kind "wrong"
 *    (or click [data-testid="cw-reveal"], which also counts as wrong).
 *  - bonus words: [data-testid="cw-bonus-input-<k>"] + [data-testid="cw-bonus-check-<k>"] (data-entry on the input).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, CircleCheck, Eye, ZoomIn, ZoomOut } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { generateCrossword, normalizeAnswer, type CrosswordDir } from "@/lib/crossword";
import { useActivityApi } from "../engine";

type A = ActivityOf<"crossword">;
export const total = (a: A) => a.entries.length;

type Status = "open" | "correct" | "revealed";
type CellInfo = { r: number; c: number; sol: string; across?: number; down?: number; num?: number };
const cellKey = (r: number, c: number) => `${r},${c}`;
const other = (d: CrosswordDir): CrosswordDir => (d === "across" ? "down" : "across");
const Dir = (d: CrosswordDir) => (d === "across" ? "Across" : "Down");

export default function Crossword({ a }: { a: A }) {
  const api = useActivityApi();
  const cw = useMemo(() => generateCrossword(a.entries, api.round + 1), [a.entries, api.round]);
  const words = cw.placed;
  const { cells, wordCells } = useMemo(() => {
    const m = new Map<string, CellInfo>();
    const wc: string[][] = [];
    words.forEach((w, wi) => {
      const ks: string[] = [];
      for (let i = 0; i < w.answer.length; i++) {
        const r = w.dir === "down" ? w.row + i : w.row;
        const c = w.dir === "across" ? w.col + i : w.col;
        const k = cellKey(r, c);
        const cell = m.get(k) ?? { r, c, sol: w.answer[i] };
        cell[w.dir] = wi;
        if (i === 0) cell.num = w.number;
        m.set(k, cell);
        ks.push(k);
      }
      wc.push(ks);
    });
    return { cells: m, wordCells: wc };
  }, [words]);

  const [letters, setLetters] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status[]>(() => words.map(() => "open"));
  const [flagged, setFlagged] = useState<Set<number>>(() => new Set());
  const [active, setActive] = useState<{ key: string; dir: CrosswordDir }>(() => ({ key: wordCells[0]?.[0] ?? "0,0", dir: words[0]?.dir ?? "across" }));
  /** "fit" squeezes the whole grid into view; the default keeps touch-sized (>= 44px) cells and scrolls inside the grid box */
  const [fit, setFit] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const [rootW, setRootW] = useState(0);
  const [bonus, setBonus] = useState(() => cw.unplacedEntries.map(() => ({ value: "", status: "open" as Status })));
  const refs = useRef(new Map<string, HTMLInputElement>());
  const tapOnActive = useRef(false);
  const completed = useRef(false);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    setRootW(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((es) => setRootW(es[0]?.contentRect.width ?? el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const GAP = 2;
  // clues sit beside the grid only when there is room for touch-sized cells next to them; otherwise below it
  const CLUES_W = 320;
  const twoCol = rootW >= 900 && rootW - CLUES_W - 16 >= cw.width * (44 + GAP);
  const gridW = twoCol ? rootW - CLUES_W - 16 : rootW;
  const fitCell = gridW ? Math.floor((gridW - GAP * (cw.width - 1)) / Math.max(1, cw.width)) : 44;
  const canFit = fitCell < 44;
  const cellPx = fit && canFit ? Math.max(14, fitCell) : Math.max(44, Math.min(fitCell, 48));

  const wordAt = (k: string, d: CrosswordDir) => cells.get(k)?.[d];
  const dirFor = (k: string, pref: CrosswordDir) => (wordAt(k, pref) !== undefined ? pref : other(pref));
  const locked = (k: string) => {
    const c = cells.get(k);
    if (!c) return true;
    return (c.across !== undefined && status[c.across] !== "open") || (c.down !== undefined && status[c.down] !== "open");
  };
  const activeDir = dirFor(active.key, active.dir);
  const activeWord = wordAt(active.key, activeDir);
  const activeSet = new Set(activeWord !== undefined ? wordCells[activeWord] : []);
  const label = (wi: number) => `${words[wi].number} ${Dir(words[wi].dir)}`;

  const focusCell = (k: string) => refs.current.get(k)?.focus();
  const neighbour = (k: string, d: CrosswordDir, delta: number) => {
    const c = cells.get(k);
    if (!c) return null;
    const nk = d === "down" ? cellKey(c.r + delta, c.c) : cellKey(c.r, c.c + delta);
    return cells.has(nk) ? nk : null;
  };
  /** next letter cell along an axis, jumping over blocked squares */
  const jump = (k: string, d: CrosswordDir, delta: number) => {
    const c = cells.get(k);
    if (!c) return null;
    for (let s = 1; s <= Math.max(cw.width, cw.height); s++) {
      const nk = d === "down" ? cellKey(c.r + delta * s, c.c) : cellKey(c.r, c.c + delta * s);
      if (cells.has(nk)) return nk;
    }
    return null;
  };
  const unflag = (k: string) => {
    const c = cells.get(k);
    if (!c || !flagged.size) return;
    const next = new Set(flagged);
    if (c.across !== undefined) next.delete(c.across);
    if (c.down !== undefined) next.delete(c.down);
    if (next.size !== flagged.size) setFlagged(next);
  };
  const setLetter = (k: string, ch: string) => {
    if (locked(k)) return;
    setLetters((l) => ({ ...l, [k]: ch }));
    unflag(k);
  };
  const go = (k: string, d: CrosswordDir) => {
    setActive({ key: k, dir: d });
    focusCell(k);
  };

  const typeLetter = (k: string, ch: string) => {
    const d = dirFor(k, active.key === k ? active.dir : activeDir);
    setLetter(k, ch);
    const nk = neighbour(k, d, 1);
    if (nk) go(nk, d);
    else setActive({ key: k, dir: d });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, k: string) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const d = dirFor(k, activeDir);
    if (e.key.length === 1 && /[a-z]/i.test(e.key)) {
      e.preventDefault();
      typeLetter(k, e.key.toUpperCase());
    } else if (e.key === "Backspace") {
      e.preventDefault();
      if (letters[k] && !locked(k)) setLetter(k, "");
      else {
        const pk = neighbour(k, d, -1);
        if (pk) {
          setLetter(pk, "");
          go(pk, d);
        }
      }
    } else if (e.key === "Delete") {
      e.preventDefault();
      setLetter(k, "");
    } else if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      const axis: CrosswordDir = e.key === "ArrowLeft" || e.key === "ArrowRight" ? "across" : "down";
      const delta = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
      const nk = jump(k, axis, delta);
      if (nk) go(nk, dirFor(nk, axis));
    } else if (e.key === " ") {
      e.preventDefault();
      setActive({ key: k, dir: dirFor(k, other(d)) });
    } else if (e.key === "Enter") {
      e.preventDefault();
      check();
    }
  };

  const onChange = (e: React.ChangeEvent<HTMLInputElement>, k: string) => {
    // mobile keyboards often skip keydown; work out the new character from the value
    const v = e.target.value.toUpperCase().replace(/[^A-Z]/g, "");
    const old = letters[k] ?? "";
    if (!v) return setLetter(k, "");
    // with a letter already present the value is two characters; keep the one that is new
    const ch = v.length === 1 ? v : v[0] === old ? v[v.length - 1] : v[0];
    typeLetter(k, ch);
  };

  const selectWord = (wi: number) => {
    const k = wordCells[wi][0];
    go(k, words[wi].dir);
  };

  const check = () => {
    const good: number[] = [];
    const bad: number[] = [];
    let incomplete = 0;
    words.forEach((w, wi) => {
      if (status[wi] !== "open") return;
      const ks = wordCells[wi];
      if (ks.some((k) => !letters[k])) {
        incomplete++;
        return;
      }
      if (ks.map((k) => letters[k]).join("") === w.answer) good.push(wi);
      else bad.push(wi);
    });
    if (!good.length && !bad.length) {
      api.info(incomplete ? "Fill in at least one whole word, then press Check." : "Every word in the grid is already checked.");
      return;
    }
    if (good.length) setStatus((s) => s.map((x, i) => (good.includes(i) ? "correct" : x)));
    setFlagged(new Set(bad));
    good.forEach((wi) => api.correct(`${label(wi)}: ${words[wi].answer} — ${words[wi].clue}`));
    if (bad.length)
      api.wrong(
        `${good.length ? `${good.length} word${good.length > 1 ? "s" : ""} correct. ` : ""}${bad.map(label).join(", ")} ${bad.length > 1 ? "are" : "is"} not right yet — wrong letters are marked red. Re-read the clue${bad.length > 1 ? "s" : ""} (${bad
          .map((wi) => `“${words[wi].clue}”`)
          .join("; ")}) and try again.`,
      );
  };

  const reveal = () => {
    if (activeWord === undefined || status[activeWord] !== "open") return;
    const w = words[activeWord];
    setLetters((l) => {
      const n = { ...l };
      wordCells[activeWord].forEach((k, i) => (n[k] = w.answer[i]));
      return n;
    });
    setStatus((s) => s.map((x, i) => (i === activeWord ? "revealed" : x)));
    const f = new Set(flagged);
    f.delete(activeWord);
    setFlagged(f);
    api.wrong(`Revealed ${label(activeWord)}: ${w.answer} — ${w.clue}. Revealed words don't score.`);
  };

  const checkBonus = (k: number) => {
    const entry = a.entries[cw.unplacedEntries[k]];
    const ans = normalizeAnswer(entry.answer);
    const guess = normalizeAnswer(bonus[k].value);
    if (!guess) return api.info("Type your answer in the box first.");
    if (guess === ans) {
      setBonus((b) => b.map((x, i) => (i === k ? { ...x, status: "correct" } : x)));
      api.correct(`Bonus: ${ans} — ${entry.clue}`);
    } else api.wrong(`“${guess}” isn't it. Hint: ${ans.length} letters, starting with “${ans[0]}”. Clue: ${entry.clue}`);
  };
  const revealBonus = (k: number) => {
    const entry = a.entries[cw.unplacedEntries[k]];
    const ans = normalizeAnswer(entry.answer);
    setBonus((b) => b.map((x, i) => (i === k ? { value: ans, status: "revealed" } : x)));
    api.wrong(`Bonus answer: ${ans} — ${entry.clue}. Revealed words don't score.`);
  };

  const resolved = status.filter((s) => s !== "open").length + bonus.filter((b) => b.status !== "open").length;
  const totalWords = words.length + bonus.length;
  useEffect(() => {
    api.step(resolved);
    if (resolved === totalWords && totalWords > 0 && !completed.current) {
      completed.current = true;
      api.complete();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolved, totalWords]);

  const across = words.map((w, wi) => ({ w, wi })).filter((x) => x.w.dir === "across");
  const down = words.map((w, wi) => ({ w, wi })).filter((x) => x.w.dir === "down");
  const aw = activeWord !== undefined ? words[activeWord] : undefined;

  return (
    <div className="space-y-4" ref={rootRef}>
      <div className="grid gap-4" style={{ gridTemplateColumns: twoCol ? `minmax(0,1fr) ${CLUES_W}px` : "minmax(0,1fr)" }}>
        <div className="min-w-0 space-y-2">
          <div className="flex min-h-[44px] items-start gap-2 rounded-xl bg-plum-soft px-3 py-2 text-sm" data-testid="cw-active-clue" aria-live="off">
            {aw && (
              <>
                <span className="shrink-0 font-mono font-bold text-plum">
                  {aw.number} {Dir(aw.dir)}
                </span>
                <span className="min-w-0 break-words">
                  {aw.clue} <span className="text-muted">({aw.answer.length})</span>
                </span>
              </>
            )}
          </div>
          <div className="max-w-full overflow-x-auto overscroll-x-contain pb-1" data-testid="cw-grid-wrap" data-cell={cellPx}>
            <div
              role="group"
              aria-label={`Crossword grid, ${cw.width} by ${cw.height}`}
              className="grid"
              style={{ gridTemplateColumns: `repeat(${cw.width}, ${cellPx}px)`, gridAutoRows: `${cellPx}px`, gap: GAP, width: "max-content" }}
            >
              {Array.from({ length: cw.height }, (_, r) =>
                Array.from({ length: cw.width }, (_, c) => {
                  const k = cellKey(r, c);
                  const cell = cells.get(k);
                  if (!cell) return <div key={k} aria-hidden />;
                  const isLocked = locked(k);
                  const revealedCell = (cell.across !== undefined && status[cell.across] === "revealed") || (cell.down !== undefined && status[cell.down] === "revealed");
                  const wrongLetter =
                    !isLocked && !!letters[k] && letters[k] !== cell.sol && ((cell.across !== undefined && flagged.has(cell.across)) || (cell.down !== undefined && flagged.has(cell.down)));
                  const isActive = active.key === k;
                  const inWord = activeSet.has(k);
                  const wi = cell.across ?? cell.down!;
                  const pos = wordCells[wi].indexOf(k) + 1;
                  return (
                    <div key={k} className="relative">
                      {cell.num !== undefined && (
                        <span className="pointer-events-none absolute left-[2px] top-0 z-10 font-mono leading-tight text-muted" style={{ fontSize: cellPx < 30 ? 8 : 10 }} aria-hidden>
                          {cell.num}
                        </span>
                      )}
                      <input
                        ref={(el) => {
                          if (el) refs.current.set(k, el);
                          else refs.current.delete(k);
                        }}
                        style={{ fontSize: Math.round(cellPx * 0.45) }}
                        className={`block h-full w-full min-w-0 rounded-[4px] border p-0 text-center font-mono font-bold uppercase caret-transparent outline-none transition-colors ${
                          wrongLetter
                            ? "border-bad bg-coral-soft text-bad"
                            : isLocked
                              ? revealedCell
                                ? "border-plum/50 bg-plum-soft text-plum"
                                : "border-ok/60 bg-[color-mix(in_oklab,var(--ok)_14%,var(--surface))] text-ok"
                              : inWord
                                ? "border-teal/50 bg-teal-soft text-ink"
                                : "border-line bg-surface text-ink"
                        } ${isActive ? "ring-2 ring-teal ring-offset-1 ring-offset-surface" : ""}`}
                        value={letters[k] ?? ""}
                        readOnly={isLocked}
                        onChange={(e) => onChange(e, k)}
                        onKeyDown={(e) => onKeyDown(e, k)}
                        onPointerDown={() => {
                          tapOnActive.current = active.key === k && document.activeElement === refs.current.get(k);
                        }}
                        onClick={() => {
                          if (tapOnActive.current) setActive({ key: k, dir: dirFor(k, other(activeDir)) });
                          tapOnActive.current = false;
                        }}
                        onFocus={(e) => {
                          e.target.select();
                          setActive((p) => (p.key === k ? p : { key: k, dir: dirFor(k, p.dir) }));
                        }}
                        inputMode="text"
                        autoCapitalize="characters"
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        maxLength={2}
                        data-testid={`cw-cell-${r}-${c}`}
                        data-ok={isLocked ? "true" : wrongLetter ? "false" : undefined}
                        aria-label={`${label(wi)}, letter ${pos} of ${words[wi].answer.length}${cell.across !== undefined && cell.down !== undefined ? " (crossing)" : ""}${isLocked ? ", solved" : ""}`}
                      />
                    </div>
                  );
                }),
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={check} data-testid="cw-check">
              <Check size={16} aria-hidden /> Check
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={reveal}
              disabled={activeWord === undefined || status[activeWord] !== "open"}
              data-testid="cw-reveal"
              aria-label={aw ? `Reveal ${aw.number} ${Dir(aw.dir)} (counts as wrong)` : "Reveal word"}
            >
              <Eye size={16} aria-hidden /> Reveal word
            </button>
            {canFit && (
              <button type="button" className="btn btn-ghost" onClick={() => setFit((z) => !z)} aria-pressed={fit} data-testid="cw-fit">
                {fit ? <ZoomIn size={16} aria-hidden /> : <ZoomOut size={16} aria-hidden />} {fit ? "Bigger cells" : "See whole grid"}
              </button>
            )}
          </div>
          <p className="text-xs text-muted">
            Tap a cell twice (or press Space) to switch between Across and Down. Arrow keys move; Enter checks.{canFit && !fit ? " Swipe the grid sideways to see all of it." : ""}
          </p>
        </div>

        <div className={`grid min-w-0 gap-3 ${twoCol ? "" : "sm:grid-cols-2"}`}>
          {[
            ["Across", across],
            ["Down", down],
          ].map(([title, list]) => (
            <div key={title as string} className="min-w-0">
              <h4 className="mb-1 text-sm font-bold">{title as string}</h4>
              <ul className="space-y-1">
                {(list as { w: (typeof words)[number]; wi: number }[]).map(({ w, wi }) => (
                  <li key={wi}>
                    <button
                      type="button"
                      className={`flex min-h-[44px] w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors ${
                        activeWord === wi ? "bg-plum-soft" : "hover:bg-sunken"
                      } ${status[wi] !== "open" ? "text-muted" : ""}`}
                      onClick={() => selectWord(wi)}
                      data-testid={`cw-clue-${w.dir}-${w.number}`}
                      data-entry={w.entry}
                      data-status={status[wi]}
                      data-row={w.row}
                      data-col={w.col}
                      data-len={w.answer.length}
                      aria-label={`${w.number} ${Dir(w.dir)}: ${w.clue}, ${w.answer.length} letters${status[wi] === "correct" ? ", solved" : status[wi] === "revealed" ? ", revealed" : ""}`}
                    >
                      <span className="w-6 shrink-0 font-mono font-bold">{w.number}</span>
                      <span className={`min-w-0 flex-1 break-words ${status[wi] !== "open" ? "line-through decoration-1" : ""}`}>
                        {w.clue} <span className="text-muted">({w.answer.length})</span>
                      </span>
                      {status[wi] === "correct" && <CircleCheck size={16} className="mt-0.5 shrink-0 text-ok" aria-hidden />}
                      {status[wi] === "revealed" && <Eye size={16} className="mt-0.5 shrink-0 text-plum" aria-hidden />}
                      {flagged.has(wi) && <span className="mt-0.5 shrink-0 text-xs font-bold text-bad">✗</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {bonus.length > 0 && (
        <div className="rounded-2xl border border-dashed border-plum/50 bg-plum-soft/40 p-3" data-testid="cw-bonus">
          <h4 className="text-sm font-bold">Bonus clues</h4>
          <p className="mb-2 text-xs text-muted">These terms didn&apos;t fit into the grid — answer them here.</p>
          <ul className="space-y-3">
            {bonus.map((b, k) => {
              const entry = a.entries[cw.unplacedEntries[k]];
              const len = normalizeAnswer(entry.answer).length;
              return (
                <li key={k} className="space-y-1.5">
                  <label htmlFor={`${a.id}-bonus-${k}`} className="block break-words text-sm">
                    <span className="font-bold">B{k + 1}.</span> {entry.clue} <span className="text-muted">({len})</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      id={`${a.id}-bonus-${k}`}
                      className={`input min-w-0 flex-1 basis-40 font-mono uppercase ${b.status === "correct" ? "!border-ok text-ok" : b.status === "revealed" ? "!border-plum text-plum" : ""}`}
                      value={b.value}
                      maxLength={20}
                      readOnly={b.status !== "open"}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      onChange={(e) => {
                        const v = e.target.value;
                        setBonus((all) => all.map((x, i) => (i === k ? { ...x, value: v } : x)));
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          if (b.status === "open") checkBonus(k);
                        }
                      }}
                      data-testid={`cw-bonus-input-${k}`}
                      data-entry={cw.unplacedEntries[k]}
                      data-status={b.status}
                    />
                    {b.status === "open" ? (
                      <>
                        <button type="button" className="btn btn-primary" onClick={() => checkBonus(k)} data-testid={`cw-bonus-check-${k}`}>
                          <Check size={16} aria-hidden /> Check
                        </button>
                        <button type="button" className="btn btn-ghost" onClick={() => revealBonus(k)} data-testid={`cw-bonus-reveal-${k}`} aria-label={`Reveal bonus ${k + 1} (counts as wrong)`}>
                          <Eye size={16} aria-hidden />
                        </button>
                      </>
                    ) : (
                      <span className={`chip ${b.status === "correct" ? "chip-teal" : "chip-plum"}`}>{b.status === "correct" ? "Solved" : "Revealed"}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
