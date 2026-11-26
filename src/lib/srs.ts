/**
 * Spaced repetition using FSRS (Free Spaced Repetition Scheduler) via the ts-fsrs library.
 * Documented algorithm: https://github.com/open-spaced-repetition/fsrs4anki/wiki
 * request_retention 0.9 = schedule so you have ~90% chance of recalling at review time.
 */
import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade } from "ts-fsrs";
import type { CardState, Rating as R } from "./progress/client";

const scheduler = fsrs(generatorParameters({ enable_fuzz: false, request_retention: 0.9, maximum_interval: 365 }));

function toCard(s?: CardState): Card {
  if (!s) return createEmptyCard(new Date());
  return { ...s, due: new Date(s.due), last_review: s.last_review ? new Date(s.last_review) : undefined } as Card;
}

export function review(prev: CardState | undefined, rating: R, now = new Date(), meta: { topic?: string; pages?: number[] } = {}): CardState {
  const card = toCard(prev);
  const { card: next } = scheduler.next(card, now, rating as unknown as Grade);
  const intervalDays = prev?.last_review ? (now.getTime() - new Date(prev.last_review).getTime()) / 864e5 : 0;
  return {
    ...(next as unknown as Omit<CardState, "due" | "last_review" | "history">),
    due: next.due.toISOString(),
    last_review: now.toISOString(),
    history: [...(prev?.history ?? []), { rating, at: now.getTime(), intervalDays: Math.round(intervalDays * 100) / 100 }].slice(-50),
    topic: meta.topic ?? prev?.topic,
    pages: meta.pages ?? prev?.pages,
  };
}

/** Human-readable next intervals for each button (preview, no state change). */
export function previewIntervals(prev: CardState | undefined, now = new Date()): Record<R, string> {
  const card = toCard(prev);
  const rec = scheduler.repeat(card, now);
  const fmt = (d: Date) => {
    const mins = Math.max(1, Math.round((d.getTime() - now.getTime()) / 60000));
    if (mins < 60) return `${mins}m`;
    if (mins < 1440) return `${Math.round(mins / 60)}h`;
    const days = Math.round(mins / 1440);
    return days < 30 ? `${days}d` : `${Math.round(days / 30)}mo`;
  };
  return { 1: fmt(rec[Rating.Again].card.due), 2: fmt(rec[Rating.Hard].card.due), 3: fmt(rec[Rating.Good].card.due), 4: fmt(rec[Rating.Easy].card.due) };
}

export const isDue = (s?: CardState, now = new Date()) => !s || new Date(s.due) <= now;
export const isDifficult = (s?: CardState) => !!s && (s.lapses > 0 || (s.history.at(-1)?.rating ?? 3) <= 2);
export const wasForgotten = (s?: CardState) => !!s && s.history.at(-1)?.rating === 1;
