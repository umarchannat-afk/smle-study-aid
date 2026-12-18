"use client";
/**
 * Renders a schematic DiagramSpec as accessible SVG. Layout is computed here — the AI only
 * provides nodes/edges/kind — so no generated markup ever reaches the DOM.
 * `hide` replaces node labels with numbered blanks (image-occlusion flashcards / recall).
 */
import { useId, useMemo, useState } from "react";
import type { Diagram } from "@/lib/schema/lecture";

const TONES = ["teal", "coral", "saffron", "plum"] as const;

export function wrap(text: string, max = 16): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 4);
}

type Box = { id: string; x: number; y: number; w: number; h: number; label: string; detail?: string; tone: string; idx: number };

function groupTone(d: Diagram) {
  const groups = [...new Set(d.nodes.map((n) => n.group).filter(Boolean))] as string[];
  return (g?: string) => (g ? TONES[groups.indexOf(g) % TONES.length] : "teal");
}

function layout(d: Diagram): { boxes: Box[]; W: number; H: number; edges: { from: Box; to: Box; label?: string }[] } {
  const tone = groupTone(d);
  const n = d.nodes.length;
  const boxes: Box[] = [];
  let W = 640;
  let H = 400;
  const mk = (i: number, x: number, y: number, w: number, h: number, t?: string): Box => ({ id: d.nodes[i].id, x, y, w, h, label: d.nodes[i].label, detail: d.nodes[i].detail, tone: t ?? tone(d.nodes[i].group), idx: i });

  if (d.kind === "flow") {
    const cols = n <= 3 ? n : n === 4 ? 2 : 3;
    const rows = Math.ceil(n / cols);
    const bw = 170, bh = 72, gx = 50, gy = 46;
    W = cols * bw + (cols - 1) * gx + 40;
    H = rows * bh + (rows - 1) * gy + 40;
    d.nodes.forEach((_, i) => {
      const r = Math.floor(i / cols);
      let c = i % cols;
      if (r % 2 === 1) c = cols - 1 - c; // serpentine
      boxes.push(mk(i, 20 + c * (bw + gx), 20 + r * (bh + gy), bw, bh, TONES[i % 4 === 0 ? 0 : i % 4]));
    });
  } else if (d.kind === "cycle") {
    W = 600; H = 560;
    const R = Math.min(220, 120 + n * 14);
    const cx = W / 2, cy = H / 2;
    d.nodes.forEach((_, i) => {
      const ang = -Math.PI / 2 + (i / n) * Math.PI * 2;
      boxes.push(mk(i, cx + R * Math.cos(ang) - 75, cy + R * Math.sin(ang) - 32, 150, 64, TONES[i % 4]));
    });
  } else if (d.kind === "hub") {
    W = 640; H = 520;
    const cx = W / 2, cy = H / 2;
    boxes.push(mk(0, cx - 90, cy - 40, 180, 80, "ink"));
    const m = n - 1;
    const R = 200;
    for (let i = 1; i < n; i++) {
      const ang = -Math.PI / 2 + ((i - 1) / m) * Math.PI * 2;
      boxes.push(mk(i, cx + R * Math.cos(ang) * 1.18 - 72, cy + R * Math.sin(ang) - 30, 144, 60, TONES[(i - 1) % 4]));
    }
  } else if (d.kind === "layers") {
    const bh = 64;
    W = 640; H = n * (bh + 24) + 32;
    d.nodes.forEach((_, i) => boxes.push(mk(i, 20 + i * 6, 16 + i * (bh + 24), W - 40 - i * 12, bh, TONES[i % 4])));
  } else if (d.kind === "compare") {
    const groups = [...new Set(d.nodes.map((x) => x.group ?? "A"))].slice(0, 2);
    const cols = groups.map((g) => d.nodes.map((x, i) => ({ x, i })).filter(({ x }) => (x.group ?? "A") === g));
    const rows = Math.max(...cols.map((c) => c.length));
    W = 640; H = rows * 92 + 80;
    cols.forEach((c, ci) => c.forEach(({ i }, r) => boxes.push(mk(i, 20 + ci * 310, 60 + r * 92, 290, 62, ci === 0 ? "teal" : "coral"))));
  } else {
    // branch / tree
    const children = new Map<string, string[]>();
    d.edges.forEach((e) => children.set(e.from, [...(children.get(e.from) ?? []), e.to]));
    const level = new Map<string, number>([[d.nodes[0].id, 0]]);
    const q = [d.nodes[0].id];
    while (q.length) {
      const cur = q.shift()!;
      for (const c of children.get(cur) ?? []) if (!level.has(c)) { level.set(c, level.get(cur)! + 1); q.push(c); }
    }
    d.nodes.forEach((x) => !level.has(x.id) && level.set(x.id, 1));
    const byLevel: string[][] = [];
    d.nodes.forEach((x) => (byLevel[level.get(x.id)!] ||= []).push(x.id));
    const widest = Math.max(...byLevel.map((l) => l.length));
    const bw = 150, bh = 62;
    W = Math.max(640, widest * (bw + 20) + 20);
    H = byLevel.length * (bh + 56) + 20;
    byLevel.forEach((ids, li) =>
      ids.forEach((id, k) => {
        const i = d.nodes.findIndex((x) => x.id === id);
        const span = W / ids.length;
        boxes.push(mk(i, span * k + span / 2 - bw / 2, 20 + li * (bh + 56), bw, bh, li === 0 ? "ink" : TONES[(k + li) % 4]));
      }),
    );
  }

  const byId = new Map(boxes.map((b) => [b.id, b]));
  let edges: { from: Box; to: Box; label?: string }[] = d.edges.map((e) => ({ from: byId.get(e.from)!, to: byId.get(e.to)!, label: e.label })).filter((e) => e.from && e.to);
  if (!edges.length && (d.kind === "flow" || d.kind === "cycle")) {
    const ordered = [...boxes].sort((a, b) => a.idx - b.idx);
    edges = ordered.slice(0, -1).map((b, i) => ({ from: b, to: ordered[i + 1] }));
    if (d.kind === "cycle" && ordered.length > 2) edges.push({ from: ordered[ordered.length - 1], to: ordered[0] });
  }
  if (!edges.length && d.kind === "hub") edges = boxes.slice(1).map((b) => ({ from: boxes[0], to: b }));
  return { boxes, W, H, edges };
}

/** Line from the edge of box a to the edge of box b, always pointing a → b (never flipped in tight gaps). */
export function anchor(a: Pick<Box, "x" | "y" | "w" | "h">, b: Pick<Box, "x" | "y" | "w" | "h">) {
  const ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2;
  const dx = bx - ax, dy = by - ay;
  const s = Math.max(Math.abs(dx) / (a.w / 2), Math.abs(dy) / (a.h / 2)) || 1;
  const t = Math.max(Math.abs(dx) / (b.w / 2), Math.abs(dy) / (b.h / 2)) || 1;
  let x1 = ax + dx / s, y1 = ay + dy / s, x2 = bx - dx / t, y2 = by - dy / t;
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len > 1 && (x2 - x1) * dx + (y2 - y1) * dy > 0) {
    const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    const m1 = Math.min(4, len * 0.15), m2 = Math.min(9, len * 0.3); // small gaps keep a visible, correctly pointing arrow
    x1 += ux * m1; y1 += uy * m1; x2 -= ux * m2; y2 -= uy * m2;
  } else {
    // boxes overlap or touch: draw edge-to-edge along the centre line so the head still points at b
    x1 = ax + dx * 0.25; y1 = ay + dy * 0.25; x2 = ax + dx * 0.75; y2 = ay + dy * 0.75;
  }
  return { x1, y1, x2, y2 };
}

export function DiagramView({ d, hide = [], showDetails = true, animate = true, onNodeClick, activeNode }: { d: Diagram; hide?: string[]; showDetails?: boolean; animate?: boolean; onNodeClick?: (id: string) => void; activeNode?: string | null }) {
  const uid = useId().replace(/:/g, "");
  const { boxes, W, H, edges } = useMemo(() => layout(d), [d]);
  const [sel, setSel] = useState<string | null>(null);
  const hidden = new Set(hide);
  const hiddenOrder = d.nodes.filter((x) => hidden.has(x.id)).map((x) => x.id);
  const selected = boxes.find((b) => b.id === (activeNode ?? sel));
  const groups = d.legend;

  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${d.title}. ${d.caption}`} data-testid={`diagram-${d.id}`}>
        <defs>
          <marker id={`arr-${uid}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--muted)" />
          </marker>
        </defs>
        {d.kind === "compare" &&
          [...new Set(d.nodes.map((x) => x.group ?? "A"))].slice(0, 2).map((g, ci) => (
            <text key={g} x={20 + ci * 310 + 145} y={38} textAnchor="middle" fontWeight={700} fontSize={17} fill={ci === 0 ? "var(--teal)" : "var(--coral)"} fontFamily="var(--font-display)">
              {groups.find((l) => l.group === g)?.label ?? g}
            </text>
          ))}
        {edges.map((e, i) => {
          const p = anchor(e.from, e.to);
          return (
            <g key={i}>
              <line {...p} stroke="var(--muted)" strokeWidth={2} markerEnd={`url(#arr-${uid})`} className={animate ? "flow-dash" : undefined} />
            </g>
          );
        })}
        {boxes.map((b) => {
          const isHidden = hidden.has(b.id);
          const lines = isHidden ? [`[ ${hiddenOrder.indexOf(b.id) + 1} ]`] : wrap(b.label, Math.max(10, Math.floor(b.w / 9.5)));
          const fill = b.tone === "ink" ? "var(--ink)" : `var(--${b.tone}-soft)`;
          const stroke = b.tone === "ink" ? "var(--ink)" : `var(--${b.tone})`;
          const txt = b.tone === "ink" ? "var(--paper)" : "var(--ink)";
          const active = selected?.id === b.id;
          return (
            <g
              key={b.id}
              onClick={() => {
                setSel(b.id === sel ? null : b.id);
                onNodeClick?.(b.id);
              }}
              style={{ cursor: "pointer" }}
              role="button"
              tabIndex={0}
              aria-label={isHidden ? `Hidden label ${hiddenOrder.indexOf(b.id) + 1}` : b.label}
              aria-pressed={active}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(b.id === sel ? null : b.id); onNodeClick?.(b.id); } }}
              data-node={b.id}
            >
              <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={14} fill={isHidden ? "var(--sunken)" : fill} stroke={active ? "var(--ink)" : stroke} strokeWidth={active ? 3 : 1.6} strokeDasharray={isHidden ? "6 4" : undefined} />
              <text x={b.x + b.w / 2} y={b.y + b.h / 2 - ((lines.length - 1) * 16) / 2 + 5} textAnchor="middle" fontSize={14.5} fontWeight={700} fill={isHidden ? "var(--muted)" : txt} fontFamily="var(--font-sans)">
                {lines.map((l, k) => (
                  <tspan key={k} x={b.x + b.w / 2} dy={k === 0 ? 0 : 16}>
                    {l}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}
        {edges.map((e, i) => {
          if (!e.label) return null;
          const p = anchor(e.from, e.to);
          const x = (p.x1 + p.x2) / 2, y = (p.y1 + p.y2) / 2;
          const lines = wrap(e.label, 18).slice(0, 2);
          const longest = Math.max(...lines.map((line) => line.length));
          const width = Math.max(34, longest * 7 + 12), height = lines.length * 14 + 4;
          return <g key={`edge-label-${i}`} pointerEvents="none">
            <rect x={x - width / 2} y={y - height / 2} width={width} height={height} rx={5} fill="var(--paper)" stroke="var(--line)" />
            <text x={x} y={y - ((lines.length - 1) * 14) / 2 + 4} textAnchor="middle" fontSize={11.5} fill="var(--muted)" fontStyle="italic">
              {lines.map((line, j) => <tspan key={j} x={x} dy={j === 0 ? 0 : 14}>{line}</tspan>)}
            </text>
          </g>;
        })}
      </svg>
      {showDetails && selected && !hidden.has(selected.id) && (
        <div className="anim-rise mt-2 rounded-xl bg-sunken px-3 py-2 text-sm">
          <strong>{selected.label}</strong>
          {selected.detail ? ` — ${selected.detail}` : ""}
        </div>
      )}
      {groups.length > 0 && d.kind !== "compare" && (
        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          {groups.map((l) => (
            <span key={l.group} className="chip">
              {l.group}: {l.label}
            </span>
          ))}
        </div>
      )}
    </figure>
  );
}
