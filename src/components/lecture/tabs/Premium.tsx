"use client";
import { useEffect, useState } from "react";
import type { ClinicalMCQ, Flashcard, MCQ } from "@/lib/schema/lecture";
import { FlashcardDeck } from "../../flashcards/FlashcardDeck";
import { McqPlayer } from "../../quiz/McqPlayer";
import { UpgradePanel } from "../../ui/Upgrade";
import { useLecture } from "../context";
import { SectionTitle } from "../bits";
import { MoreSlider } from "../MoreSlider";
import { MORE_BATCH, MORE_MAX, type MoreKind } from "@/lib/content/more-limits";
import { OPEN_EDITION } from "@/lib/edition";

/** Premium data is fetched from entitlement-checked API routes — never embedded in the page. */
function usePremium<T>(url: string) {
  const [s, setS] = useState<{ data?: T; status: "loading" | "ok" | "forbidden" | "error"; msg?: string }>({ status: "loading" });
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let live = true;
    fetch(url, { cache: "no-store" }).then(async (r) => {
      if (!live) return;
      if (r.status === 403) return setS({ status: "forbidden" });
      if (!r.ok) return setS({ status: "error", msg: (await r.json().catch(() => ({}))).error });
      setS({ status: "ok", data: await r.json() });
    }).catch(() => live && setS({ status: "error", msg: "Network error" }));
    return () => { live = false; };
  }, [url, turn]);
  return { ...s, reload: () => setTurn((n) => n + 1) };
}

/** Slider under a section title (server app only). Each request adds one batch; the list is loaded again after each. */
function AddMore({ lectureId, kind, label, have, reload }: { lectureId: string; kind: MoreKind; label: string; have: number; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (OPEN_EDITION) return null;
  const add = async (count: number) => {
    setBusy(true); setError(null);
    try {
      // one request per batch plus one spare at most, so a lecture with few facts left cannot use up the free AI
      let left = Math.ceil((count - have) / MORE_BATCH[kind]) + 1;
      for (let total = have; total < count; left--) {
        if (!left) { setError("The AI found fewer new facts than you asked for. Everything made so far is kept."); break; }
        const r = await fetch(`/api/lectures/${lectureId}/more`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, count }) });
        const j = (await r.json().catch(() => ({}))) as { total?: number; added?: number; error?: string };
        if (!r.ok) { setError(j.error ?? "More could not be made right now."); break; }
        if (!j.added) { if ((j.total ?? 0) < count) setError("The AI found no more new facts this time. Everything made so far is kept."); break; }
        total = j.total ?? count;
        reload();
      }
    } catch { setError("The connection dropped. Everything made so far is kept."); }
    setBusy(false);
  };
  return (
    <div className="space-y-2">
      <MoreSlider label={label} have={have} max={MORE_MAX[kind]} batch={MORE_BATCH[kind]} busy={busy} onAdd={(n) => void add(n)} />
      {error && <p role="alert" className="rounded-lg bg-saffron-soft px-3 py-2 text-sm text-saffron">{error}</p>}
    </div>
  );
}

/** In Arabic mode, swap items for their assembled Arabic copies (same ids, same answer indices). */
function inArabic<T extends { id: string }>(items: T[], arabic: T[] | undefined, lang: string | undefined): T[] {
  if (lang !== "ar" || !arabic?.length) return items;
  const byId = new Map(arabic.map((x) => [x.id, x]));
  return items.map((x) => byId.get(x.id) ?? x);
}

export function PremiumFlashcards({ lectureId }: { lectureId: string }) {
  const { diagrams, contentLang, arabic } = useLecture();
  const raw = usePremium<{ flashcards: Flashcard[] }>(`/api/lectures/${lectureId}/flashcards`);
  const s = raw.data ? { ...raw, data: { ...raw.data, flashcards: inArabic(raw.data.flashcards, arabic?.flashcards, contentLang) } } : raw;
  if (s.status === "loading") return <p className="text-muted">Loading flashcards…</p>;
  if (s.status === "forbidden") return <UpgradePanel feature="Flashcards" />;
  if (s.status === "error" || !s.data) return <p className="text-bad">Could not load flashcards: {s.msg}</p>;
  if (!s.data.flashcards.length) return <p className="text-muted">Flashcards have not been generated for this lecture yet.</p>;
  return (
    <div className="space-y-4">
      <SectionTitle kicker="Section 8 · Flashcards & active recall" title={`${s.data.flashcards.length} flashcards`}>Rate each card after revealing it — FSRS schedules the next review so forgotten cards come back sooner.</SectionTitle>
      <AddMore lectureId={lectureId} kind="flashcards" label="Flashcards" have={s.data.flashcards.length} reload={raw.reload} />
      <FlashcardDeck cards={s.data.flashcards.map((c) => ({ ...c, lectureId }))} diagrams={diagrams} exportUrl={`/api/lectures/${lectureId}/flashcards?format=anki`} allowCustom lectureIdForCustom={lectureId} remember={lectureId} />
    </div>
  );
}

export function PremiumQuestions({ lectureId, kind }: { lectureId: string; kind: "short" | "clinical" }) {
  const { title, contentLang, arabic } = useLecture();
  const raw = usePremium<{ mcqs: MCQ[]; clinical: ClinicalMCQ[] }>(`/api/lectures/${lectureId}/questions`);
  const s = raw.data ? { ...raw, data: { mcqs: inArabic(raw.data.mcqs, arabic?.mcqs, contentLang), clinical: inArabic(raw.data.clinical, arabic?.clinical, contentLang) } } : raw;
  if (s.status === "loading") return <p className="text-muted">Loading questions…</p>;
  if (s.status === "forbidden") return <UpgradePanel feature="the QBank" />;
  if (s.status === "error" || !s.data) return <p className="text-bad">Could not load questions: {s.msg}</p>;
  const list = kind === "short" ? s.data.mcqs : s.data.clinical;
  if (!list.length) return <p className="text-muted">Questions have not been generated for this lecture yet.</p>;
  return (
    <div className="space-y-4">
      <SectionTitle kicker={kind === "short" ? "Section 9" : "Section 10"} title={kind === "short" ? `${list.length} short MCQs` : `${list.length} long clinical scenarios`}>
        Two hints per question, an explanation for every option, and source slides. Study mode explains immediately; exam mode reveals after you submit.
      </SectionTitle>
      {kind === "clinical" && <AddMore lectureId={lectureId} kind="clinical" label="Clinical cases" have={list.length} reload={raw.reload} />}
      <McqPlayer items={list.map((q) => ({ lectureId, kind, q }))} title={title} remember={`${lectureId}:${kind}`} />
    </div>
  );
}
