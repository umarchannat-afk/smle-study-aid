"use client";
import { useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import type { StudyContent } from "@/lib/schema/lecture";
import { Refs, SectionTitle } from "../bits";
import { useLocale } from "@/components/i18n/LocaleProvider";

export function Concepts({ study }: { study: StudyContent }) {
  const [sel, setSel] = useState<string | null>(null);
  const { t } = useLocale();
  const nodes = [...new Set(study.interlinks.flatMap((l) => [l.from, l.to]))];
  const W = 760, H = 460, cx = W / 2, cy = H / 2;
  const pos = new Map(nodes.map((n, i) => {
    const a = (i / nodes.length) * Math.PI * 2 - Math.PI / 2;
    return [n, { x: cx + 300 * Math.cos(a), y: cy + 185 * Math.sin(a) }];
  }));
  const active = study.interlinks.filter((l) => !sel || l.from === sel || l.to === sel);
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
        <SectionTitle kicker="Interlink" title="How the ideas in this lecture connect">{t("Click or tap a concept-map node to filter its links. Use Enter or Space on a focused node.")}</SectionTitle>
        <div className="card mb-4 hidden p-3 md:block">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Concept network">
            {study.interlinks.map((l) => {
              const a = pos.get(l.from)!, b = pos.get(l.to)!;
              const on = !sel || l.from === sel || l.to === sel;
              return <line key={l.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={on ? "var(--teal)" : "var(--line)"} strokeWidth={on ? 2.5 : 1} className={on && sel ? "flow-dash" : undefined} />;
            })}
            {nodes.map((n) => {
              const p = pos.get(n)!;
              const on = sel === n;
              return (
                <g key={n} onClick={() => setSel(on ? null : n)} style={{ cursor: "pointer" }} role="button" tabIndex={0} aria-label={n} aria-pressed={on} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(on ? null : n); } }}>
                  <rect x={p.x - 78} y={p.y - 17} width={156} height={34} rx={17} fill={on ? "var(--ink)" : "var(--surface)"} stroke="var(--ink)" strokeWidth={1.5} />
                  <text x={p.x} y={p.y + 5} textAnchor="middle" fontSize={12.5} fontWeight={700} fill={on ? "var(--paper)" : "var(--ink)"}>{n.length > 22 ? n.slice(0, 21) + "…" : n}</text>
                </g>
              );
            })}
          </svg>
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
