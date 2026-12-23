import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GRAB as HOLD } from "../../lib/sim/grab";
import { check, JITTERS, machine, record, RETRY_JITTER, serialize, type Gap, type Reference } from "./budget";
import { loadBody, runScenario, type Result, type Scenario } from "./scene";

/**
 * Headless bench of the garment simulation (CPU solver, the reference of the GPU
 * one): the app's garments sewn on the default mannequin, at rest and in motion.
 * See README.md for the measures and how to read them.
 *
 *   npm run bench -- [--check [--no-time]] [--update-reference] [--label name] [--compare name] [--only regex]
 *                    [--cloth json] [--pcg json] [--full] [--grab] [--hold json] [--jitter share] [--verbose]
 *
 * (--out file: the results as JSON, for the runs --update-reference starts.)
 */

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const option = (name: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);

const QUICK: Scenario[] = [
  { name: "tshirt jersey rest", garment: "tshirt", textile: "jersey", mode: "cpu", duration: 5 },
  { name: "tshirt denim rest", garment: "tshirt", textile: "denim", mode: "cpu", duration: 5 },
  { name: "tshirt jersey walk", garment: "tshirt", textile: "jersey", mode: "cpu", duration: 9, walk: true },
  { name: "skirt jersey walk", garment: "skirt.femme", textile: "jersey", mode: "cpu", duration: 9, walk: true },
  { name: "skirt denim walk", garment: "skirt.femme", textile: "denim", mode: "cpu", duration: 9, walk: true },
  // At rest on the shoulders, where the weight of the cape presses it on the skin — and on a thin
  // body, whose sharper shoulders show through the cloth's triangles first.
  { name: "cape jersey rest", garment: "cape", textile: "jersey", mode: "cpu", duration: 8 },
  { name: "cape jersey rest, thin body", garment: "cape", textile: "jersey", mode: "cpu", duration: 8, phenotype: { weight: 0 } },
  { name: "cape wool walk", garment: "cape", textile: "wool", mode: "cpu", duration: 11, walk: true },
  { name: "cape wool run", garment: "cape", textile: "wool", mode: "cpu", duration: 11, walk: true, cadence: 170 },
  { name: "cape wool run, whole simulation", garment: "cape", textile: "wool", mode: "cpu", duration: 11, walk: true, cadence: 170, untethered: true },
  // The cape comes fastened at the neck (lib/pattern/cape.ts CAPE_CLASPS); without its clasp, a jersey one slips off the shoulders as it walks.
  { name: "cape jersey walk", garment: "cape", textile: "jersey", mode: "cpu", duration: 11, walk: true },
  { name: "cape jersey walk, no clasp (slips)", garment: "cape", textile: "jersey", mode: "cpu", duration: 11, walk: true, clasps: [] },
  { name: "tshirt jersey run", garment: "tshirt", textile: "jersey", mode: "cpu", duration: 8, walk: true, cadence: 170 },
  { name: "tshirt jersey run, whole simulation", garment: "tshirt", textile: "jersey", mode: "cpu", duration: 8, walk: true, cadence: 170, untethered: true },
  { name: "skirt jersey run", garment: "skirt.femme", textile: "jersey", mode: "cpu", duration: 8, walk: true, cadence: 170 },
  { name: "skirt jersey run, whole simulation", garment: "skirt.femme", textile: "jersey", mode: "cpu", duration: 8, walk: true, cadence: 170, untethered: true },
  { name: "tshirt jersey squat", garment: "tshirt", textile: "jersey", mode: "cpu", duration: 7, posture: "squatting" },
  { name: "skirt denim sit", garment: "skirt.femme", textile: "denim", mode: "cpu", duration: 7, posture: "sitting" },
  // Waistband elasticity: 10 % sits lower on the hips; none, the skirt falls — onto the floor.
  { name: "skirt jersey walk, elastic waistband", garment: "skirt.femme", textile: "jersey", mode: "cpu", duration: 9, walk: true, belts: [{ piece: "front", edge: "waist+", stretch: 0.1 }] },
  { name: "skirt jersey, no waistband (falls)", garment: "skirt.femme", textile: "jersey", mode: "cpu", duration: 6, belts: [] },
  // The rest of the catalogue (lib/pattern/garments.ts): each style in a cut and on a body the others are not on.
  { name: "catalogue: tshirt femme, on a woman", garment: "tshirt.femme", textile: "jersey", mode: "cpu", duration: 5, phenotype: { gender: 1 } },
  { name: "catalogue: long sleeves, walk", garment: "longsleeve", textile: "jersey", mode: "cpu", duration: 9, walk: true },
  { name: "catalogue: tank femme, on a woman, walk", garment: "tank.femme", textile: "jersey", mode: "cpu", duration: 9, walk: true, phenotype: { gender: 1 } },
  { name: "catalogue: v-neck femme, on a woman, walk", garment: "vneck.femme", textile: "jersey", mode: "cpu", duration: 9, walk: true, phenotype: { gender: 1 } },
  { name: "catalogue: oversize homme, walk", garment: "oversize", textile: "jersey", mode: "cpu", duration: 9, walk: true },
  { name: "catalogue: oversize femme denim, on a woman", garment: "oversize.femme", textile: "denim", mode: "cpu", duration: 6, phenotype: { gender: 1 } },
  { name: "catalogue: tank homme", garment: "tank", textile: "jersey", mode: "cpu", duration: 5 },
  { name: "catalogue: dress femme, on a woman, walk", garment: "dress.femme", textile: "jersey", mode: "cpu", duration: 9, walk: true, phenotype: { gender: 1 } },
  { name: "catalogue: dress homme, walk", garment: "dress", textile: "jersey", mode: "cpu", duration: 9, walk: true },
  { name: "catalogue: capelet wool, walk", garment: "capelet", textile: "wool", mode: "cpu", duration: 9, walk: true },
  { name: "catalogue: capelet femme, on a woman", garment: "capelet.femme", textile: "wool", mode: "cpu", duration: 6, phenotype: { gender: 1 } },
  { name: "catalogue: skirt homme, walk", garment: "skirt", textile: "denim", mode: "cpu", duration: 9, walk: true },
  { name: "catalogue: long skirt femme, on a woman, walk", garment: "longskirt.femme", textile: "jersey", mode: "cpu", duration: 9, walk: true, phenotype: { gender: 1 } },
  { name: "catalogue: long skirt homme, walk", garment: "longskirt", textile: "denim", mode: "cpu", duration: 9, walk: true },
  // Belts (lib/pattern/belt.ts) that gather the edge they are sewn along: a t-shirt's hem, a dress's sleeves.
  { name: "catalogue: tshirt, hem gathered by 20 %, walk", garment: "tshirt", textile: "jersey", mode: "cpu", duration: 9, walk: true, belts: [{ piece: "front", edge: "hem+", stretch: -0.2 }] },
  // Trousers (lib/pattern/trousers.ts): two legs, sewn under the body — at rest, walking, sitting, and shorts.
  { name: "trousers denim rest", garment: "trousers", textile: "denim", mode: "cpu", duration: 6 },
  { name: "trousers jersey walk", garment: "trousers", textile: "jersey", mode: "cpu", duration: 9, walk: true },
  { name: "trousers femme denim walk, on a woman", garment: "trousers.femme", textile: "denim", mode: "cpu", duration: 9, walk: true, phenotype: { gender: 1 } },
  { name: "trousers denim sit", garment: "trousers", textile: "denim", mode: "cpu", duration: 7, posture: "sitting" },
  { name: "shorts jersey walk", garment: "shorts", textile: "jersey", mode: "cpu", duration: 9, walk: true },
  // What laps over itself (lib/sim/layers.ts): fronts and cuffs buttoned, a collar turned down.
  { name: "shirt gingham rest", garment: "shirt", textile: "gingham", mode: "cpu", duration: 7 },
  { name: "shirt femme gingham walk, on a woman", garment: "shirt.femme", textile: "gingham", mode: "cpu", duration: 10, walk: true, phenotype: { gender: 1 } },
  { name: "jacket denim walk", garment: "jacket", textile: "denim", mode: "cpu", duration: 12, walk: true },
  { name: "catalogue: skirt femme, waist gathered by 10 %, walk", garment: "skirt.femme", textile: "jersey", mode: "cpu", duration: 9, walk: true, phenotype: { gender: 1 }, belts: [{ piece: "front", edge: "waist+", stretch: -0.1 }] },
  // Things that stand by themselves (lib/pattern/plush.ts): no body, sewn shut, filled.
  { name: "object: cushion jersey, fibre", garment: "cushion", textile: "jersey", mode: "cpu", duration: 5 },
  { name: "object: cushion denim, hulls, filled to 120 %", garment: "cushion", textile: "denim", mode: "cpu", duration: 5, filling: "hulls", garmentParams: { fill: 120 } },
  { name: "object: round cushion satin, down", garment: "round", textile: "satin", mode: "cpu", duration: 5, filling: "down" },
  { name: "object: heart jersey, foam", garment: "heart", textile: "jersey", mode: "cpu", duration: 5, filling: "foam" },
  { name: "object: wipe linen, flat", garment: "wipe", textile: "linen", mode: "cpu", duration: 4 },
  // A tote (lib/pattern/tote.ts): open at the top, its handles laid as arches out from it before sewing.
  { name: "object: tote denim", garment: "tote", textile: "denim", mode: "cpu", duration: 5 },
];
/**
 * The cloth held by hand (lib/sim/grab.ts): lifted where it is free to follow, pulled where the
 * garment holds it back (a hem pulled down, a chest pulled sideways) — it must not be stretched
 * without limit, and must fall back in place.
 */
const GRAB: Scenario[] = [
  { name: "grab: tshirt jersey, hem lifted", garment: "tshirt", textile: "jersey", mode: "cpu", duration: 7.5, grab: { where: "hem", at: 3, pull: [0.1, 0.2, 0.15], ramp: 0.5, hold: 1 } },
  { name: "grab: tshirt jersey, hem pulled down", garment: "tshirt", textile: "jersey", mode: "cpu", duration: 7.5, grab: { where: "hem", at: 3, pull: [0, -0.5, 0], ramp: 0.5, hold: 1 } },
  { name: "grab: tshirt denim, chest pulled sideways", garment: "tshirt", textile: "denim", mode: "cpu", duration: 7.5, grab: { where: "chest", at: 3, pull: [0.4, 0, 0], ramp: 0.5, hold: 1 } },
  { name: "grab: skirt jersey, hem lifted", garment: "skirt.femme", textile: "jersey", mode: "cpu", duration: 7.5, grab: { where: "hem", at: 3, pull: [0.2, 0.3, 0.1], ramp: 0.5, hold: 1 } },
  { name: "grab: cape wool, hem pulled away", garment: "cape", textile: "wool", mode: "cpu", duration: 9.5, grab: { where: "hem", at: 5, pull: [0.3, 0.3, 0.4], ramp: 0.6, hold: 1 } },
  { name: "grab: tshirt jersey, hem lifted (gpu preset)", garment: "tshirt", textile: "jersey", mode: "gpu", duration: 7.5, grab: { where: "hem", at: 3, pull: [0.1, 0.2, 0.15], ramp: 0.5, hold: 1 } },
  // Folded up against the body, to the chest: the layers slide on each other under the hand.
  { name: "grab: tshirt jersey, hem folded up (gpu preset)", garment: "tshirt", textile: "jersey", mode: "gpu", duration: 7.5, grab: { where: "hem", at: 3, pull: [-0.2, 0.3, 0], ramp: 0.5, hold: 1 } },
  // The tail of a buttoned front, free under its last button: it has to come back down, not knot (sim/layers.ts lapFrom).
  { name: "grab: shirt satin, hem folded up (gpu preset)", garment: "shirt", textile: "satin", mode: "gpu", duration: 7.5, grab: { where: "hem", at: 4.5, pull: [0.02, 0.3, 0.12], ramp: 0.4, hold: 0.1 } },
  // Pulled where a layer goes over another (sim/layers.ts), the tangles known as late as on the GPU: the
  // collar has to fold back down on both sides, and the armhole not to knot once let go (some folds
  // of the trunk stay caught in the sleeve).
  { name: "grab: shirt jersey, collar pulled up (gpu preset)", garment: "shirt", textile: "jersey", mode: "gpu", duration: 8, untangleDelay: 0.15, grab: { where: { piece: "collar", near: [0.05, 0.7, 0.12] }, at: 4.5, pull: [0, 0.18, 0.12], ramp: 0.5, hold: 1 } },
  { name: "grab: oversize jersey, side pulled away (gpu preset)", garment: "oversize.homme", textile: "jersey", mode: "gpu", duration: 6.5, untangleDelay: 0.15, grab: { where: { piece: "front", near: [0.2, 0.45, 0.05] }, at: 3, pull: [0.35, 0.1, 0.1], ramp: 0.5, hold: 1 } },
  { name: "grab: tshirt jersey, hem pulled down (gpu preset)", garment: "tshirt", textile: "jersey", mode: "gpu", duration: 7.5, grab: { where: "hem", at: 3, pull: [0, -0.5, 0], ramp: 0.5, hold: 1 } },
];
/** The GPU solver's settings (1 cm mesh, 20 substeps) on the CPU: slow, the reference for what ships. */
const FULL: Scenario[] = [
  { name: "tshirt denim rest (gpu preset)", garment: "tshirt", textile: "denim", mode: "gpu", duration: 5 },
  { name: "tshirt jersey walk (gpu preset)", garment: "tshirt", textile: "jersey", mode: "gpu", duration: 7, walk: true },
  { name: "shirt gingham rest (gpu preset)", garment: "shirt", textile: "gingham", mode: "gpu", duration: 6 },
  // Jersey, the fabric the app starts with, and satin: what a collar falling too fast crumpled most (model.ts RELEASE).
  { name: "shirt jersey rest (gpu preset)", garment: "shirt", textile: "jersey", mode: "gpu", duration: 6 },
  { name: "shirt satin rest (gpu preset)", garment: "shirt", textile: "satin", mode: "gpu", duration: 6 },
  { name: "jacket jersey rest (gpu preset)", garment: "jacket", textile: "jersey", mode: "gpu", duration: 6 },
  { name: "shirt satin walk (gpu preset)", garment: "shirt", textile: "satin", mode: "gpu", duration: 9, walk: true },
  { name: "shirt jersey walk (gpu preset)", garment: "shirt", textile: "jersey", mode: "gpu", duration: 9, walk: true },
  { name: "jacket denim walk (gpu preset)", garment: "jacket", textile: "denim", mode: "gpu", duration: 9, walk: true },
  { name: "skirt jersey walk (gpu preset)", garment: "skirt.femme", textile: "jersey", mode: "gpu", duration: 7, walk: true },
  // The cape: folds over folds, where the self-collision candidates of a frame (lib/sim/selfCollision.ts) are put to the test.
  { name: "cape jersey rest (gpu preset)", garment: "cape", textile: "jersey", mode: "gpu", duration: 8 },
  { name: "cape wool walk (gpu preset)", garment: "cape", textile: "wool", mode: "gpu", duration: 11, walk: true },
];

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const resultsDir = join(here, "results");
const only = option("only");
/** Solver overrides for every scenario, e.g. --cloth '{"coarse":[]}' (to compare settings). */
const cloth = JSON.parse(option("cloth") ?? "{}");
/** Newton and conjugate gradient in place of XPBD's sweeps (pcgGarment.ts), e.g. --pcg '{"iterations":5}'. */
const pcg = flag("pcg") ? JSON.parse(option("pcg")?.startsWith("{") ? option("pcg")! : "{}") : undefined;
/** The fabric heavier by this share, e.g. --jitter 1e-4: what a change that should not matter does to the measures (budget.ts). */
const jitter = Number(option("jitter") ?? 0);
const scenarios = [...(flag("grab") ? GRAB : QUICK), ...(flag("full") ? FULL : [])]
  .filter((s) => !only || new RegExp(only).test(s.name))
  .map((s) => ({ ...s, cloth: { ...s.cloth, ...cloth }, ...(pcg && { pcg }), ...(jitter && { jitter }) }));

/** Settings of the hold (lib/sim/grab.ts GRAB) for the --grab scenarios, e.g. --hold '{"force":1.5}'. */
Object.assign(HOLD, JSON.parse(option("hold") ?? "{}"));

/** One mannequin per set of parameters. */
const bodies = new Map<string, ReturnType<typeof loadBody>>();
const bodyOf = (sc: Scenario) => {
  const key = JSON.stringify(sc.phenotype ?? {});
  if (!bodies.has(key)) bodies.set(key, loadBody(root, sc.phenotype));
  return bodies.get(key)!;
};
const results: Result[] = [];
for (const sc of scenarios) {
  const t0 = performance.now();
  process.stdout.write(`${sc.name}…${flag("verbose") ? "\n" : " "}`);
  const r = runScenario(bodyOf(sc), sc, flag("verbose") ? (l) => console.log(l) : undefined);
  results.push(r);
  console.log(`${((performance.now() - t0) / 1000).toFixed(0)} s`);
}

const columns: [string, (r: Result) => number | string, number?][] = [
  ["verts", (r) => r.vertices],
  ["ms/frame", (r) => r.msPerFrame, 1],
  ["strain mean %", (r) => r.strain.mean, 2],
  ["p99 %", (r) => r.strain.p99, 2],
  ["max %", (r) => r.strain.max, 1],
  ["p99 worst %", (r) => r.strainP99Max, 2],
  ["cross end", (r) => r.crossings.end],
  ["cross mean", (r) => r.crossings.mean, 1],
  ["cross max", (r) => r.crossings.max],
  ["pen verts", (r) => r.penetration.count],
  ["pen mm", (r) => r.penetration.depth, 1],
  ["skin through", (r) => r.skinThrough?.end ?? 0],
  ["skin thr. max", (r) => r.skinThrough?.max ?? 0],
  ["skin thr. mm", (r) => r.skinThrough?.depth ?? 0, 1],
  ["limbs through %", (r) => r.limbsThrough?.samples ?? 0],
  ["drop cm", (r) => r.drop, 1],
  ["above floor cm", (r) => r.aboveFloor, 2],
  ["speed mm/s", (r) => r.speedEnd.mean, 1],
  ["rest at s", (r) => (r.restAt === null ? "–" : r.restAt.toFixed(1))],
  ["held verts", (r) => r.grab?.vertices ?? "–"],
  ["pull asked cm", (r) => r.grab?.asked ?? "–", 1],
  ["pull moved cm", (r) => r.grab?.moved ?? "–", 1],
  ["held p99 %", (r) => r.grab?.strainP99 ?? "–", 1],
  ["held max %", (r) => r.grab?.strainMax ?? "–", 1],
  ["back to cm", (r) => r.grab?.back ?? "–", 1],
  ["size cm", (r) => (r.shape ? `${r.shape.width.toFixed(1)} × ${r.shape.depth.toFixed(1)} × ${r.shape.height.toFixed(1)}` : "–")],
];
const fmt = (v: number | string, digits = 0) => (typeof v === "string" ? v : v.toFixed(digits));

const baselineName = option("compare");
const baselineFile = baselineName && join(resultsDir, `${baselineName}.json`);
const baseline: Result[] | null = baselineFile && existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, "utf8")) : null;
if (baselineName && !baseline) console.warn(`No results named "${baselineName}" to compare with.`);

for (const r of results) {
  const ref = baseline?.find((b) => b.name === r.name);
  console.log(`\n${r.name}${r.finite ? "" : "  !! NaN !!"}   ms/frame: ${Object.entries(r.phases).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(", ")}`);
  for (const [label, get, digits] of columns) {
    const now = get(r);
    const was = ref ? get(ref) : undefined;
    const delta = typeof now === "number" && typeof was === "number" && was !== now ? `   (was ${fmt(was, digits)})` : "";
    console.log(`  ${label.padEnd(15)} ${fmt(now, digits).padStart(9)}${delta}`);
  }
}

const label = option("label");
if (label) {
  mkdirSync(resultsDir, { recursive: true });
  // Merge into an existing file, so that --only refreshes a part of it.
  const file = join(resultsDir, `${label}.json`);
  const previous: Result[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
  const merged = [...previous.filter((p) => !results.some((r) => r.name === p.name)), ...results];
  writeFileSync(file, JSON.stringify(merged, null, 1));
  console.log(`\nSaved to tools/sim-bench/results/${label}.json`);
}

if (option("out")) writeFileSync(option("out")!, JSON.stringify(results));

/**
 * Budgets (budget.ts): --update-reference records in reference.json the range of each measure
 * over this run and the same scenarios jittered, --check fails when a measure of this run
 * exceeds the range recorded there by more than its margin.
 */
const referenceFile = join(here, "reference.json");
const reference: Reference | null = existsSync(referenceFile) ? JSON.parse(readFileSync(referenceFile, "utf8")) : null;

/** The same scenarios with each of the jitters, in processes of their own, a few at a time. */
async function jittered(): Promise<Result[][]> {
  const dir = mkdtempSync(join(tmpdir(), "sim-bench-"));
  const selection = [...(flag("grab") ? ["--grab"] : []), ...(flag("full") ? ["--full"] : []), ...(only ? ["--only", only] : [])];
  const run = (share: number) =>
    new Promise<Result[]>((resolve, reject) => {
      const out = join(dir, `${share}.json`);
      const child = spawn(process.execPath, [...process.execArgv, process.argv[1], ...selection, "--jitter", String(share), "--out", out], { stdio: ["ignore", "ignore", "inherit"] });
      child.on("error", reject);
      child.on("exit", (code) => (code === 0 ? resolve(JSON.parse(readFileSync(out, "utf8"))) : reject(new Error(`the run jittered by ${share} failed`))));
    });
  const runs: Result[][] = [];
  // Half the cores (the fast ones, where there are two kinds) but one. Runs side by side are
  // slower in places (up to 30 % on a scenario, measured): the range of the timings is generous.
  const atOnce = Math.max(1, Math.floor(availableParallelism() / 2) - 1);
  try {
    for (let i = 0; i < JITTERS.length; i += atOnce) runs.push(...(await Promise.all(JITTERS.slice(i, i + atOnce).map(run))));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return runs;
}

const show = (g: Gap, limit: string) =>
  `    ${g.label.padEnd(15)} ${fmt(g.now, g.digits).padStart(9)}   reference ${[...new Set(g.reference.map((x) => fmt(x, g.digits)))].join(" to ")}, ${limit} ${fmt(g.limit, g.digits)}`;
if (flag("update-reference")) {
  // The reference is that of the solver as it ships.
  const altered = Object.keys(cloth).length > 0 || pcg !== undefined || option("hold") !== undefined || jitter !== 0;
  if (altered) {
    console.error("\nReference not updated: the run has its own settings (--cloth, --pcg, --hold, --jitter).");
    process.exitCode = 1;
  } else {
    const t0 = performance.now();
    process.stdout.write(`\nThe same, jittered ${JITTERS.length} times… `);
    const runs = [results, ...(await jittered())];
    console.log(`${((performance.now() - t0) / 60000).toFixed(0)} min`);
    const broken = [...new Set(runs.flat().filter((r) => !r.finite).map((r) => r.name))];
    if (broken.length) {
      console.error(`Reference not updated: NaN in ${broken.join(", ")}.`);
      process.exitCode = 1;
    } else {
      writeFileSync(referenceFile, serialize(record(runs, reference)));
      console.log(`Reference updated for ${results.length} scenario${results.length > 1 ? "s" : ""}: tools/sim-bench/reference.json`);
    }
  }
} else if (flag("check")) {
  const timed = !flag("no-time") && reference?.machine === machine();
  console.log(`\nBudgets (tools/sim-bench/reference.json${timed ? "" : ", timings not compared"})`);
  if (reference && !timed && !flag("no-time")) console.log(`  The reference's timings are those of another machine (${reference.machine}).`);
  const judge = (r: Result) => check(r, reference?.scenarios[r.name] ?? {}, timed);
  // Over its budget, a scenario is run again with a jitter the reference has not seen: over
  // again, it fails; within, the first run was the scenario's noise (a cloth in contact is
  // chaotic, see budget.ts) — unless too many are over for noise to be the cause.
  const suspects = results.filter((r) => reference?.scenarios[r.name] && r.finite && judge(r).over.length);
  const again = new Map<string, Result>();
  if (suspects.length <= Math.max(3, results.length / 4))
    for (const r of suspects) {
      const t0 = performance.now();
      process.stdout.write(`  ${r.name}, again… `);
      const sc = scenarios.find((s) => s.name === r.name)!;
      again.set(r.name, runScenario(bodyOf(sc), { ...sc, jitter: jitter + RETRY_JITTER }));
      console.log(`${((performance.now() - t0) / 1000).toFixed(0)} s`);
    }
  let failed = 0, improved = 0;
  for (const r of results) {
    const known = reference?.scenarios[r.name] !== undefined;
    const { over, under } = judge(r);
    if (known && r.finite && !over.length && !under.length) continue;
    console.log(`\n  ${r.name}`);
    if (!known) console.log("    no reference: record one with --update-reference");
    if (!r.finite) console.log("    NaN");
    for (const g of over) console.log(show(g, "limit"));
    for (const g of under) console.log(`${show(g, "better than")}   (not a failure)`);
    const second = again.get(r.name);
    const overAgain = second && (second.finite ? judge(second).over : null);
    if (second) console.log(`    again, the fabric's weight changed by ${(100 * (jitter + RETRY_JITTER)).toFixed(3)} %: ${overAgain?.length === 0 ? "within budget (not a failure)" : overAgain ? "over again" : "NaN"}`);
    for (const g of overAgain ?? []) console.log(show(g, "limit"));
    if (!known || !r.finite || (over.length && overAgain?.length !== 0)) failed++;
    else if (under.length) improved++;
  }
  console.log(`\n${results.length - failed} of ${results.length} scenario${results.length > 1 ? "s" : ""} within budget.`);
  if (improved) console.log(`${improved} better than the reference by more than the margin: record ${improved > 1 ? "them" : "it"} with --update-reference.`);
  if (failed) process.exitCode = 1;
}
