// Builds one anatomy system (public/models3d/<system>.glb) from BodyParts3D 3.0 STL meshes (CC BY-SA 2.1 JP).
// Each named structure (a group of one or more FMA meshes) becomes one mesh + one material; the material
// name is the key the app looks up, and its colour is the structure's resting colour.
// Usage (needs @gltf-transform/core, functions and extensions v4, plus meshoptimizer, installed outside the app):
//   node build-model.mjs <systems.json> <system> <dir with FMA*.stl> <out.glb> <target triangles>
// systems.json: { "<system>": { "<key>": { "ids": ["FMA1234", ...], "color": [r, g, b] }, ... } }
import { readFileSync } from "node:fs";
import { Document, NodeIO } from "@gltf-transform/core";
import { weld, simplify, quantize, prune } from "@gltf-transform/functions";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptSimplifier } from "meshoptimizer";

const [, , cfgFile, system, stlDir, out, targetArg] = process.argv;
const groups = JSON.parse(readFileSync(cfgFile, "utf8"))[system];
const TARGET = Number(targetArg ?? 120000);

function readStl(file) {
  const b = readFileSync(file);
  const n = b.readUInt32LE(80);
  if (84 + n * 50 !== b.length) throw new Error(`${file}: not a binary STL`);
  const p = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) for (let v = 0; v < 9; v++) p[i * 9 + v] = b.readFloatLE(84 + i * 50 + 12 + v * 4);
  return p;
}
function concat(arrs) {
  const o = new Float32Array(arrs.reduce((s, a) => s + a.length, 0));
  let off = 0;
  for (const a of arrs) { o.set(a, off); off += a.length; }
  return o;
}

const raw = Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, concat(g.ids.map((id) => readStl(`${stlDir}/${id}.stl`)))]));
const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
for (const p of Object.values(raw)) for (let i = 0; i < p.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[i + a]); hi[a] = Math.max(hi[a], p[i + a]); }
const c = lo.map((l, a) => (l + hi[a]) / 2);

const doc = new Document();
const buf = doc.createBuffer();
const scene = doc.createScene(system);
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
  const col = groups[key].color; // sRGB in systems.json; glTF base colours are linear
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(pos).setBuffer(buf))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(idx).setBuffer(buf))
    .setMaterial(doc.createMaterial(key).setBaseColorFactor([...col.map((v) => v ** 2.2), 1]).setRoughnessFactor(0.7).setMetallicFactor(0));
  scene.addChild(doc.createNode(key).setMesh(doc.createMesh(key).addPrimitive(prim)));
}
// Area-weighted vertex normals on the welded mesh (gltf-transform's normals() unwelds, tripling the file).
function smoothNormals(d) {
  for (const m of d.getRoot().listMeshes()) for (const pr of m.listPrimitives()) {
    const P = pr.getAttribute("POSITION"), I = pr.getIndices().getArray(), n = new Float32Array(P.getCount() * 3);
    const a = [0, 0, 0], b = [0, 0, 0], q = [0, 0, 0];
    for (let t = 0; t < I.length; t += 3) {
      P.getElement(I[t], a); P.getElement(I[t + 1], b); P.getElement(I[t + 2], q);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [q[0] - a[0], q[1] - a[1], q[2] - a[2]];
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
  simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, TARGET / tris), error: 0.01 }),
  smoothNormals,
  prune({ keepLeaves: false }),
  quantize({ quantizePosition: 14, quantizeNormal: 8 }),
);
let after = 0;
for (const m of doc.getRoot().listMeshes()) for (const pr of m.listPrimitives()) after += (pr.getIndices() ?? pr.getAttribute("POSITION")).getCount() / 3;
await new NodeIO().registerExtensions(ALL_EXTENSIONS).write(out, doc);
console.log(JSON.stringify({ system, structures: Object.keys(groups).length, trisIn: tris, trisOut: after, sizeMm: hi.map((h, a) => Math.round(h - lo[a])), out }));
