import type { Progress } from "./client";

export type TopicLite = { id: string; name: string; pages: number[] };
export type Mastery = { topic: TopicLite; pct: number | null; evidence: number; parts: { mcq: number; cards: number; acts: number; kw: number } };

const RATING_SCORE: Record<number, number> = { 1: 0, 2: 0.5, 3: 0.85, 4: 1 };
const overlaps = (a: number[] = [], topicPages: number[]) => {
  if (!topicPages.length) return false;
  const lo = Math.min(...topicPages), hi = Math.max(...topicPages);
  return a.some((p) => p >= lo && p <= hi);
};

/** Topic mastery from meaningful outcomes: MCQ accuracy (latest attempt), delayed flashcard recall, activity scores, keyword matches. */
export function topicMastery(lectureId: string, topics: TopicLite[], p: Progress): Mastery[] {
  return topics.map((t) => {
    let w = 0, s = 0;
    const parts = { mcq: 0, cards: 0, acts: 0, kw: 0 };
    for (const [k, m] of Object.entries(p.mcq)) {
      if (!k.startsWith(lectureId + ":") || !m.attempts.length) continue;
      if (!overlaps(m.pages, t.pages) && !m.topic.toLowerCase().includes(t.name.toLowerCase().split(" ")[0])) continue;
      const last = m.attempts[m.attempts.length - 1];
      const wt = last.mode === "exam" ? 3 : 2;
      w += wt; s += wt * (last.correct ? 1 : 0); parts.mcq++;
    }
    for (const [k, c] of Object.entries(p.cards)) {
      if (!k.startsWith(lectureId + ":") || !c.history.length || !overlaps(c.pages, t.pages)) continue;
      const last = c.history[c.history.length - 1];
      const wt = last.intervalDays >= 1 ? 3 : 2; // delayed recall counts more
      w += wt; s += wt * RATING_SCORE[last.rating]; parts.cards++;
    }
    for (const [k, a] of Object.entries(p.activity)) {
      if (!k.startsWith(lectureId + ":") || !a.completedAt || !overlaps(a.pages, t.pages)) continue;
      w += 1.5; s += 1.5 * (a.total ? a.best / a.total : 0); parts.acts++;
    }
    for (const [k, r] of Object.entries(p.keywords)) {
      if (!k.startsWith(lectureId + ":") || !overlaps(r.pages, t.pages)) continue;
      const n = r.right + r.wrong;
      if (!n) continue;
      w += 1; s += r.right / n; parts.kw++;
    }
    return { topic: t, pct: w ? Math.round((s / w) * 100) : null, evidence: parts.mcq + parts.cards + parts.acts + parts.kw, parts };
  });
}

export function wrongQuestions(p: Progress, lectureId?: string) {
  return Object.entries(p.mcq)
    .filter(([k, m]) => (!lectureId || k.startsWith(lectureId + ":")) && m.attempts.length && !m.attempts[m.attempts.length - 1].correct)
    .map(([k, m]) => ({ key: k, lectureId: k.split(":")[0], qid: k.split(":")[1], topic: m.topic, wrongCount: m.attempts.filter((a) => !a.correct).length, highConfidenceWrong: m.attempts.some((a) => !a.correct && a.confidence === "high") }))
    .sort((a, b) => Number(b.highConfidenceWrong) - Number(a.highConfidenceWrong) || b.wrongCount - a.wrongCount);
}
