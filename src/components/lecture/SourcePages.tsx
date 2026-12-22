"use client";
/** "Page 11" buttons for any study item: open the original slide in the viewer (inside its lecture) or the lecture at that slide (elsewhere). */
import { BookOpen } from "lucide-react";
import { useLecture } from "./context";
import { besideLink } from "@/components/shell/GoBack";

export function SourcePages({ pages, lectureId }: { pages: number[]; lectureId: string }) {
  const { lectureId: current, openPage } = useLecture();
  const inLecture = current !== "unknown" && current === lectureId;
  return <span className="inline-flex flex-wrap gap-1.5">
    {[...new Set(pages)].map((p) => inLecture
      ? <button key={p} type="button" className="page-ref" onClick={(e) => { e.stopPropagation(); openPage(p); }} aria-label={`Open source slide ${p}`}><BookOpen size={14} aria-hidden />Page {p}</button>
      : lectureId
        ? <a key={p} className="page-ref" href={`/lectures/${encodeURIComponent(lectureId)}?tab=slides&page=${p}`} onClick={besideLink(`/lectures/${encodeURIComponent(lectureId)}?tab=slides&page=${p}`)}><BookOpen size={14} aria-hidden />Page {p}</a>
        : <span key={p} className="page-ref">Page {p}</span>)}
  </span>;
}
