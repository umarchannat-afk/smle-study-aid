/**
 * Original hero illustration: one lecture slide is scanned, its emphasised terms are picked out,
 * and it turns into a flashcard, an MCQ and a matching game while a 4-step rail fills up.
 * Pure SVG + CSS. One 10-second timeline, no delays; the static (non-animated) state is the
 * finished composition, so reduced-motion users see a complete picture.
 */
const CSS = `
.hx * { transform-box: fill-box; }
.hx-mono { font-family: var(--font-mono); }
.hx-disp { font-family: var(--font-display); }
.hx-sans { font-family: var(--font-sans); }
.hx-scan { opacity: 0; animation: hx-scan 10s cubic-bezier(.45,0,.55,1) infinite; }
@keyframes hx-scan { 0% { transform: translateY(0); opacity: 0 } 3% { opacity: 1 } 21% { transform: translateY(132px); opacity: 1 } 25%, 100% { transform: translateY(132px); opacity: 0 } }
.hx-mark { transform-origin: left center; animation: hx-mark 10s ease-out infinite; }
@keyframes hx-mark { 0%, 7% { transform: scaleX(0) } 12%, 95% { transform: scaleX(1) } 100% { transform: scaleX(0) } }
.hx-under { transform-origin: left center; animation: hx-under 10s ease-out infinite; }
@keyframes hx-under { 0%, 13% { transform: scaleX(0) } 17%, 95% { transform: scaleX(1) } 100% { transform: scaleX(0) } }
.hx-link { animation: hx-link 10s ease infinite; }
@keyframes hx-link { 0%, 22% { opacity: 0 } 27%, 94% { opacity: 1 } 100% { opacity: 0 } }
.hx-t1 { animation: hx-t1 10s cubic-bezier(.2,.8,.2,1) infinite; }
.hx-t2 { animation: hx-t2 10s cubic-bezier(.2,.8,.2,1) infinite; }
.hx-t3 { animation: hx-t3 10s cubic-bezier(.2,.8,.2,1) infinite; }
@keyframes hx-t1 { 0%, 26% { opacity: 0; transform: translateY(14px) } 31%, 94% { opacity: 1; transform: none } 99%, 100% { opacity: 0; transform: none } }
@keyframes hx-t2 { 0%, 34% { opacity: 0; transform: translateY(14px) } 39%, 94% { opacity: 1; transform: none } 99%, 100% { opacity: 0; transform: none } }
@keyframes hx-t3 { 0%, 42% { opacity: 0; transform: translateY(14px) } 47%, 94% { opacity: 1; transform: none } 99%, 100% { opacity: 0; transform: none } }
.hx-front { transform-origin: center; animation: hx-front 10s ease-in-out infinite; }
.hx-back { opacity: 0; transform-origin: center; animation: hx-back 10s ease-in-out infinite; }
@keyframes hx-front { 0%, 50% { transform: scaleX(1); opacity: 1 } 54% { transform: scaleX(0); opacity: 1 } 54.5%, 99% { opacity: 0; transform: scaleX(0) } 100% { opacity: 1; transform: scaleX(1) } }
@keyframes hx-back { 0%, 54% { opacity: 0; transform: scaleX(0) } 54.5% { opacity: 1; transform: scaleX(0) } 58%, 95% { opacity: 1; transform: scaleX(1) } 100% { opacity: 0; transform: scaleX(1) } }
.hx-ok { animation: hx-ok 10s ease infinite; }
@keyframes hx-ok { 0%, 58% { fill: var(--surface); stroke: var(--line) } 62%, 95% { fill: var(--teal-soft); stroke: var(--teal) } 100% { fill: var(--surface); stroke: var(--line) } }
.hx-tick { animation: hx-tick 10s ease infinite; }
@keyframes hx-tick { 0%, 60% { opacity: 0 } 63%, 95% { opacity: 1 } 100% { opacity: 0 } }
.hx-p1 { animation: hx-p1 10s ease infinite; }
.hx-p2 { animation: hx-p2 10s ease infinite; }
@keyframes hx-p1 { 0%, 64% { fill: var(--surface); stroke: var(--line) } 67%, 95% { fill: var(--teal-soft); stroke: var(--teal) } 100% { fill: var(--surface); stroke: var(--line) } }
@keyframes hx-p2 { 0%, 71% { fill: var(--surface); stroke: var(--line) } 74%, 95% { fill: var(--saffron-soft); stroke: var(--saffron) } 100% { fill: var(--surface); stroke: var(--line) } }
.hx-xp { animation: hx-xp 10s ease infinite; }
@keyframes hx-xp { 0%, 74% { opacity: 0; transform: translateY(6px) } 77%, 94% { opacity: 1; transform: none } 98%, 100% { opacity: 0 } }
.hx-rail { transform-origin: center top; animation: hx-rail 10s ease-in-out infinite; }
@keyframes hx-rail { 0% { transform: scaleY(0) } 24% { transform: scaleY(.34) } 46% { transform: scaleY(.67) } 80%, 95% { transform: scaleY(1) } 100% { transform: scaleY(0) } }
.hx-s2 { animation: hx-s2 10s ease infinite; }
.hx-s3 { animation: hx-s3 10s ease infinite; }
.hx-s4 { animation: hx-s4 10s ease infinite; }
@keyframes hx-s2 { 0%, 20% { fill: var(--surface) } 24%, 95% { fill: var(--teal) } 100% { fill: var(--surface) } }
@keyframes hx-s3 { 0%, 42% { fill: var(--surface) } 46%, 95% { fill: var(--teal) } 100% { fill: var(--surface) } }
@keyframes hx-s4 { 0%, 76% { fill: var(--surface) } 80%, 95% { fill: var(--teal) } 100% { fill: var(--surface) } }
.hx-ring { stroke-dasharray: 101; animation: hx-ring 10s ease-out infinite; }
@keyframes hx-ring { 0%, 78% { stroke-dashoffset: 101 } 88%, 95% { stroke-dashoffset: 0 } 100% { stroke-dashoffset: 101 } }
@media (prefers-reduced-motion: reduce) { .hx *, .hx .flow-dash { animation: none !important; } }
[data-motion="reduce"] .hx *, [data-motion="reduce"] .hx .flow-dash { animation: none !important; }
`;

function Tag({ x, y, label = "p.12" }: { x: number; y: number; label?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="32" height="15" rx="4" fill="none" stroke="var(--muted)" strokeDasharray="2.5 2" opacity=".7" />
      <text x="16" y="10.8" textAnchor="middle" className="hx-mono" fontSize="9" fontWeight="600" fill="var(--muted)">{label}</text>
    </g>
  );
}

export function HeroIllustration() {
  return (
    <figure className="relative mx-auto w-full max-w-[560px]">
      <style>{CSS}</style>
      <svg viewBox="0 0 480 400" className="hx h-auto w-full" role="img" aria-labelledby="hx-title hx-desc">
        <title id="hx-title">A lecture slide becoming study tools</title>
        <desc id="hx-desc">
          A slide about heme synthesis is scanned. Its bold and underlined terms are highlighted, then it becomes a flashcard, a multiple-choice question and a matching game, while a progress rail moves from Upload to Master.
        </desc>

        {/* ---------- the lecture slide ---------- */}
        <g transform="translate(16 16)">
          <rect x="4" y="5" width="270" height="182" rx="12" fill="var(--ink)" opacity=".08" />
          <rect width="270" height="182" rx="12" fill="var(--surface)" stroke="var(--ink)" strokeWidth="1.5" />
          <path d="M1 30 V12 a11 11 0 0 1 11 -11 H258 a11 11 0 0 1 11 11 V30 Z" fill="var(--sunken)" />
          <line x1="0.75" y1="30" x2="269.25" y2="30" stroke="var(--line)" />
          <circle cx="14" cy="15.5" r="3.2" fill="var(--coral)" />
          <text x="24" y="20" className="hx-disp" fontSize="13.5" fontWeight="700" fill="var(--ink)">Heme synthesis</text>
          <Tag x={226} y={8} />

          <text x="14" y="54" className="hx-sans" fontSize="12" fill="var(--ink)">• Rate-limiting enzyme:</text>
          <rect className="hx-mark" x="146" y="42" width="84" height="17" rx="4" fill="var(--saffron-soft)" />
          <text x="150" y="54" className="hx-sans" fontSize="12" fontWeight="700" fill="var(--ink)">ALA synthase</text>

          <text x="14" y="76" className="hx-sans" fontSize="12" fill="var(--ink)">• Needs pyridoxal phosphate (</text>
          <text x="176" y="76" className="hx-sans" fontSize="12" fontWeight="700" fill="var(--teal)">B6</text>
          <text x="192" y="76" className="hx-sans" fontSize="12" fill="var(--ink)">)</text>
          <rect className="hx-under" x="176" y="79" width="15" height="2" rx="1" fill="var(--coral)" />

          <rect x="14" y="90" width="186" height="6" rx="3" fill="var(--line)" />
          <rect x="14" y="102" width="132" height="6" rx="3" fill="var(--line)" />

          {/* mini pathway */}
          <g transform="translate(14 124)" className="hx-mono" fontSize="9.5" fontWeight="600">
            {(["Gly", "ALA", "PBG", "Heme"] as const).map((t, i) => (
              <g key={t} transform={`translate(${i * 61} 0)`}>
                <rect width="44" height="22" rx="6" fill={i === 3 ? "var(--coral-soft)" : "var(--sunken)"} stroke="var(--line)" />
                <text x="22" y="14.6" textAnchor="middle" fill="var(--ink)">{t}</text>
                {i < 3 && <path d="M47 11 h11 m-4 -3.5 l4 3.5 -4 3.5" fill="none" stroke="var(--muted)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />}
              </g>
            ))}
          </g>
          <text x="14" y="168" className="hx-mono" fontSize="8.5" fill="var(--muted)" letterSpacing=".06em">SLIDE 12 / 24</text>

          {/* scanning beam */}
          <g className="hx-scan">
            <rect x="6" y="18" width="258" height="16" fill="var(--teal)" opacity=".08" />
            <rect x="6" y="34" width="258" height="2" rx="1" fill="var(--teal)" opacity=".85" />
          </g>
        </g>

        {/* ---------- step rail ---------- */}
        <g transform="translate(312 22)">
          <text x="0" y="8" className="hx-mono" fontSize="8.5" letterSpacing=".1em" fill="var(--muted)">FOUR STEPS</text>
          <line x1="10" y1="36" x2="10" y2="150" stroke="var(--line)" strokeWidth="3" strokeLinecap="round" />
          <rect className="hx-rail" x="8.5" y="36" width="3" height="114" rx="1.5" fill="var(--teal)" />
          {(["Upload", "Understand", "Practice", "Master"] as const).map((s, i) => (
            <g key={s} transform={`translate(0 ${36 + i * 38})`}>
              <circle cx="10" cy="0" r="8" fill="var(--teal)" stroke="var(--ink)" strokeWidth="1.5" className={i ? `hx-s${i + 1}` : undefined} />
              <text x="28" y="5" className="hx-disp" fontSize="15" fontWeight="700" fill="var(--ink)">{s}</text>
            </g>
          ))}
          <circle cx="10" cy="150" r="16" fill="none" stroke="var(--saffron)" strokeWidth="2.5" strokeLinecap="round" className="hx-ring" transform="rotate(-90 10 150)" />
        </g>

        {/* ---------- connectors ---------- */}
        <g className="hx-link" fill="none" stroke="var(--teal)" strokeWidth="1.6" strokeLinecap="round">
          <path className="flow-dash" d="M120 203 C 110 214, 90 214, 84 226" />
          <path className="flow-dash" d="M151 203 C 170 214, 230 212, 240 226" />
          <path className="flow-dash" d="M200 203 C 260 210, 380 206, 396 226" />
        </g>

        {/* ---------- flashcard ---------- */}
        <g transform="translate(16 232) rotate(-2.5 70 80)">
          <g className="hx-t1">
            <g className="hx-front">
              <rect width="140" height="150" rx="12" fill="var(--surface)" stroke="var(--ink)" strokeWidth="1.4" />
              <text x="12" y="20" className="hx-mono" fontSize="8.5" letterSpacing=".08em" fill="var(--muted)">FLASHCARD · FRONT</text>
              <line x1="12" y1="28" x2="128" y2="28" stroke="var(--coral)" strokeWidth="1" opacity=".55" />
              <text className="hx-disp" fontSize="14" fontWeight="700" fill="var(--ink)">
                <tspan x="12" y="56">Rate-limiting</tspan>
                <tspan x="12" y="74">enzyme of heme</tspan>
                <tspan x="12" y="92">synthesis?</tspan>
              </text>
              <rect x="12" y="116" width="60" height="20" rx="10" fill="var(--sunken)" />
              <text x="42" y="129.5" textAnchor="middle" className="hx-mono" fontSize="8.5" fill="var(--muted)">tap to flip</text>
              <Tag x={96} y={119} />
            </g>
            <g className="hx-back">
              <rect width="140" height="150" rx="12" fill="var(--teal-soft)" stroke="var(--teal)" strokeWidth="1.4" />
              <text x="12" y="20" className="hx-mono" fontSize="8.5" letterSpacing=".08em" fill="var(--teal)">FLASHCARD · BACK</text>
              <text x="12" y="62" className="hx-disp" fontSize="16" fontWeight="800" fill="var(--ink)">ALA synthase</text>
              <text className="hx-sans" fontSize="10.5" fill="var(--muted)">
                <tspan x="12" y="82">needs vitamin B6</tspan>
                <tspan x="12" y="96">(pyridoxal phosphate)</tspan>
              </text>
              <g transform="translate(12 114)" className="hx-mono" fontSize="8" fontWeight="700">
                {["Again", "Good", "Easy"].map((r, i) => (
                  <g key={r} transform={`translate(${i * 40} 0)`}>
                    <rect width="36" height="20" rx="6" fill="var(--surface)" stroke="var(--line)" />
                    <text x="18" y="13.2" textAnchor="middle" fill="var(--ink)">{r}</text>
                  </g>
                ))}
              </g>
            </g>
          </g>
        </g>

        {/* ---------- MCQ ---------- */}
        <g transform="translate(170 230) rotate(1.2 70 80)">
          <g className="hx-t2">
            <rect width="140" height="154" rx="12" fill="var(--surface)" stroke="var(--ink)" strokeWidth="1.4" />
            <text x="12" y="20" className="hx-mono" fontSize="8.5" letterSpacing=".08em" fill="var(--muted)">MCQ 07 · 2 HINTS</text>
            <text className="hx-sans" fontSize="11" fontWeight="700" fill="var(--ink)">
              <tspan x="12" y="40">Lead poisoning inhibits</tspan>
              <tspan x="12" y="54">which enzyme?</tspan>
            </text>
            {["ALA synthase", "ALA dehydratase", "PBG deaminase", "Uro-III synthase"].map((o, i) => (
              <g key={o} transform={`translate(10 ${64 + i * 21})`}>
                <rect width="120" height="17" rx="5" fill="var(--surface)" stroke="var(--line)" className={i === 1 ? "hx-ok" : undefined} />
                <text x="7" y="12" className="hx-mono" fontSize="8.5" fontWeight="700" fill="var(--muted)">{String.fromCharCode(65 + i)}</text>
                <text x="19" y="12" className="hx-sans" fontSize="9.5" fill="var(--ink)">{o}</text>
                {i === 1 && <path className="hx-tick" d="M106 8.5 l3 3 l6 -6" fill="none" stroke="var(--teal)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />}
              </g>
            ))}
          </g>
        </g>

        {/* ---------- matching game ---------- */}
        <g transform="translate(324 234) rotate(-1.4 70 75)">
          <g className="hx-t3">
            <rect width="140" height="148" rx="12" fill="var(--surface)" stroke="var(--ink)" strokeWidth="1.4" />
            <text x="12" y="20" className="hx-mono" fontSize="8.5" letterSpacing=".08em" fill="var(--muted)">MATCH THE PAIRS</text>
            {(
              [
                ["Lead", "hx-p1"],
                ["ALAS", "hx-p2"],
                ["B6", "hx-p2"],
                ["ALAD", "hx-p1"],
              ] as const
            ).map(([t, c], i) => (
              <g key={t} transform={`translate(${12 + (i % 2) * 61} ${32 + Math.floor(i / 2) * 42})`}>
                <rect width="55" height="34" rx="8" fill="var(--surface)" stroke="var(--line)" strokeWidth="1.4" className={c} />
                <text x="27.5" y="21.5" textAnchor="middle" className="hx-disp" fontSize="12.5" fontWeight="700" fill="var(--ink)">{t}</text>
              </g>
            ))}
            <g className="hx-xp">
              <rect x="12" y="120" width="52" height="18" rx="9" fill="var(--saffron-soft)" />
              <text x="38" y="132.5" textAnchor="middle" className="hx-mono" fontSize="9" fontWeight="700" fill="var(--saffron)">+10 XP</text>
            </g>
          </g>
        </g>
      </svg>
      <figcaption className="sr-only">Illustration only — the slide shown is an example.</figcaption>
    </figure>
  );
}
