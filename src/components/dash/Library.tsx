"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Bookmark, BookmarkCheck, Trash2, Upload } from "lucide-react";
import { setLectureFlag, useProgress } from "@/lib/progress/client";
import { UploadOnly } from "@/components/shell/ViewerContext";

type Item = { id: string; title: string; subject: string; module: string; year: number | null; semester: number | null; pageCount: number; own: boolean; complete: boolean; generated: boolean; sourceFile: string; matchedStudy?: boolean };

export function Library({ items, initialQuery = "" }: { items: Item[]; initialQuery?: string }) {
  const router = useRouter();
  const lp = useProgress((p) => p.lectures);
  const [q, setQ] = useState(initialQuery);
  const [subject, setSubject] = useState("all");
  const [status, setStatus] = useState("all");
  const [onlyMarked, setOnlyMarked] = useState(false);
  const [sort, setSort] = useState("recent");
  const subjects = [...new Set(items.map((i) => i.subject))];
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    let l = items.filter((i) => (!term || `${i.title} ${i.module} ${i.subject}`.toLowerCase().includes(term) || (term === initialQuery.toLowerCase() && i.matchedStudy)) && (subject === "all" || i.subject === subject) && (!onlyMarked || lp[i.id]?.bookmarked));
    if (status !== "all") l = l.filter((i) => (lp[i.id]?.status ?? "not-started") === status);
    const pr = { high: 0, normal: 1, low: 2 } as const;
    l = [...l].sort((a, b) => sort === "title" ? a.title.localeCompare(b.title) : sort === "priority" ? pr[lp[a.id]?.priority ?? "normal"] - pr[lp[b.id]?.priority ?? "normal"] : (lp[b.id]?.opened ?? 0) - (lp[a.id]?.opened ?? 0));
    return l;
  }, [items, q, subject, status, onlyMarked, sort, lp, initialQuery]);

  return (
    <div className="space-y-4" data-testid="library">
      <div className="flex flex-wrap gap-2">
        <label className="relative min-w-[220px] flex-1"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><input className="input !pl-8" placeholder="Search lectures" value={q} onChange={(e) => setQ(e.target.value)} data-testid="library-search" /></label>
        <select className="input !w-auto" value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Subject"><option value="all">All subjects</option>{subjects.map((s) => <option key={s}>{s}</option>)}</select>
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="all">Any status</option><option value="not-started">Not started</option><option value="in-progress">In progress</option><option value="completed">Completed</option></select>
        <select className="input !w-auto" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="recent">Recently opened</option><option value="priority">Revision priority</option><option value="title">Title</option></select>
        <button className={`btn btn-ghost ${onlyMarked ? "!border-saffron" : ""}`} onClick={() => setOnlyMarked((m) => !m)} aria-pressed={onlyMarked}><Bookmark size={15} /> Bookmarked</button>
      </div>
      {!list.length && <div className="card p-8 text-center text-muted">No lectures match. <Link href="/upload" className="font-bold text-teal">Upload one</Link></div>}
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.map((i) => {
          const s = lp[i.id];
          const read = s?.pagesRead.length ?? 0;
          return (
            <li key={i.id} className="card flex flex-col p-4" data-testid={`lecture-card-${i.id}`}>
              <div className="flex items-start gap-2">
                <div className="flex flex-wrap gap-1"><span className="chip chip-teal">{i.subject}</span>{i.year && <span className="chip">Y{i.year}{i.semester ? ` S${i.semester}` : ""}</span>}{i.own ? <span className="chip">Uploaded</span> : <span className="chip chip-plum">Demo lecture</span>}</div>
                <button className="btn btn-ghost btn-sm ml-auto" aria-label={s?.bookmarked ? "Remove bookmark" : "Bookmark lecture"} onClick={() => setLectureFlag(i.id, { bookmarked: !s?.bookmarked })}>{s?.bookmarked ? <BookmarkCheck size={15} className="text-saffron" /> : <Bookmark size={15} />}</button>
              </div>
              <Link href={`/lectures/${i.id}`} className="mt-2 font-display text-lg font-bold leading-tight hover:text-teal">{i.title}</Link>
              <p className="text-xs text-muted">{i.module} · {i.pageCount} pages</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-sunken"><div className="h-full bg-teal" style={{ width: `${(read / i.pageCount) * 100}%` }} /></div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <span className={`chip ${i.complete ? "chip-teal" : i.generated ? "chip-saffron" : "chip-coral"}`}>{i.complete ? "Fully generated" : i.generated ? "Partly generated" : "Not generated"}</span>
                <select className="input !min-h-[30px] !w-auto !py-0 !text-xs" value={s?.status ?? "not-started"} onChange={(e) => setLectureFlag(i.id, { status: e.target.value as "not-started" })} aria-label="Completion status"><option value="not-started">Not started</option><option value="in-progress">In progress</option><option value="completed">Completed</option></select>
                <select className="input !min-h-[30px] !w-auto !py-0 !text-xs" value={s?.priority ?? "normal"} onChange={(e) => setLectureFlag(i.id, { priority: e.target.value as "normal" })} aria-label="Revision priority"><option value="high">High priority</option><option value="normal">Normal</option><option value="low">Low</option></select>
                {i.own && <button className="btn btn-ghost btn-sm ml-auto text-bad" aria-label="Delete lecture" onClick={async () => { if (confirm(`Delete "${i.title}"? This cannot be undone.`)) { await fetch(`/api/lectures/${i.id}`, { method: "DELETE" }); router.refresh(); } }}><Trash2 size={14} /></button>}
              </div>
            </li>
          );
        })}
      </ul>
      <UploadOnly><Link href="/upload" className="btn btn-ghost"><Upload size={15} /> Upload more lectures</Link></UploadOnly>
    </div>
  );
}
