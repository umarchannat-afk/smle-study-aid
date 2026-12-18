// Builds public/models3d/skull.glb from BodyParts3D 3.0 STL bones (CC BY-SA 2.1 JP).
// One mesh + one material per bone; the material name is the bone key the app looks up.
// Usage (needs @gltf-transform/core, functions and extensions v4, plus meshoptimizer, installed outside the app):
//   node build-skull.mjs <dir with FMA*.stl> public/models3d/skull.glb 0.4 0.002
import { readFileSync } from "node:fs";
import { Document, NodeIO } from "@gltf-transform/core";
import { weld, simplify, quantize, prune } from "@gltf-transform/functions";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptSimplifier } from "meshoptimizer";

const [, , stlDir, out, ratioArg] = process.argv;
const RATIO = Number(ratioArg ?? 0.5);
const BONES = {
  frontal: 52734, occipital: 52735, sphenoid: 52736, temporalR: 52738, temporalL: 52739, ethmoid: 52740,
  mandible: 52748, hyoid: 52749, parietalR: 52788, parietalL: 52789, zygomaticR: 52892, zygomaticL: 52893,
  lacrimalR: 53645, lacrimalL: 53646, nasalR: 53647, nasalL: 53648, maxillaR: 53649, maxillaL: 53650,
  palatineR: 53655, palatineL: 53656, conchaR: 54737, conchaL: 54738, vomer: 9710,
};

function readStl(file) {
  const b = readFileSync(file);
  const n = b.readUInt32LE(80);
  if (84 + n * 50 !== b.length) throw new Error(`${file}: not a binary STL`);
  const p = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) for (let v = 0; v < 9; v++) p[i * 9 + v] = b.readFloatLE(84 + i * 50 + 12 + v * 4);
  return p;
}

const raw = Object.fromEntries(Object.entries(BONES).map(([k, id]) => [k, readStl(`${stlDir}/FMA${id}.stl`)]));
// Shared centre so bones stay in place relative to each other.
const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
for (const p of Object.values(raw)) for (let i = 0; i < p.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[i + a]); hi[a] = Math.max(hi[a], p[i + a]); }
const c = lo.map((l, a) => (l + hi[a]) / 2);

const doc = new Document();
const buf = doc.createBuffer();
const scene = doc.createScene("skull");
let tris = 0;
for (const [key, p] of Object.entries(raw)) {
  // BodyParts3D is Z-up in millimetres; glTF is Y-up in metres. (x, y, z) -> (x, z, -y): a proper rotation (no mirroring), face toward +Z, patient right at -X.
  const pos = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] - c[0], y = p[i + 1] - c[1], z = p[i + 2] - c[2];
    pos[i] = x / 1000; pos[i + 1] = z / 1000; pos[i + 2] = -y / 1000;
  }
  const idx = new Uint32Array(pos.length / 3).map((_, i) => i);
  tris += idx.length / 3;
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(pos).setBuffer(buf))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(idx).setBuffer(buf))
    .setMaterial(doc.createMaterial(key).setBaseColorFactor([0.89, 0.85, 0.76, 1]).setRoughnessFactor(0.75).setMetallicFactor(0));
  scene.addChild(doc.createNode(key).setMesh(doc.createMesh(key).addPrimitive(prim)));
}
// Area-weighted vertex normals on the welded mesh (gltf-transform's normals() unwelds, tripling the file).
function smoothNormals(d) {
  for (const m of d.getRoot().listMeshes()) for (const pr of m.listPrimitives()) {
    const P = pr.getAttribute("POSITION"), I = pr.getIndices().getArray(), n = new Float32Array(P.getCount() * 3);
    const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
    for (let t = 0; t < I.length; t += 3) {
      P.getElement(I[t], a); P.getElement(I[t + 1], b); P.getElement(I[t + 2], c);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (const k of [I[t], I[t + 1], I[t + 2]]) for (let x = 0; x < 3; x++) n[k * 3 + x] += f[x];
    }
    for (let k = 0; k < n.length; k += 3) { const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1; n[k] /= l; n[k + 1] /= l; n[k + 2] /= l; }
    pr.setAttribute("NORMAL", d.createAccessor().setType("VEC3").setArray(n).setBuffer(d.getRoot().listBuffers()[0]));
  }
}
await MeshoptSimplifier.ready;
await doc.transform(
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: RATIO, error: Number(process.argv[5] ?? 0.002) }),
  smoothNormals,
  prune({ keepLeaves: false }),
  quantize({ quantizePosition: 14, quantizeNormal: 8 }),
);
let after = 0;
for (const m of doc.getRoot().listMeshes()) for (const pr of m.listPrimitives()) {
  const t = (pr.getIndices() ?? pr.getAttribute("POSITION")).getCount() / 3;
  after += t;
  console.error(m.getName(), pr.getMaterial()?.getName(), Math.round(t), "tris", pr.getIndices() ? "indexed" : "non-indexed");
}
await new NodeIO().registerExtensions(ALL_EXTENSIONS).write(out, doc);
console.log(JSON.stringify({ bones: Object.keys(BONES).length, trisIn: tris, trisOut: after, sizeMm: hi.map((h, a) => Math.round(h - lo[a])), out }));
