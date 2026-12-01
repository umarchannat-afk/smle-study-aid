"use client";
import { useEffect, useState } from "react";
import type { Related } from "@/lib/content/lecture-evidence";
import { useLecture } from "../context";

export function RelatedLectures({id}:{id:string}) {
  const {openPage}=useLecture();
  const [rows,setRows]=useState<Related[]>([]);
  const [status,setStatus]=useState("Finding related passages…");
  useEffect(()=>{const c=new AbortController();
    fetch(`/api/lectures/${encodeURIComponent(id)}/related`,{signal:c.signal}).then(async r=>{
      if(!r.ok) throw Error();
      const data:Related[]=await r.json(); setRows(data);setStatus(data.length?"":"No related passages found in your accessible lectures.");
    }).catch(()=>{if(!c.signal.aborted)setStatus("Could not load related lectures.");});
    return ()=>c.abort();
  },[id]);
  return <section className="card space-y-3 p-4"><h2>Related Lectures</h2>{status && <p role="status">{status}</p>}{rows.map((r,i)=><details key={i} className="rounded-xl border border-line p-3"><summary className="cursor-pointer">{r.title} · slide {r.other.page} · {r.terms.join(", ")}</summary><p className="mt-2">Both passages discuss <strong>{r.terms.join(", ")}</strong>.</p><button className="btn btn-ghost btn-sm" onClick={()=>openPage(r.current.page)}>This lecture · slide {r.current.page}</button><blockquote dir="auto">{r.current.text}</blockquote><a className="text-teal underline" href={`/lectures/${r.id}?tab=slides#page-${r.other.page}`}>{r.title} · slide {r.other.page}</a><blockquote dir="auto">{r.other.text}</blockquote></details>)}</section>;
}
