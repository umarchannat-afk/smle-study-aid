/**
 * Looping educational animation templates. Each template is a pure function of time
 * t ∈ [0,1) that returns an SVG string, so the same frames drive the on-screen loop
 * and the animated-GIF exporter. All lecture text is XML-escaped (no injection).
 */
export type Palette = { bg: string; ink: string; muted: string; line: string; teal: string; coral: string; saffron: string; plum: string; soft: string };
export const LIGHT: Palette = { bg: "#fffdf7", ink: "#142231", muted: "#5b6676", line: "#ddd5c3", teal: "#0a7a6f", coral: "#d9533a", saffron: "#b9790f", plum: "#6a4a94", soft: "#ece6d8" };
export const DARK: Palette = { bg: "#131d29", ink: "#e7edf3", muted: "#98a6b5", line: "#24344a", teal: "#3fc4b2", coral: "#f07a60", saffron: "#e8b04a", plum: "#b39be0", soft: "#0f1822" };

export const W = 480;
export const H = 300;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);
const tones = (p: Palette) => [p.teal, p.coral, p.saffron, p.plum];
const ease = (x: number) => 0.5 - Math.cos(Math.PI * Math.min(1, Math.max(0, x))) / 2;

/** Word-wrapped lines (at most 3; the last ends with "…" when text is cut). */
function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if ((cur + " " + w).trim().length > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  if (lines.length > 3) lines.splice(2, lines.length - 2, lines[2].replace(/.{0,2}$/, "") + "…");
  return lines;
}
const textW = (lines: string[], size: number) => Math.max(...lines.map((l) => l.length)) * size * 0.56;
/** Size of a pill that fits its wrapped label. */
function pillSize(text: string, size: number, max: number) {
  const lines = wrap(text, max);
  return { lines, w: Math.max(60, textW(lines, size) + 20), h: lines.length * (size + 2) + 12 };
}
/** Rounded pill sized to its text and kept fully inside the frame (no clipped words). */
function pill(cx: number, cy: number, text: string, fill: string, p: Palette, opts: { size?: number; max?: number; opacity?: number; ink?: string } = {}) {
  const size = opts.size ?? 11;
  const { w, h } = pillSize(text, size, opts.max ?? 14);
  const x = Math.min(W - 8 - w / 2, Math.max(8 + w / 2, cx));
  const y = Math.min(H - 8 - h / 2, Math.max(8 + h / 2, cy));
  return `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="${Math.min(h / 2, 13)}" fill="${fill}" opacity="${opts.opacity ?? 1}"/>` + label(x, y + size * 0.36, text, p, { fill: opts.ink ?? p.bg, size, max: opts.max ?? 14 });
}

function label(x: number, y: number, text: string, p: Palette, opts: { size?: number; weight?: number; anchor?: string; fill?: string; max?: number } = {}) {
  const max = opts.max ?? 14;
  const lines = wrap(text, max);
  const size = opts.size ?? 12;
  if ((opts.anchor ?? "middle") === "middle" && lines.length) {
    const half = textW(lines, size) / 2; // keep free labels inside the frame too
    x = Math.min(W - 6 - half, Math.max(6 + half, x));
  }
  const y0 = y - ((lines.length - 1) * (size + 2)) / 2;
  return `<text x="${x}" y="${y0}" font-family="Atkinson Hyperlegible, Arial, sans-serif" font-size="${size}" font-weight="${opts.weight ?? 700}" text-anchor="${opts.anchor ?? "middle"}" fill="${opts.fill ?? p.ink}">${lines
    .slice(0, 3)
    .map((l, i) => `<tspan x="${x}" dy="${i === 0 ? 0 : size + 2}">${esc(l)}</tspan>`)
    .join("")}</text>`;
}

const frame = (p: Palette, body: string, caption?: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" rx="18" fill="${p.bg}"/>${body}${caption ? label(W / 2, H - 14, caption, p, { size: 11, weight: 400, fill: p.muted, max: 80 }) : ""}</svg>`;

type T = (stages: string[], t: number, p: Palette) => string;

const conveyor: T = (s, t, p) => {
  const n = s.length;
  const xs = s.map((_, i) => 50 + (i * (W - 100)) / Math.max(1, n - 1));
  let b = `<line x1="40" y1="130" x2="${W - 40}" y2="130" stroke="${p.line}" stroke-width="10" stroke-linecap="round"/>`;
  b += `<line x1="40" y1="130" x2="${W - 40}" y2="130" stroke="${p.muted}" stroke-width="2" stroke-dasharray="8 10" stroke-dashoffset="${-t * 72}"/>`;
  const parts = [0, 0.33, 0.66].map((o) => (t + o) % 1);
  s.forEach((st, i) => {
    const near = parts.some((q) => Math.abs(40 + q * (W - 80) - xs[i]) < 22);
    const c = tones(p)[i % 4];
    b += `<circle cx="${xs[i]}" cy="130" r="${near ? 22 : 17}" fill="${near ? c : p.bg}" stroke="${c}" stroke-width="3"/>`;
    b += `<text x="${xs[i]}" y="135" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" fill="${near ? p.bg : c}">${i + 1}</text>`;
    b += label(xs[i], 185, st, p, { size: 12, max: 12, fill: near ? c : p.ink });
  });
  parts.forEach((q) => (b += `<circle cx="${40 + q * (W - 80)}" cy="96" r="7" fill="${p.ink}"/><line x1="${40 + q * (W - 80)}" y1="103" x2="${40 + q * (W - 80)}" y2="112" stroke="${p.ink}" stroke-width="2"/>`));
  return frame(p, b);
};

const orbit: T = (s, t, p) => {
  const n = s.length, cx = W / 2, cy = 138, R = 100;
  let b = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${p.line}" stroke-width="3" stroke-dasharray="4 7"/>`;
  const ang = -Math.PI / 2 + t * Math.PI * 2;
  s.forEach((st, i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
    let d = Math.abs(((ang - a) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    d = Math.min(d, Math.PI * 2 - d);
    const on = d < 0.45;
    const c = tones(p)[i % 4];
    b += `<circle cx="${x}" cy="${y}" r="${on ? 13 : 9}" fill="${on ? c : p.bg}" stroke="${c}" stroke-width="3"/>`;
    const lx = cx + (R + 48) * Math.cos(a), ly = cy + (R + 30) * Math.sin(a);
    b += label(lx, ly + 4, st, p, { size: on ? 13 : 11.5, max: 13, fill: on ? c : p.ink });
  });
  const tx = cx + R * Math.cos(ang), ty = cy + R * Math.sin(ang);
  b += `<circle cx="${tx}" cy="${ty}" r="8" fill="${p.ink}"/><circle cx="${tx}" cy="${ty}" r="${8 + (t * 40) % 10}" fill="none" stroke="${p.ink}" opacity="0.35"/>`;
  b += `<path d="M ${cx - 16} ${cy - 6} a 18 18 0 1 1 4 18" fill="none" stroke="${p.muted}" stroke-width="3"/><path d="M ${cx - 22} ${cy + 8} l 10 6 l 2 -11 z" fill="${p.muted}"/>`;
  return frame(p, b);
};

const cascade: T = (s, t, p) => {
  const n = s.length, bh = Math.min(36, (H - 50) / n - 8), gap = (H - 40 - n * bh) / Math.max(1, n - 1);
  let b = "";
  const cur = t * (n + 1.2);
  s.forEach((st, i) => {
    const y = 14 + i * (bh + gap);
    const lit = Math.max(0, Math.min(1, cur - i));
    const c = tones(p)[i % 4];
    b += `<rect x="70" y="${y}" width="${W - 140}" height="${bh}" rx="10" fill="${lit > 0 ? c : p.bg}" fill-opacity="${0.15 + lit * 0.85}" stroke="${c}" stroke-width="2"/>`;
    b += label(W / 2, y + bh / 2 + 4, st, p, { size: 12.5, max: 44, fill: lit > 0.6 ? p.bg : p.ink });
    if (i < n - 1) {
      const ay = y + bh + 2;
      b += `<path d="M ${W / 2} ${ay} l 0 ${gap - 6}" stroke="${p.muted}" stroke-width="2"/><path d="M ${W / 2 - 5} ${ay + gap - 9} l 5 6 l 5 -6" fill="none" stroke="${p.muted}" stroke-width="2"/>`;
    }
  });
  const yi = 14 + Math.min(n - 1, Math.floor(cur)) * (bh + gap) + bh / 2;
  b += `<circle cx="52" cy="${yi}" r="7" fill="${p.coral}"/>`;
  return frame(p, b);
};

const invasion: T = (s, t, p) => {
  const agent = s[0], steps = s.slice(1);
  let b = `<rect x="30" y="190" width="${W - 60}" height="56" rx="12" fill="${p.soft}" stroke="${p.line}"/>`;
  for (let i = 0; i < 12; i++) {
    const x = 44 + i * ((W - 88) / 11);
    const dmg = ease((t * 1.4 - i / 14) * 2) * (i % 3 === 1 ? 1 : 0.6);
    b += `<ellipse cx="${x}" cy="218" rx="15" ry="20" fill="${dmg > 0.5 ? p.coral : p.teal}" fill-opacity="${0.35 + dmg * 0.4}" stroke="${dmg > 0.5 ? p.coral : p.teal}"/>`;
  }
  b += label(W / 2, 270, "Tissue / mucosa", p, { size: 10.5, weight: 400, fill: p.muted, max: 40 });
  for (let k = 0; k < 7; k++) {
    const q = (t + k / 7) % 1;
    const x = 60 + ((k * 61) % (W - 120)), y = 20 + q * 160;
    b += `<g transform="translate(${x} ${y}) rotate(${q * 300})"><ellipse rx="9" ry="5" fill="${p.plum}"/><path d="M9 0 q 6 -4 10 0" stroke="${p.plum}" fill="none" stroke-width="2"/></g>`;
  }
  b += `<rect x="${W - 182}" y="14" width="168" height="${22 + steps.length * 20}" rx="10" fill="${p.bg}" stroke="${p.line}"/>`;
  b += label(W - 98, 30, agent, p, { size: 12, max: 26, fill: p.plum });
  steps.forEach((st, i) => {
    const on = t * (steps.length + 0.6) > i;
    b += `<text x="${W - 172}" y="${52 + i * 20}" font-family="Arial" font-size="11" font-weight="700" fill="${on ? p.coral : p.line}">${on ? "●" : "○"} ${esc(st.slice(0, 24))}</text>`;
  });
  return frame(p, b);
};

const seesaw: T = (s, t, p) => {
  const tilt = Math.sin(t * Math.PI * 2) * 14;
  const cx = W / 2, cy = 160;
  const rad = (tilt * Math.PI) / 180;
  const lx = cx - 150 * Math.cos(rad), ly = cy - 150 * Math.sin(rad), rx = cx + 150 * Math.cos(rad), ry = cy + 150 * Math.sin(rad);
  let b = `<path d="M ${cx - 26} 230 L ${cx} ${cy + 6} L ${cx + 26} 230 z" fill="${p.muted}"/>`;
  b += `<line x1="${lx}" y1="${ly}" x2="${rx}" y2="${ry}" stroke="${p.ink}" stroke-width="7" stroke-linecap="round"/>`;
  b += pill(lx, ly - 32, s[0], p.teal, p, { size: 12, max: 13, opacity: 0.92 });
  b += pill(rx, ry - 32, s[1] ?? "", p.coral, p, { size: 12, max: 13, opacity: 0.92 });
  const out = tilt > 4 ? s[3] : tilt < -4 ? s[2] : undefined;
  if (out) b += label(cx, 262, out, p, { size: 13, max: 50, fill: tilt > 0 ? p.coral : p.teal });
  return frame(p, b);
};

const pulse: T = (s, t, p) => {
  const cx = W / 2, cy = 140;
  let b = "";
  for (let k = 0; k < 3; k++) {
    const q = (t + k / 3) % 1;
    b += `<circle cx="${cx}" cy="${cy}" r="${42 + q * 90}" fill="none" stroke="${p.coral}" stroke-width="2" opacity="${1 - q}"/>`;
  }
  b += `<circle cx="${cx}" cy="${cy}" r="${44 + Math.sin(t * Math.PI * 4) * 3}" fill="${p.coral}"/>` + label(cx, cy + 4, s[0], p, { fill: p.bg, max: 11, size: 12.5 });
  const fx = s.slice(1);
  fx.forEach((st, i) => {
    const a = -Math.PI / 2 + (i / fx.length) * Math.PI * 2;
    const on = (t * fx.length) % fx.length >= i;
    const x = cx + 175 * Math.cos(a), y = cy + 100 * Math.sin(a);
    b += `<line x1="${cx + 50 * Math.cos(a)}" y1="${cy + 50 * Math.sin(a)}" x2="${x - 30 * Math.cos(a)}" y2="${y - 18 * Math.sin(a)}" stroke="${on ? tones(p)[i % 4] : p.line}" stroke-width="2"/>`;
    b += label(x, y + 4, st, p, { size: 11.5, max: 14, fill: on ? tones(p)[i % 4] : p.muted });
  });
  return frame(p, b);
};

const assembly: T = (s, t, p) => {
  const parts = s.slice(0, -1), product = s[s.length - 1];
  const cx = W / 2, cy = 140;
  const q = ease(Math.min(1, t * 1.6));
  let b = "";
  parts.forEach((st, i) => {
    const a = (i / parts.length) * Math.PI * 2 - Math.PI / 2;
    const sx = cx + 190 * Math.cos(a), sy = cy + 110 * Math.sin(a);
    const x = sx + (cx - sx) * q * 0.62, y = sy + (cy - sy) * q * 0.62;
    b += pill(x, y, st, tones(p)[i % 4], p, { size: 11, max: 13, opacity: 1 - Math.max(0, t - 0.7) * 2 });
  });
  const show = Math.max(0, Math.min(1, (t - 0.6) * 4));
  b += `<circle cx="${cx}" cy="${cy}" r="${20 + show * 34}" fill="${p.ink}" opacity="${show}"/>`;
  if (show > 0.3) b += label(cx, cy + 4, product, p, { fill: p.bg, size: 12, max: 11 });
  return frame(p, b);
};

const filter: T = (s, t, p) => {
  const barrier = s[0], items = s.slice(1);
  const bx = W / 2;
  let b = `<rect x="${bx - 10}" y="20" width="20" height="230" rx="6" fill="${p.saffron}" opacity="0.85"/>`;
  for (let g = 0; g < 4; g++) b += `<rect x="${bx - 10}" y="${50 + g * 55}" width="20" height="14" fill="${p.bg}"/>`;
  b += label(bx, 270, barrier, p, { size: 12, max: 40, fill: p.saffron });
  items.forEach((st, i) => {
    const q = (t + i / items.length) % 1;
    const { w } = pillSize(st, 10.5, 14);
    const x = 10 + w / 2 + q * (W - 20 - w), y = 57 + (i % 4) * 55; // travel stays inside the frame
    const c = tones(p)[i % 4];
    b += pill(x, y, st, c, p, { size: 10.5, max: 14, opacity: x > bx ? 0.6 : 1 });
  });
  return frame(p, b);
};

export const TEMPLATES: Record<string, T> = { conveyor, orbit, cascade, invasion, seesaw, pulse, assembly, filter };

export function renderLoop(template: string, stages: string[], t: number, p: Palette = LIGHT) {
  const fn = TEMPLATES[template] ?? conveyor;
  return fn(stages, ((t % 1) + 1) % 1, p);
}
