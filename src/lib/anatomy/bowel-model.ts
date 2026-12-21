import * as THREE from "three";

/**
 * Schematic bowel model for study. The colon is one continuous tube swept along a hand-placed
 * centreline: segment order, relative length and the direction of each part are right, and the
 * colour of a segment can be changed without seams because the whole colon is a single surface.
 * Folds, haustra, vessels and exact calibre are NOT anatomical — the UI says so.
 *
 * Axes: x = towards the patient's left, y = up, z = anterior (towards the viewer).
 */

export const BOWEL_SEGMENTS = ["caecum", "ascending", "transverse", "descending", "sigmoid", "rectum"] as const;
export type BowelSegment = (typeof BOWEL_SEGMENTS)[number];
export type BowelRegion = BowelSegment | "small";

export const SEGMENT_LABEL: Record<BowelSegment, { en: string; ar: string }> = {
  caecum: { en: "Caecum", ar: "الأعور" },
  ascending: { en: "Ascending colon", ar: "القولون الصاعد" },
  transverse: { en: "Transverse colon", ar: "القولون المستعرض" },
  descending: { en: "Descending colon", ar: "القولون النازل" },
  sigmoid: { en: "Sigmoid colon", ar: "القولون السيني" },
  rectum: { en: "Rectum", ar: "المستقيم" },
};

type Pt = [number, number, number];
const v = (p: Pt) => new THREE.Vector3(...p);
/**
 * Coordinates are written in "patient-left positive x", then mirrored so the model reads as an
 * anterior view: the patient's right (caecum, ascending colon) appears on the viewer's left.
 */
const mirror = (pts: Pt[]): Pt[] => pts.map(([x, y, z]) => [-x, y, z]);

/** Centreline per segment, in examination order (right iliac fossa first). */
export const PATHS: Record<BowelSegment, Pt[]> = {
  caecum: mirror([[1.75, -1.9, 0.3], [1.62, -1.72, 0.18], [1.5, -1.5, 0.08]]),
  ascending: mirror([[1.5, -1.5, 0.08], [1.52, -0.9, 0.02], [1.52, -0.25, 0.0], [1.5, 0.38, 0.04]]),
  transverse: mirror([[1.5, 0.38, 0.04], [1.05, 0.78, 0.26], [0.35, 0.9, 0.34], [-0.35, 0.86, 0.26], [-1.0, 0.68, 0.1], [-1.32, 0.46, 0.03]]),
  descending: mirror([[-1.32, 0.46, 0.03], [-1.38, -0.2, 0.0], [-1.38, -0.85, -0.02], [-1.3, -1.22, 0.0]]),
  sigmoid: mirror([[-1.3, -1.22, 0.0], [-0.98, -1.6, 0.2], [-0.42, -1.74, 0.3], [0.02, -1.64, 0.16], [0.24, -1.8, 0.03]]),
  rectum: mirror([[0.24, -1.8, 0.03], [0.2, -2.08, -0.03], [0.16, -2.36, -0.05], [0.12, -2.62, -0.06]]),
};

/** Colon calibre, in model units. Roughly uniform: the colon is a wide tube throughout. */
const RADIUS = 0.4;

/** The whole colon as ONE curve: consecutive segments share their join point. */
const FULL: Pt[] = BOWEL_SEGMENTS.flatMap((s, i) => (i === 0 ? PATHS[s] : PATHS[s].slice(1)));
const FULL_CURVE = new THREE.CatmullRomCurve3(FULL.map(v), false, "catmullrom", 0.5);
const TOTAL = FULL.length - 1;

/** Where each segment starts and ends along the single curve, as a 0–1 parameter. */
export const SEGMENT_RANGE = (() => {
  const out = {} as Record<BowelSegment, [number, number]>;
  let idx = 0;
  for (const s of BOWEL_SEGMENTS) {
    out[s] = [idx / TOTAL, (idx + PATHS[s].length - 1) / TOTAL];
    idx += PATHS[s].length - 1;
  }
  return out;
})();

/** Segment that owns a point at parameter t on the colon curve. */
export function segmentAt(t: number): BowelSegment {
  for (const s of BOWEL_SEGMENTS) {
    const [a, b] = SEGMENT_RANGE[s];
    if (t <= b + 1e-6) return s;
    if (t >= a) continue;
  }
  return "rectum";
}

/** One tube for the colon. Vertex colours let a segment be highlighted without seams. */
export function colonGeometry() {
  const geometry = new THREE.TubeGeometry(FULL_CURVE, 320, RADIUS, 20, false);
  const colours = new Float32Array(geometry.getAttribute("position").count * 3);
  geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  return geometry;
}

/**
 * Recolour the colon: one base colour, plus any regions the lecture implicates. Because this writes
 * vertex colours there is no seam, no z-fighting and no second draw call.
 */
export function paintColon(
  geometry: THREE.BufferGeometry,
  base: THREE.ColorRepresentation,
  highlights: Partial<Record<BowelRegion, THREE.ColorRepresentation>>,
) {
  const colours = geometry.getAttribute("color") as THREE.BufferAttribute;
  const total = colours.count;
  // TubeGeometry lays vertices out as (tubularSegments + 1) rings of (radialSegments + 1) vertices
  const rings = total / 21;
  const baseColor = new THREE.Color(base);
  const per = new Map<BowelSegment, THREE.Color>();
  for (const [region, colour] of Object.entries(highlights)) {
    if (region !== "small" && colour) per.set(region as BowelSegment, new THREE.Color(colour));
  }
  for (let i = 0; i < total; i++) {
    const ring = Math.floor(i / 21);
    const t = ring / (rings - 1);
    const c = per.get(segmentAt(t)) ?? baseColor;
    colours.setXYZ(i, c.r, c.g, c.b);
  }
  colours.needsUpdate = true;
  return geometry;
}

/** End caps so the open ends of the tube do not show as hollow rings. */
export function colonCaps() {
  const start = FULL_CURVE.getPointAt(0);
  const end = FULL_CURVE.getPointAt(1);
  return { start, end };
}

/** Terminal ileum joins the caecum here; the small-bowel coil ends here. */
const ILEUM_JOIN: Pt = [-1.75, -1.9, 0.3];

/** Small bowel as a falling coil from the duodenojejunal flexure to the terminal ileum. */
export function smallBowelGeometry() {
  const pts: THREE.Vector3[] = [];
  const loops = 4;
  const start = new THREE.Vector3(0.5, 0.3, 0.12);
  const end = new THREE.Vector3(...ILEUM_JOIN);
  for (let i = 0; i <= 140; i++) {
    const t = i / 140;
    const angle = t * Math.PI * 2 * loops;
    const spread = 0.42 - 0.08 * Math.abs(Math.sin(t * Math.PI * loops));
    const base = start.clone().lerp(end, t);
    pts.push(new THREE.Vector3(
      base.x + Math.cos(angle) * spread,
      base.y + Math.sin(angle) * spread * 0.4,
      base.z + Math.sin(t * Math.PI * loops) * 0.12,
    ));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.5), 260, 0.15, 10, false);
}

/** Point used to place a region's label. */
export function segmentAnchor(region: BowelRegion) {
  if (region === "small") return new THREE.Vector3(0.15, -0.5, 0.16);
  const [a, b] = SEGMENT_RANGE[region];
  return FULL_CURVE.getPointAt((a + b) / 2);
}

/** Which segment a tapped point on the colon belongs to (nearest sample on the centreline). */
export function nearestSegment(point: THREE.Vector3): BowelSegment {
  let best = 1, bestD = Infinity;
  const probe = new THREE.Vector3();
  for (let i = 0; i <= 100; i++) {
    const t = i / 100;
    FULL_CURVE.getPointAt(t, probe);
    const d = probe.distanceToSquared(point);
    if (d < bestD) { bestD = d; best = t; }
  }
  return segmentAt(best);
}
