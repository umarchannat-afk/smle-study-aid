"use client";
import { useState } from "react";
import { EyeOff, Eye } from "lucide-react";
import type { Diagram, StudyContent } from "@/lib/schema/lecture";
import { DiagramView } from "../../visuals/Diagram";
import { LoopPlayer } from "../../visuals/LoopPlayer";
import { Refs, SectionTitle } from "../bits";

function DiagramCard({ d }: { d: Diagram }) {
  const [recall, setRecall] = useState(false);
  const [shown, setShown] = useState<Set<string>>(new Set());
  const hide = recall ? d.nodes.map((n) => n.id).filter((id) => !shown.has(id)) : [];
  return (
    <article className="card p-4" data-testid={`atlas-diagram-${d.id}`}>
      <div className="mb-2 flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold">{d.title}</h3>
          <p className="text-sm text-muted">{d.caption}</p>
        </div>
        <span className="chip chip-plum">Schematic illustration</span>
      </div>
      <DiagramView d={d} hide={hide} onNodeClick={(id) => recall && setShown(new Set(shown).add(id))} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button className="btn btn-ghost btn-sm" onClick={() => { setRecall((r) => !r); setShown(new Set()); }} aria-pressed={recall} data-testid="recall-toggle">
          {recall ? <Eye size={14} /> : <EyeOff size={14} />} {recall ? "Show all labels" : "Recall mode (hide labels)"}
        </button>
        {recall && <span className="text-xs text-muted">Say each label aloud, then tap the box to check. {shown.size}/{d.nodes.length} revealed</span>}
        <Refs pages={d.pages} className="ml-auto" />
      </div>
    </article>
  );
}

export function Atlas({ study }: { study: StudyContent }) {
  return (
    <div className="space-y-8">
      <section>
        <SectionTitle kicker="Section 5 · Illustrated atlas" title="Labelled diagrams">Original schematic illustrations built from this lecture — not real specimen photographs. Tap any box for its detail; use recall mode to test yourself.</SectionTitle>
        <div className="grid gap-4 lg:grid-cols-2">{study.diagrams.map((d) => <DiagramCard key={d.id} d={d} />)}</div>
      </section>
      <section>
        <SectionTitle kicker="Looping animations" title={`${study.loops.length} animated loops`}>Each loop plays continuously (paused automatically if you prefer reduced motion). Download any of them as a real animated GIF.</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{study.loops.map((l) => <LoopPlayer key={l.id} loop={l} />)}</div>
      </section>
    </div>
  );
}
