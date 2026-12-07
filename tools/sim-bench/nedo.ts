import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { substepState, type ClothModel } from "../../lib/sim/model";

/**
 * Prototype of the Neural Deformable Optimizer (NeDO: Zhou, Zhou, Cao, Macklin & Chen, 2026,
 * https://zhoujingyu.com/nedo/), for the physics bench only (physics.ts, --nedo): would its
 * learned iterations converge better than the XPBD solver the application runs, on our
 * fabrics?
 *
 * Like Vertex Block Descent (vbd.ts), each step is implicit Euler written as a minimisation,
 *
 *   x ↦ Σᵢ mᵢ / (2h²) · |xᵢ − yᵢ|²  +  Σⱼ Eⱼ(x),      y = x + h·v + h²·g,
 *
 * but the iterations are a network's: it reads, per vertex, the gradient of that function, the
 * gradient of the iteration before and the move that iteration made — nothing else of the
 * scene — and answers with a direction per vertex and a step length for the whole mesh (one
 * per axis), carried from one iteration to the next. Every vertex moves at once: no colouring,
 * one gradient pass and one network pass per iteration.
 *
 * The network is the authors' (nedo/nn/network.py at the commit of nedo-weights.py, which
 * fetches its weights: 113 574 of them, trained on garments of 5 to 50 N/m, at steps of
 * 1/300 s and 10 to 30 iterations), evaluated here in double precision; the solver loop is
 * theirs without what a strip does not need (nedo/solver/solver.py: no contact, no truncation).
 * It is the simplified release: one iteration of memory where the article's network has three.
 * As in the released code the history is kept from one step to the next and the iterations
 * start from where the velocity leads, gravity left to them ("velocity"); "inertial" adds
 * gravity to the start and "adaptive" what the vertex followed of it over the last step, as the
 * article does (see vbd.ts on what that start does to a strip at rest).
 *
 * To compare solvers and nothing else, the energies are the XPBD solver's, as in vbd.ts: a
 * spring per mesh edge, quadratic bending, the same damping and gravity. The network was
 * trained on a triangle energy (neo-Hookean) and hinge angles; that it takes any energy
 * through its gradient is the article's claim, and part of what is measured.
 */

export interface NedoOptions {
  /** Network iterations per implicit step. */
  iterations: number;
  /** Where the iterations start from (see the header). */
  start: "velocity" | "inertial" | "adaptive";
  /** Measure the force each step's iterations leave unbalanced (one more gradient per step). */
  residual: boolean;
}

export const NEDO_DEFAULTS: NedoOptions = { iterations: 10, start: "velocity", residual: false };

const WIDTH = 96;
const MIN_LOG_SCALE = -20;
const TINY = 1e-300;

/** y = W·x + b, W by rows. */
interface Linear { rows: Float64Array[]; b: Float64Array }
interface Norm { g: Float64Array; b: Float64Array }
interface Weights {
  enc0: Linear; enc2: Linear;
  norm1: Norm; proj: Linear; norm2: Norm; mlp0: Linear; mlp2: Linear;
  outNorm: Norm;
  dir0: Linear; dir2: Linear;
  scale0: Linear; scale2: Linear;
  initialScale: number;
}

let cached: Weights | null = null;

/** The released weights, as written by nedo-weights.py. */
function loadWeights(): Weights {
  if (cached) return cached;
  const path = fileURLToPath(new URL("./nedo-weights.json", import.meta.url));
  if (!existsSync(path)) throw new Error("NeDO weights missing: run `python3 tools/sim-bench/nedo-weights.py` first");
  const file = JSON.parse(readFileSync(path, "utf8")) as {
    config: { width: number; depth: number; initial_scale: number };
    tensors: Record<string, { shape: number[]; data: string }>;
  };
  if (file.config.width !== WIDTH || file.config.depth !== 1) throw new Error("unexpected NeDO network");
  const tensor = (name: string) => {
    const t = file.tensors[name];
    const bytes = Buffer.from(t.data, "base64");
    return { shape: t.shape, data: Float64Array.from(new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)) };
  };
  const linear = (name: string): Linear => {
    const w = tensor(`${name}.weight`), [nout, nin] = w.shape;
    return { rows: Array.from({ length: nout }, (_, j) => w.data.subarray(j * nin, (j + 1) * nin)), b: tensor(`${name}.bias`).data };
  };
  const norm = (name: string): Norm => ({ g: tensor(`${name}.weight`).data, b: tensor(`${name}.bias`).data });
  cached = {
    enc0: linear("input_encoder.0"), enc2: linear("input_encoder.2"),
    norm1: norm("blocks.0.norm1"), proj: linear("blocks.0.projection"), norm2: norm("blocks.0.norm2"),
    mlp0: linear("blocks.0.mlp.0"), mlp2: linear("blocks.0.mlp.2"),
    outNorm: norm("output_norm"),
    dir0: linear("direction_head.0"), dir2: linear("direction_head.2"),
    scale0: linear("scale_head.0"), scale2: linear("scale_head.2"),
    initialScale: file.config.initial_scale,
  };
  return cached;
}

/**
 * y[yo…] ← W·x + b, x read from its start. Written for V8: two rows at a time over row views,
 * four sums each (one sum's additions would wait for each other) — three times faster than
 * the plain loops, on a network that is nearly all of a run's time.
 */
function affine(l: Linear, x: Float64Array, y: Float64Array, yo: number) {
  const { rows, b } = l, nout = rows.length, nin = rows[0].length, quads = nin & ~3;
  let j = 0;
  for (; j + 1 < nout; j += 2) {
    const r0 = rows[j], r1 = rows[j + 1];
    let a0 = 0, a1 = 0, a2 = 0, a3 = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0, i = 0;
    for (; i < quads; i += 4) {
      const x0 = x[i], x1 = x[i + 1], x2 = x[i + 2], x3 = x[i + 3];
      a0 += r0[i] * x0; a1 += r0[i + 1] * x1; a2 += r0[i + 2] * x2; a3 += r0[i + 3] * x3;
      b0 += r1[i] * x0; b1 += r1[i + 1] * x1; b2 += r1[i + 2] * x2; b3 += r1[i + 3] * x3;
    }
    for (; i < nin; i++) {
      a0 += r0[i] * x[i];
      b0 += r1[i] * x[i];
    }
    y[yo + j] = b[j] + a0 + a1 + a2 + a3;
    y[yo + j + 1] = b[j + 1] + b0 + b1 + b2 + b3;
  }
  if (j < nout) {
    const r = rows[j];
    let a = 0;
    for (let i = 0; i < nin; i++) a += r[i] * x[i];
    y[yo + j] = b[j] + a;
  }
}

/** y ← γ·(x − mean) / √(variance + 10⁻⁵) + β over the WIDTH values at `xo`. */
function layerNorm(n: Norm, x: Float64Array, xo: number, y: Float64Array, yo: number) {
  let mean = 0;
  for (let i = 0; i < WIDTH; i++) mean += x[xo + i];
  mean /= WIDTH;
  let variance = 0;
  for (let i = 0; i < WIDTH; i++) variance += (x[xo + i] - mean) * (x[xo + i] - mean);
  const inv = 1 / Math.sqrt(variance / WIDTH + 1e-5);
  for (let i = 0; i < WIDTH; i++) y[yo + i] = n.g[i] * (x[xo + i] - mean) * inv + n.b[i];
}

function silu(x: Float64Array, count: number) {
  for (let i = 0; i < count; i++) x[i] = x[i] / (1 + Math.exp(-x[i]));
}

/** x·Φ(x), with the error function of Abramowitz & Stegun 7.1.26 (to 1.5·10⁻⁷). */
function gelu(x: Float64Array, count: number) {
  for (let i = 0; i < count; i++) {
    const v = x[i], z = Math.abs(v) * Math.SQRT1_2;
    const t = 1 / (1 + 0.3275911 * z);
    const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
    x[i] = 0.5 * v * (1 + (v < 0 ? -erf : erf));
  }
}

const softClip = (v: number) => 10 * Math.tanh(v / 10);

export class NedoClothSolver {
  readonly pos: Float64Array;
  time = 0;
  private residualSum = 0;
  private residualCount = 0;
  private readonly prev: Float64Array;
  private readonly vel: Float64Array;
  private readonly lastVel: Float64Array;
  private readonly target: Float64Array;
  private readonly grad: Float64Array;
  // The network's memory: last gradient, last move, log of the step length per axis.
  private readonly lastGrad: Float64Array;
  private readonly lastMove: Float64Array;
  private readonly logScale: Float64Array;
  // Each vertex's neighbours across an edge, itself included (CSR).
  private readonly nbStart: Uint32Array;
  private readonly nbList: Uint32Array;
  // Activations: per vertex (encoded, normalised, direction) and scratch for one vertex.
  private readonly h0: Float64Array;
  private readonly n1: Float64Array;
  private readonly dir: Float64Array;
  private readonly feat = new Float64Array(9);
  private readonly a = new Float64Array(WIDTH);
  private readonly b = new Float64Array(WIDTH);
  private readonly wide = new Float64Array(4 * WIDTH);
  private readonly pooled = new Float64Array(WIDTH);
  private readonly out3 = new Float64Array(3);
  private readonly net: Weights;
  private readonly opts: NedoOptions;

  constructor(private readonly m: ClothModel, initial: Float32Array, opts: Partial<NedoOptions> = {}) {
    this.opts = { ...NEDO_DEFAULTS, ...opts };
    this.net = loadWeights();
    const n = m.vertexCount;
    this.pos = Float64Array.from(initial);
    this.prev = Float64Array.from(initial);
    this.vel = new Float64Array(3 * n);
    this.lastVel = new Float64Array(3 * n);
    this.target = new Float64Array(3 * n);
    this.grad = new Float64Array(3 * n);
    this.lastGrad = new Float64Array(3 * n);
    this.lastMove = new Float64Array(3 * n);
    this.logScale = new Float64Array(3).fill(Math.log(this.net.initialScale));
    this.h0 = new Float64Array(WIDTH * n);
    this.n1 = new Float64Array(WIDTH * n);
    this.dir = new Float64Array(3 * n);

    const count = new Uint32Array(n + 1).fill(1);
    count[0] = 0;
    for (const v of m.edges) count[v + 1]++;
    for (let i = 0; i < n; i++) count[i + 1] += count[i];
    this.nbStart = count;
    this.nbList = new Uint32Array(count[n]);
    const fill = count.slice(0, n);
    for (let i = 0; i < n; i++) this.nbList[fill[i]++] = i;
    for (let c = 0; c < m.edges.length / 2; c++) {
      const a = m.edges[2 * c], b = m.edges[2 * c + 1];
      this.nbList[fill[a]++] = b;
      this.nbList[fill[b]++] = a;
    }
  }

  /**
   * With `residual`: the force a step's iterations leave unbalanced (the norm of the gradient
   * they stop at) over the weight of the cloth, mean over the steps so far. Zero for a solved
   * step; a strip at rest whose steps leave 1 hangs as if gravity were off by that much.
   */
  get residual() {
    return this.residualCount ? this.residualSum / this.residualCount : NaN;
  }

  /** Advances `dt` seconds, in `params.substeps` implicit steps of `iterations` network iterations each. */
  step(dt: number) {
    const { m, pos, prev, vel, lastVel, target, lastMove, dir, logScale } = this;
    const p = m.params, invMass = m.invMass, n = m.vertexCount;
    const h = dt / p.substeps;
    const damp = Math.exp(-p.damping * h);
    const { iterations, start } = this.opts;
    for (let s = 0; s < p.substeps; s++) {
      const g = substepState(p, this.time).gravity;
      for (let i = 0; i < n; i++) {
        if (!invMass[i]) continue;
        const o = 3 * i;
        // How much of gravity the iterations start with (vbd.ts for "adaptive").
        const followed = start === "velocity" ? 0 : start === "inertial" ? 1 : g ? Math.min(1, Math.max(0, (vel[o + 1] - lastVel[o + 1]) / (g * h))) : 0;
        for (let a = 0; a < 3; a++) {
          const x = pos[o + a], v = vel[o + a], ga = a === 1 ? g : 0;
          prev[o + a] = x;
          lastVel[o + a] = v;
          target[o + a] = x + (v + ga * h) * damp * h;
          pos[o + a] = x + (v + ga * h * followed) * damp * h;
        }
      }
      for (let it = 0; it < iterations; it++) {
        this.gradient(h);
        this.network();
        for (let i = 0; i < n; i++) {
          const o = 3 * i, free = invMass[i] ? 1 : 0;
          for (let a = 0; a < 3; a++) {
            const move = free * Math.exp(logScale[a]) * dir[o + a];
            pos[o + a] += move;
            lastMove[o + a] = move;
          }
        }
      }
      if (this.opts.residual && g) {
        let weight = 0;
        for (let i = 0; i < n; i++) if (invMass[i]) weight += (g / invMass[i]) ** 2;
        this.residualSum += this.gradient(h) / Math.sqrt(weight);
        this.residualCount++;
      }
      for (let i = 0; i < pos.length; i++) vel[i] = (pos[i] - prev[i]) / h;
      this.time += h;
    }
  }

  /** Gradient of the step's function at the current positions (zero on pinned vertices); returns its norm. */
  private gradient(h: number): number {
    const { m, pos, target, grad } = this;
    const { invMass, edges, edgeRest, edgeCompliance, bendIdx, bendK, bendCompliance } = m;
    const ih2 = 1 / (h * h);
    for (let i = 0; i < m.vertexCount; i++) {
      const o = 3 * i, mi = invMass[i] ? ih2 / invMass[i] : 0;
      grad[o] = mi * (pos[o] - target[o]);
      grad[o + 1] = mi * (pos[o + 1] - target[o + 1]);
      grad[o + 2] = mi * (pos[o + 2] - target[o + 2]);
    }
    for (let c = 0; c < edges.length / 2; c++) {
      const a = 3 * edges[2 * c], b = 3 * edges[2 * c + 1];
      const dx = pos[a] - pos[b], dy = pos[a + 1] - pos[b + 1], dz = pos[a + 2] - pos[b + 2];
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len < 1e-9) continue;
      const pull = (len - edgeRest[c]) / (edgeCompliance[c] * len);
      grad[a] += pull * dx; grad[a + 1] += pull * dy; grad[a + 2] += pull * dz;
      grad[b] -= pull * dx; grad[b + 1] -= pull * dy; grad[b + 2] -= pull * dz;
    }
    for (let c = 0; c < bendIdx.length / 4; c++) {
      const e = 4 * c;
      let sx = 0, sy = 0, sz = 0;
      for (let s = 0; s < 4; s++) {
        const j = 3 * bendIdx[e + s], k = bendK[e + s];
        sx += k * pos[j]; sy += k * pos[j + 1]; sz += k * pos[j + 2];
      }
      for (let s = 0; s < 4; s++) {
        const j = 3 * bendIdx[e + s], k = bendK[e + s] / bendCompliance[c];
        grad[j] += k * sx; grad[j + 1] += k * sy; grad[j + 2] += k * sz;
      }
    }
    let sum = 0;
    for (let i = 0; i < m.vertexCount; i++) {
      const o = 3 * i;
      if (!invMass[i]) grad[o] = grad[o + 1] = grad[o + 2] = 0;
      sum += grad[o] * grad[o] + grad[o + 1] * grad[o + 1] + grad[o + 2] * grad[o + 2];
    }
    return Math.sqrt(sum);
  }

  /**
   * One evaluation of the network (network.py LearnedOptimizer.forward) on `grad` and the
   * memory: writes the direction of each vertex's move in `dir`, updates the step lengths and
   * remembers the gradient.
   */
  private network() {
    const { m, net, grad, lastGrad, lastMove, logScale, h0, n1, dir, feat, a, b, wide, pooled, out3 } = this;
    const n = m.vertexCount, invMass = m.invMass;

    // Gradients are told relative to the current one's root mean square over the free
    // vertices, the last move relative to the step length it was made with.
    let sum = 0, free = 0;
    for (let i = 0; i < n; i++) {
      if (!invMass[i]) continue;
      free++;
      sum += grad[3 * i] * grad[3 * i] + grad[3 * i + 1] * grad[3 * i + 1] + grad[3 * i + 2] * grad[3 * i + 2];
    }
    const rms = Math.max(TINY, Math.sqrt(sum / Math.max(1, 3 * free)));
    const sx = Math.max(TINY, Math.exp(logScale[0])), sy = Math.max(TINY, Math.exp(logScale[1])), sz = Math.max(TINY, Math.exp(logScale[2]));

    // Encode each vertex (pinned ones too: their features are zero).
    for (let i = 0; i < n; i++) {
      const o = 3 * i, w = invMass[i] ? 1 : 0;
      feat[0] = softClip(grad[o] / rms); feat[1] = softClip(grad[o + 1] / rms); feat[2] = softClip(grad[o + 2] / rms);
      feat[3] = softClip((w * lastGrad[o]) / rms); feat[4] = softClip((w * lastGrad[o + 1]) / rms); feat[5] = softClip((w * lastGrad[o + 2]) / rms);
      feat[6] = softClip((w * lastMove[o]) / sx); feat[7] = softClip((w * lastMove[o + 1]) / sy); feat[8] = softClip((w * lastMove[o + 2]) / sz);
      affine(net.enc0, feat, a, 0);
      silu(a, WIDTH);
      affine(net.enc2, a, h0, WIDTH * i);
      layerNorm(net.norm1, h0, WIDTH * i, n1, WIDTH * i);
    }

    // One round of messages (the mean over the neighbours, itself included), then the heads.
    pooled.fill(0);
    for (let i = 0; i < n; i++) {
      a.fill(0);
      const from = this.nbStart[i], to = this.nbStart[i + 1];
      for (let k = from; k < to; k++) {
        const j = WIDTH * this.nbList[k];
        for (let c = 0; c < WIDTH; c++) a[c] += n1[j + c];
      }
      for (let c = 0; c < WIDTH; c++) a[c] /= to - from;
      affine(net.proj, a, b, 0);
      for (let c = 0; c < WIDTH; c++) b[c] += h0[WIDTH * i + c];
      layerNorm(net.norm2, b, 0, a, 0);
      affine(net.mlp0, a, wide, 0);
      gelu(wide, 4 * WIDTH);
      affine(net.mlp2, wide, a, 0);
      for (let c = 0; c < WIDTH; c++) b[c] += a[c];
      layerNorm(net.outNorm, b, 0, a, 0);
      for (let c = 0; c < WIDTH; c++) pooled[c] += a[c];
      affine(net.dir0, a, b, 0);
      silu(b, WIDTH);
      affine(net.dir2, b, out3, 0);
      dir[3 * i] = Math.tanh(out3[0]); dir[3 * i + 1] = Math.tanh(out3[1]); dir[3 * i + 2] = Math.tanh(out3[2]);
    }

    // The step length, from the mean over the mesh: multiplied by e⁻³ to e¹ per iteration.
    for (let c = 0; c < WIDTH; c++) pooled[c] /= n;
    affine(net.scale0, pooled, b, 0);
    silu(b, WIDTH);
    affine(net.scale2, b, out3, 0);
    for (let k = 0; k < 3; k++) logScale[k] = Math.max(MIN_LOG_SCALE, logScale[k] + 2 * Math.tanh(out3[k] / 2) - 1);

    lastGrad.set(grad);
  }
}
