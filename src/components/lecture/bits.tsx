"use client";
import type { ReactNode } from "react";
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
          p.{p}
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
      {kicker && <div className="mn-kicker mn-kicker-accent mb-1.5">{kicker}</div>}
      <h2 className="mn-title">{title}</h2>
      {children && <div className="mn-lede mt-2">{children}</div>}
    </div>
  );
}

/** MiniMd's cleaning: readable math ($\alpha$ → α) and inline "•" bullets on their own lines. */
function mdLines(text: string): string[] {
  return cleanMath(String(text ?? "")).replace(/\s+•\s+/g, "\n• ").split("\n");
}

/** Inline **bold** → key-term pill, _x_ → muted emphasis. */
function renderInline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|_[^_]+_)/g).map((part, j) =>
    part.length > 4 && part.startsWith("**") && part.endsWith("**") ? <strong key={j} className="mn-term">{part.slice(2, -2)}</strong>
      : part.length > 2 && part.startsWith("_") && part.endsWith("_") ? <em key={j} className="text-muted">{part.slice(1, -1)}</em>
        : part ? <span key={j}>{part}</span> : null,
  );
}

/** Renders a tiny safe subset of markdown (**bold**, • bullets, line breaks) as React nodes. */
export function MiniMd({ text, className = "" }: { text: string; className?: string }) {
  const lines = mdLines(text);
  if (!lines.some((l) => l.trim())) return null;
  return (
    <div className={["space-y-2 leading-[1.7]", className].filter(Boolean).join(" ")}>
      {lines.map((line, i) => {
        if (!line.trim()) return null;
        // a blank line before this one was a paragraph break: keep a little extra air
        const cls = [line.startsWith("•") ? "ps-4 -indent-3" : "", i > 0 && !lines[i - 1].trim() ? "pt-1.5" : ""].filter(Boolean).join(" ");
        return <p key={i} className={cls || undefined}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

/* ---------- StudyMd: structured study text ("**Heading**" sections, term lists, numbered steps) ---------- */

type StudyStep = { n: string; label?: string; body: string };
type StudyBlock = { k: "p"; text: string } | { k: "bullets"; items: string[] } | { k: "steps"; items: StudyStep[] };
type StudySection = { heading?: string; blocks: StudyBlock[] };
type StudyTone = "trap" | "exam" | "clinical" | "look" | "tip";

const MD_HEADING = /^#{1,6}\s+(.+?)\s*#*$/;
const BOLD_HEADING = /^\*\*([^*]{1,100})\*\*\s*[:：]?$/;
const BULLET = /^(?:[•▪◦‣]|[-*–](?=\s))\s*(.*)$/;
const NUMBERED = /^(\d{1,2})[.)]\s+(.*)$/;
const DEF_BOLD_COLON = /^\*\*([^*]{1,80}?)[:：]\*\*\s*(.+)$/;
const DEF_BOLD = /^\*\*([^*]{1,80}?)\*\*(?:\s*[:：—–]|\s+-)\s*(.+)$/;
const DEF_PLAIN = /^([^:：*—–]{1,48}?)(?:\s*[:：]|\s+[—–])\s+(.+)$/;
const STEP_LABEL = /^\*\*([^*]{1,60}?)(?:[:：]\*\*|\*\*\s*[:：])\s*(.*)$/;
/** horizontal rules and stray markers ("---", "#", "**") carry no text */
const RULE = /^[-*_•#>–—=]+$/;

const TONES: { tone: StudyTone; re: RegExp; Icon: LucideIcon }[] = [
  { tone: "trap", re: /\btraps?\b|pitfall/i, Icon: AlertTriangle },
  { tone: "exam", re: /exam (?:may ask|lens|keyword|tip)|high.?yield/i, Icon: Target },
  { tone: "clinical", re: /why this matters|clinical/i, Icon: Stethoscope },
  { tone: "look", re: /what to look for|mechanism|how (?:does )?it happen|\bwhy\b/i, Icon: Search },
  { tone: "tip", re: /memory|mnemonic/i, Icon: Lightbulb },
];

function parseStudy(text: string): StudySection[] {
  let cur: StudySection = { blocks: [] };
  const sections = [cur];
  for (const raw of mdLines(text)) {
    const line = raw.trim().replace(/^>\s?/, "");
    if (!line || RULE.test(line)) continue;
    const heading = (line.match(MD_HEADING)?.[1] ?? line.match(BOLD_HEADING)?.[1] ?? "").replace(/\*\*/g, "").replace(/\s*[:：]\s*$/, "").trim();
    if (heading) {
      cur = { heading, blocks: [] };
      sections.push(cur);
      continue;
    }
    const last = cur.blocks[cur.blocks.length - 1];
    const num = line.match(NUMBERED);
    if (num) {
      const n = num[1];
      const rest = num[2].trim();
      const lab = rest.match(STEP_LABEL);
      const step: StudyStep = lab && lab[2].trim() ? { n, label: lab[1].trim(), body: lab[2].trim() } : { n, body: lab ? lab[1].trim() : rest };
      // "1." after a different number starts a new list
      if (last?.k === "steps" && !(n === "1" && last.items[last.items.length - 1]?.n !== "1")) last.items.push(step);
      else cur.blocks.push({ k: "steps", items: [step] });
      continue;
    }
    const bullet = line.match(BULLET);
    if (bullet) {
      const item = bullet[1].trim();
      if (!item) continue;
      if (last?.k === "bullets") last.items.push(item);
      else cur.blocks.push({ k: "bullets", items: [item] });
      continue;
    }
    // an indented line continues the list item above it
    if (/^\s{2,}/.test(raw) && last && last.k !== "p") {
      if (last.k === "bullets") last.items[last.items.length - 1] += ` ${line}`;
      else { const st = last.items[last.items.length - 1]; st.body = `${st.body} ${line}`; }
      continue;
    }
    cur.blocks.push({ k: "p", text: line });
  }
  return sections;
}

/** A run of bullets becomes definition cards only when every bullet is "term — meaning". */
function asDefs(items: string[]): { term: string; meaning: string }[] | null {
  const defs: { term: string; meaning: string }[] = [];
  let bold = false;
  for (const item of items) {
    const b = item.match(DEF_BOLD_COLON) ?? item.match(DEF_BOLD);
    if (b) { bold = true; defs.push({ term: b[1].trim().replace(/[:：]$/, ""), meaning: b[2].trim() }); continue; }
    const p = item.match(DEF_PLAIN);
    if (p && p[1].trim().split(/\s+/).length <= 6) { defs.push({ term: p[1].trim(), meaning: p[2].trim() }); continue; }
    return null;
  }
  return defs.length >= 2 || bold ? defs : null;
}

function StudyBlockView({ b }: { b: StudyBlock }) {
  if (b.k === "p") return <p>{renderInline(b.text)}</p>;
  if (b.k === "steps") {
    const start = Number.parseInt(b.items[0]?.n ?? "1", 10) || 1;
    return (
      <ol className="mn-steps">
        {b.items.map((st, i) => (
          <li key={i} className="mn-step">
            <span className="mn-step-badge">{start + i}</span>
            {st.label && <span className="mn-step-label">{renderInline(st.label)}</span>}
            <div className="mn-step-body">{renderInline(st.body)}</div>
          </li>
        ))}
      </ol>
    );
  }
  const defs = asDefs(b.items);
  if (defs) {
    return (
      <dl className="mn-defs">
        {defs.map((d, i) => (
          <div key={i} className="mn-def">
            <dt>{renderInline(d.term)}</dt>
            <dd>{renderInline(d.meaning)}</dd>
          </div>
        ))}
      </dl>
    );
  }
  return <ul className="mn-bullets">{b.items.map((x, i) => <li key={i}>{renderInline(x)}</li>)}</ul>;
}

function StudySectionView({ s }: { s: StudySection }) {
  const body = s.blocks.length > 0 ? <div className="space-y-3">{s.blocks.map((b, i) => <StudyBlockView key={i} b={b} />)}</div> : null;
  if (!s.heading) return body;
  const tone = TONES.find((x) => x.re.test(s.heading ?? ""));
  if (tone) {
    const Icon = tone.Icon;
    return (
      <section className="mn-callout" data-tone={tone.tone}>
        <h5 className="mn-kicker"><Icon size={15} aria-hidden />{renderInline(s.heading)}</h5>
        {body}
      </section>
    );
  }
  return (
    <section>
      <h5 className="mn-kicker mb-2.5">{renderInline(s.heading)}</h5>
      {body}
    </section>
  );
}

/**
 * Structured renderer for multi-section study text (AI "explain in depth" and tutor answers):
 * "**Heading**" / "# Heading" lines start sections (exam, trap, clinical, look-for and memory headings become
 * tinted callouts), "term — meaning" bullets become definition cards, numbered lines a stepper.
 * Text without headings renders like MiniMd at reading size. Never throws; empty text renders nothing.
 */
export function StudyMd({ text, className = "" }: { text: string; className?: string }) {
  const raw = String(text ?? "");
  if (!raw.trim()) return null;
  let sections: StudySection[] | null = null;
  try { sections = parseStudy(raw); } catch { sections = null; }
  if (!sections || !sections.some((s) => s.heading)) {
    return (
      <div className={["mn-read", className].filter(Boolean).join(" ")} dir="auto">
        <MiniMd text={raw} />
      </div>
    );
  }
  return (
    <div className={["mn-read mn-stack", className].filter(Boolean).join(" ")} dir="auto">
      {sections.map((s, i) => <StudySectionView key={i} s={s} />)}
    </div>
  );
}
