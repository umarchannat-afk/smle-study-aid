"use client";
import { useMemo, useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import type { StudyContent } from "@/lib/schema/lecture";
import { BOX, conceptMap, nameLinks, type Tone } from "@/lib/content/concept-map";
import { Refs, SectionTitle } from "../bits";

const TONE: Record<Tone, { color: string; label: string }> = {
  cause: { color: "var(--coral)", label: "leads to" }, contrast: { color: "var(--saffron)", label: "differs from" },
  test: { color: "var(--plum)", label: "diagnosed by" }, treat: { color: "var(--teal)", label: "treats or prevents" }, part: { color: "var(--muted)", label: "related" },
};

export function Concepts({ study }: { study: StudyContent }) {
  const [sel, setSel] = useState<string | null>(null);
  const links = useMemo(() => nameLinks(study.concepts, study.interlinks), [study]);
  const map = useMemo(() => conceptMap(study.concepts, study.interlinks), [study]);
  const picked = map.nodes.findIndex((n) => n.label === sel);
  const touches = (e: { a: number; b: number }) => picked < 0 || e.a === picked || e.b === picked;
  const near = new Set(picked < 0 ? [] : [picked, ...map.edges.filter(touches).flatMap((e) => [e.a, e.b])]);
  const active = links.filter((l) => !sel || l.from === sel || l.to === sel);
  return (
    <div className="space-y-8">
      <section>
        <SectionTitle kicker="Concepts explained simply + paraphrase" title="The hardest ideas, made simple" />
        <div className="grid gap-3 md:grid-cols-2">
          {study.concepts.map((c) => (
            <article key={c.id} className="card p-4">
              <h3 className="flex items-center gap-2 text-lg font-bold"><Sparkles size={16} className="text-saffron" /> {c.concept}</h3>
              <p className="mt-2"><strong>Simply: </strong>{c.simple}</p>
              {c.analogy && <p className="mt-2 rounded-lg bg-plum-soft px-3 py-2 text-sm"><strong>Like… </strong>{c.analogy}</p>}
              <p className="mt-2 text-sm text-muted"><strong className="text-ink">Paraphrase: </strong>{c.paraphrase}</p>
              <Refs pages={c.pages} className="mt-2" />
            </article>
          ))}
        </div>
      </section>
      <section>
        <SectionTitle kicker="Interlink" title="How the ideas in this lecture connect">Read from left to right. Tap a concept to see what it means and what it connects to.</SectionTitle>
        <div className="card mb-4 p-3" data-testid="concept-map">
          <div className="overflow-x-auto">
            <svg viewBox={`0 0 ${map.width} ${map.height}`} style={{ minWidth: Math.min(map.width, 860) * 0.9, maxWidth: map.width * 1.15 }} className="mx-auto h-auto w-full" role="group" aria-label="Concept map">
              <defs>{(Object.keys(TONE) as Tone[]).map((k) => <marker key={k} id={`cm-${k}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L8 4 L0 8 z" fill={TONE[k].color} /></marker>)}</defs>
              {map.edges.map((e) => {
                const a = map.nodes[e.a], b = map.nodes[e.b];
                const y1 = a.y + BOX.h / 2, y2 = b.y + BOX.h / 2;
                const back = b.x < a.x, same = b.x === a.x;
                const x1 = back ? a.x : a.x + BOX.w, x2 = back || same ? b.x + BOX.w : b.x;
                const bend = same ? 46 : Math.max(36, Math.abs(x2 - x1) / 2);
                const d = `M${x1} ${y1} C${back ? x1 - bend : x1 + bend} ${y1} ${back || same ? x2 + bend : x2 - bend} ${y2} ${x2} ${y2}`;
                return <path key={e.id} d={d} fill="none" stroke={TONE[e.tone].color} strokeWidth={picked >= 0 && touches(e) ? 3 : 2} strokeDasharray={e.guessed ? "5 6" : undefined} opacity={touches(e) ? 0.9 : 0.12} markerEnd={e.guessed ? undefined : `url(#cm-${e.tone})`}><title>{`${a.label} · ${e.relation} · ${b.label}`}</title></path>;
              })}
              {map.nodes.map((n, i) => {
                const on = i === picked, pick = () => setSel(on ? null : n.label);
                return (
                  <g key={n.label} onClick={pick} opacity={picked < 0 || near.has(i) ? 1 : 0.3} style={{ cursor: "pointer" }} role="button" tabIndex={0} aria-pressed={on} aria-label={n.label} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } }} data-testid="concept-node">
                    <title>{n.label}</title>
                    <rect x={n.x} y={n.y} width={BOX.w} height={BOX.h} rx={14} fill={on ? "var(--teal)" : "var(--surface)"} stroke={on ? "var(--teal)" : "var(--line)"} strokeWidth={1.5} />
                    {n.lines.map((l, k) => <text key={k} x={n.x + BOX.w / 2} y={n.y + BOX.h / 2 + 5 + (k - (n.lines.length - 1) / 2) * 17} textAnchor="middle" fontSize={13.5} fontWeight={700} fill={on ? "var(--paper)" : "var(--ink)"}>{l}</text>)}
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
            {(Object.keys(TONE) as Tone[]).filter((k) => map.edges.some((e) => e.tone === k && !e.guessed)).map((k) => <span key={k} className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-5" style={{ background: TONE[k].color }} />{TONE[k].label}</span>)}
            {map.edges.some((e) => e.guessed) && <span className="flex items-center gap-1.5"><span className="inline-block w-5 border-t-2 border-dashed border-muted" />same topic (matched by the app)</span>}
          </div>
          {map.nodes[picked]?.concept && <p className="mt-3 rounded-xl bg-sunken px-4 py-3 text-[15px]" data-testid="concept-card"><strong>{map.nodes[picked].label}: </strong>{map.nodes[picked].concept!.simple}</p>}
        </div>
        {sel && <button className="btn btn-ghost btn-sm mb-3" onClick={() => setSel(null)}>Show all links</button>}
        <ul className="space-y-2">
          {active.map((l) => (
            <li key={l.id} className="card p-3">
              <div className="flex flex-wrap items-center gap-2 font-bold">
                <button className="chip chip-teal !text-[13px]" onClick={() => setSel(l.from)}>{l.from}</button>
                <span className="flex items-center gap-1 text-sm italic text-muted"><ArrowRight size={14} /> {l.relation} <ArrowRight size={14} /></span>
                <button className="chip chip-coral !text-[13px]" onClick={() => setSel(l.to)}>{l.to}</button>
              </div>
              <p className="mt-1 text-[15px]">{l.explanation} <Refs pages={l.pages} /></p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
