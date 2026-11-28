/** Turns a text flow the AI wrote ("[A] → [B] → [C]") into a real diagram, and never leaves "see the diagram below" without one. */
import type { Diagram } from "@/lib/schema/lecture";

const BOX = String.raw`\[(?!p\.?\s*\d)([^\[\]\n]{2,90})\]`;
const ARROW = String.raw`\s*(?:→|->|⟶|⇒|=>)\s*`;
const CHAIN = new RegExp(`${BOX}(?:${ARROW}${BOX}){1,7}`);
const REFER = /[^.\n•]*\b(?:see|refer to|shown in|look at)\b[^.\n]*\bdiagram\b[^.\n:]*[:.]?/gi;

export function answerView(text: string, hasDiagram: boolean, pages: number[] = []): { text: string; diagram: Diagram | null } {
  if (hasDiagram) return { text, diagram: null };
  const m = text.match(CHAIN);
  if (m) {
    const labels = [...m[0].matchAll(new RegExp(BOX, "g"))].map((x) => x[1].trim());
    const diagram: Diagram = {
      id: `chain-${labels.join("|").length}-${labels.length}`, kind: "flow", title: labels[0], caption: labels.join(" → "), legend: [], pages: pages.length ? pages : [1],
      nodes: labels.map((label, i) => ({ id: `c${i}`, label })),
      edges: labels.slice(1).map((_, i) => ({ from: `c${i}`, to: `c${i + 1}` })),
    };
    return { text: text.replace(m[0], "").replace(/\s+(\[p\.[^\]]*\])/, " $1").trim(), diagram };
  }
  // no diagram could be drawn: drop the sentence that promises one
  return { text: text.replace(REFER, "").replace(/\n{3,}/g, "\n\n").trim(), diagram: null };
}
