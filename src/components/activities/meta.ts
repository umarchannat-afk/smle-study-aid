import {
  Workflow, Crosshair, GitBranchPlus, Clock3, RefreshCcw, SplitSquareHorizontal, Tags, Link2, Grid3x3, ListOrdered,
  Shapes, Network, FlaskConical, Microscope, Puzzle, Search, Timer, Grid2x2, Type, TextCursorInput, BadgeCheck,
  ScanSearch, SlidersHorizontal, KeyRound, Swords, type LucideIcon,
} from "lucide-react";
import type { ActivityType } from "@/lib/schema/lecture";

type Tone = "teal" | "coral" | "saffron" | "plum";
export const ACTIVITY_META: Record<ActivityType, { n: number; label: string; icon: LucideIcon; tone: Tone; blurb: string }> = {
  mechanism: { n: 1, label: "Animated mechanism explorer", icon: Workflow, tone: "teal", blurb: "Step through the mechanism with moving arrows. Pause, step or change speed any time." },
  hotspots: { n: 2, label: "Interactive hotspots", icon: Crosshair, tone: "plum", blurb: "Tap each hotspot to reveal what it is and why it matters." },
  causeEffect: { n: 3, label: "Cause-and-effect simulator", icon: GitBranchPlus, tone: "coral", blurb: "Pick a cause, predict its effects, then watch the simulation respond." },
  timeline: { n: 4, label: "Animated process timeline", icon: Clock3, tone: "saffron", blurb: "Move along the timeline to see how events unfold in order." },
  pathway: { n: 5, label: "Life-cycle / pathway explorer", icon: RefreshCcw, tone: "teal", blurb: "Follow the pathway and clear each checkpoint to move on." },
  beforeAfter: { n: 6, label: "Before-and-after comparison", icon: SplitSquareHorizontal, tone: "plum", blurb: "Drag the slider to compare two states, then answer the check question." },
  labeling: { n: 7, label: "Drag-and-drop labeling", icon: Tags, tone: "coral", blurb: "Drag (or tap) each label onto the matching position." },
  keywordSentence: { n: 8, label: "Keyword-to-sentence matching", icon: Link2, tone: "saffron", blurb: "Match every lecture keyword to the sentence it belongs to." },
  memoryPairs: { n: 9, label: "Memory pair game", icon: Grid3x3, tone: "teal", blurb: "Flip two cards at a time and find all the matching pairs." },
  sequence: { n: 10, label: "Sequence builder", icon: ListOrdered, tone: "plum", blurb: "Put the steps into the correct order, then check." },
  sorting: { n: 11, label: "Medical sorting game", icon: Shapes, tone: "coral", blurb: "Sort each item into the right category." },
  decisionTree: { n: 12, label: "Interactive decision tree", icon: Network, tone: "saffron", blurb: "Choose findings and follow the branches to a conclusion." },
  virtualLab: { n: 13, label: "Virtual laboratory", icon: FlaskConical, tone: "teal", blurb: "Order tests, read the simulated results and interpret them." },
  identification: { n: 14, label: "Visual identification challenge", icon: Microscope, tone: "plum", blurb: "Identify the structure or feature shown." },
  buildDiagram: { n: 15, label: "Build-the-diagram puzzle", icon: Puzzle, tone: "coral", blurb: "Assemble the concept map by placing every piece on the right branch." },
  clinicalDetective: { n: 16, label: "Clinical detective", icon: Search, tone: "saffron", blurb: "Reveal clues one by one — guess early for more points." },
  rapidFire: { n: 17, label: "Timed rapid-fire", icon: Timer, tone: "teal", blurb: "Quick questions against the clock. Timer is optional." },
  crossword: { n: 18, label: "Medical crossword", icon: Grid2x2, tone: "plum", blurb: "Solve the crossword built from this lecture's terminology." },
  wordReconstruct: { n: 19, label: "Word reconstruction", icon: Type, tone: "coral", blurb: "Rebuild the scrambled medical term from its definition." },
  fillBlank: { n: 20, label: "Fill-in-the-blank", icon: TextCursorInput, tone: "saffron", blurb: "Complete each lecture sentence with the missing term." },
  trueFalse: { n: 21, label: "Misconception hunter", icon: BadgeCheck, tone: "teal", blurb: "Decide true or false — and learn why the false ones are wrong." },
  spotDifference: { n: 22, label: "Spot-the-difference", icon: ScanSearch, tone: "plum", blurb: "Find every feature that distinguishes the two conditions." },
  variableExplorer: { n: 23, label: "Variable explorer", icon: SlidersHorizontal, tone: "coral", blurb: "Predict how each variable shifts the outcomes, then switch it on and watch." },
  escapeRoom: { n: 24, label: "Escape room", icon: KeyRound, tone: "saffron", blurb: "Solve each lock to collect the code and escape." },
  bossBattle: { n: 25, label: "Final mastery boss battle", icon: Swords, tone: "coral", blurb: "Beat the boss through rising tiers of difficulty. Three lives." },
};
