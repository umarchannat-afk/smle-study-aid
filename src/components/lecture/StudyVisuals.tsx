import { useId } from "react";
import { Activity, ArrowRight, Brain, FlaskConical, GitFork, Layers, Link2, ListChecks, Play, Stethoscope, Tag, FileText, Workflow } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import type { Diagram, StudyContent } from "@/lib/schema/lecture";

export function LectureArtwork({ digestive }: { digestive: boolean }) {
  const id = useId();
  return (
    <div className="mn-hero-art" aria-hidden>
      {digestive ? (
        <svg viewBox="0 0 330 190" fill="none">
          <defs>
            <linearGradient id={id + "-body"} x1="38" y1="40" x2="267" y2="140" gradientUnits="userSpaceOnUse"><stop stopColor="#18458d" /><stop offset=".52" stopColor="#312054" /><stop offset="1" stopColor="#132d70" /></linearGradient>
            <linearGradient id={id + "-bowel"} x1="100" y1="45" x2="236" y2="165" gradientUnits="userSpaceOnUse"><stop stopColor="#ffb0ff" /><stop offset=".55" stopColor="#f24d9a" /><stop offset="1" stopColor="#bc2470" /></linearGradient>
          </defs>
          <path d="M69-12c4 39-13 88-20 128-5 27-14 48-24 79h278c-7-26-17-49-21-78-7-49-18-92-13-129Z" fill={`url(#${id}-body)`} fillOpacity=".5" stroke="#4b77db" strokeOpacity=".6" strokeWidth="2" />
          <path d="M165 1v34m0 146v15M88 5c5 19 4 34-3 57m160-57c-4 19-4 34 4 57" stroke="#a374ed" strokeOpacity=".3" />
          <g className="mn-bowel-glow" strokeLinecap="round" strokeLinejoin="round">
            <path d="M107 124c19-11 62 8 85-4 17-9 9-20-6-21-22-2-64 10-69-7-7-19 43-20 64-13 30 10 23 33 7 44-14 10-39 11-38 23 1 10 21 15 34 16" stroke="#861550" strokeWidth="19" />
            <path d="M107 124c19-11 62 8 85-4 17-9 9-20-6-21-22-2-64 10-69-7-7-19 43-20 64-13 30 10 23 33 7 44-14 10-39 11-38 23 1 10 21 15 34 16" stroke={`url(#${id}-bowel)`} strokeWidth="12" />
            <path d="M96 129c-8-12-11-24-10-43 0-29 8-44 22-41 13 2 20 17 52 17 29 0 45-11 62-21 11-6 23 0 22 16-1 17-10 25-10 45 0 32-17 44-40 44-16 1-26 11-25 32" stroke="#8d1859" strokeWidth="27" />
            <path d="M96 129c-8-12-11-24-10-43 0-29 8-44 22-41 13 2 20 17 52 17 29 0 45-11 62-21 11-6 23 0 22 16-1 17-10 25-10 45 0 32-17 44-40 44-16 1-26 11-25 32" stroke={`url(#${id}-bowel)`} strokeWidth="20" />
            <path d="M96 129c-8-12-11-24-10-43 0-29 8-44 22-41 13 2 20 17 52 17 29 0 45-11 62-21 11-6 23 0 22 16-1 17-10 25-10 45 0 32-17 44-40 44-16 1-26 11-25 32" stroke="#ffb8ee" strokeOpacity=".59" strokeWidth="2.5" strokeDasharray="2 11" />
          </g>
        </svg>
      ) : <Activity className="mn-hero-pulse" strokeWidth={1.25} />}
    </div>
  );
}

export function BarrierIllustration() {
  return (
    <svg viewBox="0 0 320 276" role="img" aria-label="Illustration of tightly joined cells forming an intestinal barrier" className="mn-barrier-art">
      <rect width="320" height="276" fill="#c7eafa" />
      <path d="M0 242h320v34H0Z" fill="#eaa4bd" />
      <path d="M0 239c44 9 67 5 110 0 53-6 82 10 122 1 44-10 57-9 88-2v16H0Z" fill="#a86ab1" />
      {[9, 71, 133, 195, 257].map((x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <path d="M0 156v-9q5-14 10 0v12h5v-13q5-14 10 0v12h5v-13q5-14 10 0v13h5v-12q5-14 10 0v20l4 48q1 19-15 19H17Q0 233 0 218Z" fill="#f8a7bb" stroke="#e67193" strokeWidth="2.5" />
          <ellipse cx="28" cy="200" rx="14" ry="14" fill="#eb7899" />
        </g>
      ))}
      <path d="M121 169h21m-20 7h19" stroke="#6750a0" strokeWidth="3" strokeLinecap="round" />
      <path d="m76 99 52 64m-11-4 11 4-1-11" fill="none" stroke="#344d92" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="21" y="62" width="110" height="36" rx="10" fill="#a8d5fa" stroke="#6eabe7" strokeWidth="2" />
      <text x="76" y="84" textAnchor="middle" fill="#203960" fontSize="13" fontWeight="700" fontFamily="system-ui">Tight junction</text>
      {[[179, 54, -30], [227, 30, 16], [222, 81, 25]].map(([x, y, angle]) => (
        <rect key={x} x={x} y={y} width="34" height="13" rx="6.5" transform={`rotate(${angle} ${x} ${y})`} fill="#53bf80" stroke="#319b60" strokeWidth="2" />
      ))}
      <path d="m186 112 18-18m0 18-18-18" stroke="#dd4074" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export function StudyShortcuts({ title, study, counts, onSelect }: {
  title: string;
  study: StudyContent;
  counts: { flashcards: number; mcqs: number; clinical: number };
  onSelect: (tab: "summaries" | "atlas" | "flashcards" | "mcq" | "clinical" | "keywords" | "concepts", anchor?: string) => void;
}) {
  const { t } = useLocale();
  const tools = [
    { tab: "summaries", label: "Summaries", count: study.summaries.master.length, unit: "topics", icon: FileText, tone: "blue" },
    { tab: "summaries", anchor: "flowcharts", label: "Flowcharts", count: study.summaries.flowcharts.length, unit: "flowcharts", icon: GitFork, tone: "cyan" },
    { tab: "summaries", anchor: "mnemonics", label: "Mnemonics", count: study.summaries.mnemonics.length, unit: "memory aids", icon: Brain, tone: "pink" },
    { tab: "atlas", label: "Animations", count: study.loops.length, unit: "animations", icon: Play, tone: "pink" },
    { tab: "flashcards", label: "Flashcards", count: counts.flashcards, unit: "cards", icon: Layers, tone: "gold" },
    { tab: "mcq", label: "QBank · MCQs", count: counts.mcqs, unit: "questions", icon: ListChecks, tone: "green" },
    { tab: "clinical", label: "Clinical Scenarios", count: counts.clinical, unit: "cases", icon: Stethoscope, tone: "blue" },
    { tab: "keywords", label: "Keyword Match", count: study.keywords.length, unit: "keywords", icon: Tag, tone: "violet" },
    { tab: "concepts", label: "Concepts & Interlinks", count: study.concepts.length, unit: "concepts", icon: Link2, tone: "cyan" },
  ] as const;
  return (
    <section className="mn-study-shortcuts card" aria-label={t("Study tools")}>
      <div className="mn-shortcut-heading">
        <h3 dir="auto">{title}</h3>
        <span className="chip">{tools.filter((tool) => tool.count > 0).length}/{tools.length} {t("available")}</span>
      </div>
      <div className="mn-shortcut-grid">
        {tools.map((tool) => (
          <button type="button" className="mn-shortcut" key={tool.label} onClick={() => onSelect(tool.tab, "anchor" in tool ? tool.anchor : undefined)}>
            <span className="mn-tile-icon" data-tone={tool.tone}><tool.icon size={20} aria-hidden /></span>
            <span><strong>{t(tool.label)}</strong><small>{tool.count > 0 ? `${tool.count} ${t(tool.unit)}` : t("Open section")}</small></span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function CausePreview({ diagram, flowchart, explanation }: {
  diagram?: Diagram;
  flowchart?: StudyContent["summaries"]["flowcharts"][number];
  explanation?: string;
}) {
  const { t } = useLocale();
  const icons = [FlaskConical, Workflow, Activity];
  const tones = ["pink", "blue", "green"];
  const linkedNodes = diagram?.kind === "flow" && diagram.nodes.length > 1 && diagram.nodes.slice(0, -1).every((node, index) =>
    diagram.edges.some((edge) => edge.from === node.id && edge.to === diagram.nodes[index + 1].id)) ? diagram.nodes : null;
  const steps = linkedNodes ?? (flowchart && flowchart.steps.length > 1 ? flowchart.steps : null);
  if (!steps && !explanation) return null;
  return (
    <section className="mn-cause-preview card">
      <h3 className="mn-cause-heading"><Play size={13} aria-hidden /> {t("Cause → effect")}</h3>
      {steps ? (
        <ol className="mn-cause-steps" aria-label={flowchart?.title ?? diagram?.title} data-long={steps.length > 3}>
          {steps.map((step, index) => {
            const Icon = icons[index % icons.length];
            return <li key={index} data-tone={tones[index % tones.length]}>
              {index > 0 && <ArrowRight className="mn-step-arrow rtl:rotate-180" size={17} aria-hidden />}
              <Icon size={25} aria-hidden /><strong dir="auto">{step.label}</strong>
              {step.detail && <small dir="auto">{step.detail}</small>}
            </li>;
          })}
        </ol>
      ) : <p className="mn-cause-text" dir="auto">{explanation}</p>}
    </section>
  );
}
