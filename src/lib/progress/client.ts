"use client";
import { STATIC_DEMO } from "../static-demo";
/**
 * Student progress store. Persists to localStorage (per user) for instant offline use and
 * syncs to /api/progress so progress survives refresh, browser close and re-login.
 * NOTE: progress is NOT trusted for entitlements — plans are server-side only.
 */
import { isSessionExpired, sessionExpired } from "@/lib/client/session";
import { useRef, useSyncExternalStore } from "react";

export type Rating = 1 | 2 | 3 | 4; // Again, Hard, Good, Easy
export type CardState = {
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps?: number;
  reps: number;
  lapses: number;
  state: number;
  last_review?: string;
  history: { rating: Rating; at: number; intervalDays: number }[];
  topic?: string;
  pages?: number[];
};
/** Why an answer was wrong: tapped by the student, or read from how they answered (see twin.ts). */
export type MissReason = "gap" | "trap" | "forgot" | "misread" | "mixed" | "rushed" | "changed";
/** fast: answered quicker than the question can be read. dropped: the first choice was right, then changed. */
export type Attempt = { correct: boolean; choice: number; at: number; confidence?: "low" | "med" | "high"; mode: "study" | "exam"; fast?: boolean; dropped?: boolean; why?: MissReason };

export type Progress = {
  v: 1;
  updatedAt: number;
  xp: number;
  activity: Record<string, { best: number; total: number; attempts: number; lastScore: number; completedAt?: number; pages: number[] }>;
  mcq: Record<string, { attempts: Attempt[]; topic: string; clinical?: boolean; pages?: number[] }>;
  qBookmarks: Record<string, true>;
  cards: Record<string, CardState>;
  cardBookmarks: Record<string, true>;
  customCards: Record<string, CustomCard[]>;
  keywords: Record<string, { right: number; wrong: number; pages?: number[] }>;
  lectures: Record<string, { opened?: number; pagesRead: number[]; bookmarked?: boolean; status?: "not-started" | "in-progress" | "completed"; priority?: "high" | "normal" | "low"; title?: string; sectionsDone?: string[] }>;
  minutes: Record<string, number>; // yyyy-mm-dd -> minutes
  dailyGoal: number;
  exams: { id: string; title: string; date: string; lectureIds: string[] }[];
  mockHistory: { id: string; at: number; score: number; total: number; seconds: number; lectureIds: string[] }[];
  badges: string[];
  bests: Record<string, number>;
};
export type CustomCard = { id: string; front: string; back: string; topic: string; createdAt: number };

const empty = (): Progress => ({
  v: 1, updatedAt: 0, xp: 0, activity: {}, mcq: {}, qBookmarks: {}, cards: {}, cardBookmarks: {}, customCards: {},
  keywords: {}, lectures: {}, minutes: {}, dailyGoal: 30, exams: [], mockHistory: [], badges: [], bests: {},
});

let uid = "anon";
let ready = false; // false until saved progress was read once (visitors without an account included)
let state: Progress = empty();
const listeners = new Set<() => void>();
let syncTimer: ReturnType<typeof setTimeout> | null = null;
const key = () => `sa:progress:${uid}`;

function load() {
  try {
    const raw = localStorage.getItem(key());
    state = raw ? { ...empty(), ...JSON.parse(raw) } : empty();
  } catch {
    state = empty();
  }
}

function emit() {
  listeners.forEach((l) => l());
}

function persist(sync = true) {
  try {
    localStorage.setItem(key(), JSON.stringify(state));
  } catch {
    /* storage full / private mode — keep in memory */
  }
  if (sync && uid !== "anon") {
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(pushRemote, 800);
  }
}

async function pushRemote() {
  if (isSessionExpired()) return; // kept in localStorage; pushed again after the next sign-in
  try {
    if (STATIC_DEMO) return; // progress stays on this device
    const r = await fetch("/api/progress", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ updatedAt: state.updatedAt, data: state }) });
    if (r.status === 401) sessionExpired();
  } catch {
    /* offline — retried on next change */
  }
}

/** Called once by the app shell with the signed-in user id. Pulls server copy if newer. */
export async function initProgress(userId: string) {
  if (ready && uid === userId) return;
  ready = true;
  uid = userId;
  load();
  emit();
  if (userId === "anon") return;
  try {
    if (STATIC_DEMO) return;
    const r = await fetch("/api/progress", { cache: "no-store" });
    if (r.status === 401) return sessionExpired();
    if (r.ok) {
      const j = (await r.json()) as { updatedAt: number; data: Progress | null };
      if (j.data && j.updatedAt > state.updatedAt) {
        state = { ...empty(), ...j.data };
        persist(false);
        emit();
      } else if (state.updatedAt > (j.updatedAt || 0)) {
        pushRemote();
      }
    }
  } catch {
    /* offline */
  }
}

export function update(fn: (p: Progress) => void) {
  const next = structuredClone(state);
  fn(next);
  next.updatedAt = Date.now();
  state = next;
  persist();
  emit();
}

export function getProgress() {
  return state;
}

const EMPTY = empty();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Selector hook. Results are memoised per store snapshot so selectors may return new arrays/objects safely. */
export function useProgress<T>(sel: (p: Progress) => T): T {
  const selRef = useRef(sel);
  const cache = useRef<{ s: Progress | null; v: T }>({ s: null, v: undefined as T });
  if (selRef.current !== sel) {
    selRef.current = sel;
    cache.current.s = null;
  }
  const get = (s: Progress) => {
    if (cache.current.s !== s) cache.current = { s, v: selRef.current(s) };
    return cache.current.v;
  };
  return useSyncExternalStore(subscribe, () => get(state), () => get(EMPTY));
}

export const today = () => new Date().toISOString().slice(0, 10);

/* ----------------------------- recorders ----------------------------- */
export function recordActivity(lectureId: string, activityId: string, score: number, total: number, pages: number[], completed: boolean) {
  update((p) => {
    const k = `${lectureId}:${activityId}`;
    const prev = p.activity[k] ?? { best: 0, total, attempts: 0, lastScore: 0, pages };
    p.activity[k] = { ...prev, total, pages, attempts: prev.attempts + (completed ? 1 : 0), lastScore: score, best: Math.max(prev.best, score), completedAt: completed ? Date.now() : prev.completedAt };
    if (completed) p.xp += 10 + Math.round((score / Math.max(total, 1)) * 15);
    awardBadges(p);
  });
}

export function recordMcq(lectureId: string, qid: string, topic: string, a: Attempt, clinical = false, pages: number[] = []) {
  update((p) => {
    const k = `${lectureId}:${qid}`;
    const prev = p.mcq[k] ?? { attempts: [], topic, clinical };
    prev.attempts = [...prev.attempts, a].slice(-20);
    prev.topic = topic;
    prev.pages = pages;
    p.mcq[k] = prev;
    p.xp += a.correct ? 5 : 1;
    awardBadges(p);
  });
}

export function setMissReason(key: string, why: MissReason) {
  update((p) => {
    const last = p.mcq[key]?.attempts.at(-1);
    if (last && !last.correct) last.why = why;
  });
}

export function recordKeyword(lectureId: string, kwId: string, right: boolean, pages: number[] = []) {
  update((p) => {
    const k = `${lectureId}:${kwId}`;
    const prev = { ...{ right: 0, wrong: 0 }, ...(p.keywords[k] ?? {}), pages };
    p.keywords[k] = right ? { ...prev, right: (prev.right ?? 0) + 1 } : { ...prev, wrong: (prev.wrong ?? 0) + 1 };
    if (right) p.xp += 1;
  });
}

export function addMinutes(min: number) {
  update((p) => {
    p.minutes[today()] = (p.minutes[today()] ?? 0) + min;
  });
}

export function markPageRead(lectureId: string, n: number, title?: string) {
  update((p) => {
    const l = p.lectures[lectureId] ?? { pagesRead: [] };
    if (!l.pagesRead.includes(n)) l.pagesRead = [...l.pagesRead, n];
    l.opened = Date.now();
    if (title) l.title = title;
    if (!l.status || l.status === "not-started") l.status = "in-progress";
    p.lectures[lectureId] = l;
  });
}

export function setLectureFlag(lectureId: string, patch: Partial<Progress["lectures"][string]>) {
  update((p) => {
    p.lectures[lectureId] = { ...{ pagesRead: [] as number[] }, ...(p.lectures[lectureId] ?? {}), ...patch };
  });
}

/* ----------------------------- gamification ----------------------------- */
export const LEVELS = [0, 100, 250, 500, 900, 1400, 2100, 3000, 4200, 5600, 7500];
export function levelOf(xp: number) {
  let lvl = 1;
  LEVELS.forEach((t, i) => xp >= t && (lvl = i + 1));
  const next = LEVELS[lvl] ?? LEVELS[LEVELS.length - 1] + 2000;
  const prev = LEVELS[lvl - 1] ?? 0;
  return { level: lvl, into: xp - prev, span: next - prev };
}

export const BADGES: { id: string; name: string; desc: string; test: (p: Progress) => boolean }[] = [
  { id: "first-steps", name: "First Steps", desc: "Complete your first interactive activity", test: (p) => Object.values(p.activity).some((a) => a.completedAt) },
  { id: "game-lab-10", name: "Lab Regular", desc: "Complete 10 different activities", test: (p) => Object.values(p.activity).filter((a) => a.completedAt).length >= 10 },
  { id: "all-25", name: "Full Laboratory", desc: "Complete all 25 activity types in one lecture", test: (p) => Object.entries(groupBy(Object.keys(p.activity).filter((k) => p.activity[k].completedAt), (k) => k.split(":")[0])).some(([, v]) => v.length >= 25) },
  { id: "mcq-50", name: "Question Hunter", desc: "Answer 50 MCQs", test: (p) => Object.values(p.mcq).reduce((a, m) => a + m.attempts.length, 0) >= 50 },
  { id: "sharp-10", name: "Sharp Mind", desc: "10 correct MCQ answers in a row", test: () => false },
  { id: "cards-100", name: "Recall Machine", desc: "Review 100 flashcards", test: (p) => Object.values(p.cards).reduce((a, c) => a + c.history.length, 0) >= 100 },
  { id: "boss", name: "Boss Slayer", desc: "Defeat a final mastery boss", test: (p) => Object.entries(p.activity).some(([k, a]) => k.endsWith("act-bossBattle") && a.completedAt && a.best >= a.total * 0.7) },
];
function groupBy<T>(xs: T[], f: (x: T) => string) {
  return xs.reduce<Record<string, T[]>>((acc, x) => ((acc[f(x)] ||= []).push(x), acc), {});
}
function awardBadges(p: Progress) {
  for (const b of BADGES) if (!p.badges.includes(b.id) && b.test(p)) p.badges.push(b.id);
}
