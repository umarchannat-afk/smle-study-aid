"use client";
import { BookOpen } from "lucide-react";
import { AlertTriangle, Lightbulb, Search, Stethoscope, Target, type LucideIcon } from "lucide-react";
import { cleanMath } from "@/lib/text/math";
import type { Provenance } from "@/lib/schema/lecture";
import { useLecture } from "./context";

const PROV: Record<Provenance, { label: string; cls: string; title: string }> = {
  lecture: { label: "Lecture", cls: "chip-teal", title: "Directly supported by your uploaded lecture" },
  simplified: { label: "Simplified", cls: "chip-plum", title: "An explanation added to simplify lecture content" },
  supplementary: { label: "Supplementary", cls: "chip-saffron", title: "Verified extra knowledge that is NOT in your lecture" },
  review: { label: "Needs review", cls: "chip-coral", title: "Uncertain — flagged for educator review" },
};

export function ProvBadge({ p }: { p: Provenance }) {
  const x = PROV[p];
  return (
    <span className={`chip ${x.cls}`} title={x.title}>
      {x.label}
    </span>
  );
}

export function ProvLegend() {
  return (
    <div className="flex flex-wrap gap-2 text-xs">
      {(Object.keys(PROV) as Provenance[]).map((k) => (
        <span key={k} className="flex items-center gap-1.5">
          <ProvBadge p={k} /> <span className="text-muted">{PROV[k].title}</span>
        </span>
      ))}
    </div>
  );
}

export function Refs({ pages, className = "" }: { pages: number[]; className?: string }) {
  const { openPage } = useLecture();
  return (
    <span className={`inline-flex flex-wrap gap-1 align-middle ${className}`}>
      {[...new Set(pages)].map((p) => (
        <button key={p} className="page-ref" onClick={() => openPage(p)} aria-label={`Open source slide ${p}`}>
          <BookOpen size={14} aria-hidden />Page {p}
        </button>
      ))}
    </span>
  );
}

export function Priority({ p }: { p: "high" | "medium" | "low" }) {
  return <span className={`chip ${p === "high" ? "chip-coral" : p === "medium" ? "chip-saffron" : ""}`}>{p === "high" ? "HIGH-YIELD" : p === "medium" ? "Important" : "Good to know"}</span>;
}

export function SectionTitle({ kicker, title, children }: { kicker?: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5">
      {kicker && <p className="mn-kicker mb-1.5">{kicker}</p>}
      <h2 className="mn-title">{title}</h2>
      {children && <div className="mn-measure mt-2 text-[length:var(--mn-read-size)] leading-relaxed text-muted">{children}</div>}
    </div>
  );
}

/** Renders a tiny safe subset of markdown (**bold**, • bullets, line breaks) as React nodes. */
function stripHtmlAndPageRefs(t: string): string {
  return t
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\b[Ff]igure prompt:[^\n]*/g, "")
    .replace(/(?:^|\s)p\d{1,4}(?=\s|$|[.,;:])/gm, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Shared cleaning for MiniMd and StudyMd: math, HTML, page refs, inline bullets split onto their own lines. */
function cleanLines(text: string): string[] {
  const clean = stripHtmlAndPageRefs(cleanMath(text));
  return clean.replace(/<br\s*\/?>/gi, "\n").replace(/\s+•\s+/g, "\n• ").split("\n").map((l) => l.trim()).filter((l, i, a) => !(l === "" && a[i - 1] === ""));
}

/** A bold run that reads as a label ("Mechanism:") or a whole sentence stays plain semibold instead of a term pill. */
const notATerm = (inner: string) => inner.length > 48 || inner.trim().split(/\s+/).length > 6 || /[:：.!?]\s*$/.test(inner);

/** Inline **term** → subtle term pill; **Label:** and long bold runs → plain semibold; _aside_ → muted italic. */
function inlineMd(body: string): React.ReactNode[] {
  return body.split(/(\*\*[^*\n]+\*\*|(?<![\p{L}\p{N}_])_[^_\n]+_(?![\p{L}\p{N}_]))/u).filter((part) => part !== "").map((part, j) => {
    if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) {
      const inner = part.slice(2, -2);
      return notATerm(inner)
        ? <strong key={j} className="font-semibold">{inner}</strong>
        : <strong key={j} className="mn-term">{inner}</strong>;
    }
    if (part.length > 2 && part.startsWith("_") && part.endsWith("_")) return <em key={j} className="text-muted">{part.slice(1, -1)}</em>;
    return <span key={j}>{part}</span>;
  });
}

export function MiniMd({ text, className = "" }: { text: string; className?: string }) {
  const lines = cleanLines(text);
  if (!lines.some((l) => l)) return null;
  return (
    <div className={`space-y-2 text-[15px] leading-[1.7] ${className}`.trim()}>
      {lines.map((line, i) => {
        const bullet = /^[•\-\*]\s+/.test(line);
        const body = bullet ? line.replace(/^[•\-\*]\s+/, "") : line;
        const parts = inlineMd(body);
        if (bullet) return <p key={i} className="flex gap-2.5"><span className="mt-[.66em] h-1.5 w-1.5 shrink-0 rounded-full bg-teal" aria-hidden /><span className="min-w-0">{parts}</span></p>;
        return <p key={i}>{parts}</p>;
      })}
    </div>
  );
}

/* ---------- StudyMd: multi-section study text ("**Heading**\n\nbody" blocks) as kickers, callouts, definition cards and steppers ---------- */

type Tone = "trap" | "exam" | "clinical" | "look" | "tip";
type Def = { term: string; meaning: string };
type Step = { n: string; label: string; body: string };
type Block =
  | { kind: "p"; text: string }
  | { kind: "ul"; items: string[] }
  | { kind: "defs"; items: Def[] }
  | { kind: "steps"; items: Step[] };
type Section = { heading: string | null; blocks: Block[] };

const TONE_ICON: Record<Tone, LucideIcon> = { trap: AlertTriangle, exam: Target, clinical: Stethoscope, look: Search, tip: Lightbulb };

const HEADING_BOLD = /^\*\*([^*\n]{1,80})\*\*\s*[:：]?$/;
const HEADING_HASH = /^#{1,6}\s+(.+?)\s*#*$/;
const BULLET = /^[•\-\*–]\s+(.*)$/;
const NUMBERED = /^(\d{1,3})[.)]\s+(.*)$/;
const DEF_ITEM = /^\*\*([^*\n]{1,80}?)\*\*(?:\s*[:：—–]|\s+-)\s*(.+)$/;
const DEF_ITEM_COLON = /^\*\*([^*\n]{1,80}?)[:：]\*\*\s*(.+)$/;
const STEP_LABEL = /^\*\*([^*\n]{1,40}?)[:：]\*\*\s*(.*)$|^\*\*([^*\n]{1,40}?)\*\*\s*[:：]\s*(.*)$/;

function toneOf(heading: string): Tone | null {
  const h = heading.toLowerCase();
  if (/exam trap|pitfall|\btraps?\b/.test(h)) return "trap";
  if (/exam may ask|exam lens|exam keyword|exam tip|high.?yield/.test(h)) return "exam";
  if (/why this matters|clinical/.test(h)) return "clinical";
  if (/what to look for|mechanism|how (?:does )?it happen/.test(h)) return "look";
  if (/memory|mnemonic/.test(h)) return "tip";
  return null;
}

function headingOf(line: string): string | null {
  const bold = HEADING_BOLD.exec(line);
  const raw = bold ? bold[1] : HEADING_HASH.exec(line)?.[1];
  if (!raw) return null;
  const text = raw.replace(/\*\*/g, "").replace(/\s*[:：]\s*$/, "").trim();
  // a fully bold sentence is emphasis, not a heading
  if (!text || (bold && /[.!?]$/.test(text))) return null;
  return text;
}

function defOf(item: string): Def | null {
  const m = DEF_ITEM_COLON.exec(item) ?? DEF_ITEM.exec(item);
  if (!m) return null;
  const term = m[1].trim();
  const meaning = m[2].trim();
  return term && meaning ? { term, meaning } : null;
}

function stepOf(n: string, text: string): Step {
  const m = STEP_LABEL.exec(text);
  if (!m) return { n, label: "", body: text };
  return { n, label: (m[1] ?? m[3] ?? "").trim(), body: (m[2] ?? m[4] ?? "").trim() };
}

function parseStudy(text: string): Section[] {
  const sections: Section[] = [];
  const open: { section: Section; bullets: string[]; steps: Step[] } = { section: { heading: null, blocks: [] }, bullets: [], steps: [] };
  const flushLists = () => {
    const { section, bullets, steps } = open;
    if (bullets.length) {
      const defs = bullets.map(defOf);
      section.blocks.push(defs.every((d): d is Def => d !== null) ? { kind: "defs", items: defs } : { kind: "ul", items: bullets });
    }
    if (steps.length) section.blocks.push({ kind: "steps", items: steps });
    open.bullets = [];
    open.steps = [];
  };
  const flushSection = () => {
    flushLists();
    if (open.section.heading || open.section.blocks.length) sections.push(open.section);
  };
  for (const line of cleanLines(text)) {
    if (!line) continue; // blank lines separate paragraphs; a list may continue after one
    const heading = headingOf(line);
    if (heading) {
      flushSection();
      open.section = { heading, blocks: [] };
      continue;
    }
    const bullet = BULLET.exec(line);
    if (bullet) {
      if (open.steps.length) flushLists();
      open.bullets.push(bullet[1].trim());
      continue;
    }
    const numbered = NUMBERED.exec(line);
    if (numbered) {
      if (open.bullets.length) flushLists();
      open.steps.push(stepOf(numbered[1], numbered[2].trim()));
      continue;
    }
    flushLists();
    open.section.blocks.push({ kind: "p", text: line });
  }
  flushSection();
  // a lone bold line is emphasis, not a section heading with nothing under it
  if (sections.length === 1 && sections[0].heading && !sections[0].blocks.length) return [{ heading: null, blocks: [{ kind: "p", text: `**${sections[0].heading}**` }] }];
  return sections;
}

function StudyBlocks({ blocks }: { blocks: Block[] }) {
  return <>{blocks.map((b, i) => {
    const gap = i === 0 ? undefined : b.kind === "p" ? "mt-3" : "mt-4";
    if (b.kind === "p") return <p key={i} className={gap}>{inlineMd(b.text)}</p>;
    if (b.kind === "ul") return (
      <ul key={i} role="list" className={gap ? `space-y-2 ${gap}` : "space-y-2"}>
        {b.items.map((item, j) => <li key={j} className="flex gap-2.5"><span className="mt-[.7em] size-1.5 shrink-0 rounded-full bg-teal" aria-hidden /><span className="min-w-0">{inlineMd(item)}</span></li>)}
      </ul>
    );
    if (b.kind === "defs") return (
      <dl key={i} className={gap ? `mn-defs ${gap}` : "mn-defs"}>
        {b.items.map((d, j) => <div key={j} className="mn-def"><dt>{d.term}</dt><dd>{inlineMd(d.meaning)}</dd></div>)}
      </dl>
    );
    return (
      <ol key={i} role="list" className={gap ? `mn-steps ${gap}` : "mn-steps"}>
        {b.items.map((s, j) => (
          <li key={j} className="mn-step">
            <span className="mn-step-badge">{s.n}</span>
            {s.label && <span className="mn-step-label">{s.label}</span>}
            {s.body && <div className={s.label ? "mn-step-body" : "mn-step-body pt-[.2rem]"}>{inlineMd(s.body)}</div>}
          </li>
        ))}
      </ol>
    );
  })}</>;
}

/**
 * Structured renderer for multi-section study text (for example buildDetailedExplanation()):
 * "**Heading**" lines start sections; "• **term** — meaning" bullets become definition cards;
 * "1. **Label:** text" lines become a stepper; exam / trap / clinical / look / tip headings become tinted callouts.
 * Pure presentation: odd input degrades to plain paragraphs and empty input renders nothing.
 */
export function StudyMd({ text, className = "" }: { text: string; className?: string }) {
  const source = typeof text === "string" ? text : String(text ?? "");
  let sections: Section[];
  try {
    sections = parseStudy(source);
  } catch {
    // MiniMd shares cleanLines(): if that is what failed, fall back to the raw text instead of throwing again
    try { cleanLines(source); } catch { return <p className={`mn-read whitespace-pre-line ${className}`.trim()} dir="auto">{source}</p>; }
    return <MiniMd text={source} className={className} />;
  }
  if (!sections.length) return null;
  return (
    <div className={`mn-read mn-stack mn-studymd ${className}`.trim()} dir="auto">
      {sections.map((section, i) => {
        const tone = section.heading ? toneOf(section.heading) : null;
        if (tone) {
          const Icon = TONE_ICON[tone];
          return (
            <section key={i} className="mn-callout" data-tone={tone}>
              <h5 className="mn-kicker mb-2"><Icon size={15} aria-hidden />{section.heading}</h5>
              <StudyBlocks blocks={section.blocks} />
            </section>
          );
        }
        return (
          <section key={i}>
            {section.heading && <h5 className="mn-kicker mb-2.5">{section.heading}</h5>}
            <StudyBlocks blocks={section.blocks} />
          </section>
        );
      })}
    </div>
  );
}
