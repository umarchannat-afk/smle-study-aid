"use client";
/**
 * Saudi Lens: this lecture the way the SMLE and Saudi practice see it — why it matters here,
 * Hajj / Ramadan / ethics / public-health angles, the traps exam questions set, and
 * practice questions set in Saudi hospitals. Made once per lecture with the cheap model.
 */
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Compass, Dna, Landmark, MapPin, Moon, Scale, Tent, Users, XCircle } from "lucide-react";
import type { SaudiLens as Lens, SaudiMcq } from "@/lib/schema/saudi";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useLecture } from "../context";
import { Refs, SectionTitle } from "../bits";

async function call(id: string, method: "GET" | "POST"): Promise<{ lens?: Lens | null; error?: string }> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(`/api/lectures/${encodeURIComponent(id)}/saudi`, { method, signal: AbortSignal.timeout(method === "POST" ? 180_000 : 20_000) });
      const j = (await r.json().catch(() => ({}))) as { lens?: Lens | null; error?: string };
      if (!r.ok) return { error: j.error ?? "Saudi Lens is not available right now." };
      return j;
    } catch {
      if (method === "POST" || attempt >= 1) return { error: "The connection dropped. Please try again." };
    }
  }
}

const TAGS = {
  saudi: [MapPin, "In Saudi practice"],
  hajj: [Tent, "Hajj & Umrah"],
  ramadan: [Moon, "Ramadan"],
  ethics: [Scale, "Ethics"],
  public: [Users, "Public health"],
  genetic: [Dna, "Genetics"],
} as const;

/** `preset` shows a prepared lens without an account, a request or an AI call (public tour). */
export function SaudiLens({ preset }: { preset?: Lens } = {}) {
  const { lectureId } = useLecture();
  const { t } = useLocale();
  const [lens, setLens] = useState<Lens | null | undefined>(preset);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picks, setPicks] = useState<Record<number, number>>({});

  useEffect(() => {
    if (preset) return;
    let live = true;
    void call(lectureId, "GET").then((r) => { if (!live) return; setLens(r.lens ?? null); if (r.error) setError(r.error); });
    return () => { live = false; };
  }, [lectureId, preset]);

  const generate = useCallback(async () => {
    setBusy(true); setError(null);
    const r = await call(lectureId, "POST");
    setBusy(false);
    if (r.lens) { setLens(r.lens); setPicks({}); } else setError(r.error ?? "Nothing came back. Please try again.");
  }, [lectureId]);

  const answered = Object.keys(picks).length;
  const right = lens ? Object.entries(picks).filter(([k, v]) => lens.mcqs[Number(k)]?.answer === v).length : 0;

  return (
    <section data-testid="saudi-lens">
      <SectionTitle kicker={t("SMLE · Saudi Arabia")} title={t("Saudi Lens")}>
        {t("This lecture through Saudi eyes: why it matters here, the Hajj, Ramadan and ethics angles, the traps exam questions set, and practice questions set in Saudi hospitals.")}
      </SectionTitle>
      {lens === undefined && <div className="h-28 animate-pulse rounded-2xl bg-sunken" aria-busy="true" />}
      {lens === null && (
        <div className="card space-y-3 p-5">
          <p className="text-[15px]">{t("See how this lecture shows up in Saudi practice and in the SMLE, with practice questions set in Saudi hospitals.")}</p>
          <button className="btn btn-primary" onClick={() => void generate()} disabled={busy} data-testid="saudi-generate">
            <Compass size={16} /> {busy ? t("Writing your Saudi Lens… (about 30 seconds)") : t("Make my Saudi Lens")}
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}
      {lens && (
        <div className="space-y-8">
          <div className="sl-why" data-testid="saudi-why">
            <span className="sl-why-icon" aria-hidden><Landmark size={22} /></span>
            <div>
              <p className="mn-kicker mb-1">{t("Why it matters in Saudi Arabia")}</p>
              <p className="text-[1.08rem] leading-relaxed">{lens.why}</p>
            </div>
          </div>

          <div>
            <h3 className="mb-3 font-display text-xl font-bold">{t("Saudi angles")}</h3>
            <ul className="grid gap-3 sm:grid-cols-2">
              {lens.points.map((p, i) => {
                const [Icon, label] = TAGS[p.tag];
                return (
                  <li key={i} className={`sl-point sl-${p.tag}`}>
                    <span className="sl-tag"><Icon size={14} aria-hidden /> {t(label)}</span>
                    <p className="mt-2 font-bold">{p.title}</p>
                    <p className="mt-1 leading-relaxed text-muted">{p.text}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {p.check && <span className="chip chip-coral">{t("Check the latest Saudi guidance")}</span>}
                      {p.pages.length > 0 && <Refs pages={p.pages} />}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <h3 className="mb-3 font-display text-xl font-bold">{t("SMLE traps")}</h3>
            <ol className="space-y-3">
              {lens.traps.map((x, i) => (
                <li key={i} className="sl-trap">
                  <p className="sl-tempt"><XCircle size={16} aria-hidden /><span><small>{t("Tempting")}</small><s>{x.tempt}</s></span></p>
                  <p className="sl-truth"><CheckCircle2 size={16} aria-hidden /><span><small>{t("Answer")}</small>{x.truth}</span></p>
                  <p className="mt-1.5 text-muted">{x.why} {x.pages.length > 0 && <Refs pages={x.pages} />}</p>
                </li>
              ))}
            </ol>
          </div>

          <div>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <h3 className="font-display text-xl font-bold">{t("Practice: Saudi-style questions")}</h3>
              {answered > 0 && <span className="chip" data-testid="saudi-score">{right}/{answered} {t("correct")}</span>}
            </div>
            <div className="space-y-4">
              {lens.mcqs.map((q, i) => <Question key={i} n={i + 1} q={q} pick={picks[i]} onPick={(c) => setPicks((s) => (s[i] === undefined ? { ...s, [i]: c } : s))} />)}
            </div>
          </div>

          <p className="text-[13px] leading-snug text-muted">{t("Written by AI from your lecture and standard medicine. Saudi points are general guidance: check the latest Saudi MOH and SCFHS sources.")}</p>
        </div>
      )}
    </section>
  );
}

function Question({ n, q, pick, onPick }: { n: number; q: SaudiMcq; pick?: number; onPick: (c: number) => void }) {
  const { t } = useLocale();
  const done = pick !== undefined;
  return (
    <div className="card p-4 sm:p-5" data-testid={`saudi-q${n}`}>
      <p className="leading-relaxed"><b className="text-teal">Q{n}.</b> {q.stem}</p>
      <div className="mt-3 grid gap-2">
        {q.options.map((o, k) => {
          const st = !done ? "" : k === q.answer ? " is-right" : k === pick ? " is-wrong" : " is-dim";
          return (
            <button key={k} type="button" className={`sl-opt${st}`} disabled={done} onClick={() => onPick(k)} aria-pressed={pick === k}>
              <span className="sl-letter">{String.fromCharCode(65 + k)}</span>{o}
            </button>
          );
        })}
      </div>
      {done && (
        <div className="anim-rise mt-3 rounded-xl bg-sunken p-3">
          <p className="font-bold">{pick === q.answer ? `✓ ${t("Correct")}` : `${t("The answer is")} ${String.fromCharCode(65 + q.answer)}`}</p>
          <p className="mt-1 leading-relaxed text-muted">{q.why} {q.pages.length > 0 && <Refs pages={q.pages} />}</p>
        </div>
      )}
    </div>
  );
}
