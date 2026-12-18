"use client";
import type { Activity, ActivityType } from "@/lib/schema/lecture";
import { ActivityShell } from "./engine";
import { useLecture } from "../lecture/context";
import * as Mechanism from "./types/Mechanism";
import * as Hotspots from "./types/Hotspots";
import * as CauseEffect from "./types/CauseEffect";
import * as Timeline from "./types/Timeline";
import * as Pathway from "./types/Pathway";
import * as BeforeAfter from "./types/BeforeAfter";
import * as Labeling from "./types/Labeling";
import * as KeywordSentence from "./types/KeywordSentence";
import * as MemoryPairs from "./types/MemoryPairs";
import * as Sequence from "./types/Sequence";
import * as Sorting from "./types/Sorting";
import * as DecisionTree from "./types/DecisionTree";
import * as VirtualLab from "./types/VirtualLab";
import * as Identification from "./types/Identification";
import * as BuildDiagram from "./types/BuildDiagram";
import * as ClinicalDetective from "./types/ClinicalDetective";
import * as RapidFire from "./types/RapidFire";
import * as Crossword from "./types/Crossword";
import * as WordReconstruct from "./types/WordReconstruct";
import * as FillBlank from "./types/FillBlank";
import * as TrueFalse from "./types/TrueFalse";
import * as SpotDifference from "./types/SpotDifference";
import * as VariableExplorer from "./types/VariableExplorer";
import * as EscapeRoom from "./types/EscapeRoom";
import * as BossBattle from "./types/BossBattle";
import { useState } from "react";
import { StudyTranslationButton } from "../lecture/StudyTranslationButton";

// Each module exports: default component ({ a }) and total(a) => number of scoreable steps.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Mod = { default: React.ComponentType<{ a: any }>; total: (a: any) => number; autoStart?: boolean };
const REGISTRY: Record<ActivityType, Mod> = {
  mechanism: Mechanism, hotspots: Hotspots, causeEffect: CauseEffect, timeline: Timeline, pathway: Pathway,
  beforeAfter: BeforeAfter, labeling: Labeling, keywordSentence: KeywordSentence, memoryPairs: MemoryPairs, sequence: Sequence,
  sorting: Sorting, decisionTree: DecisionTree, virtualLab: VirtualLab, identification: Identification, buildDiagram: BuildDiagram,
  clinicalDetective: ClinicalDetective, rapidFire: RapidFire, crossword: Crossword, wordReconstruct: WordReconstruct, fillBlank: FillBlank,
  trueFalse: TrueFalse, spotDifference: SpotDifference, variableExplorer: VariableExplorer, escapeRoom: EscapeRoom, bossBattle: BossBattle,
};

export function ActivityRenderer({ activity }: { activity: Activity }) {
  const { lectureId, openPage } = useLecture();
  const [translated, setTranslated] = useState<Activity | null>(null);
  const mod = REGISTRY[activity.type];
  if (!mod) return <div className="card p-4 text-sm text-bad">Unsupported activity type: {String((activity as Activity).type)}</div>;
  const C = mod.default;
  const shown = translated?.id === activity.id ? translated : activity;
  return (
    <ActivityShell lectureId={lectureId} activity={shown} total={Math.max(1, mod.total(shown))} onPageRef={openPage} autoStart={mod.autoStart}>
      {() => <div className="space-y-3"><StudyTranslationButton section="activity" itemId={activity.id} onTranslated={(value) => setTranslated(value as Activity)} /><C a={shown} /></div>}
    </ActivityShell>
  );
}
