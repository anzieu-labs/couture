/**
 * Calibrates the children and the pregnancy of lib/avatar/growth.ts on the exported mannequin,
 * and writes lib/avatar/growthCalibration.ts. Run it after each export (export.py):
 *
 *   node --experimental-transform-types --import ./tools/sim-bench/register.mjs tools/mannequin/growth.ts
 *
 * - Children: at each age, the average build (weight, muscle 0.5) at the median stature is given
 *   the bust, waist and hips local changes that bring its girths to the size charts
 *   (chartGirths), found by Newton steps on slopes probed at ±1.
 * - Pregnancy: the girth the belly's local change ("stomach-pregnant") adds to its tape
 *   (localMeasures.ts), on the average woman, for values from 0 to 2.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { MeshSlicer } from "../../lib/geometry/slice";
import type { AnnyModel, LocalChanges } from "../../lib/avatar/anny";
import { chartGirths, medianStature } from "../../lib/avatar/growth";
import { LOCAL_TAPES } from "../../lib/avatar/localMeasures";
import { measureBody } from "../../lib/avatar/measure";
import { FEMALE, MALE, toPhenotype, type Morphology } from "../../lib/avatar/morphology";
import { loadMannequin } from "../sim-bench/mannequin";

const ROOT = join(import.meta.dirname, "../..");
const model: AnnyModel = loadMannequin(ROOT);
const scratch = new Float32Array(model.vertexCount * 3);

const AGES = [0, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
const KEYS = ["bust", "waist", "hips"] as const;
const LC = { bust: "measure-bust-circ-incr", waist: "measure-waist-circ-incr", hips: "measure-hips-circ-incr" } as const;
/** How far the calibration may push a local change (beyond ±1 Anny extrapolates its blendshape). */
const LIMIT = 1.6;

function shapeOf(m: Morphology, local: LocalChanges) {
  const ph = toPhenotype(m);
  ph.height = model.solveHeight(ph, local, m.statureCm / 100);
  return model.compute(ph, local, scratch);
}
const girths = (m: Morphology, v: Record<(typeof KEYS)[number], number>) => {
  const b = measureBody(shapeOf(m, { [LC.bust]: v.bust, [LC.waist]: v.waist, [LC.hips]: v.hips }), model.indices);
  return { bust: b.bust, waist: b.waist, hips: b.hips };
};

const out: Record<"boy" | "girl", number[][]> = { boy: [], girl: [] };
for (const [sex, base] of [["boy", MALE], ["girl", FEMALE]] as const) {
  for (const age of AGES) {
    const m: Morphology = { ...base, ageYears: age, statureCm: medianStature(base.gender, age), local: {} };
    const target = chartGirths(base.gender, m.statureCm);
    const v = { bust: 0, waist: 0, hips: 0 };
    let got = girths(m, v);
    const before = got;
    for (let step = 0; step < 4; step++) {
      for (const k of KEYS) {
        const d = target[k] - got[k];
        // Slope of the side the step goes to, probed from the current values.
        const probe = { ...v, [k]: v[k] + (d >= 0 ? 0.25 : -0.25) };
        const slope = (girths(m, probe)[k] - got[k]) / (d >= 0 ? 0.25 : -0.25);
        if (Math.abs(slope) > 1e-3) v[k] = Math.max(-LIMIT, Math.min(LIMIT, v[k] + d / slope));
      }
      got = girths(m, v);
    }
    const r = (x: number) => Math.round(x * 1000) / 1000;
    out[sex].push([age, r(v.bust), r(v.waist), r(v.hips)]);
    const f = (g: typeof got) => KEYS.map((k) => g[k].toFixed(1)).join("/");
    console.log(`${sex} ${age} y ${m.statureCm.toFixed(1)} cm: chart ${f(target)}  anny ${f(before)} → ${f(got)}  lc ${r(v.bust)} ${r(v.waist)} ${r(v.hips)}`);
  }
}

// Pregnancy: girth added around the belly by its local change, on the average woman.
const woman: Morphology = { ...FEMALE, local: {} };
const tape = LOCAL_TAPES["stomach-pregnant-incr"];
const belly = (v: number) => {
  const shape = shapeOf(woman, { "stomach-pregnant-incr": v });
  return tape.measure(shape, new MeshSlicer(shape.positions, model.indices), model) * 100;
};
const b0 = belly(0);
const cm: number[] = [], value: number[] = [];
for (let v = 0; v <= 2.0001; v += 0.125) {
  const gain = Math.round((belly(v) - b0) * 10) / 10;
  if (cm.length && gain <= cm[cm.length - 1]) break;
  cm.push(gain);
  value.push(Math.round(v * 1000) / 1000);
}
console.log(`belly ${b0.toFixed(1)} cm; gain by value:`, cm.map((c, i) => `${value[i]}→+${c}`).join(" "));

const file = `// Written by tools/mannequin/growth.ts: run it again after each export of the mannequin.
/** [age, bust, waist, hips local changes] bringing an average build of each age to the size charts (growth.ts). */
export const GROWTH_CALIBRATION: Record<"boy" | "girl", [number, number, number, number][]> = {
  boy: ${JSON.stringify(out.boy)},
  girl: ${JSON.stringify(out.girl)},
};
/** Value of the belly's local change for each girth gained around it (cm), on an average woman. */
export const GROWTH_CALIBRATION_PREGNANCY = { cm: ${JSON.stringify(cm)}, value: ${JSON.stringify(value)} };
`;
writeFileSync(join(ROOT, "lib/avatar/growthCalibration.ts"), file);
console.log("lib/avatar/growthCalibration.ts written");
