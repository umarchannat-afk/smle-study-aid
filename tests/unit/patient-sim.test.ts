import { test } from "node:test";
import assert from "node:assert/strict";
import { PatientSim, SimContent, alarms, applyChange, cleanSims, simResult } from "../../src/lib/schema/sim";
import { DEMO_SIMS } from "../../src/lib/content/demo-sim";

test("demo ER simulation is valid and cites real demo slides", () => {
  assert.ok(SimContent.safeParse({ sims: DEMO_SIMS }).success);
  for (const s of DEMO_SIMS) for (const st of s.stages) for (const a of st.actions) assert.ok(a.pages.every((p) => p >= 1 && p <= 30), a.label);
});

test("vitals move with decisions, stay physiological and raise alarms", () => {
  const v = DEMO_SIMS[0].vitals;
  assert.deepEqual(alarms(v).sort(), ["hr", "sbp"]); // arrives in shock
  assert.deepEqual(alarms(applyChange(v, { hr: -14, sbp: 12 })), []); // resuscitated
  assert.equal(applyChange(v, { sbp: -60 }).sbp, 40);
  assert.equal(applyChange(v, { spo2: 40 }).spo2, 100);
});

test("examiner score flags unsafe choices", () => {
  const sim = DEMO_SIMS[0];
  const best = sim.stages.map((s) => s.actions.findIndex((a) => a.verdict === "best"));
  assert.deepEqual(simResult(sim, best), { score: 10, max: 10, critical: [], safe: true });
  const unsafe = [...best]; unsafe[0] = 0; // CT before resuscitation
  const r = simResult(sim, unsafe);
  assert.deepEqual(r.critical, [0]);
  assert.equal(r.safe, false);
});

test("cleanSims keeps valid AI simulations and drops bad ones and impossible slides", () => {
  const raw = JSON.parse(JSON.stringify(DEMO_SIMS[0]));
  raw.stages[0].actions[1].pages = [27, 99];
  raw.vitals.hr = "118";
  const out = cleanSims({ sims: [raw, { title: "broken", stages: [] }] }, 30);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, "sim-1");
  assert.deepEqual(out[0].stages[0].actions[1].pages, [27]);
  assert.equal(out[0].vitals.hr, 118);
  assert.ok(PatientSim.safeParse(out[0]).success);
  assert.deepEqual(cleanSims(null, 30), []);
});
