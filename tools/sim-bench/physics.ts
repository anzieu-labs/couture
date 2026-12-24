import { meshPattern } from "../../lib/pattern/mesh";
import type { Pattern } from "../../lib/pattern/types";
import { BodySdf } from "../../lib/sim/bodySdf";
import { CpuClothSolver } from "../../lib/sim/cloth";
import { buildClothModel, DEFAULT_CLOTH, floorAt, PLINTH, tensileModuli, type ClothModel, type ClothParams } from "../../lib/sim/model";
import { TEXTILES } from "../../lib/textiles/catalog";
import { NEDO_DEFAULTS, NedoClothSolver, type NedoOptions } from "./nedo";
import { PCG_DEFAULTS, PcgClothSolver, type PcgOptions } from "./pcg";
import { VBD_DEFAULTS, VbdClothSolver, type VbdOptions } from "./vbd";

/**
 * Checks of the cloth solver against closed-form physics, on a bare strip of
 * fabric (no body, no seams):
 *
 *  - hanging strip: pinned along its top edge, a strip of length L stretches under
 *    its own weight by ρ g L² / (2 Y) (surface density ρ, tensile modulus Y along
 *    the strip). An XPBD solver that has not converged stretches much more — the
 *    excess grows with the number of mesh rows — so this isolates the solver's
 *    error from the fabric's real elasticity. The overshoot when the strip is let
 *    go from its unstretched state tells whether the solver rings;
 *  - roll: the energy cloth bent round a cylinder stores, against B κ² / 2;
 *  - cantilever: how far a strip held by one end bends, against the solver's converged answer;
 *  - swing (--nedo, --pcg): the strip let go from the horizontal, hinged on its top edge, swings
 *    down like a pendulum — large rotations and a load that changes at every step, where the
 *    hanging strip only tells what a solver settles to;
 *  - fall: a piece of fabric dropped on the floor comes to rest on it, without going through.
 *
 *   npm run bench:physics
 *   npm run bench:physics -- --vbd     the same checks on a Vertex Block Descent prototype (vbd.ts), against XPBD
 *   npm run bench:physics -- --nedo    the strip and the cantilever on a Neural Deformable Optimizer prototype (nedo.ts)
 *   npm run bench:physics -- --pcg     … and on a Newton / preconditioned conjugate gradient prototype (pcg.ts)
 */

const FRAME_DT = 1 / 60;

function strip(width: number, length: number, spacing: number) {
  const w = width * 100, l = length * 100;
  // One rectangular piece, top edge on y = 0, warp (pattern y) along the length.
  const piece = {
    id: "strip",
    edges: [
      { id: "top", pts: [[w / 2, 0], [-w / 2, 0]], allowance: "none" },
      { id: "left", pts: [[-w / 2, 0], [-w / 2, -l]], allowance: "none" },
      { id: "bottom", pts: [[-w / 2, -l], [w / 2, -l]], allowance: "none" },
      { id: "right", pts: [[w / 2, -l], [w / 2, 0]], allowance: "none" },
    ],
  };
  const mesh = meshPattern({ kind: "tshirt", pieces: [piece], seams: [] } as unknown as Pattern, spacing);
  const n = mesh.rest.length / 2;
  const initial = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) initial.set([mesh.rest[2 * i], mesh.rest[2 * i + 1], 0], 3 * i);
  return { mesh, initial };
}

/** A collision field with nothing in it. */
const emptyField = () => new BodySdf(new Float32Array(0), new Float32Array(0), [10, 10, 10], [10.02, 10.02, 10.02]);

/** What a check needs of a solver, and how to make one for a model. */
interface Solver {
  pos: Float32Array | Float64Array;
  step(dt: number): void;
  /**
   * Passes a substep takes on a GPU, each solving one colour in parallel: what the solver costs
   * there (the CPU times of this bench count the arithmetic instead).
   */
  passes: number;
  /** Force a step's iterations leave unbalanced over the cloth's weight (nedo.ts), where the solver can tell. */
  residual?: () => number;
}
type Make = (model: ClothModel, initial: Float32Array) => Solver;
const xpbd: Make = (model, initial) => {
  const solver = new CpuClothSolver(model, initial, emptyField());
  const p = model.params;
  return { pos: solver.pos, step: (dt) => solver.step(dt), passes: p.stretchSweeps * model.edgeColors.length + p.bendSweeps * model.bendColors.length };
};
const vbd = (opts: Partial<VbdOptions>): Make => (model, initial) => {
  const solver = new VbdClothSolver(model, initial, opts);
  return { pos: solver.pos, step: (dt) => solver.step(dt), passes: (opts.iterations ?? VBD_DEFAULTS.iterations) * solver.colours };
};
const nedo = (opts: Partial<NedoOptions>): Make => (model, initial) => {
  const solver = new NedoClothSolver(model, initial, { ...opts, residual: true });
  // One pass for the gradient, one for the network — which is 100 000 multiply-adds per vertex, not a sweep's few tens.
  return { pos: solver.pos, step: (dt) => solver.step(dt), passes: 2 * (opts.iterations ?? NEDO_DEFAULTS.iterations), residual: () => solver.residual };
};
const pcg = (opts: Partial<PcgOptions>): Make => (model, initial) => {
  const solver = new PcgClothSolver(model, initial, { ...opts, residual: true });
  return { pos: solver.pos, step: (dt) => solver.step(dt), passes: solver.passes, residual: () => solver.residual };
};

interface Hang {
  /** Elongation of the strip once still (% of its length), and the closed-form value. */
  elongation: number;
  expected: number;
  /** Largest elongation on the way (%): above the final one, the strip bounced. */
  peak: number;
  /** Largest vertex speed over the last half second (mm/s). */
  jitter: number;
  ms: number;
  /** GPU passes per simulated frame (Solver.passes × substeps). */
  passes: number;
  /** Solver.residual, mean over the steps. */
  residual: number;
}

function hang(textileId: string, substeps: number, spacing: number, length = 0.6, seconds = 4, overrides: Partial<ClothParams> = {}, make = xpbd): Hang {
  const textile = TEXTILES.find((t) => t.id === textileId)!;
  const params: ClothParams = {
    ...DEFAULT_CLOTH,
    density: textile.weight / 1000,
    bending: textile.bending,
    stretchWarp: textile.stretch.warp,
    stretchWeft: textile.stretch.weft,
    thickness: textile.thickness / 1000,
    substeps,
    sewTime: 0,
    selfInterval: 0,
    ...overrides,
  };
  const { mesh, initial } = strip(0.12, length, spacing);
  const model = buildClothModel(mesh, initial, params);
  const bottom: number[] = [];
  for (let i = 0; i < model.vertexCount; i++) {
    if (mesh.rest[2 * i + 1] > -1e-6) model.invMass[i] = 0; // pinned
    if (mesh.rest[2 * i + 1] < -length + 1e-6) bottom.push(i);
  }
  const solver = make(model, initial);
  const elongation = () => (100 * (-bottom.reduce((s, v) => s + solver.pos[3 * v + 1], 0) / bottom.length - length)) / length;
  const frames = Math.round(seconds / FRAME_DT);
  const last = new Float32Array(solver.pos.length);
  let peak = 0, jitter = 0;
  const t0 = performance.now();
  for (let f = 0; f < frames; f++) {
    last.set(solver.pos);
    solver.step(FRAME_DT);
    peak = Math.max(peak, elongation());
    if (f >= frames - 30)
      for (let i = 0; i < last.length; i += 3)
        jitter = Math.max(jitter, (1000 * Math.hypot(solver.pos[i] - last[i], solver.pos[i + 1] - last[i + 1], solver.pos[i + 2] - last[i + 2])) / FRAME_DT);
  }
  const expected = (100 * (params.density * 9.81 * length * length)) / (2 * tensileModuli(params).warp) / length;
  return { elongation: elongation(), expected, peak, jitter, ms: (performance.now() - t0) / frames, passes: solver.passes * substeps, residual: solver.residual?.() ?? NaN };
}

/**
 * Cantilever: a strip held horizontally by one end bends under its own weight. Returns how
 * far its tip comes down (cm) — against the same run with 8× the substeps (the solver's
 * converged answer), a solver that under-solves bending droops more.
 */
function droop(textileId: string, substeps: number, length: number, overrides: Partial<ClothParams> = {}, make = xpbd): number {
  const textile = TEXTILES.find((t) => t.id === textileId)!;
  const params: ClothParams = {
    ...DEFAULT_CLOTH,
    density: textile.weight / 1000,
    bending: textile.bending,
    stretchWarp: textile.stretch.warp,
    stretchWeft: textile.stretch.weft,
    thickness: textile.thickness / 1000,
    substeps,
    sewTime: 0,
    selfInterval: 0,
    damping: 4,
    ...overrides,
  };
  const { mesh, initial } = strip(0.08, length + 0.03, 1);
  // Horizontal, the first 3 cm clamped.
  for (let i = 0; i < initial.length / 3; i++) initial.set([mesh.rest[2 * i], 0, -mesh.rest[2 * i + 1]], 3 * i);
  const model = buildClothModel(mesh, initial, params);
  const tip: number[] = [];
  for (let i = 0; i < model.vertexCount; i++) {
    if (mesh.rest[2 * i + 1] > -0.03) model.invMass[i] = 0;
    if (mesh.rest[2 * i + 1] < -(length + 0.03) + 1e-6) tip.push(i);
  }
  const solver = make(model, initial);
  for (let f = 0; f < 6 / FRAME_DT; f++) solver.step(FRAME_DT);
  return (-100 * tip.reduce((s, v) => s + solver.pos[3 * v + 1], 0)) / tip.length;
}

/**
 * Roll: a 30 cm square laid without stretching on a cylinder (`radius`, m) whose axis is `angle`
 * degrees from the warp. Returns the bending energy the model stores, over the closed form
 * B κ² / 2 per area: 1 if the cloth bends as its rigidity says. No solver involved.
 */
function roll(spacing: number, angle: number, radius = 0.2): number {
  const { mesh, initial } = strip(0.3, 0.3, spacing);
  const c = Math.cos((angle * Math.PI) / 180), s = Math.sin((angle * Math.PI) / 180);
  const pos = Float64Array.from({ length: initial.length }, (_, k) => {
    const i = Math.floor(k / 3), x = mesh.rest[2 * i], y = mesh.rest[2 * i + 1];
    const around = (x * c - y * s) / radius;
    return [radius * Math.sin(around), x * s + y * c, radius * Math.cos(around)][k % 3];
  });
  const { bendIdx, bendK, bendCompliance, params } = buildClothModel(mesh, initial, DEFAULT_CLOTH);
  let energy = 0;
  for (let e = 0; e < bendCompliance.length; e++)
    for (let a = 0; a < 3; a++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += bendK[4 * e + k] * pos[3 * bendIdx[4 * e + k] + a];
      energy += (sum * sum) / (2 * bendCompliance[e]);
    }
  return energy / ((params.bending * 0.3 * 0.3) / (2 * radius * radius));
}

/**
 * Swing: the 60 cm strip let go from the horizontal, pinned along its top edge only (a hinge):
 * it swings down and back for `seconds`. At the bottom of the first swing a rigid strip pulls
 * on its hinge with 2.5 times its weight: the cloth should stretch by about that many times
 * what it does hanging — the closed-form `expected` (% of the edges' length, mean over the
 * strip: half of what the top edges take). Returns the largest mean and the largest single
 * elongation of the mesh edges on the way (%), and how low the free end came (cm below the
 * hinge: 60 for a strip that swings through the vertical unstretched).
 */
function swing(textileId: string, substeps: number, spacing: number, seconds: number, overrides: Partial<ClothParams> = {}, make = xpbd) {
  const textile = TEXTILES.find((t) => t.id === textileId)!;
  const length = 0.6;
  const params: ClothParams = {
    ...DEFAULT_CLOTH,
    density: textile.weight / 1000,
    bending: textile.bending,
    stretchWarp: textile.stretch.warp,
    stretchWeft: textile.stretch.weft,
    thickness: textile.thickness / 1000,
    substeps,
    sewTime: 0,
    selfInterval: 0,
    ...overrides,
  };
  const { mesh, initial } = strip(0.12, length, spacing);
  for (let i = 0; i < initial.length / 3; i++) initial.set([mesh.rest[2 * i], 0, -mesh.rest[2 * i + 1]], 3 * i);
  const model = buildClothModel(mesh, initial, params);
  const bottom: number[] = [];
  for (let i = 0; i < model.vertexCount; i++) {
    if (mesh.rest[2 * i + 1] > -1e-6) model.invMass[i] = 0;
    if (mesh.rest[2 * i + 1] < -length + 1e-6) bottom.push(i);
  }
  const solver = make(model, initial);
  let mean = 0, worst = 0, lowest = 0;
  const t0 = performance.now();
  const frames = Math.round(seconds / FRAME_DT);
  for (let f = 0; f < frames; f++) {
    solver.step(FRAME_DT);
    let sum = 0;
    for (let c = 0; c < model.edges.length / 2; c++) {
      const a = 3 * model.edges[2 * c], b = 3 * model.edges[2 * c + 1];
      const strain = Math.hypot(solver.pos[a] - solver.pos[b], solver.pos[a + 1] - solver.pos[b + 1], solver.pos[a + 2] - solver.pos[b + 2]) / model.edgeRest[c] - 1;
      sum += strain;
      worst = Math.max(worst, strain);
    }
    mean = Math.max(mean, sum / (model.edges.length / 2));
    lowest = Math.max(lowest, -bottom.reduce((s, v) => s + solver.pos[3 * v + 1], 0) / bottom.length);
  }
  const expected = (100 * 2.5 * (params.density * 9.81 * length)) / tensileModuli(params).warp / 2;
  return { mean: 100 * mean, worst: 100 * worst, lowest: 100 * lowest, expected, ms: (performance.now() - t0) / frames, residual: solver.residual?.() ?? NaN };
}

/**
 * Fall: a square of fabric dropped flat from 30 cm, half of it over the edge of the plinth.
 * It must come to rest on the floor — the top of the plinth, the ground 4 cm lower beyond its
 * radius — and never go through. Returns the lowest height above the ground reached during
 * the fall, the height of the highest vertex at the end (cm) and the largest speed left (mm/s).
 */
function fall(textileId: string, substeps: number, overrides: Partial<ClothParams> = {}, make = xpbd) {
  const textile = TEXTILES.find((t) => t.id === textileId)!;
  const params: ClothParams = {
    ...DEFAULT_CLOTH,
    density: textile.weight / 1000,
    bending: textile.bending,
    stretchWarp: textile.stretch.warp,
    stretchWeft: textile.stretch.weft,
    thickness: textile.thickness / 1000,
    friction: textile.friction,
    substeps,
    sewTime: 0,
    selfInterval: 0,
    floorY: 0,
    ...overrides,
  };
  const { mesh, initial } = strip(0.3, 0.3, 1.5);
  // Flat, 30 cm above the floor, centred on the edge of the plinth.
  for (let i = 0; i < initial.length / 3; i++) initial.set([mesh.rest[2 * i] + PLINTH.radius, 0.3, mesh.rest[2 * i + 1] + 0.15], 3 * i);
  const solver = make(buildClothModel(mesh, initial, params), initial);
  const last = new Float32Array(solver.pos.length);
  let lowest = Infinity;
  const t0 = performance.now();
  for (let f = 0; f < 4 / FRAME_DT; f++) {
    last.set(solver.pos);
    solver.step(FRAME_DT);
    for (let i = 0; i < last.length; i += 3) lowest = Math.min(lowest, solver.pos[i + 1] - floorAt(0, solver.pos[i], solver.pos[i + 2]));
  }
  let highest = -Infinity, speed = 0;
  for (let i = 0; i < last.length; i += 3) {
    highest = Math.max(highest, solver.pos[i + 1]);
    speed = Math.max(speed, Math.hypot(solver.pos[i] - last[i], solver.pos[i + 1] - last[i + 1], solver.pos[i + 2] - last[i + 2]) / FRAME_DT);
  }
  return { lowest: 100 * lowest, highest: 100 * highest, speed: 1000 * speed, halfThickness: 50 * params.thickness, ms: ((performance.now() - t0) * FRAME_DT) / 4 };
}

const args = process.argv.slice(2);
/** Solver overrides, e.g. '{"stretchSweeps":2,"bendSweeps":2}'. */
const overrides: Partial<ClothParams> = JSON.parse(args.find((a) => a.startsWith("{")) ?? "{}");

function checkXpbd() {
  console.log("Hanging strip, 60 cm, pinned at the top: elongation under its own weight (% of the length)\n");
  console.log("textile  spacing  substeps   measured   closed form   peak     jitter mm/s   ms/frame");
  for (const textile of ["denim", "jersey"])
    for (const [spacing, substeps] of [[1.5, 10], [1, 20], [1, 40]] as const) {
      const r = hang(textile, substeps, spacing, 0.6, 4, overrides);
      console.log(
        `${textile.padEnd(8)} ${spacing.toFixed(1).padStart(4)} cm ${String(substeps).padStart(8)} ${r.elongation.toFixed(3).padStart(10)} ${r.expected.toFixed(3).padStart(12)} ${r.peak.toFixed(3).padStart(8)} ${r.jitter.toFixed(2).padStart(11)} ${r.ms.toFixed(1).padStart(10)}`,
      );
    }

  console.log("\nRolled on a cylinder: bending energy, over the closed form (1: as stiff as the fabric's rigidity says)\n");
  console.log("spacing   axis 0°      30°      45°      90°");
  for (const spacing of [1.5, 1, 0.5])
    console.log(`${spacing.toFixed(1).padStart(4)} cm ${[0, 30, 45, 90].map((angle) => roll(spacing, angle).toFixed(3).padStart(8)).join(" ")}`);

  console.log("\nCantilever, 12 cm past the clamp: how far the tip comes down (cm)\n");
  console.log("textile  substeps   measured   converged (8x substeps)");
  for (const textile of ["denim", "wool", "linen"])
    for (const substeps of [10, 20]) {
      const measured = droop(textile, substeps, 0.12, overrides);
      const converged = droop(textile, 8 * substeps, 0.12, overrides);
      console.log(`${textile.padEnd(8)} ${String(substeps).padStart(8)} ${measured.toFixed(2).padStart(10)} ${converged.toFixed(2).padStart(11)}`);
    }

  console.log("\nFall onto the floor from 30 cm, half over the plinth's edge (cm above the ground; half thickness = resting height)\n");
  console.log("textile  substeps   lowest ever   half thickness   highest at the end   speed left mm/s");
  for (const textile of ["denim", "jersey"])
    for (const substeps of [10, 20]) {
      const r = fall(textile, substeps, overrides);
      console.log(`${textile.padEnd(8)} ${String(substeps).padStart(8)} ${r.lowest.toFixed(3).padStart(13)} ${r.halfThickness.toFixed(3).padStart(16)} ${r.highest.toFixed(2).padStart(20)} ${r.speed.toFixed(1).padStart(17)}`);
    }
}

/**
 * The same checks on the Vertex Block Descent prototype (vbd.ts), next to the XPBD solver as
 * the application runs it (CPU fallback: 10 substeps; GPU: 20). Both minimise the same
 * energies: what differs is how close a given budget gets to the answer. The budgets are
 * told two ways — milliseconds on this CPU (the arithmetic), and passes per frame on a GPU
 * (each pass solves one colour in parallel: what it costs there).
 */
function checkVbd() {
  /** Solver, substeps, VBD iterations per substep, Chebyshev radius, start of the iterations (vbd.ts). */
  type Config = { name: string; substeps: number; make: Make };
  const x = (substeps: number): Config => ({ name: `XPBD ${substeps} × (4 + 1)`, substeps, make: xpbd });
  const v = (substeps: number, iterations: number, rho = 0, start: VbdOptions["start"] = "inertial"): Config => ({
    name: `VBD  ${substeps} × ${iterations}${rho ? `, ρ ${rho}` : ""}${start === "adaptive" ? ", adaptive" : ""}`,
    substeps,
    make: vbd({ iterations, rho, start }),
  });
  const configs = [
    x(10), x(20), x(40),
    v(1, 100), v(1, 100, 0.95), v(4, 25), v(4, 25, 0.95), v(10, 10, 0.8), v(20, 5), v(20, 5, 0.7), v(20, 10, 0.8), v(40, 2), v(40, 5, 0.6),
    v(1, 20, 0, "adaptive"), v(1, 100, 0, "adaptive"), v(1, 100, 0.95, "adaptive"), v(20, 5, 0, "adaptive"), v(40, 2, 0, "adaptive"),
  ];

  console.log("Hanging strip, 60 cm, 1 cm mesh, pinned at the top: elongation under its own weight (% of the length)\n");
  console.log("textile  solver (substeps × sweeps)        measured   closed form   peak     jitter mm/s   ms/frame   GPU passes/frame");
  for (const textile of ["denim", "jersey"]) {
    for (const c of configs) {
      const r = hang(textile, c.substeps, 1, 0.6, 4, overrides, c.make);
      console.log(
        `${textile.padEnd(8)} ${c.name.padEnd(31)} ${r.elongation.toFixed(3).padStart(10)} ${r.expected.toFixed(3).padStart(12)} ${r.peak.toFixed(3).padStart(8)} ${r.jitter.toFixed(2).padStart(11)} ${r.ms.toFixed(1).padStart(10)} ${String(r.passes).padStart(12)}`,
      );
    }
    console.log();
  }

  const few = [x(10), x(20), v(1, 100, 0.95), v(4, 25, 0.95), v(20, 5), v(20, 5, 0.7), v(40, 2), v(1, 100, 0.95, "adaptive")];
  console.log("Cantilever, 12 cm past the clamp: how far the tip comes down (cm); converged: XPBD with 160 substeps, VBD with 20 × 50\n");
  console.log("textile  solver (substeps × sweeps)        measured");
  for (const textile of ["denim", "wool", "linen"]) {
    for (const c of [...few, { ...x(160), name: "XPBD converged" }, { ...v(20, 50), name: "VBD  converged" }])
      console.log(`${textile.padEnd(8)} ${c.name.padEnd(31)} ${droop(textile, c.substeps, 0.12, overrides, c.make).toFixed(2).padStart(10)}`);
    console.log();
  }

  console.log("Fall onto the floor from 30 cm, half over the plinth's edge (cm above the ground; half thickness = resting height)\n");
  console.log("textile  solver (substeps × sweeps)        lowest ever   half thickness   highest at the end   speed left mm/s   ms/frame");
  for (const textile of ["denim", "jersey"]) {
    for (const c of few) {
      const r = fall(textile, c.substeps, overrides, c.make);
      console.log(
        `${textile.padEnd(8)} ${c.name.padEnd(31)} ${r.lowest.toFixed(3).padStart(13)} ${r.halfThickness.toFixed(3).padStart(16)} ${r.highest.toFixed(2).padStart(20)} ${r.speed.toFixed(1).padStart(17)} ${r.ms.toFixed(1).padStart(10)}`,
      );
    }
    console.log();
  }
}

/**
 * The hanging strip and the cantilever on the two prototypes that minimise a whole step at
 * once — the Neural Deformable Optimizer (nedo.ts) or Newton with preconditioned conjugate
 * gradient (pcg.ts) — next to XPBD as the application runs it and to the VBD prototype.
 * NeDO's network costs 100 000 multiply-adds per vertex and iteration: a run takes minutes on
 * a CPU, hence the options to split them over several processes —
 *
 *   --runs 5x5,5x20        budgets, steps per frame × iterations per step (the NeDO article: 5 × 5 to 5 × 30)
 *   --textiles denim       fabrics (and '{"stretchWarp":50}' as everywhere for one that is not in the catalogue)
 *   --start adaptive       where the iterations start (nedo.ts, pcg.ts)
 *   --seconds 4            simulated time of the hanging strip
 *   --spacing 1            mesh of the hanging strip (cm)
 *   --no-reference         without the XPBD and VBD rows
 *   --no-hang, --no-cantilever, --no-swing
 *   --solver '{"jacobi":false}'   other options of the conjugate gradient (PcgOptions)
 */
function checkPrimal(which: "nedo" | "pcg") {
  const option = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const runs = (option("--runs") ?? (which === "nedo" ? "5x5,5x10,5x20,5x30" : "1x10,1x30,5x3,5x5,5x10,5x20,20x3")).split(",").filter(Boolean).map((r) => r.split("x").map(Number));
  const textiles = (option("--textiles") ?? "denim,jersey").split(",");
  const start = option("--start");
  const tuning: Partial<PcgOptions> = JSON.parse(option("--solver") ?? "{}");
  const seconds = Number(option("--seconds") ?? 4);
  const spacing = Number(option("--spacing") ?? 1);
  type Config = { name: string; substeps: number; make: Make };
  const reference: Config[] = args.includes("--no-reference")
    ? []
    : [
        { name: "XPBD 10 × (4 + 1)", substeps: 10, make: xpbd },
        { name: "XPBD 20 × (4 + 1)", substeps: 20, make: xpbd },
        { name: "VBD  20 × 5", substeps: 20, make: vbd({ iterations: 5 }) },
      ];
  const suffix = `${start ? `, ${start}` : ""}${Object.entries(tuning).map(([k, v]) => `, ${k} ${v}`).join("")}`;
  const learned: Config[] = runs.map(([substeps, iterations]) => ({
    name: `${which === "nedo" ? "NeDO" : "PCG "} ${substeps} × ${iterations}${suffix}`,
    substeps,
    make:
      which === "nedo"
        ? nedo({ iterations, start: (start ?? NEDO_DEFAULTS.start) as NedoOptions["start"] })
        : pcg({ iterations, start: (start ?? PCG_DEFAULTS.start) as PcgOptions["start"], ...tuning }),
  }));

  if (!args.includes("--no-hang")) {
    console.log(`Hanging strip, 60 cm, ${spacing} cm mesh, pinned at the top: elongation under its own weight (% of the length), ${seconds} s\n`);
    console.log("textile  solver (steps × iterations)       measured   closed form   peak     jitter mm/s   force left / weight   ms/frame   GPU passes/frame");
  }
  for (const textile of args.includes("--no-hang") ? [] : textiles) {
    for (const c of [...reference, ...learned]) {
      const r = hang(textile, c.substeps, spacing, 0.6, seconds, overrides, c.make);
      console.log(
        `${textile.padEnd(8)} ${c.name.padEnd(31)} ${r.elongation.toFixed(3).padStart(10)} ${r.expected.toFixed(3).padStart(12)} ${r.peak.toFixed(3).padStart(8)} ${r.jitter.toFixed(2).padStart(11)} ${(Number.isNaN(r.residual) ? "" : r.residual.toExponential(1)).padStart(21)} ${r.ms.toFixed(1).padStart(10)} ${String(r.passes).padStart(12)}`,
      );
    }
    console.log();
  }
  if (!args.includes("--no-swing")) {
    console.log(`Swing, 60 cm strip let go from the horizontal, ${spacing} cm mesh, 2 s: largest elongation of the mesh edges on the way (%)\n`);
    console.log("textile  solver (steps × iterations)       mean edge   about (rigid swing)   worst edge   free end lowest cm   force left / weight   ms/frame");
  }
  for (const textile of args.includes("--no-swing") ? [] : textiles) {
    for (const c of [...reference, ...learned]) {
      const r = swing(textile, c.substeps, spacing, 2, overrides, c.make);
      console.log(
        `${textile.padEnd(8)} ${c.name.padEnd(31)} ${r.mean.toFixed(3).padStart(11)} ${r.expected.toFixed(3).padStart(21)} ${r.worst.toFixed(2).padStart(12)} ${r.lowest.toFixed(1).padStart(20)} ${(Number.isNaN(r.residual) ? "" : r.residual.toExponential(1)).padStart(21)} ${r.ms.toFixed(1).padStart(10)}`,
      );
    }
    console.log();
  }
  if (args.includes("--no-cantilever")) return;

  console.log("Cantilever, 12 cm past the clamp: how far the tip comes down (cm); converged: XPBD with 160 substeps\n");
  console.log("textile  solver (steps × iterations)       measured");
  for (const textile of textiles) {
    for (const c of [...reference, ...(reference.length ? [{ name: "XPBD converged", substeps: 160, make: xpbd }] : []), ...learned])
      console.log(`${textile.padEnd(8)} ${c.name.padEnd(31)} ${droop(textile, c.substeps, 0.12, overrides, c.make).toFixed(2).padStart(10)}`);
    console.log();
  }
}

if (args.includes("--vbd")) checkVbd();
else if (args.includes("--nedo")) checkPrimal("nedo");
else if (args.includes("--pcg")) checkPrimal("pcg");
else checkXpbd();
