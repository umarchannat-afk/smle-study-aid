"use client";
/** Exam Twin for one lecture. The questions come from the same entitlement-checked route as the MCQ tab. */
import { useCallback, useRef, useState } from "react";
import type { ClinicalMCQ, MCQ } from "@/lib/schema/lecture";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { TwinBoard } from "../../twin/TwinBoard";
import { UpgradePanel } from "../../ui/Upgrade";
import type { QItem } from "../../quiz/McqPlayer";
import { useLecture } from "../context";
import { SectionTitle } from "../bits";

export function ExamTwin() {
  const { lectureId, title } = useLecture();
  const { t } = useLocale();
  const [locked, setLocked] = useState(false);
  const cache = useRef<QItem[] | null>(null);
  const load = useCallback(async () => {
    if (cache.current) return cache.current;
    const r = await fetch(`/api/lectures/${encodeURIComponent(lectureId)}/questions`, { cache: "no-store" });
    if (r.status === 403) { setLocked(true); return []; }
    if (!r.ok) throw new Error("Could not load the questions.");
    const j = (await r.json()) as { mcqs?: MCQ[]; clinical?: ClinicalMCQ[] };
    cache.current = [...(j.mcqs ?? []).map((q): QItem => ({ lectureId, kind: "short", q })), ...(j.clinical ?? []).map((q): QItem => ({ lectureId, kind: "clinical", q }))];
    return cache.current;
  }, [lectureId]);
  return (
    <section data-testid="exam-twin">
      <SectionTitle kicker={t("Only yours")} title={t("Exam Twin")}>{t("AI can explain this lecture to anyone. Your twin knows what you, personally, are about to get wrong.")}</SectionTitle>
      {locked ? <UpgradePanel feature="Exam Twin" /> : <TwinBoard scope={lectureId} title={title} loadItems={load} />}
    </section>
  );
}
