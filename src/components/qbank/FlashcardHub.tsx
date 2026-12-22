"use client";
import { useEffect, useState } from "react";
import type { Diagram, Flashcard } from "@/lib/schema/lecture";
import type { HubLecture } from "@/lib/content/hub";
import { FlashcardDeck, type DeckCard } from "../flashcards/FlashcardDeck";

export function FlashcardHub({ lectures, diagrams, initialMode }: { lectures: HubLecture[]; diagrams: Record<string, Diagram[]>; initialMode?: string }) {
  const [sel, setSel] = useState<string>("all");
  const [cards, setCards] = useState<DeckCard[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    const ids = sel === "all" ? lectures.map((l) => l.id) : [sel];
    setCards(null);
    Promise.all(ids.map((id) => fetch(`/api/lectures/${id}/flashcards`).then(async (r) => (r.ok ? ((await r.json()).flashcards as Flashcard[]).map((c) => ({ ...c, lectureId: id, id: c.id })) : Promise.reject(new Error((await r.json()).error))))))
      .then((x) => setCards(x.flat()))
      .catch((e) => setErr(e.message));
  }, [sel, lectures]);
  const allDiagrams = sel === "all" ? Object.values(diagrams).flat() : diagrams[sel] ?? [];
  return (
    <div className="space-y-4">
      <div className="no-scrollbar flex gap-2 overflow-x-auto">
        <button className={`shrink-0 rounded-xl border px-3 py-2 text-sm font-bold ${sel === "all" ? "border-ink bg-ink text-paper" : "border-line bg-surface"}`} onClick={() => setSel("all")} data-testid="fc-all">All lectures</button>
        {lectures.map((l) => <button key={l.id} className={`shrink-0 rounded-xl border px-3 py-2 text-sm font-bold ${sel === l.id ? "border-ink bg-ink text-paper" : "border-line bg-surface"}`} onClick={() => setSel(l.id)}>{l.title}</button>)}
      </div>
      {err && <p className="text-bad">{err}</p>}
      {!cards ? <p className="text-muted">Loading cards…</p> : <FlashcardDeck key={sel + (initialMode ?? "")} cards={cards} diagrams={allDiagrams} exportUrl={sel !== "all" ? `/api/lectures/${sel}/flashcards?format=anki` : undefined} allowCustom={sel !== "all"} lectureIdForCustom={sel !== "all" ? sel : undefined} remember={`hub:${sel}`} />}
    </div>
  );
}
