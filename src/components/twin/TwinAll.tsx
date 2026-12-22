"use client";
/** Exam Twin across every lecture, and the small dashboard card that brings students back each day. */
import Link from "next/link";
import { useCallback, useMemo } from "react";
import { ArrowRight } from "lucide-react";
import type { ClinicalMCQ, MCQ } from "@/lib/schema/lecture";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { getProgress, useProgress } from "@/lib/progress/client";
import { buildTwin, rescuePlan, WAKE_AT, type RescuePick } from "@/lib/progress/twin";
import { useCan } from "../shell/ViewerContext";
import type { QItem } from "../quiz/McqPlayer";
import { TwinBoard, TwinRing } from "./TwinBoard";

async function questions(l: { id: string; title: string }): Promise<QItem[]> {
  const r = await fetch(`/api/lectures/${encodeURIComponent(l.id)}/questions`, { cache: "no-store" });
  if (!r.ok) return [];
  const j = (await r.json()) as { mcqs?: MCQ[]; clinical?: ClinicalMCQ[] };
  const it = (kind: QItem["kind"]) => (q: MCQ | ClinicalMCQ): QItem => ({ lectureId: l.id, lectureTitle: l.title, kind, q });
  return [...(j.mcqs ?? []).map(it("short")), ...(j.clinical ?? []).map(it("clinical"))];
}

export function TwinAll({ lectures }: { lectures: { id: string; title: string }[] }) {
  const scope = useMemo(() => lectures.map((l) => l.id), [lectures]);
  const load = useCallback(async (picks: RescuePick[] | null) => {
    const need = new Set((picks ?? []).map((x) => x.lectureId));
    if ((picks?.length ?? 0) < 10) { // top up with new questions from the lectures opened most recently
      const seen = getProgress().lectures;
      [...lectures].sort((a, b) => (seen[b.id]?.opened ?? 0) - (seen[a.id]?.opened ?? 0)).slice(0, 2).forEach((l) => need.add(l.id));
    }
    return (await Promise.all(lectures.filter((l) => need.has(l.id)).map(questions))).flat();
  }, [lectures]);
  return <TwinBoard scope={scope} loadItems={load} />;
}

export function TwinCard({ lectureIds }: { lectureIds: string[] }) {
  const { t } = useLocale();
  const can = useCan("qbank.access");
  const mcq = useProgress((p) => p.mcq);
  const key = lectureIds.join("|");
  const twin = useMemo(() => buildTwin({ mcq }, Date.now(), key.split("|")), [mcq, key]);
  if (!can || !lectureIds.length) return null;
  const awake = twin.items.length >= WAKE_AT, n = rescuePlan(twin).length;
  return (
    <Link href="/twin" className="tw-card" data-testid="twin-card">
      <TwinRing value={awake ? twin.now : null} label={t(awake ? "today" : "asleep")} />
      <span className="min-w-0 flex-1">
        <b className="block font-display text-lg">{t("Exam Twin")}</b>
        <span className="block text-sm text-muted">{!awake ? t("Answer 5 questions to wake up the twin that knows what you will forget.") : n ? <>{t("Today's rescue")}: {n} {t("questions before you lose them")}</> : t("Nothing is slipping today.")}</span>
      </span>
      <ArrowRight size={18} className="shrink-0 text-teal rtl:rotate-180" aria-hidden />
    </Link>
  );
}
