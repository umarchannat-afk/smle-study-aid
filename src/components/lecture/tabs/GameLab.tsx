"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight, CheckCircle2, Grid2x2 } from "lucide-react";
import type { Activity } from "@/lib/schema/lecture";
import { ActivityRenderer } from "../../activities/ActivityRenderer";
import { ACTIVITY_META } from "../../activities/meta";
import { useLecture } from "../context";
import { useProgress } from "@/lib/progress/client";
import { SectionTitle } from "../bits";
import { useLocale } from "@/components/i18n/LocaleProvider";

export function GameLab({ activities, initial }: { activities: Activity[]; initial?: string }) {
  const { lectureId } = useLecture();
  const { t: tr } = useLocale();
  const sorted = [...activities].sort((a, b) => ACTIVITY_META[a.type].n - ACTIVITY_META[b.type].n);
  const [idx, setIdx] = useState(() => Math.max(0, sorted.findIndex((a) => a.type === initial)));
  const [grid, setGrid] = useState(true);
  const results = useProgress((p) => p.activity);
  const done = sorted.filter((a) => results[`${lectureId}:${a.id}`]?.completedAt).length;
  const a = sorted[idx];
  if (!a) return <p className="text-muted">No activities generated for this lecture yet.</p>;
  return (
    <div className="space-y-4">
      <SectionTitle kicker={tr("Section 6 · Interactive animation & game laboratory")} title={tr("{n} different activities · {d} completed").replace("{n}", String(sorted.length)).replace("{d}", String(done))}>
        {tr("Every activity uses this lecture's content and a different game mechanic. Works with touch, mouse and keyboard.")}
      </SectionTitle>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-ghost btn-sm" onClick={() => setGrid((g) => !g)} aria-expanded={grid} data-testid="games-grid-toggle"><Grid2x2 size={14} /> {tr(grid ? "Hide all activities" : "Show all activities")}</button>
        <div className="ms-auto flex gap-2">
          <button className="btn btn-ghost btn-sm" disabled={idx === 0} onClick={() => setIdx(idx - 1)} aria-label={tr("Previous activity")}><ChevronLeft size={16} className="rtl:rotate-180" /> {tr("Prev")}</button>
          <button className="btn btn-ghost btn-sm" disabled={idx === sorted.length - 1} onClick={() => setIdx(idx + 1)} aria-label={tr("Next activity")}>{tr("Next")} <ChevronRight size={16} className="rtl:rotate-180" /></button>
        </div>
      </div>
      {grid && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {sorted.map((x, i) => {
            const m = ACTIVITY_META[x.type];
            const r = results[`${lectureId}:${x.id}`];
            const Icon = m.icon;
            return (
              <button key={x.id} data-testid={`pick-${x.type}`} onClick={() => { setIdx(i); setGrid(false); setTimeout(() => document.getElementById("active-activity")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); }} className={`relative flex min-h-[86px] flex-col items-start gap-1 rounded-xl border-2 p-2.5 text-left transition-colors ${i === idx ? "border-ink" : "border-line hover:border-teal"} bg-surface`}>
                <span className="flex w-full items-center gap-1.5">
                  <Icon size={16} style={{ color: `var(--${m.tone})` }} />
                  <span className="font-mono text-[10px] text-muted">#{m.n}</span>
                  {r?.completedAt && <CheckCircle2 size={15} className="ml-auto text-ok" aria-label="completed" />}
                </span>
                <span className="text-[12.5px] font-bold leading-snug">{tr(m.label)}</span>
                {r?.completedAt && <span className="font-mono text-[10px] text-muted">best {r.best}/{r.total}</span>}
              </button>
            );
          })}
        </div>
      )}
      <div id="active-activity" className="scroll-mt-32">
        <ActivityRenderer key={a.id} activity={a} />
      </div>
    </div>
  );
}
