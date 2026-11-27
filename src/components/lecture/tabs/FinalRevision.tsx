"use client";
import { NarrationPlayer } from "@/components/speech/NarrationPlayer";
import { textsOf } from "@/lib/speech/texts";
import { useState } from "react";
import { Printer, CheckSquare, Square } from "lucide-react";
import type { StudyContent } from "@/lib/schema/lecture";
import { useLecture } from "../context";
import { Refs, SectionTitle } from "../bits";

export function FinalRevision({ study }: { study: StudyContent }) {
  const { lectureId } = useLecture();
  const key = `sa:final:${lectureId}`;
  const [ticked, setTicked] = useState<Set<number>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(key) || "[]")); } catch { return new Set(); }
  });
  const toggle = (i: number) => {
    const n = new Set(ticked);
    n.has(i) ? n.delete(i) : n.add(i);
    setTicked(n);
    try { localStorage.setItem(key, JSON.stringify([...n])); } catch {}
  };
  return (
    <div className="space-y-6">
      <SectionTitle kicker="Section 12" title="Final examination revision">
        Tick off each must-know point when you can say it without looking.
        <button className="btn btn-ghost btn-sm ml-2 no-print" onClick={() => window.print()}><Printer size={14} /> Print</button>
      </SectionTitle>
      <NarrationPlayer texts={textsOf(study.finalRevision)} label="Listen to final revision" testid="final-narration" />
      <section className="card p-5">
        <h3 className="mb-2 text-lg font-bold">Must know ({ticked.size}/{study.finalRevision.mustKnow.length})</h3>
        <ul className="space-y-1">
          {study.finalRevision.mustKnow.map((m, i) => (
            <li key={i}>
              <button onClick={() => toggle(i)} className="flex w-full items-start gap-2 rounded-lg p-2 text-left hover:bg-sunken">
                {ticked.has(i) ? <CheckSquare size={19} className="mt-0.5 shrink-0 text-ok" /> : <Square size={19} className="mt-0.5 shrink-0 text-muted" />}
                <span className={ticked.has(i) ? "text-muted line-through" : ""}>{m}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl bg-ink p-5 text-paper">
          <h3 className="mb-2 font-display text-lg font-bold text-coral">Last minute before the exam</h3>
          <ul className="space-y-1.5">{study.finalRevision.lastMinute.map((l, i) => <li key={i}>→ {l}</li>)}</ul>
        </section>
        <section className="card p-5">
          <h3 className="mb-2 text-lg font-bold">Top traps</h3>
          <ul className="space-y-2 text-sm">{study.summaries.traps.slice(0, 6).map((t, i) => <li key={i}><span className="text-bad">✗ {t.trap}</span><br /><span className="text-ok">✓ {t.truth}</span> <Refs pages={t.pages} /></li>)}</ul>
        </section>
      </div>
    </div>
  );
}
