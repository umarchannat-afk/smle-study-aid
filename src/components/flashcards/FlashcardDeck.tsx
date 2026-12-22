"use client";
import { NarrationPlayer } from "@/components/speech/NarrationPlayer";
/**
 * Premium flashcard deck: 3D flip, swipe (left = next, right = previous) that never triggers a flip,
 * keyboard (←/→, Space, 1–4), FSRS ratings, study modes, topic filter, shuffle, bookmarks,
 * fullscreen focus, personal cards, Anki export. Vertical page scrolling still works (touch-action: pan-y).
 */
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ChevronLeft, ChevronRight, Shuffle, RotateCcw, Bookmark, BookmarkCheck, Maximize2, Minimize2, Lightbulb, Download, Plus, Trash2, Pencil, RefreshCw } from "lucide-react";
import type { Diagram, Flashcard } from "@/lib/schema/lecture";
import { update, useProgress, type CardState, type Rating } from "@/lib/progress/client";
import { isDifficult, isDue, previewIntervals, review, wasForgotten } from "@/lib/srs";
import { DiagramView } from "../visuals/Diagram";
import { shuffle as seeded } from "../activities/engine";
import { StudyTranslationButton } from "../lecture/StudyTranslationButton";
import { flashcardHints } from "@/lib/content/flashcard-hints";
import { SectionActive, useLecture } from "../lecture/context";
import { besideLink } from "@/components/shell/GoBack";
import { keep, recall } from "@/lib/place";
import { dedupeCards } from "@/lib/content/flashcard-dedupe";
import { BookOpen } from "lucide-react";

/** "Page 15" buttons: open the original slide in the viewer (inside a lecture) or the lecture at that slide (from the flashcard hub). */
function SourceSlides({ card }: { card: DeckCard }) {
  const { lectureId, openPage } = useLecture();
  const inLecture = lectureId !== "unknown" && lectureId === card.lectureId;
  return <span className="inline-flex flex-wrap gap-1.5">
    {[...new Set(card.pages)].map((p) => inLecture
      ? <button key={p} type="button" className="page-ref" onClick={(e) => { e.stopPropagation(); openPage(p); }} aria-label={`Open source slide ${p}`}><BookOpen size={14} aria-hidden />Page {p}</button>
      : card.lectureId
        ? <a key={p} className="page-ref" href={`/lectures/${encodeURIComponent(card.lectureId)}?tab=slides&page=${p}`} onClick={besideLink(`/lectures/${encodeURIComponent(card.lectureId)}?tab=slides&page=${p}`)}><BookOpen size={14} aria-hidden />Page {p}</a>
        : <span key={p} className="page-ref">Page {p}</span>)}
  </span>;
}

export type DeckCard = Flashcard & { lectureId: string; custom?: boolean };
export type DeckMode = "all" | "due" | "difficult" | "incorrect" | "bookmarked" | "clinical" | "image" | "highlighted" | "random" | "tomorrow";
export const DECK_MODES: [DeckMode, string][] = [
  ["all", "All cards"], ["due", "Due today"], ["difficult", "Difficult"], ["incorrect", "Forgotten"], ["bookmarked", "Bookmarked"],
  ["clinical", "Clinical"], ["image", "Image-based"], ["highlighted", "Highlighted keywords"], ["random", "Random revision"], ["tomorrow", "Exam tomorrow"],
];

const RATE: { r: Rating; label: string; sub: string; cls: string }[] = [
  { r: 1, label: "Again", sub: "I couldn't remember", cls: "border-bad text-bad" },
  { r: 2, label: "Hard", sub: "I struggled", cls: "border-saffron text-saffron" },
  { r: 3, label: "Good", sub: "Remembered", cls: "border-teal text-teal" },
  { r: 4, label: "Easy", sub: "Know it well", cls: "border-ok text-ok" },
];

export function FlashcardDeck({ cards: base, diagrams, exportUrl, allowCustom, lectureIdForCustom, remember }: { /** A name for this deck: the place in it is kept for this tab. */ remember?: string; cards: DeckCard[]; diagrams: Diagram[]; exportUrl?: string; allowCustom?: boolean; lectureIdForCustom?: string }) {
  const { t } = useLocale();
  const states = useProgress((p) => p.cards);
  const marks = useProgress((p) => p.cardBookmarks);
  const custom = useProgress((p) => (lectureIdForCustom ? p.customCards[lectureIdForCustom] ?? [] : []));
  const allCards = useMemo<DeckCard[]>(
    () => [...dedupeCards(base), ...custom.map((c) => ({ id: c.id, format: "qa" as const, front: c.front, back: c.back, explanation: "Your personal card.", terms: [], topic: c.topic || "My cards", pages: [1], clinical: false, highlighted: false, lectureId: lectureIdForCustom!, custom: true }))],
    [base, custom, lectureIdForCustom],
  );
  const [mode, setMode] = useState<DeckMode>("all");
  const [topic, setTopic] = useState("all");
  const [seed, setSeed] = useState(0);
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [hintLevel, setHintLevel] = useState(0);
  const [full, setFull] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const [anim, setAnim] = useState<"" | "left" | "right">("");
  const [arabicCard, setArabicCard] = useState<{ id: string; value: Flashcard } | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const was = remember ? recall<{ mode: DeckMode; topic: string; seed: number; i: number; reviewed: number }>(`cards:${remember}`) : null;
    if (was) {
      const m = was.mode ?? "all";
      setMode(m); setTopic(was.topic ?? "all"); setSeed(was.seed ?? 0); setReviewed(was.reviewed ?? 0);
      // rated cards leave these decks, so the next card is the first one
      setI(["due", "difficult", "incorrect", "tomorrow"].includes(m) ? 0 : was.i ?? 0);
    }
    setReady(true);
  }, [remember]);
  useEffect(() => { if (ready && remember) keep(`cards:${remember}`, { mode, topic, seed, i, reviewed }); }, [ready, remember, mode, topic, seed, i, reviewed]);
  const key = (c: DeckCard) => `${c.lectureId}:${c.id}`;
  const topics = useMemo(() => [...new Set(allCards.map((c) => c.topic))], [allCards]);

  // the session's card list is frozen when filters change so rating a card doesn't reshuffle the deck
  const deck = useMemo(() => {
    const now = new Date();
    let d = allCards.filter((c) => topic === "all" || c.topic === topic);
    const st = (c: DeckCard) => states[key(c)];
    if (mode === "due") d = d.filter((c) => isDue(st(c), now));
    if (mode === "difficult") d = d.filter((c) => isDifficult(st(c)));
    if (mode === "incorrect") d = d.filter((c) => wasForgotten(st(c)));
    if (mode === "bookmarked") d = d.filter((c) => marks[key(c)]);
    if (mode === "clinical") d = d.filter((c) => c.clinical || c.format === "clue");
    if (mode === "image") d = d.filter((c) => c.format === "image" || c.format === "occlusion");
    if (mode === "highlighted") d = d.filter((c) => c.highlighted);
    if (mode === "random" || seed) d = seeded(d, seed + 13);
    if (mode === "due" || mode === "tomorrow") {
      // forgotten + difficult first, then by due date
      const w = (c: DeckCard) => (wasForgotten(st(c)) ? 0 : isDifficult(st(c)) ? 1 : !st(c) ? 2 : 3);
      d = [...d].sort((a, b) => w(a) - w(b) || new Date(st(a)?.due ?? 0).getTime() - new Date(st(b)?.due ?? 0).getTime());
    }
    return d;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allCards, mode, topic, seed]);

  const card = deck[Math.min(i, deck.length - 1)];
  const translatedCard = card && arabicCard?.id === card.id ? arabicCard.value : null;
  const hints = useMemo(() => (card ? flashcardHints(translatedCard ?? card) : null), [card, translatedCard]);
  const state: CardState | undefined = card ? states[key(card)] : undefined;
  const intervals = useMemo(() => previewIntervals(state), [state]);

  const go = useCallback(
    (dir: 1 | -1) => {
      if (!deck.length) return;
      setAnim(dir === 1 ? "left" : "right");
      setTimeout(() => setAnim(""), 220);
      setFlipped(false);
      setHintLevel(0);
      setI((x) => Math.min(Math.max(0, x + dir), deck.length - 1));
    },
    [deck.length],
  );

  const rate = useCallback(
    (r: Rating) => {
      if (!card || !flipped) return;
      update((p) => {
        p.cards[key(card)] = review(p.cards[key(card)], r, new Date(), { topic: card.topic, pages: card.pages });
        p.xp += r >= 3 ? 3 : 1;
      });
      setReviewed((n) => n + 1);
      if (i < deck.length - 1) go(1);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [card, flipped, i, deck.length, go],
  );

  // keyboard
  const inFront = useContext(SectionActive);
  useEffect(() => {
    if (!inFront) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped && ["1", "2", "3", "4"].includes(e.key)) rate(Number(e.key) as Rating);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, rate, flipped, inFront]);

  // swipe vs tap discrimination
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const [dragX, setDragX] = useState(0);
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button,a,input")) return;
    start.current = { x: e.clientX, y: e.clientY, t: Date.now() };
  };
  const onMove = (e: React.PointerEvent) => {
    if (!start.current) return;
    const dx = e.clientX - start.current.x, dy = e.clientY - start.current.y;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) setDragX(dx);
  };
  const onUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    setDragX(0);
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      go(dx < 0 ? 1 : -1); // swipe left = next, swipe right = previous
    } else if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && Date.now() - s.t < 500) {
      setFlipped((f) => !f); // a genuine tap flips
    }
  };

  const toggleMark = () => card && update((p) => { const k = key(card); if (p.cardBookmarks[k]) delete p.cardBookmarks[k]; else p.cardBookmarks[k] = true; });
  const diagram = card?.diagramId ? diagrams.find((d) => d.id === card.diagramId) : undefined;
  const pct = deck.length ? Math.round(((i + 1) / deck.length) * 100) : 0;
  const dueCount = allCards.filter((c) => isDue(states[key(c)])).length;

  return (
    <div className={full ? "fixed inset-0 z-[60] overflow-y-auto bg-paper p-4 sm:p-8" : ""} data-testid="flashcard-deck">
      <div className="mx-auto max-w-3xl space-y-3">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {DECK_MODES.map(([m, l]) => (
            <button key={m} data-testid={`deck-mode-${m}`} onClick={() => { setMode(m); setI(0); setFlipped(false); setHintLevel(0); }} className={`shrink-0 rounded-lg px-3 py-1.5 text-[13px] font-bold ${mode === m ? "bg-ink text-paper" : "bg-sunken"}`}>
              {t(l)}{m === "due" ? ` (${dueCount})` : ""}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="input !min-h-[38px] !w-auto" value={topic} onChange={(e) => { setTopic(e.target.value); setI(0); setFlipped(false); setHintLevel(0); }} aria-label={t("Filter by topic")} data-testid="deck-topic">
            <option value="all">{t("All topics")}</option>
            {topics.map((t) => <option key={t}>{t}</option>)}
          </select>
          <button className="btn btn-ghost btn-sm" onClick={() => { setSeed((s) => s + 1); setI(0); setFlipped(false); setHintLevel(0); }} data-testid="deck-shuffle"><Shuffle size={14} /> {t("Shuffle")}</button>
          <button className="btn btn-ghost btn-sm" onClick={() => { setI(0); setFlipped(false); setReviewed(0); setHintLevel(0); }} data-testid="deck-restart"><RotateCcw size={14} /> {t("Restart")}</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setFull((f) => !f)} data-testid="deck-full">{full ? <Minimize2 size={14} /> : <Maximize2 size={14} />} {t(full ? "Exit focus" : "Focus")}</button>
          {exportUrl && <a className="btn btn-ghost btn-sm" href={exportUrl} data-testid="deck-export"><Download size={14} /> Anki CSV</a>}
          <span className="ml-auto font-mono text-sm" data-testid="deck-counter">{deck.length ? `${Math.min(i + 1, deck.length)} / ${deck.length}` : "0 / 0"}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t("Deck progress")}>
          <div className="h-full bg-teal transition-all" style={{ width: `${pct}%` }} />
        </div>

        {!card ? (
          <div className="card p-8 text-center text-muted" data-testid="deck-empty">No cards in this mode{mode === "due" ? " — nothing is due. Come back later! 🎉" : "."}</div>
        ) : (
          <>
            <div
              className={`flip-scene relative h-[380px] select-none sm:h-[420px] ${anim === "left" ? "anim-pop" : anim === "right" ? "anim-pop" : ""}`}
              style={{ touchAction: "pan-y", transform: dragX ? `translateX(${dragX * 0.5}px) rotate(${dragX * 0.02}deg)` : undefined, transition: dragX ? "none" : "transform .2s" }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={() => { start.current = null; setDragX(0); }}
              data-testid="flashcard"
              data-flipped={flipped}
              aria-live="polite"
            >
              <div className="flip-card h-full w-full" data-flipped={flipped}>
                {/* FRONT */}
                <div className="flip-face card flex flex-col p-5" aria-hidden={flipped}>
                  <div className="flex items-center gap-2">
                    <span className="chip chip-teal">{card.topic}</span>
                    <span className="chip">{card.format}</span>
                    {card.highlighted && <span className="chip chip-saffron">Highlighted in slides</span>}
                    <button className="btn btn-ghost btn-sm ml-auto" onClick={toggleMark} aria-label={t(marks[key(card)] ? "Remove bookmark" : "Bookmark card")} data-testid="card-bookmark">
                      {marks[key(card)] ? <BookmarkCheck size={16} className="text-saffron" /> : <Bookmark size={16} />}
                    </button>
                  </div>
                  <div className="flex flex-1 flex-col items-center justify-center gap-3 overflow-y-auto text-center">
                    <div className="card-tab">{t("Question")}</div>
                    <p className="font-display text-xl font-bold leading-snug sm:text-2xl" data-testid="card-front">{card.front}</p>
                    {card.lectureId && !card.custom && <StudyTranslationButton section="flashcard" itemId={card.id} lectureId={card.lectureId} onTranslated={(value) => setArabicCard({ id: card.id, value: value as Flashcard })} />}
                    {translatedCard && <p dir="rtl" lang="ar" className="w-full rounded-lg bg-sunken p-2 text-right" data-testid="card-front-ar">{translatedCard.front}</p>}
                    {diagram && <div className="w-full max-w-md"><DiagramView d={diagram} hide={card.format === "occlusion" ? card.occlude ?? [] : diagram.nodes.map((n) => n.id)} showDetails={false} animate={false} /></div>}
                    {hints && (
                      <div className="w-full space-y-2" data-testid="card-hints">
                        {hintLevel >= 1 && <p className="anim-rise rounded-lg bg-saffron-soft px-3 py-1.5 text-left text-sm" dir="auto" data-testid="card-hint-text-1"><span className="font-bold">💡 {t("Hint")} 1:</span> {hints[0]}</p>}
                        {hintLevel >= 2 && <p className="anim-rise rounded-lg border border-saffron/30 bg-saffron-soft px-3 py-1.5 text-left text-sm" dir="auto" data-testid="card-hint-text-2"><span className="font-bold">💡 {t("Hint")} 2:</span> {hints[1]}</p>}
                        <div className="flex flex-wrap justify-center gap-2">
                          {hintLevel < 1 && <button className="btn btn-ghost btn-sm" onClick={() => setHintLevel(1)} data-testid="card-hint"><Lightbulb size={14} /> {t("Hint")} 1</button>}
                          {hintLevel === 1 && <button className="btn btn-ghost btn-sm" onClick={() => setHintLevel(2)} data-testid="card-hint-2"><Lightbulb size={14} /> {t("Hint")} 2</button>}
                        </div>
                      </div>
                    )}
                  </div>
                  <p className="text-center text-xs text-muted">{t("Tap card or press Space to reveal · swipe to move")}</p>
                </div>
                {/* BACK */}
                <div className="flip-face flip-back card flex flex-col overflow-y-auto p-5" aria-hidden={!flipped}>
                  <div className="card-tab">{t("Answer")}</div>
                  <p className="mt-1 font-display text-xl font-bold text-teal sm:text-2xl" data-testid="card-back">{flipped ? card.back : ""}</p>
                  {flipped && (
                    <>
                      <p className="mt-2 text-[15px]">{card.explanation}</p>
                      {translatedCard && <div dir="rtl" lang="ar" className="mt-2 space-y-2 rounded-lg bg-sunken p-3 text-right" data-testid="card-back-ar"><p className="font-bold">{translatedCard.back}</p><p>{translatedCard.explanation}</p></div>}
                      {diagram && <div className="mt-2"><DiagramView d={diagram} showDetails={false} animate={false} /></div>}
                      {card.terms.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{card.terms.map((t) => <span key={t} className="chip">{t}</span>)}</div>}
                      {card.memory && <p className="mt-2 rounded-lg bg-plum-soft px-3 py-1.5 text-sm">🧠 {card.memory}</p>}
                      <div className="mt-auto flex flex-wrap items-center gap-2 pt-3 text-sm font-semibold text-muted">{t("Source:")} <SourceSlides card={card} />{card.custom ? <span className="text-xs font-normal">· {t("personal card")}</span> : null}</div>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button className="btn btn-ghost" onClick={() => go(-1)} disabled={i === 0} data-testid="card-prev" aria-label={t("Previous card")}><ChevronLeft size={18} className="rtl:rotate-180" /> {t("Previous")}</button>
              <NarrationPlayer compact label={flipped ? "Read answer" : "Read card"} texts={flipped ? [card.front, card.back, card.explanation] : [card.front]} testid="card-narration" />
              <button className="btn btn-primary flex-1" onClick={() => setFlipped((f) => !f)} data-testid="card-flip"><RefreshCw size={16} /> {t(flipped ? "Show question" : "Reveal answer")}</button>
              <button className="btn btn-ghost" onClick={() => go(1)} disabled={i >= deck.length - 1} data-testid="card-next" aria-label={t("Next card")}>{t("Next")} <ChevronRight size={18} className="rtl:rotate-180" /></button>
            </div>

            {flipped && (
              <div className="anim-rise grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="rating-buttons">
                {RATE.map((x) => (
                  <button key={x.r} onClick={() => rate(x.r)} className={`rounded-xl border-2 bg-surface px-2 py-2 text-center ${x.cls}`} data-testid={`rate-${x.label.toLowerCase()}`}>
                    <div className="font-display text-lg font-bold">{t(x.label)}</div>
                    <div className="text-[11px] text-muted">{t(x.sub)} · {t("next in")} <span dir="ltr">{intervals[x.r]}</span></div>
                  </button>
                ))}
              </div>
            )}
            <p className="text-center text-xs text-muted">
              {t("Reviewed this session:")} <strong data-testid="deck-reviewed">{reviewed}</strong> · {t("scheduled with FSRS")} · {state ? `${t("next due")} ${new Date(state.due).toLocaleDateString()} · ${t("reviews")} ${state.reps} · ${t("lapses")} ${state.lapses}` : t("new card")}
            </p>
          </>
        )}
        {allowCustom && lectureIdForCustom && <CustomCards lectureId={lectureIdForCustom} />}
      </div>
    </div>
  );
}

function CustomCards({ lectureId }: { lectureId: string }) {
  const cards = useProgress((p) => p.customCards[lectureId] ?? []);
  const [edit, setEdit] = useState<{ id?: string; front: string; back: string; topic: string } | null>(null);
  const save = () => {
    if (!edit || !edit.front.trim() || !edit.back.trim()) return;
    update((p) => {
      const list = p.customCards[lectureId] ?? [];
      if (edit.id) p.customCards[lectureId] = list.map((c) => (c.id === edit.id ? { ...c, front: edit.front, back: edit.back, topic: edit.topic } : c));
      else p.customCards[lectureId] = [...list, { id: `my-${Date.now()}`, front: edit.front, back: edit.back, topic: edit.topic || "My cards", createdAt: Date.now() }];
    });
    setEdit(null);
  };
  return (
    <details className="card p-4" data-testid="custom-cards">
      <summary className="cursor-pointer font-bold">My personal cards ({cards.length})</summary>
      <div className="mt-3 space-y-2">
        {cards.map((c) => (
          <div key={c.id} className="flex items-center gap-2 rounded-lg bg-sunken px-3 py-2 text-sm">
            <span className="flex-1"><strong>{c.front}</strong> → {c.back}</span>
            <button className="btn btn-ghost btn-sm" aria-label="Edit card" onClick={() => setEdit({ id: c.id, front: c.front, back: c.back, topic: c.topic })}><Pencil size={14} /></button>
            <button className="btn btn-ghost btn-sm" aria-label="Delete card" onClick={() => update((p) => { p.customCards[lectureId] = (p.customCards[lectureId] ?? []).filter((x) => x.id !== c.id); })}><Trash2 size={14} /></button>
          </div>
        ))}
        {edit ? (
          <div className="space-y-2">
            <input className="input" placeholder="Front (question)" value={edit.front} onChange={(e) => setEdit({ ...edit, front: e.target.value })} data-testid="custom-front" />
            <input className="input" placeholder="Back (answer)" value={edit.back} onChange={(e) => setEdit({ ...edit, back: e.target.value })} data-testid="custom-back" />
            <input className="input" placeholder="Topic (optional)" value={edit.topic} onChange={(e) => setEdit({ ...edit, topic: e.target.value })} />
            <div className="flex gap-2"><button className="btn btn-primary btn-sm" onClick={save} data-testid="custom-save">Save card</button><button className="btn btn-ghost btn-sm" onClick={() => setEdit(null)}>Cancel</button></div>
          </div>
        ) : (
          <button className="btn btn-ghost btn-sm" onClick={() => setEdit({ front: "", back: "", topic: "" })} data-testid="custom-add"><Plus size={14} /> Add a card</button>
        )}
      </div>
    </details>
  );
}
