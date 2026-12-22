"use client";
import { BookOpen } from "lucide-react";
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
    <div className="mb-4">
      {kicker && <div className="card-tab">{kicker}</div>}
      <h2 className="text-2xl font-bold">{title}</h2>
      {children && <div className="mt-1 text-[15px] text-muted">{children}</div>}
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

export function MiniMd({ text }: { text: string }) {
  const clean = stripHtmlAndPageRefs(cleanMath(text));
  const lines = clean.replace(/<br\s*\/?>/gi, "\n").replace(/\s+•\s+/g, "\n• ").split("\n").map((l) => l.trim()).filter((l, i, a) => !(l === "" && a[i - 1] === ""));
  if (!lines.some((l) => l)) return null;
  return (
    <div className="space-y-1.5 text-[15px] leading-relaxed">
      {lines.map((line, i) => {
        // "### Heading" (Arabic answer sections) renders as a heading, not as raw hashes
        const heading = /^#{1,4}\s+/.test(line);
        if (heading) return <p key={i} className="pt-1 font-bold">{line.replace(/^#{1,4}\s+/, "")}</p>;
        const bullet = /^[•\-\*]\s+/.test(line);
        const body = bullet ? line.replace(/^[•\-\*]\s+/, "") : line;
        const parts = body.split(/(\*\*[^*]+\*\*|_[^_]+_)/g).map((part, j) =>
          part.startsWith("**") ? <strong key={j}>{part.slice(2, -2)}</strong> : part.startsWith("_") && part.endsWith("_") ? <em key={j} className="text-muted">{part.slice(1, -1)}</em> : <span key={j}>{part}</span>,
        );
        if (bullet) return <p key={i} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal" /><span>{parts}</span></p>;
        return <p key={i}>{parts}</p>;
      })}
    </div>
  );
}
