import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanMath } from "../../src/lib/text/math";
import { informativeWhenCorrect } from "../../src/lib/content/medical-checks";
import { renderLoop, W, H } from "../../src/lib/loops";
import { anchor } from "../../src/components/visuals/Diagram";

test("raw LaTeX becomes readable symbols; money and plain text are untouched", () => {
  assert.equal(cleanMath("cleaves $\\alpha$-1,6 bonds"), "cleaves α-1,6 bonds");
  assert.equal(cleanMath("CO$_2$ + H$_2$O $\\rightleftharpoons$ HCO$_3^-$"), "CO₂ + H₂O ⇌ HCO₃⁻");
  assert.equal(cleanMath("Na$^{+}$ and \\beta cells"), "Na⁺ and β cells");
  assert.equal(cleanMath("costs $5 and $10"), "costs $5 and $10");
  assert.equal(cleanMath("plain text"), "plain text");
});

test("'when this answer would be correct' must teach a different situation", () => {
  const why = "Glycogen phosphorylase does not remove α-1,6 branch points.";
  assert.equal(informativeWhenCorrect("Glycogen phosphorylase does not remove branch points.", why), false, "restating why-not is rejected");
  assert.equal(informativeWhenCorrect("", why), false);
  assert.equal(informativeWhenCorrect("If the question asked which enzyme releases glucose-1-phosphate from α-1,4 chains, phosphorylase would be correct.", why), true);
});

test("loop labels stay inside the frame at every moment (no clipped words)", () => {
  const long = ["Hepatocyte glycogen breakdown", "Glucose-6-phosphatase releases glucose", "Muscle keeps glucose-6-phosphate", "Debranching enzyme"];
  for (const tpl of ["filter", "assembly", "seesaw"]) {
    for (const t of [0, 0.2, 0.45, 0.7, 0.95]) {
      const svg = renderLoop(tpl, long, t);
      assert.ok(/<rect x=/.test(svg), `${tpl} draws labelled pills`);
      for (const m of svg.matchAll(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)"/g)) {
        const [x, y, w, h] = m.slice(1).map(Number);
        assert.ok(x >= -0.5 && x + w <= W + 0.5 && y >= -0.5 && y + h <= H + 0.5, `${tpl}@${t}: rect ${x},${y},${w},${h} leaves the ${W}x${H} frame`);
      }
    }
  }
});

test("diagram arrows point from source to target even with tight gaps", () => {
  const a = { x: 20, y: 60, w: 290, h: 62 }, b = { x: 20, y: 134, w: 290, h: 62 }; // old 12px gap that inverted arrows
  const l = anchor(a, b);
  assert.ok(l.y2 > l.y1, "downward edge points down");
  const up = anchor(b, a);
  assert.ok(up.y2 < up.y1, "upward edge points up");
  const touching = anchor(a, { ...a, y: 120 });
  assert.ok(touching.y2 > touching.y1, "overlapping boxes still point the right way");
});
