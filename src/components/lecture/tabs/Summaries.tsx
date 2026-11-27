"use client";
import { NarrationPlayer } from "@/components/speech/NarrationPlayer";
import { textsOf } from "@/lib/speech/texts";
import { useState } from "react";
import { Printer, ArrowDown, Timer, Siren } from "lucide-react";
import { SUMMARY_FORMATS, type Summaries as S } from "@/lib/schema/lecture";
import { Priority, ProvBadge, Refs, SectionTitle } from "../bits";
import { useLecture } from "../context";
import { Languages } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";

type Key = (typeof SUMMARY_FORMATS)[number][0];

function MindMap({ m }: { m: S["mindMap"] }) {
  const n = m.branches.length;
  const W = 760, H = 520, cx = W / 2, cy = H / 2;
  const tones = ["var(--teal)", "var(--coral)", "var(--saffron)", "var(--plum)"];
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="hidden h-auto w-full md:block" role="img" aria-label={`Mind map centred on ${m.center}`}>
        {m.branches.map((b, i) => {
          const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
          const bx = cx + 230 * Math.cos(a), by = cy + 175 * Math.sin(a);
          return (
            <g key={i}>
              <path d={`M${cx},${cy} Q${(cx + bx) / 2 + 30 * Math.sin(a)},${(cy + by) / 2 - 30 * Math.cos(a)} ${bx},${by}`} stroke={tones[i % 4]} strokeWidth={3} fill="none" className="flow-dash" />
              <rect x={bx - 82} y={by - 20} width={164} height={40} rx={20} fill={tones[i % 4]} />
              <text x={bx} y={by + 5} textAnchor="middle" fontSize={13.5} fontWeight={700} fill="#fff">{b.label.slice(0, 22)}</text>
              {b.children.slice(0, 3).map((c, k) => (
                <text key={k} x={bx} y={by + 36 + k * 16} textAnchor="middle" fontSize={11.5} fill="var(--ink)">• {c.slice(0, 30)}</text>
              ))}
            </g>
          );
        })}
        <circle cx={cx} cy={cy} r={62} fill="var(--ink)" />
        <text x={cx} y={cy + 5} textAnchor="middle" fontSize={15} fontWeight={800} fill="var(--paper)">{m.center.slice(0, 18)}</text>
      </svg>
      <ul className="space-y-3 md:mt-4">
        {m.branches.map((b, i) => (
          <li key={i} className="rounded-xl border border-line p-3">
            <strong>{b.label}</strong>
            <ul className="mt-1 list-disc pl-5 text-sm">{b.children.map((c) => <li key={c}>{c}</li>)}</ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Summaries({ s }: { s: S }) {
  const [k, setK] = useState<Key>("master");
  const [flip, setFlip] = useState<Set<number>>(new Set());
  const [translated, setTranslated] = useState<Partial<S>>({});
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const { translateSection } = useLecture();
  const { t } = useLocale();
  const shown = { ...s, ...(translated[k] ? { [k]: translated[k] } : {}) } as S;
  async function translateFormat() {
    setBusy(true); setStatus("");
    try {
      const result = await translateSection(`summary:${k}`);
      setTranslated((all) => ({ ...all, [k]: result.translated }));
      setStatus(result.status === "cached" ? t("Arabic translation loaded from cache.") : t("Arabic translation is ready."));
    } catch (error) { setStatus(`${t("Arabic translation unavailable.")} ${(error as Error).message}`); }
    finally { setBusy(false); }
  }
  return (
    <div className="space-y-4">
      <SectionTitle kicker="Sections 3 & 4" title="Ten ways to revise this lecture">
        Each format is built differently — pick the one that fits the time you have.
        <button className="btn btn-ghost btn-sm ml-2 align-middle no-print" onClick={() => window.print()}><Printer size={14} /> Print</button>
        <button className="btn btn-ghost btn-sm ml-2 align-middle no-print" onClick={() => void translateFormat()} disabled={busy}><Languages size={14} />{busy ? t("Translating…") : t("Translate selected format to Arabic")}</button>
        {status && <span role="status" className="ms-2 text-xs text-muted">{status}</span>}
      </SectionTitle>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Summary formats">
        {SUMMARY_FORMATS.map(([id, label], i) => (
          <button key={id} role="tab" aria-selected={k === id} data-testid={`summary-${id}`} onClick={() => setK(id)} className={`shrink-0 rounded-xl border px-3 py-2 text-left text-[13px] font-bold ${k === id ? "border-ink bg-ink text-paper" : "border-line bg-surface hover:bg-sunken"}`}>
            <span className="block font-mono text-[10px] opacity-60">{String(i + 1).padStart(2, "0")}</span>
            {label}
          </button>
        ))}
      </div>

      <div className="card p-4 sm:p-6" data-testid="summary-panel">
        <div className="mb-3"><NarrationPlayer compact texts={textsOf(shown[k])} testid="summary-narration" /></div>
        {(k === "mindMap" ? !shown.mindMap?.branches?.length : !(shown[k] as unknown[])?.length) && <p className="text-muted" data-testid="summary-pending">This format has not been generated yet — it appears here automatically when ready.</p>}
        {k === "master" && (
          <div className="space-y-5">
            {shown.master.map((sec) => (
              <section key={sec.heading}>
                <h3 className="mb-2 border-b border-line pb-1 text-xl font-bold">{sec.heading}</h3>
                <ul className="space-y-2">
                  {sec.points.map((p, i) => (
                    <li key={i} className="flex flex-wrap items-start gap-2">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-ink" />
                      <span className="min-w-0 flex-1">{p.text} <Refs pages={p.pages} /></span>
                      <span className="flex gap-1">{p.priority !== "low" && <Priority p={p.priority} />}{p.provenance !== "lecture" && <ProvBadge p={p.provenance} />}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        {k === "fiveMinute" && (
          <div>
            <p className="mb-3 flex items-center gap-2 font-bold text-saffron"><Timer size={18} /> 5-minute high-yield sheet</p>
            <ol className="grid gap-2 md:grid-cols-2">
              {shown.fiveMinute.map((f, i) => (
                <li key={i} className="flex gap-3 rounded-xl bg-sunken p-3">
                  <span className="font-mono text-sm font-bold text-coral">{String(i + 1).padStart(2, "0")}</span>
                  <span className="flex-1">{f.text} <Refs pages={f.pages} /></span>
                </li>
              ))}
            </ol>
          </div>
        )}
        {k === "sixtySecond" && (
          <div className="rounded-2xl bg-ink p-5 text-paper">
            <p className="mb-3 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-coral"><Siren size={16} /> 60-second emergency revision</p>
            <ul className="space-y-2 text-lg font-semibold">{shown.sixtySecond.map((l, i) => <li key={i} dir="auto">→ {l}</li>)}</ul>
          </div>
        )}
        {k === "slideKeywords" && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {shown.slideKeywords.map((x) => (
              <div key={x.page} className="rounded-xl border border-line p-3">
                <Refs pages={[x.page]} />
                <div className="mt-1 flex flex-wrap gap-1">{x.keywords.map((w) => <span key={w} className="chip !text-[12px]">{w}</span>)}</div>
              </div>
            ))}
          </div>
        )}
        {k === "comparisonTables" && (
          <div className="space-y-6">
            {shown.comparisonTables.map((t) => (
              <div key={t.title}>
                <h3 className="mb-2 font-bold">{t.title} <Refs pages={t.pages} /></h3>
                <div className="overflow-x-auto rounded-xl border border-line">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead className="bg-sunken"><tr>{t.columns.map((c) => <th key={c} className="px-3 py-2 text-left font-bold">{c}</th>)}</tr></thead>
                    <tbody>{t.rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, j) => <td key={j} className={`px-3 py-2 align-top ${j === 0 ? "font-semibold" : ""}`}>{c}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
        {k === "flowcharts" && (
          <div className="grid gap-6 md:grid-cols-2">
            {shown.flowcharts.map((f) => (
              <div key={f.id}>
                <h3 className="mb-2 font-bold">{f.title} <Refs pages={f.pages} /></h3>
                <ol className="space-y-1">
                  {f.steps.map((st, i) => (
                    <li key={i}>
                      <div className="anim-rise rounded-xl border-2 border-teal bg-teal-soft/60 px-3 py-2" style={{ animationDelay: `${i * 90}ms` }}>
                        <strong>{st.label}</strong>
                        {st.detail && <div className="text-sm">{st.detail}</div>}
                      </div>
                      {i < f.steps.length - 1 && <ArrowDown className="mx-auto my-0.5 text-muted" size={18} />}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}
        {k === "mindMap" && <MindMap m={shown.mindMap} />}
        {k === "mnemonics" && (
          <div className="grid gap-3 md:grid-cols-2">
            {shown.mnemonics.map((m) => (
              <div key={m.title} className="rounded-2xl bg-plum-soft p-4">
                <div className="flex items-center justify-between gap-2"><strong>{m.title}</strong><ProvBadge p={m.provenance} /></div>
                <p className="my-2 font-display text-2xl font-bold tracking-wide text-plum">{m.mnemonic}</p>
                <ul className="text-sm">{m.expansion.map((e) => <li key={e}>• {e}</li>)}</ul>
                <Refs pages={m.pages} className="mt-2" />
              </div>
            ))}
          </div>
        )}
        {k === "traps" && (
          <ul className="space-y-2">
            {shown.traps.map((t, i) => (
              <li key={i} className="grid gap-2 rounded-xl border border-line p-3 md:grid-cols-2">
                <p><span className="chip chip-coral mb-1">Trap</span><br />{t.trap}</p>
                <p><span className="chip chip-teal mb-1">Truth</span><br />{t.truth} <Refs pages={t.pages} /></p>
              </li>
            ))}
          </ul>
        )}
        {k === "triggers" && (
          <div>
            <p className="mb-3 text-sm text-muted">If you see this keyword in a question → think of this answer. Tap a card to check yourself.</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {shown.triggers.map((t, i) => (
                <button key={i} onClick={() => setFlip((f) => { const n = new Set(f); n.has(i) ? n.delete(i) : n.add(i); return n; })} className={`min-h-[84px] rounded-xl border-2 p-3 text-left transition-colors ${flip.has(i) ? "border-teal bg-teal-soft" : "border-line bg-surface"}`} data-testid="trigger-card">
                  <div className="text-xs font-bold uppercase text-muted">If you see</div>
                  <div className="font-semibold">{t.keyword}</div>
                  {flip.has(i) ? <div className="anim-rise mt-1 font-bold text-teal">→ {t.answer}</div> : <div className="mt-1 text-xs text-muted">tap to reveal</div>}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
