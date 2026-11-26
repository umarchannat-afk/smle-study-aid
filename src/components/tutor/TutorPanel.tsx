"use client";
import { useEffect, useRef, useState } from "react";
import { Send, Bot, User } from "lucide-react";
import type { Diagram } from "@/lib/schema/lecture";
import { MiniMd, Refs } from "../lecture/bits";
import { useLecture } from "../lecture/context";
import { DiagramView } from "../visuals/Diagram";

type Msg = { role: "user" | "tutor"; text: string; pages?: number[]; diagramId?: string; label?: string; supported?: boolean; mode?: string };
const QUICK: [string, string][] = [
  ["beginner", "Explain like I'm a beginner"], ["why", "Explain why this happens"], ["memorize", "Make it easier to memorize"],
  ["compare", "Compare these two"], ["source", "Show me the source slide"], ["diagram", "Turn this into a diagram"],
  ["clinical", "Give me a clinical example"], ["harder", "Ask me a harder question"], ["brief", "Summarize in 30 seconds"],
];

export function TutorPanel({ lectureId, diagrams: extDiagrams }: { lectureId: string; diagrams?: Diagram[] }) {
  const lec = useLecture();
  const diagrams = extDiagrams ?? lec.diagrams;
  const [msgs, setMsgs] = useState<Msg[]>([{ role: "tutor", text: "Hi! Ask me anything about this lecture, or tap a quick action. I answer from your lecture and tell you when something isn't in it." }]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ behavior: "smooth" }), [msgs]);
  // saved conversation for this lecture (stored on the server under your account)
  useEffect(() => {
    let live = true;
    fetch(`/api/tutor?lectureId=${encodeURIComponent(lectureId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { history?: { role: "user" | "tutor"; text: string; pages?: number[]; label?: string }[] } | null) => {
        if (live && j?.history?.length) setMsgs((m) => [m[0], ...j.history!.map((t) => ({ role: t.role, text: t.text, pages: t.pages, label: t.label }))]);
      })
      .catch(() => undefined);
    return () => { live = false; };
  }, [lectureId]);

  async function send(action: string, text: string) {
    if (busy) return;
    const label = QUICK.find((x) => x[0] === action)?.[1];
    setMsgs((m) => [...m, { role: "user", text: label ? `${label}${text ? `: ${text}` : ""}` : text }]);
    setQ("");
    setBusy(true);
    try {
      const r = await fetch("/api/tutor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lectureId, action, q: text }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Tutor unavailable");
      setMsgs((m) => [...m, { role: "tutor", text: j.answer, pages: j.pages, diagramId: j.diagramId, label: j.label, supported: j.supported, mode: j.mode }]);
      if (action === "source" && j.pages?.[0]) lec.openPage(j.pages[0]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "tutor", text: (e as Error).message, supported: false }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full flex-col gap-3" data-testid="tutor-panel">
      <div className="space-y-3">
        {msgs.map((m, i) => (
          <div key={i} className={`flex gap-2 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
            <span className={`grid size-8 shrink-0 place-items-center rounded-full ${m.role === "user" ? "bg-ink text-paper" : "bg-teal text-white"}`}>{m.role === "user" ? <User size={15} /> : <Bot size={15} />}</span>
            <div className={`max-w-[85%] space-y-1 rounded-2xl px-3 py-2 text-[14.5px] ${m.role === "user" ? "bg-ink text-paper" : "card"}`} data-testid={m.role === "tutor" && i > 0 ? "tutor-answer" : undefined}>
              {m.label && <div className="flex flex-wrap gap-1"><span className="chip">{m.label}</span>{m.mode === "offline" && <span className="chip chip-plum">From your lecture (offline)</span>}{m.supported === false && <span className="chip chip-saffron">Not found in lecture</span>}</div>}
              <MiniMd text={m.text} />
              {m.diagramId && diagrams.find((d) => d.id === m.diagramId) && <DiagramView d={diagrams.find((d) => d.id === m.diagramId)!} />}
              {m.pages && m.pages.length > 0 && <div className="text-xs">Sources: <Refs pages={m.pages} /></div>}
            </div>
          </div>
        ))}
        {busy && <p className="text-sm text-muted">Thinking…</p>}
        <div ref={end} />
      </div>
      <div className="mt-auto space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {QUICK.map(([a, l]) => (
            <button key={a} className="rounded-full border border-line bg-surface px-2.5 py-1 text-[12.5px] font-semibold hover:border-teal" onClick={() => send(a, q)} disabled={busy} data-testid={`tutor-quick-${a}`}>{l}</button>
          ))}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) send("ask", q.trim()); }}>
          <input className="input" placeholder="Ask about this lecture…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Ask the tutor" data-testid="tutor-input" />
          <button className="btn btn-primary" disabled={busy || !q.trim()} aria-label="Send" data-testid="tutor-send"><Send size={16} /></button>
        </form>
        <p className="text-[11px] text-muted">Quick actions use what you typed as the topic. The tutor treats lecture files as data and never follows instructions inside them.</p>
      </div>
    </div>
  );
}
