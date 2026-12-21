"use client";
/**
 * Exam Twin board: the twin's score today and on exam day, why marks are lost, and a short rescue session.
 * Used for one lecture (lecture tab) and, in the full app, for every lecture together.
 */
import { useCallback, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, CalendarDays, Dna, Hourglass, LifeBuoy, ShieldCheck, Sparkles } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { getProgress, update, useProgress, type MissReason } from "@/lib/progress/client";
import { afterRescue, buildTwin, rescuePlan, scoreAt, WAKE_AT, type RescuePick, type RescueReason, type Twin } from "@/lib/progress/twin";
import { McqPlayer, type QItem } from "../quiz/McqPlayer";

const DAY = 864e5;
export const MISS_LABEL: Record<MissReason, { name: string; fix: string }> = {
  trap: { name: "Sure, but wrong", fix: "Dangerous: you would not have checked these. Redo them first, and say why each wrong option is wrong." },
  forgot: { name: "Knew it, then forgot", fix: "You learned these once. A short rescue every day stops the slide." },
  gap: { name: "Didn't know it", fix: "Go back to the slide first, then answer again." },
  misread: { name: "Misread the question", fix: "Read the last line first, then underline age, time and the word that changes the answer." },
  mixed: { name: "Mixed up two things", fix: "Put the two side by side and find the one clue that separates them." },
  rushed: { name: "Answered too fast", fix: "You know more than your score shows. Read every option before you tap." },
  changed: { name: "Changed a right answer", fix: "Only change an answer when you find a new clue in the question." },
};
const REASON: Record<RescueReason, string> = { sure: "sure but wrong", wrong: "wrong last time", slipping: "slipping away", new: "new" };

export function TwinBoard({ scope, title, loadItems }: { scope?: string | string[]; title?: string; loadItems: (picks: RescuePick[] | null) => Promise<QItem[]> }) {
  const { t, locale } = useLocale();
  const mcq = useProgress((p) => p.mcq);
  const exam = useProgress((p) => p.exams.find((e) => e.id === "smle")?.date ?? "");
  const [session, setSession] = useState<{ items: QItem[]; from: number; since: number; wake: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const top = useRef<HTMLDivElement>(null);
  const now = Date.now();
  const twin = useMemo(() => buildTwin({ mcq }, Date.now(), scope), [mcq, scope]);
  const awake = twin.items.length >= WAKE_AT;

  const start = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const tw = buildTwin(getProgress(), Date.now(), scope);
      const wake = tw.items.length < WAKE_AT;
      const pool = await loadItems(wake ? null : rescuePlan(tw));
      const by = new Map(pool.map((x) => [`${x.lectureId}:${x.q.id}`, x]));
      const picks = rescuePlan(tw, Date.now(), wake ? WAKE_AT : 10, pool.map((x) => ({ lectureId: x.lectureId, qid: x.q.id })));
      const items = picks.flatMap((x) => by.get(x.key) ?? []);
      if (!items.length) throw new Error("No questions are ready for this yet.");
      setSession({ items, from: tw.now, since: Date.now(), wake });
      requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
    } catch (e) { setError((e as Error).message || "Could not load the questions."); }
    setBusy(false);
  }, [scope, loadItems]);

  if (session) {
    const done = session.items.filter((x) => (mcq[`${x.lectureId}:${x.q.id}`]?.attempts.at(-1)?.at ?? 0) >= session.since).length;
    const over = done >= session.items.length, gain = twin.now - session.from;
    return (
      <div ref={top} className="scroll-mt-28 space-y-4" data-testid="twin-session">
        <div className="tw-live">
          <button className="btn btn-ghost btn-sm" onClick={() => setSession(null)} data-testid="twin-back"><ArrowLeft size={15} className="rtl:rotate-180" /> {t("My twin")}</button>
          <div className="tw-steps" aria-hidden>{session.items.map((x, i) => <i key={i} data-on={i < done || undefined} />)}</div>
          <span className="font-mono text-sm" dir="ltr">{done}/{session.items.length}</span>
          {!session.wake && <span className="tw-gain" data-testid="twin-gain">{t("Twin")} <b dir="ltr">{twin.now}</b>{gain !== 0 && <em dir="ltr" data-up={gain > 0 || undefined}>{gain > 0 ? `+${gain}` : gain}</em>}</span>}
        </div>
        {over && (
          <div className="anim-rise tw-done" role="status" data-testid="twin-done">
            <Sparkles size={20} aria-hidden />
            <p>{session.wake ? t("Your Exam Twin is awake.") : gain > 0 ? t("Rescue done. Your twin just got stronger.") : t("Rescue done. Your twin now knows exactly what to bring back tomorrow.")}</p>
            <button className="btn btn-primary" onClick={() => setSession(null)} data-testid="twin-see">{t("See my twin")}</button>
          </div>
        )}
        <McqPlayer items={session.items} title={session.wake ? t("Wake up your twin") : t("Today's rescue")} />
      </div>
    );
  }

  if (!awake) {
    return (
      <div ref={top} className="tw-sleep" data-testid="twin-asleep">
        <TwinRing value={null} label={t("asleep")} />
        <div className="min-w-0">
          <h3 className="font-display text-2xl font-extrabold">{t("Your Exam Twin is asleep")}</h3>
          <p className="mt-2 leading-relaxed text-muted">{t("It is a copy of how you think, built only from your own answers. Answer 5 questions and it will show what you would score today, what you will forget by exam day, and why you lose marks.")}</p>
          <div className="mt-3 flex items-center gap-3"><div className="tw-steps" aria-hidden>{Array.from({ length: WAKE_AT }, (_, i) => <i key={i} data-on={i < twin.items.length || undefined} />)}</div><span className="text-sm text-muted" dir="ltr">{twin.items.length}/{WAKE_AT}</span></div>
          <p className="mt-3 text-sm text-muted">{t("Tip: tap how sure you are before each answer. That is how it learns your traps.")}</p>
          <button className="btn btn-primary mt-4" onClick={() => void start()} disabled={busy} data-testid="twin-wake"><Sparkles size={16} /> {busy ? t("Loading questions…") : t("Wake it up: 5 questions")}</button>
          {error && <p role="alert" className="mt-3 text-sm text-bad">{t(error)}</p>}
        </div>
      </div>
    );
  }

  const picks = rescuePlan(twin, now);
  const better = afterRescue(twin, picks, now);
  const examAt = exam ? new Date(`${exam}T08:00:00`).getTime() : 0;
  const days = examAt > now ? Math.max(1, Math.ceil((examAt - now) / DAY)) : 30;
  const then = scoreAt(twin.items, now + days * DAY);
  const counts = picks.reduce<Partial<Record<RescueReason, number>>>((m, x) => ({ ...m, [x.reason]: (m[x.reason] ?? 0) + 1 }), {});
  const main = twin.dna[0];
  return (
    <div ref={top} className="space-y-5" data-testid="twin-awake">
      <div className="tw-hero">
        <TwinRing value={twin.now} label={t("today")} />
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-2xl font-extrabold leading-tight">{t("If these questions were your exam today, your twin would get")} <span dir="ltr">{twin.now}/100</span></h3>
          <p className="mt-1 text-muted">{t("Based on")} {twin.items.length} {t("questions you have answered")}{title ? <> · {title}</> : null}</p>
          <TwinCurve twin={twin} better={picks.some((x) => x.reason !== "new") ? better : null} days={days} now={now} locale={locale} />
          <label className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <CalendarDays size={16} className="text-teal" aria-hidden /> {t("My SMLE date")}
            <input type="date" className="input !w-auto !py-1.5" value={exam} min={new Date(now).toISOString().slice(0, 10)} onChange={(e) => { const date = e.target.value; update((p) => { p.exams = [...p.exams.filter((x) => x.id !== "smle"), ...(date ? [{ id: "smle", title: "SMLE", date, lectureIds: [] }] : [])]; }); }} data-testid="twin-date" />
            {then < twin.now && <span className="text-muted">{t("Stop now and it falls to")} <b className="text-ink" dir="ltr">{then}</b></span>}
          </label>
        </div>
      </div>

      <ul className="grid gap-3 sm:grid-cols-3">
        <Tile icon={AlertTriangle} tone="bad" n={twin.sureWrong.length} name={t("Sure, but wrong")} sub={t("the marks you would never check")} />
        <Tile icon={Hourglass} tone="warn" n={twin.slipping.length} name={t("Slipping away")} sub={t("known once, fading now")} />
        <Tile icon={ShieldCheck} tone="ok" n={twin.solid} name={t("Solid")} sub={t("safe for now")} />
      </ul>

      <div className="tw-rescue">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 font-display text-xl font-bold"><LifeBuoy size={20} aria-hidden /> {t("Today's rescue")}</h3>
          <p className="mt-1 text-muted">{picks.length ? <>{(Object.entries(counts) as [RescueReason, number][]).map(([r, n]) => `${n} ${t(REASON[r])}`).join(" · ")} · {t("about")} {Math.max(3, picks.length)} {t("minutes")}</> : t("Nothing is slipping right now. Add new questions to make your twin sharper.")}</p>
        </div>
        <button className="btn btn-primary" onClick={() => void start()} disabled={busy} data-testid="twin-rescue">{busy ? t("Loading questions…") : picks.length ? t("Start the rescue") : t("Add new questions")}</button>
        {error && <p role="alert" className="w-full text-sm text-bad">{t(error)}</p>}
      </div>

      <section className="card p-5" data-testid="twin-dna">
        <h3 className="flex items-center gap-2 font-display text-xl font-bold"><Dna size={20} className="text-teal" aria-hidden /> {t("Your Mistake DNA")}</h3>
        {!main ? <p className="mt-2 text-muted">{t("No wrong answers yet. Harder questions will show how you lose marks.")}</p> : (
          <>
            <p className="mt-1 text-muted">{t("Why you lost marks, from")} {twin.misses} {twin.misses === 1 ? t("wrong answer") : t("wrong answers")}.</p>
            <ul className="mt-4 space-y-3">
              {twin.dna.map((r) => (
                <li key={r.reason} className="tw-bar" title={`${t(MISS_LABEL[r.reason].name)}: ${r.count}`}>
                  <span>{t(MISS_LABEL[r.reason].name)}</span><b dir="ltr">{r.count} · {r.pct}%</b>
                  <i><u style={{ width: `${(100 * r.count) / main.count}%` }} /></i>
                </li>
              ))}
            </ul>
            <p className="tw-fix"><b>{t(MISS_LABEL[main.reason].name)}:</b> {t(MISS_LABEL[main.reason].fix)}</p>
          </>
        )}
      </section>
      <p className="text-[13px] leading-snug text-muted">{t("Your twin uses only your own answers and a memory model (FSRS). A wrong answer counts as a guess until you get it right. It is a study estimate, not a prediction of your SMLE score.")}</p>
    </div>
  );
}

export function TwinRing({ value, label }: { value: number | null; label: string }) {
  const r = 52, c = 2 * Math.PI * r;
  return (
    <div className="tw-ring" data-asleep={value === null || undefined}>
      <svg viewBox="0 0 120 120" aria-hidden><circle cx="60" cy="60" r={r} /><circle cx="60" cy="60" r={r} className="tw-ring-v" strokeDasharray={c} strokeDashoffset={c * (1 - (value ?? 0) / 100)} /></svg>
      <p><b dir="ltr">{value ?? "?"}</b><small>{label}</small></p>
    </div>
  );
}

function Tile({ icon: Icon, tone, n, name, sub }: { icon: typeof Dna; tone: "bad" | "warn" | "ok"; n: number; name: string; sub: string }) {
  return <li className="tw-tile" data-tone={tone}><Icon size={20} aria-hidden /><div><b>{n}</b><p>{name}</p><small>{sub}</small></div></li>;
}

/** The twin's score from today to exam day: stopping now against doing today's rescue. */
function TwinCurve({ twin, better, days, now, locale }: { twin: Twin; better: Twin["items"] | null; days: number; now: number; locale: string }) {
  const { t } = useLocale();
  const [at, setAt] = useState<number | null>(null);
  const N = 24, W = 420, H = 120, x0 = 6, x1 = 414, y0 = 12, y1 = 104;
  const day = (i: number) => (days * i) / N;
  const stop = Array.from({ length: N + 1 }, (_, i) => scoreAt(twin.items, now + day(i) * DAY));
  const keep = better && Array.from({ length: N + 1 }, (_, i) => scoreAt(better, now + day(i) * DAY));
  const lo = Math.max(0, Math.min(...stop) - 8), hi = Math.min(100, Math.max(...stop, ...(keep ?? [])) + 4);
  const X = (i: number) => x0 + ((x1 - x0) * i) / N, Y = (v: number) => y1 - ((y1 - y0) * (v - lo)) / Math.max(1, hi - lo);
  const path = (a: number[]) => a.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join("");
  const date = (i: number) => new Date(now + day(i) * DAY).toLocaleDateString(locale === "ar" ? "ar-SA-u-ca-gregory" : "en-GB", { day: "numeric", month: "short" });
  const move = (e: React.PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.min(N, Math.max(0, Math.round(((e.clientX - r.left) / r.width) * N)))); };
  const i = at ?? N;
  return (
    <figure className="tw-curve" dir="ltr">
      <svg viewBox={`0 0 ${W} ${H}`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} role="img" aria-label={`${t("If you stop now")}: ${stop[0]} → ${stop[N]}.${keep ? ` ${t("If you do today's rescue")}: ${keep[0]} → ${keep[N]}.` : ""}`}>
        <line x1={x0} x2={x1} y1={y1} y2={y1} className="tw-axis" />
        {at !== null && <line x1={X(i)} x2={X(i)} y1={y0} y2={y1} className="tw-axis" />}
        {keep && <path d={path(keep)} className="tw-keep" />}
        <path d={path(stop)} className="tw-stop" />
        {keep && <circle cx={X(i)} cy={Y(keep[i])} r="4.5" className="tw-dot-keep" />}
        <circle cx={X(i)} cy={Y(stop[i])} r="4.5" className="tw-dot-stop" />
      </svg>
      <figcaption dir={locale === "ar" ? "rtl" : "ltr"}>
        {keep && <span><i className="k" />{t("If you do today's rescue")} <b dir="ltr">{keep[i]}</b></span>}
        <span><i className="s" />{t("If you stop now")} <b dir="ltr">{stop[i]}</b></span>
        <span className="tw-when">{date(i)}</span>
      </figcaption>
    </figure>
  );
}
