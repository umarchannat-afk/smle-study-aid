import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { matchModel, SKULL } from "../../src/lib/anatomy3d/models";
import { ATLAS } from "../../src/lib/anatomy3d/atlas";

test("skull model matches skull lectures by title, keywords or several slide terms", () => {
  assert.equal(matchModel({ title: "Osteology of the Skull" })?.id, "skull");
  assert.equal(matchModel({ title: "Head and neck 1", keywords: ["Pterion", "Middle meningeal artery", "Zygomatic arch"] })?.id, "skull");
  assert.equal(matchModel({ title: "Anatomy", pages: ["The mandible articulates at the temporomandibular joint", "Maxillary sinus", "zygomatic arch"] })?.id, "skull");
  assert.equal(matchModel({ title: "تشريح الجمجمة" })?.id, "skull");
});

test("unrelated lectures and single passing mentions do not show the 3D model", () => {
  assert.equal(matchModel({ title: "Heart failure", keywords: ["BNP", "Ejection fraction"], pages: ["Dyspnoea, oedema"] }), null);
  assert.equal(matchModel({ title: "Head injury", pages: ["CT showed no skull fracture"] }), null);
  assert.equal(matchModel({ title: "Temporal arteritis", pages: ["temporal headache, jaw claudication"] }), null);
  assert.equal(matchModel({ title: "Cranial nerves", pages: ["Facial nerve palsy"] }), null);
  assert.equal(matchModel({}), null);
  // From review: nerve divisions, sinuses, surgical sutures, AI keywords and Arabic "cranial" phrases.
  assert.equal(matchModel({ title: "الأعصاب القحفية" }), null);
  assert.equal(matchModel({ title: "ارتفاع الضغط داخل القحف" }), null);
  assert.equal(matchModel({ title: "Trigeminal neuralgia", pages: ["Pain in the maxillary (V2) and mandibular (V3) divisions", "Exclude temporomandibular joint dysfunction"] }), null);
  assert.equal(matchModel({ title: "Acute rhinosinusitis", pages: ["maxillary sinus, ethmoid sinus and sphenoid sinus involvement"] }), null);
  assert.equal(matchModel({ title: "Cranial nerves", pages: ["Olfactory fibres pass the cribriform plate", "sphenoid sinus", "mandibular nerve"] }), null);
  assert.equal(matchModel({ title: "Wound management", pages: ["Palpate for skull fracture before closing scalp lacerations with sutures"] }), null);
  assert.equal(matchModel({ title: "Traumatic brain injury", keywords: ["Basal skull fracture", "GCS"] }), null);
});

test("skull.glb has one named material per labelled bone and stays small", () => {
  const file = "public/models3d/skull.glb";
  assert.ok(statSync(file).size < 2_000_000, "model should stay under 2 MB for iPad");
  const b = readFileSync(file);
  assert.equal(b.toString("ascii", 0, 4), "glTF");
  const len = b.readUInt32LE(12);
  const gltf = JSON.parse(b.toString("utf8", 20, 20 + len));
  const names = (gltf.materials as { name: string }[]).map((m) => m.name).sort();
  assert.deepEqual(names, Object.keys(SKULL.parts).sort());
  assert.ok(gltf.extensionsUsed?.includes("KHR_mesh_quantization"));
  assert.ok(gltf.extensionsRequired?.includes("KHR_mesh_quantization"));
  for (const m of gltf.meshes) for (const p of m.primitives) assert.ok(p.indices !== undefined, `${m.name} should be indexed`);
});

test("every skull part has English and Arabic names and the quiz has enough targets", () => {
  for (const [k, p] of Object.entries(SKULL.parts)) {
    assert.ok(p.name.en && /[؀-ۿ]/.test(p.name.ar), `${k} needs both names`);
    if (p.fact) assert.ok(p.fact.en && /[؀-ۿ]/.test(p.fact.ar), `${k} needs both facts`);
  }
  assert.ok(Object.values(SKULL.parts).filter((p) => p.quiz).length >= 8);
});

// The explorer's systems: each model file exists, is small, and its named parts match the labels exactly.
test("every 3D explorer system has a matching, compact model file and bilingual labels", () => {
  for (const { model, poster } of ATLAS) {
    const file = `public${model.src}`;
    const size = statSync(file).size;
    assert.ok(size < 2_000_000, `${model.id} is ${size} bytes`);
    assert.ok(statSync(`public${poster}`).size < 40_000, `${model.id} poster too large`);
    const b = readFileSync(file);
    const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8"));
    const mats = json.materials.map((m: { name: string }) => m.name).sort();
    assert.deepEqual(mats, Object.keys(model.parts).sort(), `${model.id} materials`);
    assert.ok(json.extensionsUsed.includes("KHR_mesh_quantization"), `${model.id} quantized`);
    for (const [k, p] of Object.entries(model.parts)) {
      assert.ok(p.name.en && /[\u0600-\u06FF]/.test(p.name.ar), `${model.id}.${k} needs both names`);
      assert.ok(p.fact?.en && /[\u0600-\u06FF]/.test(p.fact.ar), `${model.id}.${k} needs both facts`);
    }
    assert.ok(Object.values(model.parts).filter((p) => p.quiz).length >= 8, `${model.id} quiz targets`);
  }
  assert.equal(ATLAS.length, 6);
});
