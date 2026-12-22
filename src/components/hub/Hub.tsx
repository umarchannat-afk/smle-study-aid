"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { BookOpen } from "lucide-react";
import type { Diagram, Keyword } from "@/lib/schema/lecture";
import type { HubLecture } from "@/lib/content/hub";
import { LectureProvider } from "../lecture/context";
import { openBeside } from "@/components/shell/GoBack";
import { UploadOnly } from "@/components/shell/ViewerContext";

export function LecturePicker({ lectures, selected, base }: { lectures: HubLecture[]; selected?: string | null; base: string }) {
  const ready = lectures.filter((l) => l.ready);
  if (!ready.length) return null;
  return (
    <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1" aria-label="Choose lecture">
      {ready.map((l) => (
        <Link key={l.id} href={`${base}?lecture=${l.id}`} scroll={false} data-testid={`pick-lecture-${l.id}`} className={`shrink-0 rounded-xl border px-3 py-2 text-left ${l.id === selected ? "border-ink bg-ink text-paper" : "border-line bg-surface hover:bg-sunken"}`}>
          <span className="block font-mono text-[10px] uppercase opacity-70">{l.subject}</span>
          <span className="block max-w-[240px] truncate text-sm font-bold">{l.title}</span>
        </Link>
      ))}
    </div>
  );
}

/** Provides lecture context on hub pages; slide references open the lecture page at that slide. */
export function HubLectureProvider({ lecture, diagrams, keywords, children }: { lecture: HubLecture; diagrams: Diagram[]; keywords: Keyword[]; children: React.ReactNode }) {
  const router = useRouter();
  const ctx = useMemo(() => ({ lectureId: lecture.id, title: lecture.title, pageCount: lecture.pageCount, diagrams, keywords, openPage: (n: number) => { const to = `/lectures/${lecture.id}?tab=slides&page=${n}`; if (!openBeside(to)) router.push(to); }, translateSection: async (section: string, itemId?: string) => {
    const response = await fetch(`/api/lectures/${encodeURIComponent(lecture.id)}/translation`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ section, itemId }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.translated) throw new Error(result.reason ?? result.error ?? "Arabic translation is unavailable.");
    return { translated: result.translated as unknown, status: result.status as "cached" | "generated" };
  } }), [lecture, diagrams, keywords, router]);
  return <LectureProvider value={ctx}>{children}</LectureProvider>;
}

export function EmptyLibrary() {
  return (
    <div className="card flex flex-col items-center gap-3 p-8 text-center" data-testid="empty-library">
      <BookOpen size={32} className="text-muted" />
      <p className="font-bold">No generated lectures yet</p>
      <UploadOnly><Link href="/upload" className="btn btn-primary">Upload a lecture</Link></UploadOnly>
    </div>
  );
}
