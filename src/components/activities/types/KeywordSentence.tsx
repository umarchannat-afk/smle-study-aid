"use client";
/**
 * #8 Keyword-to-sentence matching — two columns (keywords | lecture sentences). Tap a keyword, then the
 * sentence it belongs to (either order works). Correct links lock and a coloured connector is drawn between
 * them; wrong links flash. A keyword linked correctly on its first try scores.
 *
 * TEST CONTRACT: after Start, keywords are [data-testid="ks-kw-<i>"] and sentences [data-testid="ks-sen-<i>"],
 * both indexed by pair (data-locked="true|false"). Correct action: click ks-kw-<i> then ks-sen-<i>.
 * Incorrect action: click ks-kw-<i> then ks-sen-<j> for a pair j with a different sentence.
 */
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link2 } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { shuffle, useActivityApi } from "../engine";
import { ACCENTS, KitStyles, norm, useSafeTimeout } from "../part1-kit";
import { useLocale } from "@/components/i18n/LocaleProvider";

type A = ActivityOf<"keywordSentence">;

export const total = (a: A) => a.pairs.length;

type Line = { key: string; d: string; color: string; x1: number; y1: number; x2: number; y2: number };

/** a sentence that literally contains its own keyword would be a giveaway: blank it out until linked */
function maskKeyword(sentence: string, keyword: string) {
  const k = keyword.trim();
  if (k.length < 3) return sentence;
  return sentence.replace(new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "▢▢▢");
}

export default function KeywordSentence({ a }: { a: A }) {
  const api = useActivityApi();
  const { t: tr } = useLocale();
  const n = a.pairs.length;
  const kwOrder = useMemo(() => shuffle(a.pairs.map((_, i) => i), api.round + 13), [a.pairs, api.round]);
  const senOrder = useMemo(() => {
    let s = shuffle(a.pairs.map((_, i) => i), api.round + 37);
    // never line the columns up row-for-row
    if (s.every((v, i) => v === kwOrder[i])) s = [...s.slice(1), s[0]];
    return s;
  }, [a.pairs, api.round, kwOrder]);

  // keyword index -> { sentence index, colour slot }
  const [links, setLinks] = useState<Record<number, { sen: number; c: number }>>({});
  const [missed, setMissed] = useState<Set<number>>(new Set());
  const [selKw, setSelKw] = useState<number | null>(null);
  const [selSen, setSelSen] = useState<number | null>(null);
  const [flash, setFlash] = useState<{ kw: number; sen: number } | null>(null);
  const later = useSafeTimeout();
  const lockedSen = new Set(Object.values(links).map((l) => l.sen));
  const count = Object.keys(links).length;
  const done = count === n;

  const boxRef = useRef<HTMLDivElement>(null);
  const kwRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const senRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const [lines, setLines] = useState<Line[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => {
      const b = box.getBoundingClientRect();
      const rtl = getComputedStyle(box).direction === "rtl"; // keywords sit on the right in Arabic
      const out: Line[] = [];
      for (const [k, l] of Object.entries(links)) {
        const ke = kwRefs.current.get(Number(k));
        const se = senRefs.current.get(l.sen);
        if (!ke || !se) continue;
        const r1 = ke.getBoundingClientRect();
        const r2 = se.getBoundingClientRect();
        const x1 = (rtl ? r1.left : r1.right) - b.left;
        const y1 = r1.top + r1.height / 2 - b.top;
        const x2 = (rtl ? r2.right : r2.left) - b.left;
        const y2 = r2.top + r2.height / 2 - b.top;
        const mx = (x1 + x2) / 2;
        out.push({ key: k, d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`, color: ACCENTS[l.c % ACCENTS.length], x1, y1, x2, y2 });
      }
      setLines(out);
      setSize({ w: b.width, h: b.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [links]);

  const attempt = (k: number, s: number) => {
    setSelKw(null);
    setSelSen(null);
    const ok = k === s || norm(a.pairs[k].sentence) === norm(a.pairs[s].sentence);
    const kw = a.pairs[k].keyword;
    if (ok) {
      const next = { ...links, [k]: { sen: s, c: count } };
      setLinks(next);
      if (missed.has(k)) api.info(tr("Linked “{kw}” — no point this time because it was mismatched earlier.").replace("{kw}", String(kw)));
      else api.correct(tr("Linked: “{kw}” — {s}").replace("{kw}", String(kw)).replace("{s}", String(a.pairs[s].sentence)));
      const c = Object.keys(next).length;
      api.step(c);
      if (c === n) api.complete();
    } else {
      setMissed((m) => new Set(m).add(k));
      setFlash({ kw: k, sen: s });
      later(() => setFlash(null), 650);
      api.wrong(tr("“{kw}” doesn't fit that sentence — it describes a different term. Look for the words that define {kw}.").replaceAll("{kw}", String(kw)));
      api.step(count);
    }
  };

  const tapKw = (k: number) => {
    if (links[k] || done) return;
    if (selSen !== null) return attempt(k, selSen);
    setSelKw(selKw === k ? null : k);
  };
  const tapSen = (s: number) => {
    if (lockedSen.has(s) || done) return;
    if (selKw !== null) return attempt(selKw, s);
    setSelSen(selSen === s ? null : s);
  };

  const colorOfKw = (k: number) => (links[k] ? ACCENTS[links[k].c % ACCENTS.length] : undefined);
  const colorOfSen = (s: number) => {
    const e = Object.entries(links).find(([, l]) => l.sen === s);
    return e ? ACCENTS[e[1].c % ACCENTS.length] : undefined;
  };
  const badgeOfSen = (s: number) => {
    const e = Object.entries(links).find(([, l]) => l.sen === s);
    return e ? e[1].c + 1 : null;
  };

  return (
    <div className="space-y-3" data-phase={done ? "done" : "matching"}>
      <KitStyles />
      <p className="flex items-center gap-1.5 text-sm text-muted">
        <Link2 size={15} className="text-saffron" aria-hidden />
        {selKw !== null ? (
          <span>
            {tr("Now tap the sentence for")} <strong className="text-ink">“{a.pairs[selKw].keyword}”</strong>.
          </span>
        ) : selSen !== null ? (
          <span>{tr("Now tap the keyword this sentence belongs to.")}</span>
        ) : (
          <span>
            {tr("Linked {c}/{n}. Tap a keyword, then its sentence.").replace("{c}", String(count)).replace("{n}", String(n))}
          </span>
        )}
      </p>
      <div ref={boxRef} className="relative grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-x-6 sm:gap-x-14" data-testid="ks-board">
        <svg className="pointer-events-none absolute inset-0 overflow-visible" width={size.w} height={size.h} aria-hidden>
          {lines.map((l) => (
            <g key={l.key}>
              <path d={l.d} pathLength={1} fill="none" stroke={l.color} strokeWidth="3" strokeLinecap="round" className="kit-draw" />
              <circle cx={l.x1} cy={l.y1} r="4" fill={l.color} />
              <circle cx={l.x2} cy={l.y2} r="4" fill={l.color} />
            </g>
          ))}
        </svg>
        <div className="flex flex-col justify-around gap-2" role="group" aria-label={tr("Keywords")}>
          {kwOrder.map((k) => {
            const c = colorOfKw(k);
            const isFlash = flash?.kw === k;
            return (
              <button
                key={k}
                ref={(el) => {
                  if (el) kwRefs.current.set(k, el);
                  else kwRefs.current.delete(k);
                }}
                type="button"
                onClick={() => tapKw(k)}
                disabled={!!links[k]}
                aria-pressed={selKw === k}
                data-testid={`ks-kw-${k}`}
                data-locked={links[k] ? "true" : "false"}
                data-missed={missed.has(k) ? "true" : "false"}
                className={`tile relative !px-2.5 !text-left text-[13px] [hyphens:auto] [overflow-wrap:break-word] disabled:cursor-default sm:text-[.92rem] ${selKw === k ? "!border-saffron shadow-[0_0_0_3px_var(--saffron-soft)]" : ""}`}
                data-ok={isFlash ? "false" : undefined}
                style={c ? { borderColor: c, background: `color-mix(in oklab, ${c} 12%, var(--surface))` } : undefined}
              >
                {links[k] && (
                  <span className="absolute -right-2 -top-2 grid size-5 place-items-center rounded-full font-mono text-[10px] font-bold text-white" style={{ background: c }} aria-hidden>
                    {links[k].c + 1}
                  </span>
                )}
                {a.pairs[k].keyword}
                {missed.has(k) && !links[k] && <span className="ml-1 text-[10px] font-bold text-bad">↺</span>}
              </button>
            );
          })}
        </div>
        <div className="flex flex-col gap-2" role="group" aria-label={tr("Sentences")}>
          {senOrder.map((s) => {
            const c = colorOfSen(s);
            const b = badgeOfSen(s);
            const isFlash = flash?.sen === s;
            return (
              <button
                key={s}
                ref={(el) => {
                  if (el) senRefs.current.set(s, el);
                  else senRefs.current.delete(s);
                }}
                type="button"
                onClick={() => tapSen(s)}
                disabled={lockedSen.has(s)}
                aria-pressed={selSen === s}
                data-testid={`ks-sen-${s}`}
                data-locked={lockedSen.has(s) ? "true" : "false"}
                className={`relative min-h-[44px] rounded-xl border-[1.5px] px-3 py-2 text-left text-[13px] leading-snug transition-all [hyphens:auto] [overflow-wrap:break-word] disabled:cursor-default sm:text-sm ${
                  isFlash ? "border-bad [animation:shake_.35s]" : selSen === s ? "border-saffron shadow-[0_0_0_3px_var(--saffron-soft)]" : "border-line bg-surface hover:border-saffron/60"
                }`}
                style={c ? { borderColor: c, background: `color-mix(in oklab, ${c} 10%, var(--surface))` } : undefined}
              >
                {b !== null && (
                  <span className="absolute -left-2 -top-2 grid size-5 place-items-center rounded-full font-mono text-[10px] font-bold text-white" style={{ background: c }} aria-hidden>
                    {b}
                  </span>
                )}
                {lockedSen.has(s) ? a.pairs[s].sentence : maskKeyword(a.pairs[s].sentence, a.pairs[s].keyword)}
              </button>
            );
          })}
        </div>
      </div>
      {done && (
        <p className="anim-rise rounded-xl bg-sunken px-3 py-2 text-sm" data-testid="ks-summary">
          All {n} links made — {n - [...missed].length} on the first try.
        </p>
      )}
    </div>
  );
}
