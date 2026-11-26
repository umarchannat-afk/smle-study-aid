"use client";
import { useMemo, useState } from "react";
import { Shuffle, Search, RotateCcw, CheckCircle2 } from "lucide-react";
import type { Keyword } from "@/lib/schema/lecture";
import { shuffle } from "../../activities/engine";
import { recordKeyword, useProgress } from "@/lib/progress/client";
import { useLecture } from "../context";
import { Refs, SectionTitle } from "../bits";
import type { AuditData } from "../LectureView";

type Mode = "all" | "difficult" | "highlighted" | "clues" | "missed";
const MODES: [Mode, string][] = [["all", "All keywords"], ["difficult", "Difficult"], ["highlighted", "Highlighted in slides"], ["clues", "Clinical clues"], ["missed", "Missed before"]];

/** Keyword matching game: randomized rounds of 6–12 cards; every keyword reachable across rounds. */
export function KeywordGame({ keywords, lectureId }: { keywords: Keyword[]; lectureId: string }) {
  const stats = useProgress((p) => p.keywords);
  const [mode, setMode] = useState<Mode>("all");
  const [seed, setSeed] = useState(1);
  const [size, setSize] = useState(8);
  const [round, setRound] = useState(0);
  const pool = useMemo(() => {
    const s = (k: Keyword) => stats[`${lectureId}:${k.id}`];
    const f = keywords.filter((k) =>
      mode === "all" ? true : mode === "difficult" ? k.difficulty >= 2 : mode === "highlighted" ? k.emphasis.some((e) => e !== "term") : mode === "clues" ? !!k.clue : (s(k)?.wrong ?? 0) > 0,
    );
    return shuffle(f, seed);
  }, [keywords, mode, seed, stats, lectureId]);
  const rounds = Math.max(1, Math.ceil(pool.length / size));
  const batch = pool.slice(round * size, round * size + size);
  const right = useMemo(() => shuffle(batch.map((k) => k.id), seed + round + 11), [batch, seed, round]);
  const [pick, setPick] = useState<string | null>(null);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [wrongFlash, setWrongFlash] = useState<string | null>(null);
  const [score, setScore] = useState({ ok: 0, bad: 0 });
  const clueMode = mode === "clues";

  const reset = (r = round) => { setRound(r); setMatched(new Set()); setPick(null); };
  const choose = (id: string) => {
    if (!pick || matched.has(id)) return;
    const k = batch.find((x) => x.id === pick)!;
    if (pick === id) {
      setMatched(new Set(matched).add(id));
      setScore((s) => ({ ...s, ok: s.ok + 1 }));
      recordKeyword(lectureId, k.id, true, k.pages);
    } else {
      setWrongFlash(id);
      setScore((s) => ({ ...s, bad: s.bad + 1 }));
      recordKeyword(lectureId, k.id, false, k.pages);
      setTimeout(() => setWrongFlash(null), 600);
    }
    setPick(null);
  };

  return (
    <div className="card p-4 sm:p-5" data-testid="keyword-game">
      <div className="flex flex-wrap gap-1.5">
        {MODES.map(([m, l]) => (
          <button key={m} onClick={() => { setMode(m); reset(0); }} className={`rounded-lg px-3 py-1.5 text-sm font-bold ${mode === m ? "bg-ink text-paper" : "bg-sunken"}`} data-testid={`kw-mode-${m}`}>{l}</button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="chip">Round {Math.min(round + 1, rounds)}/{rounds}</span>
        <span className="chip">{pool.length} keywords in this mode</span>
        <span className="chip chip-teal" data-testid="kw-score">✓ {score.ok}</span>
        <span className="chip chip-coral">✗ {score.bad}</span>
        <label className="ml-auto flex items-center gap-1">Cards
          <select className="input !min-h-[34px] !w-auto !py-0" value={size} onChange={(e) => { setSize(Number(e.target.value)); reset(0); }}>
            {[6, 8, 10, 12].map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        <button className="btn btn-ghost btn-sm" onClick={() => { setSeed((s) => s + 1); reset(0); }}><Shuffle size={14} /> Shuffle</button>
      </div>
      {!batch.length ? (
        <p className="mt-6 text-center text-muted">No keywords in this mode yet{mode === "missed" ? " — you haven’t missed any. 🎉" : "."}</p>
      ) : (
        <>
          <p className="mt-3 text-sm text-muted">Tap a keyword on the left, then the {clueMode ? "exam clue" : "meaning"} it matches on the right.</p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="space-y-2">
              {batch.map((k) => (
                <button key={k.id} disabled={matched.has(k.id)} data-testid={`kw-term-${k.id}`} onClick={() => setPick(k.id)} className="tile w-full !text-left" data-picked={pick === k.id} data-ok={matched.has(k.id) ? "true" : undefined}>
                  {k.term}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              {right.map((id) => {
                const k = batch.find((x) => x.id === id)!;
                return (
                  <button key={id} disabled={matched.has(id)} data-testid={`kw-def-${id}`} onClick={() => choose(id)} className="tile w-full !text-left !font-normal" data-ok={matched.has(id) ? "true" : wrongFlash === id ? "false" : undefined}>
                    {clueMode ? k.clue : k.definition}
                  </button>
                );
              })}
            </div>
          </div>
          {matched.size === batch.length && (
            <div className="anim-rise mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-teal-soft p-3" data-testid="kw-round-done">
              <CheckCircle2 className="text-ok" /> <strong>Round complete!</strong>
              {round + 1 < rounds ? <button className="btn btn-primary btn-sm ml-auto" onClick={() => reset(round + 1)}>Next round</button> : <button className="btn btn-primary btn-sm ml-auto" onClick={() => { setSeed((s) => s + 1); reset(0); }}><RotateCcw size={14} /> All keywords done — play again</button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function KeywordCenter({ keywords, audit }: { keywords: Keyword[]; audit: AuditData }) {
  const { lectureId } = useLecture();
  const [q, setQ] = useState("");
  const [showAudit, setShowAudit] = useState(false);
  const list = keywords.filter((k) => !q || [k.term, k.definition, k.answer, k.category].join(" ").toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-6">
      <SectionTitle kicker="Section 7" title="Keyword matching center">{keywords.length} keywords built from every bold, underlined, coloured and highlighted phrase in your slides, plus key terminology.</SectionTitle>
      <KeywordGame keywords={keywords} lectureId={lectureId} />
      <section>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <h3 className="text-xl font-bold">Keyword database</h3>
          <label className="relative ml-auto w-full sm:w-72">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className="input !min-h-[38px] !pl-8" placeholder="Search keywords" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        <div className="grid gap-2 md:grid-cols-2">
          {list.map((k) => (
            <details key={k.id} className="card group p-3">
              <summary className="flex cursor-pointer list-none items-center gap-2">
                <strong className="flex-1">{k.term}</strong>
                {k.emphasis.filter((e) => e !== "term").map((e) => <span key={e} className="chip !text-[10px]">{e}</span>)}
                <span className="chip">{k.category}</span>
              </summary>
              <div className="mt-2 space-y-1 text-sm">
                <p><strong>Meaning:</strong> {k.definition}</p>
                <p><strong>In the lecture:</strong> {k.sentence}</p>
                <p><strong>Exam clue:</strong> {k.clue} → <strong className="text-teal">{k.answer}</strong></p>
                {k.memory && <p><strong>Memory:</strong> {k.memory}</p>}
                {k.confusedWith.length > 0 && <p><strong>Don’t confuse with:</strong> {k.confusedWith.join(", ")}</p>}
                <Refs pages={k.pages} />
              </div>
            </details>
          ))}
        </div>
      </section>
      {audit && (
        <section className="card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold">Emphasis audit</h3>
            <span className="chip chip-teal">{audit.matched}/{audit.total} emphasised phrases matched to keyword entries</span>
            <button className="btn btn-ghost btn-sm ml-auto" onClick={() => setShowAudit((s) => !s)}>{showAudit ? "Hide" : "Show"} every emphasised phrase</button>
          </div>
          <p className="mt-1 text-sm text-muted">Every bold / underlined / coloured / highlighted span detected in the slides, exactly as extracted. Unmatched items are listed so nothing is silently discarded.</p>
          {showAudit && (
            <div className="mt-3 max-h-[420px] overflow-auto rounded-xl border border-line">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-sunken"><tr><th className="px-2 py-1 text-left">Phrase</th><th className="px-2 py-1 text-left">Style</th><th className="px-2 py-1 text-left">Slides</th><th className="px-2 py-1 text-left">Status</th></tr></thead>
                <tbody>
                  {audit.rows.map((r, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="px-2 py-1">{r.text}</td>
                      <td className="px-2 py-1 text-xs">{r.kinds.join(", ")}</td>
                      <td className="px-2 py-1"><Refs pages={r.pages.slice(0, 4)} /></td>
                      <td className="px-2 py-1 text-xs">{r.excluded ? <span className="text-muted">excluded: {r.excluded}</span> : r.matched ? <span className="text-ok">✓ in keyword DB</span> : <span className="text-saffron">not matched</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
