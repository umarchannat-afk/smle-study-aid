"use client";
import { useMemo } from "react";
import { numberSummary } from "@/lib/content/number-summary";
import { useLecture } from "../context";

export function Numbers({ pages }: { pages: { n: number; text: string }[] }) {
  const { openPage } = useLecture();
  const groups = useMemo(() => numberSummary(pages), [pages]);
  const unreadable = pages.filter(page => !page.text.trim());
  return <section className="card space-y-4 p-4">
    <h2 className="text-xl font-bold">Number Summary</h2>
    {groups.map(({ heading, facts }, index) => <section key={heading} className="rounded-xl border border-line p-4">
      <h3 className="mb-2 text-lg font-bold">{index + 1}. {heading}</h3>
      <ul className="list-disc space-y-2 pl-5">{facts.map(({ page, subject, text }) => <li key={JSON.stringify([page, subject, text])}>
        {subject !== heading && <strong>{subject} · </strong>}
        {text.split(/([≈~<>≤≥]?\d+(?:[.,]\d+)*(?:[–-]\d+(?:\.\d+)?)?%?)/g).map((part, i) => i % 2 ? <strong key={i} className="text-teal">{part}</strong> : part)}
        {" "}<button className="btn btn-ghost btn-sm" onClick={() => openPage(page)}>Slide {page}</button>
      </li>)}</ul>
    </section>)}
    {!groups.length && <p>No numerical facts found in the available slide text.</p>}
    {!!unreadable.length && <p className="text-sm text-muted">No extracted text on slides {unreadable.map(p => p.n).join(", ")}. Figures on those slides may be missing.</p>}
  </section>;
}
