"use client";
/**
 * Landing "Game Lab" board: an eclipse header plus dashboard-style widget cards, each a tiny
 * self-playing game (crossword, matching, memory pairs, put-in-order) and a weekly XP chart.
 * Pure CSS loops; paused while off-screen; static for reduced motion.
 */
import { useRef } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useBi } from "./FeatureTour";
import { useScrollFx } from "./StoryFx";
import type { Bi } from "./content";

const b = (en: string, ar: string): Bi => ({ en, ar });
const v = (o: Record<string, string | number>) => o as React.CSSProperties;

// 6×6 crossword: PYLORI down (col 1), UREASE across (row 4); they share the R.
const DOWN = "PYLORI", ACROSS = "UREASE";
const CELLS: { r: number; c: number; ch: string; d: number }[] = [
  ...[...DOWN].map((ch, r) => ({ r, c: 1, ch, d: r })),
  ...[...ACROSS].map((ch, c) => ({ r: 4, c, ch, d: 6 + c })).filter((x) => x.c !== 1),
];
const MATCH_L = ["Urease", "CagA", "MALT"];
const MATCH_R = [b("Lymphoma", "لمفوما"), b("Breath test", "اختبار التنفس"), b("Ulcers & cancer", "قرحة وسرطان")];
const LINKS = [[0, 1], [1, 2], [2, 0]];
/** [text, flip delay in s]: each pair flips one after the other */
const MEMO: [string, number][] = [["PPI", 0], ["Rotavirus", 2], ["Acid ↓", 0.5], ["Kids' GE", 2.5], ["Clarithro", 4], ["Antibiotic", 4.5]];
const ORDER = [b("Swallow labelled urea", "ابتلاع يوريا موسومة"), b("Urease splits it", "اليورياز يكسرها"), b("CO₂ absorbed", "امتصاص CO₂"), b("Breathed out = positive", "يُزفر = إيجابي")];
const FROM = [2, 0, 3, 1];
const XP = [38, 62, 45, 80, 56, 92, 70];

export function GameBoard() {
  const { L } = useBi();
  const ref = useRef<HTMLElement>(null);
  useScrollFx(ref);
  return (
    <section ref={ref} className="gb" aria-label={L(b("Game Lab: games built from your lecture", "مختبر الألعاب: ألعاب من محاضرتك"))} data-testid="game-board">
      <div className="gb-hero gb-in" style={v({ "--n": 0 })}>
        <div className="gb-eclipse" aria-hidden>
          <span className="gb-halo" />
          <span className="gb-orbit"><i>✚</i><i>◆</i><i>●</i></span>
        </div>
        <div className="min-w-0">
          <p className="gb-kick">{L(b("Game Lab · from your slides", "مختبر الألعاب · من شرائحك"))}</p>
          <h3>{L(b("Learn it by playing it.", "تعلّمها باللعب."))}</h3>
          <p className="gb-sub">{L(b("Crosswords, matching, memory pairs, sorting and more — made from the lecture you upload.", "كلمات متقاطعة، توصيل، بطاقات ذاكرة، ترتيب والمزيد — مصنوعة من محاضرتك."))}</p>
          <Link href="/demo/?tab=games" className="gb-go">{L(b("Play the demo games", "جرّب ألعاب العرض"))}<ArrowUpRight size={15} className="rtl:-scale-x-100" /></Link>
        </div>
      </div>

      <div className="gb-card gb-in" style={v({ "--n": 1 })} aria-hidden>
        <p className="gb-tag"><b>{L(b("Crossword", "كلمات متقاطعة"))}</b><span>4↓</span></p>
        <div className="gb-cw" dir="ltr">
          {Array.from({ length: 36 }, (_, i) => {
            const r = Math.floor(i / 6), c = i % 6, cell = CELLS.find((x) => x.r === r && x.c === c);
            return <span key={i} className={cell ? "on" : undefined}>{cell && <i style={v({ "--d": cell.d })}>{cell.ch}</i>}</span>;
          })}
        </div>
        <p className="gb-clue">{L(b("Curved rod of gastritis", "عصية منحنية تسبب التهاب المعدة"))}</p>
      </div>

      <div className="gb-card gb-in" style={v({ "--n": 2 })} aria-hidden>
        <p className="gb-tag"><b>{L(b("Memory pairs", "بطاقات الذاكرة"))}</b><span>3 ✓</span></p>
        <div className="gb-memo" dir="ltr">
          {MEMO.map(([t, p], k) => (
            <span key={k} style={v({ "--d": p })}><i>?</i><i>{t}</i></span>
          ))}
        </div>
      </div>

      <div className="gb-card gb-full-sm gb-in" style={v({ "--n": 3 })} aria-hidden>
        <p className="gb-tag"><b>{L(b("Matching", "توصيل"))}</b><span>3/3</span></p>
        <div className="gb-match" dir="ltr">
          <ul>{MATCH_L.map((t, k) => <li key={k} style={v({ "--d": k })}>{t}</li>)}</ul>
          <svg viewBox="0 0 40 90" preserveAspectRatio="none">
            {LINKS.map(([a, z], k) => <path key={k} pathLength={1} style={v({ "--d": k })} d={`M0 ${15 + a * 30} C 20 ${15 + a * 30}, 20 ${15 + z * 30}, 40 ${15 + z * 30}`} />)}
          </svg>
          <ul>{MATCH_R.map((t, k) => <li key={k} style={v({ "--d": LINKS.findIndex((l) => l[1] === k) })}>{L(t)}</li>)}</ul>
        </div>
      </div>

      <div className="gb-card gb-full-sm gb-in" style={v({ "--n": 4 })} aria-hidden>
        <p className="gb-tag"><b>{L(b("Put in order", "رتّب الخطوات"))}</b><span>1→4</span></p>
        <ol className="gb-order">
          {ORDER.map((t, k) => <li key={k} style={v({ "--from": FROM[k], "--to": k })}><em>{k + 1}</em>{L(t)}</li>)}
        </ol>
      </div>

      <div className="gb-card gb-wide gb-in" style={v({ "--n": 5 })} aria-hidden>
        <div>
          <p className="gb-tag"><b>{L(b("This week", "هذا الأسبوع"))}</b></p>
          <p className="gb-big">3.1k <small>XP</small></p>
          <p className="gb-clue">{L(b("12-day streak · 214 games played", "سلسلة ١٢ يومًا · ٢١٤ لعبة"))}</p>
        </div>
        <div className="gb-bars">{XP.map((h, k) => <i key={k} style={v({ "--h": `${h}%`, "--d": k })} />)}</div>
      </div>
    </section>
  );
}
