"use client";
/**
 * #14 Visual identification challenge — one specimen at a time in a viewer frame. When the item names a lecture
 * diagram, the diagram is shown with the labels that would give the answer away masked as numbered blanks;
 * the student identifies the feature from the options, then the masked labels are revealed with the explanation.
 *
 * TEST CONTRACT: after Start, options are [data-testid="id-opt-<i>"]; the right one has data-correct="true".
 * Correct action: click the data-correct="true" option. Incorrect action: click any other option.
 * After each answer click [data-testid="id-next"] for the next specimen; answering the last one completes.
 */
import { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, CircleX, EyeOff, Microscope, ScanEye, ZoomIn, ZoomOut } from "lucide-react";
import type { ActivityOf, Diagram } from "@/lib/schema/lecture";
import { DiagramView } from "@/components/visuals/Diagram";
import { useLecture } from "../../lecture/context";
import { useActivityApi } from "../engine";

type A = ActivityOf<"identification">;
type Item = A["items"][number];

export const total = (a: A) => a.items.length;

const STOP = new Set(["the", "and", "for", "with", "from", "that", "this", "into", "only", "are", "was", "has", "have", "its", "of", "in", "on", "to", "by", "or", "an", "a", "is", "be", "as", "at", "not", "no"]);

function tokens(s: string) {
  return new Set(
    s
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w && !STOP.has(w) && (w.length >= 3 || /\d/.test(w)))
      .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w)),
  );
}
function overlap(text: string, label: string) {
  const t = tokens(text);
  if (!t.size) return 0;
  const l = tokens(label);
  let hit = 0;
  t.forEach((w) => l.has(w) && hit++);
  return hit / t.size;
}

/** node ids whose labels would reveal the answer (and are not better explained by a distractor) */
function maskFor(item: Item, d: Diagram | undefined) {
  if (!d) return [];
  const ans = item.options[item.answer] ?? "";
  const scored = d.nodes
    .map((n) => {
      const s = overlap(ans, n.label);
      const rival = Math.max(0, ...item.options.filter((_, i) => i !== item.answer).map((o) => overlap(o, n.label)));
      return { id: n.id, s, rival };
    })
    .filter((x) => x.s >= 0.5 && x.s >= x.rival)
    .sort((x, y) => y.s - x.s);
  const keep = new Set(scored.slice(0, Math.max(1, Math.floor(d.nodes.length / 2))).map((x) => x.id));
  // keep diagram order so "[k]" blanks match the numbering DiagramView draws
  return d.nodes.filter((x) => keep.has(x.id)).map((x) => x.id);
}


export default function Identification({ a }: { a: A }) {
  const api = useActivityApi();
  const { diagrams } = useLecture();
  const [idx, setIdx] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [results, setResults] = useState<boolean[]>([]);
  const [zoom, setZoom] = useState(false);
  const n = a.items.length;
  const item = a.items[idx];
  const diagram = useMemo(() => (item?.diagramId ? diagrams.find((d) => d.id === item.diagramId) : undefined), [diagrams, item]);
  const masked = useMemo(() => (item ? maskFor(item, diagram) : []), [item, diagram]);
  const answered = choice !== null;
  const finished = results.length === n;

  const pick = (i: number) => {
    if (answered || !item) return;
    setChoice(i);
    const ok = i === item.answer;
    const right = item.options[item.answer];
    if (ok) api.correct(`Correct — ${right}. ${item.explanation}`);
    else api.wrong(`Not “${item.options[i]}” — it is “${right}”. ${item.explanation}`);
    const res = [...results, ok];
    setResults(res);
    api.step(res.length);
    if (res.length === n) api.complete();
  };
  const next = () => {
    setIdx((x) => Math.min(n - 1, x + 1));
    setChoice(null);
  };

  if (!item) return null;
  const labelOf = (id: string) => diagram?.nodes.find((x) => x.id === id)?.label ?? id;

  return (
    <div className="space-y-3" data-phase={finished ? "done" : answered ? "revealed" : "identify"}>
      {/* specimen tracker */}
      <div className="flex flex-wrap items-center gap-1.5" aria-label="Specimens">
        {a.items.map((_, i) => (
          <span
            key={i}
            className={`grid size-8 place-items-center rounded-full border-2 font-mono text-xs font-bold ${
              results[i] === true ? "border-ok bg-ok text-white" : results[i] === false ? "border-bad bg-bad text-white" : i === idx ? "border-plum bg-plum-soft text-plum" : "border-line text-muted"
            }`}
            aria-label={`Specimen ${i + 1}${results[i] === undefined ? "" : results[i] ? ": correct" : ": wrong"}`}
          >
            {results[i] === true ? <CheckCircle2 size={14} /> : results[i] === false ? <CircleX size={14} /> : i + 1}
          </span>
        ))}
      </div>

      {/* viewer */}
      <figure key={idx} className="anim-rise overflow-hidden rounded-2xl border-2 border-ink/80 bg-surface" data-testid="id-viewer">
        <div className="flex items-center gap-2 border-b border-line bg-sunken/70 py-0.5 pl-3 pr-1 font-mono text-[12.5px] uppercase tracking-wider text-muted">
          <Microscope size={14} className="shrink-0 text-plum" aria-hidden />
          <span className="shrink-0">
            Specimen {idx + 1}/{n}
          </span>
          {diagram && <span className="min-w-0 flex-1 truncate normal-case tracking-normal">· {diagram.title}</span>}
          {diagram && (
            <button
              type="button"
              onClick={() => setZoom((z) => !z)}
              aria-pressed={zoom}
              aria-label={zoom ? "Fit the diagram to the viewer" : "Zoom in on the diagram (scroll sideways to pan)"}
              data-testid="id-zoom"
              className="ml-auto inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-2.5 font-sans text-xs font-bold normal-case tracking-normal text-ink hover:bg-surface"
            >
              {zoom ? <ZoomOut size={15} aria-hidden /> : <ZoomIn size={15} aria-hidden />}
              {zoom ? "Fit" : "Zoom"}
            </button>
          )}
        </div>
        <div className="relative p-3 sm:p-4" data-testid="id-specimen" data-masked={answered ? 0 : masked.length}>
          {/* viewfinder corners */}
          <span className="pointer-events-none absolute left-1.5 top-1.5 size-4 border-l-2 border-t-2 border-plum/70" aria-hidden />
          <span className="pointer-events-none absolute right-1.5 top-1.5 size-4 border-r-2 border-t-2 border-plum/70" aria-hidden />
          <span className="pointer-events-none absolute bottom-1.5 left-1.5 size-4 border-b-2 border-l-2 border-plum/70" aria-hidden />
          <span className="pointer-events-none absolute bottom-1.5 right-1.5 size-4 border-b-2 border-r-2 border-plum/70" aria-hidden />
          {diagram ? (
            <div className={zoom ? "overflow-x-auto overscroll-x-contain" : undefined} tabIndex={zoom ? 0 : undefined} aria-label={zoom ? "Zoomed diagram, scroll sideways to pan" : undefined}>
              <div className={zoom ? "w-[640px] max-w-none" : undefined}>
                <DiagramView d={diagram} hide={answered ? [] : masked} />
              </div>
            </div>
          ) : (
            <div className="grid min-h-[140px] place-items-center rounded-xl bg-[radial-gradient(circle_at_center,var(--plum-soft),transparent_70%)] px-4 py-6 text-center">
              <Microscope size={42} className="text-plum" aria-hidden />
              <p className="mt-2 max-w-md text-sm text-muted">Identify it from the description below.</p>
            </div>
          )}
        </div>
        {masked.length > 0 && (
          <figcaption
            className={`border-t border-line px-3 py-2 text-sm ${answered ? "anim-rise bg-teal-soft/40" : "bg-plum-soft/40"}`}
            data-testid={answered ? "id-revealed" : "id-hidden"}
          >
            {answered ? (
              <>
                <span className="mr-1 inline-flex items-center gap-1 font-bold">
                  <ScanEye size={14} className="text-teal" aria-hidden /> Hidden labels:
                </span>
                {masked.map((id, k) => (
                  <span key={id} className="mr-2 inline-block [overflow-wrap:anywhere]">
                    [{k + 1}] = {labelOf(id)}
                  </span>
                ))}
              </>
            ) : (
              <span className="inline-flex items-start gap-1.5 font-semibold text-plum">
                <EyeOff size={14} className="shrink-0" aria-hidden /> {masked.length} label{masked.length > 1 ? "s are" : " is"} hidden as [1]{masked.length > 1 ? `–[${masked.length}]` : ""} so the diagram does not give the answer away.
              </span>
            )}
          </figcaption>
        )}
      </figure>

      <p className="font-display text-lg font-bold [overflow-wrap:anywhere]" data-testid="id-prompt">
        {item.prompt}
      </p>
      <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Options">
        {item.options.map((o, i) => {
          const st = !answered ? undefined : i === item.answer ? "correct" : i === choice ? "wrong" : "dim";
          return (
            <button
              key={`${idx}-${i}`}
              type="button"
              className="option"
              data-state={st}
              data-testid={`id-opt-${i}`}
              data-correct={i === item.answer ? "true" : undefined}
              disabled={answered}
              onClick={() => pick(i)}
            >
              <span className="font-mono text-xs font-bold text-muted">{String.fromCharCode(65 + i)}</span>
              <span className="[overflow-wrap:anywhere]">{o}</span>
            </button>
          );
        })}
      </div>

      {answered && (
        <div className="anim-rise space-y-2">
          <p className="rounded-xl bg-sunken px-3 py-2 text-sm [overflow-wrap:anywhere]">{item.explanation}</p>
          {idx + 1 < n && (
            <button type="button" className="btn btn-primary" onClick={next} data-testid="id-next" autoFocus>
              Next specimen <ArrowRight size={16} aria-hidden />
            </button>
          )}
        </div>
      )}

      {finished && (
        <p className="anim-rise rounded-xl border border-line px-3 py-2 text-sm" data-testid="id-summary">
          Identified {results.filter(Boolean).length} of {n} specimens correctly.
        </p>
      )}
    </div>
  );
}
