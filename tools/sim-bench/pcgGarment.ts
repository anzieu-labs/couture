import type { BodySdf } from "../../lib/sim/bodySdf";
import { CpuClothSolver, type PoseAt } from "../../lib/sim/cloth";
import { selfInterval } from "../../lib/sim/grab";
import { assembling, isWorn, substepState, type ClothModel } from "../../lib/sim/model";
import { UNTANGLE_INTERVAL, type SelfCollider } from "../../lib/sim/selfCollision";
import { findTangles, labelLayers } from "../../lib/sim/untangle";
import { NewtonPcg, type Elastic } from "./pcg";

/**
 * The garments on the mannequin with the cloth's elasticity solved by Newton and conjugate
 * gradient (pcg.ts) instead of XPBD's sweeps — for the garment bench only (scene.ts,
 * `npm run bench -- --pcg`): on a bare strip that solver has no spurious stretch at rest and
 * a tenth of XPBD's in motion (README.md); does that hold on a body?
 *
 * It is the XPBD solver (lib/sim/cloth.ts) with one thing changed. A substep still predicts,
 * solves the cloth, then projects what holds it — clasps, bands, tethers or self-collisions,
 * the body and the floor, by the XPBD solver's own code, untouched. But where XPBD sweeps the
 * stretch, bending and seam constraints a few times, stretch and bending are here one linear
 * system (the step's second-order model, from where the velocity leads) solved by `iterations`
 * rounds of conjugate gradient.
 *
 * Seams are not in that system as constraints: once sewn, the two vertices of a pair are one —
 * merged, with the mass of both, for the solve (and so are the points of a clasp once
 * fastened). Left to a projection after the solve, a seam would carry no load during it: the
 * piece hanging from it would fall freely for a step and be pulled back by its seam vertices
 * alone, which a converged solve then lets spring back — a sleeve hanging from its seam by a
 * stretch of g·h² times its number of rows.
 *
 * What is projected after the solve — the body above all, which carries the whole garment —
 * has that very defect: the cloth resting on the shoulders sinks during the solve by g·h² times
 * the vertices it carries per vertex in contact, and is pushed back out. Small steps keep it
 * small (it goes as h²: 20 substeps, 7 µm per vertex carried), which is why the substeps stay
 * and conjugate gradient replaces only the sweeps; contacts inside the system (Baraff &
 * Witkin's filtered conjugate gradient) are what larger steps would take.
 *
 * Until the garment is put together (model.ts assembling: seams closing, pieces crossing each
 * other) the XPBD solver runs as it is: that phase is a way to dress the mannequin, not
 * physics. The hand (grab.ts) is not supported.
 */

export interface PcgGarmentOptions {
  /** Conjugate gradient iterations per substep. */
  iterations: number;
  /** Precondition with each vertex's block of the Hessian. */
  jacobi: boolean;
  /** Seconds the XPBD solver keeps the garment once it is put together, before this one takes over. */
  delay: number;
}

export const PCG_GARMENT_DEFAULTS: PcgGarmentOptions = { iterations: 5, jacobi: true, delay: 0 };

/** What this solver uses of the XPBD solver's (private: this is a bench). */
interface Internals {
  m: ClothModel;
  sdf: BodySdf;
  prev: Float32Array;
  vel: Float32Array;
  bones: Float32Array | null;
  self: SelfCollider | null;
  untangledAt: number;
  tethers: Float32Array | null;
  grab: unknown;
  heldUntil: number;
  solveSeams(sewK: number, lastK: number, claspGoal: number, reverse: boolean): void;
  solveBands(time: number): void;
  solveTethers(posed: boolean): void;
  solveContacts(seamsFree: boolean, posed: boolean, h: number): void;
  capMotion(max: number): void;
}

export class PcgGarmentSolver extends CpuClothSolver {
  private readonly options: PcgGarmentOptions;
  private readonly target: Float32Array;
  /**
   * The cloth with its sewn vertices merged (clasps too, or not yet): each vertex's merged one,
   * the vertices that are merged with another, their share of the merged one's mass, and the system.
   */
  private merged: { clasps: boolean; rep: Uint32Array; shared: Uint32Array; share: Float32Array; system: NewtonPcg } | null = null;
  /** Scratch: position and velocity of the merged vertices' centres of mass. */
  private readonly centre: Float64Array;

  constructor(model: ClothModel, initial: Float32Array, sdf: BodySdf, boneCount = 0, options: Partial<PcgGarmentOptions> = {}) {
    super(model, initial, sdf, boneCount);
    this.options = { ...PCG_GARMENT_DEFAULTS, ...options };
    this.target = new Float32Array(initial.length);
    this.centre = new Float64Array(2 * initial.length);
  }

  /**
   * The elastic model with every closed pair's two vertices merged into one (the first of
   * them, which gets the mass of all; the others get none and no edge, and follow it).
   */
  private merge(clasps: boolean) {
    const m = (this as unknown as Internals).m, n = m.vertexCount;
    const rep = Uint32Array.from({ length: n }, (_, i) => i);
    const find = (i: number) => {
      while (rep[i] !== i) i = rep[i] = rep[rep[i]];
      return i;
    };
    for (let s = 0; s < m.seamStart.length; s++) {
      if (m.seamStart[s] < 0 && !clasps) continue;
      const a = find(m.seams[2 * s]), b = find(m.seams[2 * s + 1]);
      if (a !== b) rep[Math.max(a, b)] = Math.min(a, b);
    }
    const mass = new Float32Array(n), pinned = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      rep[i] = find(i);
      if (m.invMass[i]) mass[rep[i]] += 1 / m.invMass[i];
      else pinned[rep[i]] = 1;
    }
    const invMass = new Float32Array(n);
    for (let i = 0; i < n; i++) if (rep[i] === i && !pinned[i] && mass[i] > 0) invMass[i] = 1 / mass[i];
    // Edges between merged vertices; one whose two ends are now the same vertex is gone.
    const edges: number[] = [], edgeRest: number[] = [], edgeCompliance: number[] = [];
    for (let c = 0; c < m.edgeRest.length; c++) {
      const a = rep[m.edges[2 * c]], b = rep[m.edges[2 * c + 1]];
      if (a === b) continue;
      edges.push(a, b);
      edgeRest.push(m.edgeRest[c]);
      edgeCompliance.push(m.edgeCompliance[c]);
    }
    const elastic: Elastic = {
      vertexCount: n,
      invMass,
      edges: Uint32Array.from(edges),
      edgeRest: Float32Array.from(edgeRest),
      edgeCompliance: Float32Array.from(edgeCompliance),
      bendIdx: m.bendIdx.map((v) => rep[v]),
      bendK: m.bendK,
      bendCompliance: m.bendCompliance,
    };
    const size = new Uint32Array(n);
    for (let i = 0; i < n; i++) size[rep[i]]++;
    const shared = Uint32Array.from({ length: n }, (_, i) => i).filter((i) => size[rep[i]] > 1 && !pinned[rep[i]]);
    const share = Float32Array.from(shared, (i) => 1 / (m.invMass[i] * mass[rep[i]]));
    this.merged = { clasps, rep, shared, share, system: new NewtonPcg(elastic, this.options.jacobi) };
  }

  /** Advances `dt` seconds (lib/sim/cloth.ts step, the sweeps replaced: see the header). */
  step(dt: number, poseAt?: PoseAt) {
    const s = this as unknown as Internals;
    const { m, prev, vel } = s;
    const pos = this.pos, target = this.target;
    const p = m.params, invMass = m.invMass, n = m.vertexCount;
    if (assembling(p, this.time - this.options.delay)) return super.step(dt, poseAt);
    const h = dt / p.substeps;
    const selfEvery = selfInterval(p, !!s.grab || this.time < s.heldUntil);
    if (s.self && m.self!.perFrame && !(this.tethered && s.tethers)) s.self.detect(pos); // the frame's candidates (cloth.ts step)
    for (let sub = 0; sub < p.substeps; sub++) {
      const { gravity, sewK, lastK, speedCap, damping, seamsFree, selfActive, claspGoal } = substepState(p, this.time);
      const damp = Math.exp(-damping * h);
      const posed = !!(poseAt && s.bones && poseAt(this.time + h, s.bones));
      if (!this.merged || this.merged.clasps !== (claspGoal === 0)) this.merge(claspGoal === 0);
      const { rep, shared, share, system } = this.merged!;
      // The vertices of a merged one, which the projections move one by one, are brought back
      // together (centre of mass, mean velocity) before the step is counted from there.
      const centre = this.centre;
      for (const i of shared) centre.fill(0, 6 * rep[i], 6 * rep[i] + 6);
      for (let k = 0; k < shared.length; k++) {
        const i = shared[k], c = 6 * rep[i], w = share[k];
        for (let a = 0; a < 3; a++) {
          centre[c + a] += w * pos[3 * i + a];
          centre[c + 3 + a] += w * vel[3 * i + a];
        }
      }
      for (const i of shared) {
        const c = 6 * rep[i];
        for (let a = 0; a < 3; a++) {
          pos[3 * i + a] = centre[c + a];
          vel[3 * i + a] = centre[c + 3 + a];
        }
      }
      for (let i = 0; i < n; i++) {
        if (!invMass[i]) continue;
        const o = 3 * i;
        for (let a = 0; a < 3; a++) {
          const x = pos[o + a], v = vel[o + a];
          prev[o + a] = x;
          target[o + a] = x + (v + (a === 1 ? gravity * h : 0)) * damp * h;
          pos[o + a] = x + v * damp * h;
        }
      }
      this.solveElastic(system, h);
      // The system moves the merged vertices (the others have no mass in it): each vertex follows its own.
      for (let i = 0; i < n; i++) {
        const o = 3 * i, r = 3 * rep[i];
        pos[o] += system.delta[r]; pos[o + 1] += system.delta[r + 1]; pos[o + 2] += system.delta[r + 2];
      }
      // Clasps not fastened yet (the pairs already merged are no further apart than they may be).
      s.solveSeams(sewK, lastK, claspGoal, false);
      s.solveBands(this.time);
      const tethered = this.tethered && !!s.tethers;
      if (tethered) s.solveTethers(posed);
      else if (s.self && (sub + 1) % selfEvery === 0) {
        if (selfActive && this.time - s.untangledAt >= UNTANGLE_INTERVAL) {
          s.untangledAt = this.time;
          findTangles(pos, m.triangles, m.self!, isWorn(p, this.time), s.self.tangle);
        } else if (selfActive && m.self!.layers) labelLayers(pos, m.self!.layers, isWorn(p, this.time), s.self.tangle);
        if (selfActive && !m.self!.perFrame) s.self.detect(pos);
        s.self.solve(pos, invMass, selfActive);
      }
      s.solveContacts(seamsFree, posed, h);
      if (speedCap < Infinity) s.capMotion(speedCap * h);
      for (let i = 0; i < pos.length; i++) vel[i] = (pos[i] - prev[i]) / h;
      this.time += h;
    }
  }

  /** The step's linear system, built where the velocity leads and solved (timed by scene.ts). */
  private solveElastic(system: NewtonPcg, h: number) {
    system.model(this.pos, this.target, h);
    system.solve(h, this.options.iterations);
  }
}
