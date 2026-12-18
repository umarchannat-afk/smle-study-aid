"use client";
/**
 * #13 Virtual laboratory — a lab bench. Read the case on the request form, then order tests from the bench:
 * each order "runs" the test (a tube fills, a plate grows colonies, a strip develops or a slide is scanned)
 * and lands on the results rack with its result and interpretation. Ordering a test that really helps scores;
 * ordering one that does not help gives "not useful" feedback. When ready, commit to the diagnosis question.
 *
 * TEST CONTRACT: after Start, tests are [data-testid="vl-test-<i>"] (data-ordered="true|false") with order
 * buttons [data-testid="vl-order-<i>"]; useful tests' order buttons carry data-correct="true".
 * Correct action: click an un-ordered vl-order-<i> with data-correct="true". Incorrect action: click an
 * un-ordered vl-order-<i> without data-correct. Then [data-testid="vl-diagnose"] opens the final question with
 * options [data-testid="vl-q-<i>"] (data-correct="true" on the answer); answering it completes the activity.
 */
import { useMemo, useRef, useState } from "react";
import { ClipboardList, FlaskConical, Microscope, Pipette, Stethoscope, TestTube, ThumbsDown, ThumbsUp } from "lucide-react";
import type { ActivityOf } from "@/lib/schema/lecture";
import { Choices, useActivityApi } from "../engine";
import { KitStyles, prefersReducedMotion, useSafeTimeout } from "../part1-kit";

type A = ActivityOf<"virtualLab">;
type Test = A["tests"][number];
type Kind = "tube" | "plate" | "strip" | "slide";
type Tone = "pos" | "neg" | "neutral";

export const total = (a: A) => a.tests.filter((t) => t.useful).length + 1;

function kindOf(t: Test): Kind {
  const s = `${t.name} ${t.result}`;
  if (/cultur|agar|plate|colon|growth|incubat/i.test(s)) return "plate";
  if (/smear|stain|histolog|microscop|biops|gram|slide|film|cytolog|giemsa/i.test(s)) return "slide";
  if (/antigen|elisa|rapid|strip|antibod|ig[gmae]\b|serolog|dipstick|immuno|kit\b/i.test(s)) return "strip";
  return "tube";
}
function toneOf(result: string): Tone {
  if (/\b(no|not|negative|absent|none|normal|undetected|non-?reactive|nil)\b/i.test(result)) return "neg";
  if (/positive|detected|present|elevat|increas|raised|high|↑|growth|reactive|seen|abnormal|colonies|rise/i.test(result)) return "pos";
  return "neutral";
}
const TONE_COLOR: Record<Tone, string> = { pos: "var(--coral)", neg: "var(--teal)", neutral: "var(--saffron)" };
const KIND_ICON = { tube: TestTube, plate: FlaskConical, strip: Pipette, slide: Microscope } as const;
const KIND_VERB: Record<Kind, string> = { tube: "Mixing reagents…", plate: "Incubating plate…", strip: "Developing strip…", slide: "Scanning slide…" };

/** small seeded pseudo-random points for colonies / organisms */
function dots(seed: number, n: number, r: number) {
  let s = (seed * 9301 + 49297) % 233280 || 7;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  return Array.from({ length: n }, () => {
    const ang = rnd() * Math.PI * 2;
    const rad = Math.sqrt(rnd()) * r;
    return { x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, s: 1.6 + rnd() * 2.4, d: rnd() };
  });
}

/** Animated specimen: `running` plays the process, afterwards the final readout stays visible. */
function Specimen({ kind, tone, running, seed }: { kind: Kind; tone: Tone; running: boolean; seed: number }) {
  const c = TONE_COLOR[tone];
  const uid = `vl${seed}`;
  if (kind === "plate") {
    const col = tone === "neg" ? [] : dots(seed, tone === "pos" ? 16 : 7, 27);
    return (
      <svg viewBox="0 0 80 80" className="size-20 shrink-0" aria-hidden>
        <circle cx="40" cy="40" r="36" fill="var(--surface)" stroke="var(--ink)" strokeOpacity=".5" strokeWidth="1.5" />
        <circle cx="40" cy="40" r="32" fill="color-mix(in oklab, var(--saffron) 22%, var(--surface))" />
        {col.map((p, i) => (
          <circle
            key={i}
            cx={40 + p.x}
            cy={40 + p.y}
            r={p.s}
            fill={c}
            opacity=".85"
            className="anim-pop"
            style={{ animationDelay: running ? `${0.2 + p.d * 0.9}s` : "0s" }}
          />
        ))}
        {tone === "neg" && <text x="40" y="44" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--muted)">no colonies</text>}
      </svg>
    );
  }
  if (kind === "slide") {
    const org = tone === "neg" ? [] : dots(seed + 3, tone === "pos" ? 9 : 4, 24);
    return (
      <svg viewBox="0 0 80 80" className="size-20 shrink-0" aria-hidden>
        <defs>
          <clipPath id={`${uid}-field`}>
            <circle cx="40" cy="40" r="32" />
          </clipPath>
        </defs>
        <circle cx="40" cy="40" r="35" fill="var(--ink)" opacity=".85" />
        <g clipPath={`url(#${uid}-field)`}>
          <rect x="0" y="0" width="80" height="80" fill="color-mix(in oklab, var(--plum) 14%, var(--surface))" />
          {dots(seed + 9, 6, 26).map((p, i) => (
            <circle key={`c${i}`} cx={40 + p.x} cy={40 + p.y} r={5 + p.s} fill="var(--plum-soft)" stroke="var(--plum)" strokeOpacity=".35" />
          ))}
          {org.map((p, i) => (
            <path
              key={i}
              d={`M${40 + p.x - 3},${40 + p.y} q1.5,-3 3,0 t3,0`}
              fill="none"
              stroke={c}
              strokeWidth="1.8"
              strokeLinecap="round"
              className="anim-pop"
              style={{ animationDelay: running ? `${0.3 + p.d * 0.8}s` : "0s" }}
            />
          ))}
          {running && <rect x="0" y="0" width="80" height="6" fill="var(--teal)" opacity=".35" className="vl-scan" />}
        </g>
      </svg>
    );
  }
  if (kind === "strip") {
    return (
      <svg viewBox="0 0 80 80" className="size-20 shrink-0" aria-hidden>
        <rect x="26" y="6" width="28" height="68" rx="6" fill="var(--surface)" stroke="var(--ink)" strokeOpacity=".5" strokeWidth="1.5" />
        <rect x="32" y="16" width="16" height="40" rx="2" fill="var(--sunken)" />
        <text x="22" y="29" textAnchor="end" fontSize="7" fontWeight="700" fill="var(--muted)">C</text>
        <text x="22" y="45" textAnchor="end" fontSize="7" fontWeight="700" fill="var(--muted)">T</text>
        <rect x="32" y="25" width="16" height="3.5" fill="var(--plum)" className="anim-pop" style={{ animationDelay: running ? ".4s" : "0s" }} />
        {tone !== "neg" && (
          <rect x="32" y="41" width="16" height="3.5" fill={c} opacity={tone === "pos" ? 1 : 0.45} className="anim-pop" style={{ animationDelay: running ? ".9s" : "0s" }} />
        )}
        <circle cx="40" cy="64" r="4" fill="var(--sunken)" stroke="var(--line)" />
      </svg>
    );
  }
  // tube
  return (
    <svg viewBox="0 0 80 80" className="size-20 shrink-0" aria-hidden>
      <defs>
        <clipPath id={`${uid}-tube`}>
          <path d="M30,10 L50,10 L50,62 A10,10 0 0 1 30,62 Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${uid}-tube)`}>
        <rect x="28" y="30" width="24" height="44" fill={c} opacity=".75" className={running ? "kit-fill" : undefined} />
        {running &&
          [34, 40, 46].map((x, i) => (
            <circle key={x} cx={x} cy={62} r={2} fill="var(--surface)" opacity=".9" className="kit-bubble" style={{ animationDelay: `${i * 0.3}s` }} />
          ))}
      </g>
      <path d="M30,10 L50,10 L50,62 A10,10 0 0 1 30,62 Z" fill="none" stroke="var(--ink)" strokeOpacity=".6" strokeWidth="1.6" />
      <rect x="27" y="5" width="26" height="6" rx="2" fill="var(--ink)" opacity=".75" />
    </svg>
  );
}

const VL_CSS = `@keyframes vl-scan { from { transform: translateY(0); } to { transform: translateY(74px); } }
.vl-scan { animation: vl-scan 1.1s ease-in-out infinite alternate; }`;

export default function VirtualLab({ a }: { a: A }) {
  const api = useActivityApi();
  const later = useSafeTimeout();
  const usefulTotal = useMemo(() => a.tests.filter((t) => t.useful).length, [a.tests]);
  // test index -> order sequence number (1-based)
  const [ordered, setOrdered] = useState<Record<number, number>>({});
  // mirrors `ordered` synchronously so two orders dispatched before a re-render can't overwrite each other
  const orderedRef = useRef<Record<number, number>>({});
  const [running, setRunning] = useState<Set<number>>(new Set());
  const [phase, setPhase] = useState<"bench" | "diagnose" | "done">("bench");
  const [diagOk, setDiagOk] = useState<boolean | null>(null);

  const orderedCount = Object.keys(ordered).length;
  const usefulFound = a.tests.filter((t, i) => t.useful && ordered[i] !== undefined).length;

  const order = (i: number) => {
    if (phase !== "bench" || orderedRef.current[i] !== undefined) return;
    const t = a.tests[i];
    const next = { ...orderedRef.current, [i]: Object.keys(orderedRef.current).length + 1 };
    orderedRef.current = next;
    setOrdered(next);
    if (t.useful) api.correct(`Useful test — ${t.name}: ${t.result}. ${t.interpretation}`);
    else api.wrong(`Not useful here — ${t.name}: ${t.result}. ${t.interpretation}`);
    api.step(a.tests.filter((x, k) => x.useful && next[k] !== undefined).length);
    if (!prefersReducedMotion()) {
      setRunning((r) => new Set(r).add(i));
      later(
        () =>
          setRunning((r) => {
            const n = new Set(r);
            n.delete(i);
            return n;
          }),
        1300,
      );
    }
  };

  const readyHint =
    usefulFound === usefulTotal
      ? "You have every result you need — make the call."
      : orderedCount === 0
        ? "Order the tests that would actually answer the clinical question."
        : "Order more, or commit to your interpretation now.";

  return (
    <div className="space-y-3" data-phase={phase}>
      <KitStyles />
      <style href="activity-virtual-lab" precedence="medium">
        {VL_CSS}
      </style>

      {/* request form / case */}
      <section className="relative rounded-2xl border border-line bg-surface p-3 sm:p-4" aria-label="Case" data-testid="vl-case">
        <div className="absolute -top-2 left-1/2 h-4 w-16 -translate-x-1/2 rounded-md bg-ink/70" aria-hidden />
        <div className="flex items-center gap-2 font-mono text-[12.5px] uppercase tracking-wider text-teal">
          <ClipboardList size={14} aria-hidden /> Laboratory request
        </div>
        <p className="mt-1 text-[15px] [overflow-wrap:anywhere]">{a.scenario}</p>
        <div className="mt-2 flex flex-wrap gap-2 text-xs font-bold">
          <span className="chip chip-teal">Ordered {orderedCount}/{a.tests.length}</span>
          <span className="chip chip-saffron">Useful results {usefulFound}/{usefulTotal}</span>
        </div>
      </section>

      {/* bench */}
      <section aria-label="Lab bench" className="rounded-2xl border border-line bg-[linear-gradient(180deg,var(--sunken),color-mix(in_oklab,var(--sunken)_40%,var(--surface)))] p-2.5 sm:p-3">
        <div className="mb-2 font-mono text-[12.5px] uppercase tracking-wider text-muted">Bench · tap a test to run it</div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {a.tests.map((t, i) => {
            const seq = ordered[i];
            const isOrdered = seq !== undefined;
            const isRunning = running.has(i);
            const kind = kindOf(t);
            const tone = toneOf(t.result);
            const Icon = KIND_ICON[kind];
            const reveal = isOrdered || phase === "done";
            return (
              <li
                key={i}
                data-testid={`vl-test-${i}`}
                data-ordered={isOrdered ? "true" : "false"}
                className={`flex flex-col gap-2 rounded-2xl border-2 bg-surface p-2.5 transition-colors ${
                  !reveal ? "border-dashed border-line" : !isOrdered ? "border-line opacity-80" : t.useful ? "border-ok/60" : "border-bad/50"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-teal-soft text-teal">
                    <Icon size={18} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-bold [overflow-wrap:anywhere]">{t.name}</span>
                  {isOrdered && <span className="font-mono text-[12px] font-bold text-muted">#{seq}</span>}
                </div>
                {!isOrdered && phase === "bench" && (
                  <button
                    type="button"
                    className="btn btn-ghost w-full"
                    onClick={() => order(i)}
                    data-testid={`vl-order-${i}`}
                    data-correct={t.useful ? "true" : undefined}
                    aria-label={`Order ${t.name}`}
                  >
                    <FlaskConical size={15} aria-hidden /> Order test
                  </button>
                )}
                {reveal && (
                  <div className="flex items-start gap-2">
                    <Specimen kind={kind} tone={tone} running={isRunning} seed={i + 1} />
                    <div className="min-w-0 flex-1 text-sm">
                      {isRunning ? (
                        <p className="font-semibold text-muted">{KIND_VERB[kind]}</p>
                      ) : (
                        <div className="anim-rise space-y-1">
                          <p className="[overflow-wrap:anywhere]">
                            <span className="font-mono text-[12px] font-bold uppercase text-muted">Result </span>
                            <strong>{t.result}</strong>
                          </p>
                          <p className="text-[13px] leading-snug [overflow-wrap:anywhere]">{t.interpretation}</p>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12.5px] font-bold ${
                              t.useful ? "bg-[color-mix(in_oklab,var(--ok)_14%,transparent)] text-ok" : "bg-coral-soft text-bad"
                            }`}
                            data-testid={`vl-verdict-${i}`}
                          >
                            {t.useful ? <ThumbsUp size={11} aria-hidden /> : <ThumbsDown size={11} aria-hidden />}
                            {t.useful ? "Useful" : "Not useful"}
                            {!isOrdered && " · not ordered"}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {phase === "bench" && (
        <div className={`flex flex-wrap items-center gap-2 rounded-2xl border p-3 ${usefulFound === usefulTotal ? "border-teal bg-teal-soft/50" : "border-dashed border-line"}`}>
          <Stethoscope size={18} className="text-teal" aria-hidden />
          <p className="min-w-0 flex-[1_1_12rem] text-sm">{readyHint}</p>
          <button
            type="button"
            className={`btn ${usefulFound === usefulTotal ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setPhase("diagnose")}
            disabled={orderedCount === 0}
            data-testid="vl-diagnose"
          >
            Interpret &amp; decide
          </button>
        </div>
      )}

      {phase !== "bench" && (
        <section className="anim-rise space-y-2 rounded-2xl border-2 border-teal/50 p-3" aria-label="Final question" data-testid="vl-question">
          <div className="font-mono text-[12.5px] uppercase tracking-wider text-teal">Your interpretation</div>
          <p className="text-base font-bold [overflow-wrap:anywhere]">{a.question.q}</p>
          <Choices
            options={a.question.options}
            answer={a.question.answer}
            testid="vl-q"
            explanation={a.question.explanation}
            disabled={phase === "done"}
            onResult={(ok) => {
              if (ok) api.correct(`Correct — ${a.question.explanation}`);
              else api.wrong(`The answer is “${a.question.options[a.question.answer]}”. ${a.question.explanation}`);
              setDiagOk(ok);
              api.step(usefulFound + 1);
              setPhase("done");
              api.complete();
            }}
          />
        </section>
      )}

      {phase === "done" && (
        <p className="anim-rise rounded-xl bg-sunken px-3 py-2 text-sm" data-testid="vl-summary">
          Work-up: {usefulFound}/{usefulTotal} useful tests ordered, {orderedCount - usefulFound} unnecessary · interpretation {diagOk ? "correct" : "missed"}. Tests you
          did not order are now shown on the bench for revision.
        </p>
      )}
    </div>
  );
}
