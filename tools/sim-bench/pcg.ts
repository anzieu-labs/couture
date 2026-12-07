import { substepState, type ClothModel } from "../../lib/sim/model";

/**
 * Prototype of a Newton solver with preconditioned conjugate gradient, for the physics bench
 * only (physics.ts, --pcg): the Neural Deformable Optimizer (nedo.ts) converges on our fabrics
 * where XPBD does not, and its authors show that its network behaves like conjugate gradient
 * preconditioned by Jacobi. Does the classical method, a few tens of operations per vertex and
 * iteration instead of the network's 100 000, do as well?
 *
 * Each step is implicit Euler written as a minimisation (as in vbd.ts and nedo.ts),
 *
 *   x ↦ Σᵢ mᵢ / (2h²) · |xᵢ − yᵢ|²  +  Σⱼ Eⱼ(x),      y = x + h·v + h²·g.
 *
 * From where the velocity leads (x₀ = x + h·v: at rest, where the cloth is), the function is
 * replaced by its second-order model, whose minimum x₀ + Δ solves the linear system
 *
 *   H·Δ = −∇,      H = M / h² + Σⱼ ∇²Eⱼ(x₀),
 *
 * and conjugate gradient solves that system approximately, in `iterations` products by H —
 * never assembled: a product is one pass over the edges and the bending elements, like a
 * gradient. The preconditioner is each vertex's own 3 × 3 block of H, inverted (the system
 * VBD solves vertex by vertex): it evens out what stiff and soft, heavy and light vertices
 * ask of a step. Every vertex moves at once: no colouring, but two sums over the mesh per
 * iteration, which a GPU does in passes of their own.
 *
 * To compare solvers and nothing else, the energies are the XPBD solver's, as in vbd.ts: a
 * spring per mesh edge (its Hessian made positive the same way), quadratic bending, the same
 * damping and gravity. Not there: seams, bands, the body, the floor, self-collisions — a strip
 * of fabric is all the physics bench needs; pcgGarment.ts puts the same system (NewtonPcg) in
 * the XPBD solver's place for the garments on the mannequin.
 */

export interface PcgOptions {
  /** Conjugate gradient iterations per linear system. */
  iterations: number;
  /** Linear systems per step: the model is rebuilt where the last one led (1: a single Newton step). */
  newton: number;
  /** Precondition with each vertex's block of the Hessian (false: plain conjugate gradient). */
  jacobi: boolean;
  /** Where the model is built: where the velocity leads ("velocity"), or gravity added ("inertial"). */
  start: "inertial" | "velocity";
  /** Vectors in double precision (a GPU's are single). */
  double: boolean;
  /** Measure the force each step leaves unbalanced (one more gradient per step). */
  residual: boolean;
}

export const PCG_DEFAULTS: PcgOptions = { iterations: 10, newton: 1, jacobi: true, start: "velocity", double: false, residual: false };

type Real = Float32Array | Float64Array;

/** What the system needs of a cloth: a ClothModel's arrays, or the same with sewn vertices merged (pcgGarment.ts). */
export type Elastic = Pick<ClothModel, "vertexCount" | "invMass" | "edges" | "edgeRest" | "edgeCompliance" | "bendIdx" | "bendK" | "bendCompliance">;

/** The second-order model of a step and its solution by conjugate gradient (see the header). */
export class NewtonPcg {
  /** The step's answer: the move from where the model was built. */
  readonly delta: Real;
  // Conjugate gradient: residual, preconditioned residual, direction, H·direction.
  private readonly r: Real;
  private readonly z: Real;
  private readonly p: Real;
  private readonly hp: Real;
  /** The model's springs, per edge: unit direction, stiffness across and along it. */
  private readonly spring: Real;
  /** Inverse of each vertex's block of H (symmetric: xx, yy, zz, xy, xz, yz). */
  private readonly block: Real;

  constructor(private readonly m: Elastic, private readonly jacobi = true, double = false) {
    const n = m.vertexCount;
    const make = (length: number): Real => (double ? new Float64Array(length) : new Float32Array(length));
    this.delta = make(3 * n);
    this.r = make(3 * n);
    this.z = make(3 * n);
    this.p = make(3 * n);
    this.hp = make(3 * n);
    this.spring = make((5 * m.edges.length) / 2);
    this.block = make(6 * n);
  }

  /**
   * The second-order model at the positions `pos`, of a step of `h` s towards `target` (where
   * inertia and gravity lead): minus the gradient in `r`, the springs as the products by H
   * need them, and the inverse of each vertex's block of H. Returns the norm of the gradient.
   */
  model(pos: ArrayLike<number>, target: ArrayLike<number>, h: number): number {
    const { m, r, spring, block } = this;
    const { invMass, edges, edgeRest, edgeCompliance, bendIdx, bendK, bendCompliance } = m;
    const n = m.vertexCount, ih2 = 1 / (h * h);
    for (let i = 0; i < n; i++) {
      const o = 3 * i, mi = invMass[i] ? ih2 / invMass[i] : 0;
      r[o] = -mi * (pos[o] - target[o]);
      r[o + 1] = -mi * (pos[o + 1] - target[o + 1]);
      r[o + 2] = -mi * (pos[o + 2] - target[o + 2]);
      block[6 * i] = block[6 * i + 1] = block[6 * i + 2] = mi;
      block[6 * i + 3] = block[6 * i + 4] = block[6 * i + 5] = 0;
    }
    for (let c = 0; c < edges.length / 2; c++) {
      const ia = edges[2 * c], ib = edges[2 * c + 1], a = 3 * ia, b = 3 * ib;
      const dx = pos[a] - pos[b], dy = pos[a + 1] - pos[b + 1], dz = pos[a + 2] - pos[b + 2];
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len < 1e-9) {
        spring.fill(0, 5 * c, 5 * c + 5);
        continue;
      }
      const ke = 1 / edgeCompliance[c];
      const ux = dx / len, uy = dy / len, uz = dz / len;
      const pull = ke * (len - edgeRest[c]);
      r[a] -= pull * ux; r[a + 1] -= pull * uy; r[a + 2] -= pull * uz;
      r[b] += pull * ux; r[b + 1] += pull * uy; r[b + 2] += pull * uz;
      // k·[u uᵀ + (1 − l / len)·(I − u uᵀ)], the second term dropped under compression (vbd.ts).
      const across = ke * Math.max(0, 1 - edgeRest[c] / len), along = ke - across;
      spring[5 * c] = ux; spring[5 * c + 1] = uy; spring[5 * c + 2] = uz;
      spring[5 * c + 3] = across; spring[5 * c + 4] = along;
      const xx = across + along * ux * ux, yy = across + along * uy * uy, zz = across + along * uz * uz;
      const xy = along * ux * uy, xz = along * ux * uz, yz = along * uy * uz;
      const qa = 6 * ia, qb = 6 * ib;
      block[qa] += xx; block[qa + 1] += yy; block[qa + 2] += zz; block[qa + 3] += xy; block[qa + 4] += xz; block[qa + 5] += yz;
      block[qb] += xx; block[qb + 1] += yy; block[qb + 2] += zz; block[qb + 3] += xy; block[qb + 4] += xz; block[qb + 5] += yz;
    }
    for (let c = 0; c < bendIdx.length / 4; c++) {
      const e = 4 * c;
      let sx = 0, sy = 0, sz = 0;
      for (let s = 0; s < 4; s++) {
        const j = 3 * bendIdx[e + s], k = bendK[e + s];
        sx += k * pos[j]; sy += k * pos[j + 1]; sz += k * pos[j + 2];
      }
      for (let s = 0; s < 4; s++) {
        const i = bendIdx[e + s], k = bendK[e + s] / bendCompliance[c];
        r[3 * i] -= k * sx; r[3 * i + 1] -= k * sy; r[3 * i + 2] -= k * sz;
        const kk = k * bendK[e + s];
        block[6 * i] += kk; block[6 * i + 1] += kk; block[6 * i + 2] += kk;
      }
    }
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const o = 3 * i, q = 6 * i;
      if (!invMass[i]) {
        r[o] = r[o + 1] = r[o + 2] = 0;
        block.fill(0, q, q + 6);
        continue;
      }
      sum += r[o] * r[o] + r[o + 1] * r[o + 1] + r[o + 2] * r[o + 2];
      // Inverse of the symmetric block, by cofactors.
      const xx = block[q], yy = block[q + 1], zz = block[q + 2], xy = block[q + 3], xz = block[q + 4], yz = block[q + 5];
      const c00 = yy * zz - yz * yz, c01 = xz * yz - xy * zz, c02 = xy * yz - xz * yy;
      const det = xx * c00 + xy * c01 + xz * c02;
      block[q] = c00 / det; block[q + 1] = (xx * zz - xz * xz) / det; block[q + 2] = (xx * yy - xy * xy) / det;
      block[q + 3] = c01 / det; block[q + 4] = c02 / det; block[q + 5] = (xy * xz - xx * yz) / det;
    }
    return Math.sqrt(sum);
  }

  /** z ← P⁻¹·r (each vertex's block, or nothing); returns r·z. */
  private precondition(): number {
    const { r, z, block } = this;
    let rz = 0;
    for (let o = 0, q = 0; o < r.length; o += 3, q += 6) {
      const x = r[o], y = r[o + 1], w = r[o + 2];
      if (this.jacobi) {
        z[o] = block[q] * x + block[q + 3] * y + block[q + 4] * w;
        z[o + 1] = block[q + 3] * x + block[q + 1] * y + block[q + 5] * w;
        z[o + 2] = block[q + 4] * x + block[q + 5] * y + block[q + 2] * w;
      } else {
        z[o] = x; z[o + 1] = y; z[o + 2] = w;
      }
      rz += x * z[o] + y * z[o + 1] + w * z[o + 2];
    }
    return rz;
  }

  /** hp ← H·p for the model of `model()`; returns p·H·p. */
  private product(h: number): number {
    const { m, p, hp, spring } = this;
    const { invMass, edges, bendIdx, bendK, bendCompliance } = m;
    const n = m.vertexCount, ih2 = 1 / (h * h);
    for (let i = 0; i < n; i++) {
      const o = 3 * i, mi = invMass[i] ? ih2 / invMass[i] : 0;
      hp[o] = mi * p[o]; hp[o + 1] = mi * p[o + 1]; hp[o + 2] = mi * p[o + 2];
    }
    for (let c = 0; c < edges.length / 2; c++) {
      const a = 3 * edges[2 * c], b = 3 * edges[2 * c + 1], q = 5 * c;
      const dx = p[a] - p[b], dy = p[a + 1] - p[b + 1], dz = p[a + 2] - p[b + 2];
      const ux = spring[q], uy = spring[q + 1], uz = spring[q + 2], across = spring[q + 3];
      const along = spring[q + 4] * (ux * dx + uy * dy + uz * dz);
      const fx = across * dx + along * ux, fy = across * dy + along * uy, fz = across * dz + along * uz;
      hp[a] += fx; hp[a + 1] += fy; hp[a + 2] += fz;
      hp[b] -= fx; hp[b + 1] -= fy; hp[b + 2] -= fz;
    }
    for (let c = 0; c < bendIdx.length / 4; c++) {
      const e = 4 * c;
      let sx = 0, sy = 0, sz = 0;
      for (let s = 0; s < 4; s++) {
        const j = 3 * bendIdx[e + s], k = bendK[e + s];
        sx += k * p[j]; sy += k * p[j + 1]; sz += k * p[j + 2];
      }
      for (let s = 0; s < 4; s++) {
        const j = 3 * bendIdx[e + s], k = bendK[e + s] / bendCompliance[c];
        hp[j] += k * sx; hp[j + 1] += k * sy; hp[j + 2] += k * sz;
      }
    }
    let php = 0;
    for (let i = 0; i < n; i++) {
      const o = 3 * i;
      if (!invMass[i]) hp[o] = hp[o + 1] = hp[o + 2] = 0;
      php += p[o] * hp[o] + p[o + 1] * hp[o + 1] + p[o + 2] * hp[o + 2];
    }
    return php;
  }

  /** Conjugate gradient on H·Δ = r, from Δ = 0, for `iterations` products: the answer is in `delta`. */
  solve(h: number, iterations: number) {
    const { r, z, p, hp, delta } = this;
    delta.fill(0);
    let rz = this.precondition();
    p.set(z);
    for (let k = 0; k < iterations && rz > 0; k++) {
      const php = this.product(h);
      if (!(php > 0)) break;
      const alpha = rz / php;
      for (let i = 0; i < r.length; i++) {
        delta[i] += alpha * p[i];
        r[i] -= alpha * hp[i];
      }
      const next = this.precondition();
      const beta = next / rz;
      rz = next;
      for (let i = 0; i < r.length; i++) p[i] = z[i] + beta * p[i];
    }
  }
}

export class PcgClothSolver {
  readonly pos: Real;
  time = 0;
  private residualSum = 0;
  private residualCount = 0;
  private readonly prev: Real;
  private readonly vel: Real;
  private readonly target: Real;
  private readonly system: NewtonPcg;
  private readonly opts: PcgOptions;

  constructor(private readonly m: ClothModel, initial: Float32Array, opts: Partial<PcgOptions> = {}) {
    this.opts = { ...PCG_DEFAULTS, ...opts };
    const n = m.vertexCount;
    const make = (length: number): Real => (this.opts.double ? new Float64Array(length) : new Float32Array(length));
    this.pos = make(3 * n);
    this.pos.set(initial);
    this.prev = make(3 * n);
    this.vel = make(3 * n);
    this.target = make(3 * n);
    this.system = new NewtonPcg(m, this.opts.jacobi, this.opts.double);
  }

  /**
   * With `residual`: the force a step leaves unbalanced (the norm of the gradient where it
   * stops) over the weight of the cloth, mean over the steps so far (as nedo.ts).
   */
  get residual() {
    return this.residualCount ? this.residualSum / this.residualCount : NaN;
  }

  /** Passes a step takes on a GPU: per system, the model, then a product and two sums per iteration, then the move. */
  get passes() {
    return this.opts.newton * (2 + 3 * this.opts.iterations);
  }

  /** Advances `dt` seconds, in `params.substeps` implicit steps. */
  step(dt: number) {
    const { m, pos, prev, vel, target, system } = this;
    const p = m.params, invMass = m.invMass, n = m.vertexCount;
    const h = dt / p.substeps;
    const damp = Math.exp(-p.damping * h);
    for (let s = 0; s < p.substeps; s++) {
      const g = substepState(p, this.time).gravity;
      const lead = this.opts.start === "inertial" ? 1 : 0;
      for (let i = 0; i < n; i++) {
        if (!invMass[i]) continue;
        const o = 3 * i;
        for (let a = 0; a < 3; a++) {
          const x = pos[o + a], v = vel[o + a], ga = a === 1 ? g : 0;
          prev[o + a] = x;
          target[o + a] = x + (v + ga * h) * damp * h;
          pos[o + a] = x + (v + ga * h * lead) * damp * h;
        }
      }
      for (let k = 0; k < this.opts.newton; k++) {
        system.model(pos, target, h);
        system.solve(h, this.opts.iterations);
        for (let i = 0; i < pos.length; i++) pos[i] += system.delta[i];
      }
      if (this.opts.residual && g) {
        let weight = 0;
        for (let i = 0; i < n; i++) if (invMass[i]) weight += (g / invMass[i]) ** 2;
        this.residualSum += system.model(pos, target, h) / Math.sqrt(weight);
        this.residualCount++;
      }
      for (let i = 0; i < pos.length; i++) vel[i] = (pos[i] - prev[i]) / h;
      this.time += h;
    }
  }
}
