/**
 * Med Nexus background generator (a separate, free Cloudflare Worker with a one-minute Cron Trigger).
 * Guest lectures used to generate only while the study page stayed open and visible, so on iPad Safari
 * leaving the tab stopped everything. This Worker works through pending sections on the server, using the
 * same code, database, claims and site-wide AI cap as the study page, so the two never duplicate work.
 */
import { generateNext } from "../functions/api/[[path]]";

type Env = Parameters<typeof generateNext>[0];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function nextLecture(env: Env) {
  const t = Date.now();
  return env.DB.prepare(
    "SELECT l.id, l.pages FROM sections s JOIN lectures l ON l.id = s.lecture_id WHERE l.expires > ? AND s.status IN ('pending', 'running') AND s.retry_at <= ? ORDER BY l.created, s.ord LIMIT 1",
  ).bind(t, t).first<{ id: string; pages: string }>();
}

/** New sections are claimed for ~50 s; the next run starts a minute later, while calls already in flight finish. */
async function run(env: Env) {
  if (env.AI_PAUSED === "1" || (!env.GEMINI_API_KEY && !env.GROQ_API_KEY)) return;
  const stopClaiming = Date.now() + 50_000;
  const lanes = Math.max(1, Number(env.MAX_INFLIGHT ?? 4) || 4);
  let stop = false;
  const lane = async (n: number) => {
    await sleep(n * 400);
    while (!stop && Date.now() < stopClaiming) {
      const lec = await nextLecture(env);
      if (!lec) return; // nothing claimable right now
      const r = await generateNext(env, lec);
      if (r.quota || r.paused) { stop = true; return; }
      if (r.busy || r.idle) await sleep(3000);
    }
  };
  await Promise.all(Array.from({ length: lanes }, (_, n) => lane(n)));
}

export default {
  async scheduled(_event: unknown, env: Env) { await run(env); },
};
