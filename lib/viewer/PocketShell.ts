import * as THREE from "three/webgpu";
import type { Pocket } from "../pattern/types";

/**
 * Patch pockets in relief (lib/pattern/pocket.ts): a solid laid over the cloth where each is
 * sewn, built from the cloth itself every frame — each of its points carried by the triangle of
 * the piece under it that holds it in the pattern (the cloth's rest coordinates), and lifted off
 * that piece's outer face along the cloth's normal. It cannot go under the cloth, whatever the
 * cloth does: sewn on as a second layer of simulated cloth, it did (pocket.ts withoutPatches).
 *
 * The solid: a top face, puffed a little away from its edges as a pocket stands off the piece,
 * and walls round it down to the cloth — the thickness of its folded edges —, each lit by its
 * own normals (its points' neighbours'), not the cloth's. Its UVs are the
 * pattern's coordinates, as the cloth's: the fabric goes on over it, and the pocket's
 * topstitching (PocketDecal.ts) is drawn on its top face.
 */

/** Spacing of the points of a pocket (m). */
const STEP = 0.006;
/** How far the top face stands off the cloth's outer face (m): at its edges, in thicknesses of the cloth plus a little; and how much more in its middle, and how far in that is reached. */
const LIFT = { thicknesses: 1.5, gap: 0.001, puff: 0.005, puffIn: 0.03 };

export interface PocketGeometry {
  /** For each point: the three cloth vertices that carry it, its barycentric weights, how far it is lifted (m). */
  tri: Uint32Array;
  /** For each point, four points its normal is taken from: cross(p[1] − p[0], p[3] − p[2]) — its neighbours across and along the solid. */
  nbr: Uint32Array;
  bary: Float32Array;
  lift: Float32Array;
  uv: Float32Array;
  piece: Float32Array;
  index: Uint32Array;
  count: number;
}

/**
 * The points and triangles of the pockets on a garment (null: none lies on it): `rest`,
 * `triangles`, `piece`, `pieceIds`: the cloth's mesh; `thickness`: the cloth's (m).
 */
export function pocketGeometry(rest: Float32Array, triangles: Uint32Array, piece: Uint8Array, pieceIds: string[], pockets: readonly Pocket[], thickness: number): PocketGeometry | null {
  const tri: number[] = [], bary: number[] = [], lift: number[] = [], uv: number[] = [], pieces: number[] = [], index: number[] = [], nbr: number[] = [];
  const h = thickness / 2;
  for (const pocket of pockets) {
    const host = pieceIds.indexOf(pocket.piece);
    if (host < 0) continue;
    const hostTris: number[] = [];
    for (let t = 0; t < triangles.length; t += 3) if (piece[triangles[t]] === host) hostTris.push(t);
    /** The cloth triangle that holds a point of the pattern (m), and the point's weights on it. */
    const carry = (x: number, y: number): [number, number, number, number, number, number] | null => {
      let best: [number, number, number, number, number, number] | null = null, worst = -Infinity;
      for (const t of hostTris) {
        const a = triangles[t], b = triangles[t + 1], c = triangles[t + 2];
        const ax = rest[2 * a], ay = rest[2 * a + 1], bx = rest[2 * b], by = rest[2 * b + 1], cx = rest[2 * c], cy = rest[2 * c + 1];
        const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
        if (!det) continue;
        const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det, w = 1 - u - v;
        // Inside the triangle, or nearest to being (a point on the outline, between two triangles).
        const fit = Math.min(u, v, w);
        if (fit > worst) [worst, best] = [fit, [a, b, c, u, v, w]];
        if (fit >= 0) break;
      }
      return best;
    };
    const [cx, cy] = [pocket.at[0] / 100, pocket.at[1] / 100];
    const w = pocket.width / 100, ht = pocket.height / 100;
    const nx = Math.max(2, Math.round(w / STEP)), ny = Math.max(2, Math.round(ht / STEP));
    const x0 = cx - w / 2, y0 = cy - ht;
    const base = h + LIFT.thicknesses * thickness + LIFT.gap;
    const add = (x: number, y: number, up: number) => {
      const c = carry(x, y)!;
      tri.push(c[0], c[1], c[2]);
      bary.push(c[3], c[4], c[5]);
      lift.push(up);
      uv.push(x, y);
      pieces.push(host);
      nbr.push(0, 0, 0, 0);
      return tri.length / 3 - 1;
    };
    // The top face: a grid, puffed away from its edges.
    const grid: number[][] = [];
    for (let j = 0; j <= ny; j++) {
      grid.push([]);
      for (let i = 0; i <= nx; i++) {
        const x = x0 + (w * i) / nx, y = y0 + (ht * j) / ny;
        const edge = Math.min(x - x0, x0 + w - x, y - y0, y0 + ht - y);
        const k = Math.min(1, edge / LIFT.puffIn);
        grid[j].push(add(x, y, base + LIFT.puff * k * k * (3 - 2 * k)));
      }
    }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i];
        index.push(a, b, c, a, c, d);
      }
    // The top face's normals: across (x) and along (y) the grid, outwards as the cloth's are.
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) nbr.splice(4 * grid[j][i], 4, grid[j][Math.max(0, i - 1)], grid[j][Math.min(nx, i + 1)], grid[Math.max(0, j - 1)][i], grid[Math.min(ny, j + 1)][i]);
    // The walls, from the cloth's outer face up to the top face's edge, all round (both ways: seen from either side).
    const ring: [number, number][] = [];
    for (let i = 0; i < nx; i++) ring.push([0, i]);
    for (let j = 0; j < ny; j++) ring.push([j, nx]);
    for (let i = nx; i > 0; i--) ring.push([ny, i]);
    for (let j = ny; j > 0; j--) ring.push([j, 0]);
    // Their own points, top and foot, so that they are lit as walls (normals out of the pocket, not up).
    const at = ([j, i]: [number, number]): [number, number] => [x0 + (w * i) / nx, y0 + (ht * j) / ny];
    const tops = ring.map(([j, i]) => add(...at([j, i]), lift[grid[j][i]]));
    const feet = ring.map(([j, i]) => add(...at([j, i]), h));
    const m = ring.length;
    for (let k = 0; k < m; k++) {
      const prev = (k + m - 1) % m, next = (k + 1) % m;
      // The ring runs counter-clockwise: along it × up the wall points out of the pocket.
      for (const layer of [tops, feet]) nbr.splice(4 * layer[k], 4, layer[prev], layer[next], feet[k], tops[k]);
      const a = tops[k], b = tops[next], c = feet[next], d = feet[k];
      index.push(a, d, c, a, c, b);
    }
  }
  if (!index.length) return null;
  return { tri: Uint32Array.from(tri), nbr: Uint32Array.from(nbr), bary: Float32Array.from(bary), lift: Float32Array.from(lift), uv: Float32Array.from(uv), piece: Float32Array.from(pieces), index: Uint32Array.from(index), count: tri.length / 3 };
}

/** The geometry three.js draws for the pockets: positions and normals filled from the cloth's (CPU: update; GPU: GpuPocketShell). */
export function pocketBuffers(g: PocketGeometry) {
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(3 * g.count), 3);
  const normal = new THREE.BufferAttribute(new Float32Array(3 * g.count), 3);
  geometry.setAttribute("position", position);
  geometry.setAttribute("normal", normal);
  geometry.setAttribute("uv", new THREE.BufferAttribute(g.uv, 2));
  geometry.setAttribute("piece", new THREE.BufferAttribute(g.piece, 1));
  // Shares the cloth's material: no finish drawn on a pocket (FinishDecal.ts).
  geometry.setAttribute("finish", new THREE.BufferAttribute(new Float32Array(4 * g.count), 4));
  geometry.setAttribute("finishKind", new THREE.BufferAttribute(new Float32Array(4 * g.count), 4));
  geometry.setIndex(new THREE.BufferAttribute(g.index, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 2);
  return { geometry, position, normal };
}

/** The pockets' points from the cloth's mid-surface positions and unit normals (CPU). */
export function updatePockets(g: PocketGeometry, mid: ArrayLike<number>, normals: ArrayLike<number>, position: THREE.BufferAttribute, normal: THREE.BufferAttribute) {
  const P = position.array as Float32Array, N = normal.array as Float32Array;
  for (let p = 0; p < g.count; p++) {
    let nx = 0, ny = 0, nz = 0, x = 0, y = 0, z = 0;
    for (let k = 0; k < 3; k++) {
      const v = 3 * g.tri[3 * p + k], w = g.bary[3 * p + k];
      x += w * mid[v]; y += w * mid[v + 1]; z += w * mid[v + 2];
      nx += w * normals[v]; ny += w * normals[v + 1]; nz += w * normals[v + 2];
    }
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const up = g.lift[p];
    P[3 * p] = x + nx * up; P[3 * p + 1] = y + ny * up; P[3 * p + 2] = z + nz * up;
  }
  // Normals of the solid itself: the puff of its top and its walls are lit as such.
  for (let p = 0; p < g.count; p++) {
    const [a, b, c, d] = [g.nbr[4 * p], g.nbr[4 * p + 1], g.nbr[4 * p + 2], g.nbr[4 * p + 3]];
    const ux = P[3 * b] - P[3 * a], uy = P[3 * b + 1] - P[3 * a + 1], uz = P[3 * b + 2] - P[3 * a + 2];
    const vx = P[3 * d] - P[3 * c], vy = P[3 * d + 1] - P[3 * c + 1], vz = P[3 * d + 2] - P[3 * c + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
    N[3 * p] = x / l; N[3 * p + 1] = y / l; N[3 * p + 2] = z / l;
  }
  position.needsUpdate = true;
  normal.needsUpdate = true;
}

const WORKGROUP = 64;
const pocketWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> pos: array<f32>;
@group(0) @binding(1) var<storage, read> nrm: array<f32>;
@group(0) @binding(2) var<storage, read> tri: array<u32>;
@group(0) @binding(3) var<storage, read> bary: array<f32>;
@group(0) @binding(4) var<storage, read> lift: array<f32>;
@group(0) @binding(5) var<storage, read_write> outPos: array<f32>;
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = id.x;
  if (p >= arrayLength(&lift)) { return; }
  var x = vec3f(0.0);
  var n = vec3f(0.0);
  for (var k = 0u; k < 3u; k++) {
    let v = 3u * tri[3u * p + k];
    let w = bary[3u * p + k];
    x += w * vec3f(pos[v], pos[v + 1u], pos[v + 2u]);
    n += w * vec3f(nrm[v], nrm[v + 1u], nrm[v + 2u]);
  }
  n = normalize(n);
  let q = x + n * lift[p];
  outPos[3u * p] = q.x; outPos[3u * p + 1u] = q.y; outPos[3u * p + 2u] = q.z;
}`;
const pocketNormalsWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> outPos: array<f32>;
@group(0) @binding(1) var<storage, read> nbr: array<u32>;
@group(0) @binding(2) var<storage, read_write> outNrm: array<f32>;
fn P(i: u32) -> vec3f { return vec3f(outPos[3u * i], outPos[3u * i + 1u], outPos[3u * i + 2u]); }
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = id.x;
  if (4u * p >= arrayLength(&nbr)) { return; }
  let c = cross(P(nbr[4u * p + 1u]) - P(nbr[4u * p]), P(nbr[4u * p + 3u]) - P(nbr[4u * p + 2u]));
  let l = length(c);
  let n = select(vec3f(0.0, 1.0, 0.0), c / l, l > 0.0);
  outNrm[3u * p] = n.x; outNrm[3u * p + 1u] = n.y; outNrm[3u * p + 2u] = n.z;
}`;

/** The pockets on the GPU: their points computed from the solver's positions and the cloth shell's normals, straight into the buffers three.js draws. */
export class GpuPocketShell {
  readonly geometry: THREE.BufferGeometry;
  private readonly buffers: GPUBuffer[] = [];
  private readonly passes: { pipeline: GPUComputePipeline; group: GPUBindGroup }[];
  private readonly count: number;

  constructor(renderer: THREE.WebGPURenderer, g: PocketGeometry, positions: GPUBuffer, normals: GPUBuffer) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const backend = renderer.backend as any;
    const device: GPUDevice = backend.device;
    const { geometry, position, normal } = pocketBuffers(g);
    this.geometry = geometry;
    backend.createStorageAttribute(position);
    backend.createStorageAttribute(normal);
    const upload = (data: Float32Array | Uint32Array) => {
      const buf = device.createBuffer({ size: Math.max(16, data.byteLength), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(buf, 0, data as Float32Array<ArrayBuffer>);
      this.buffers.push(buf);
      return buf;
    };
    const stage = (code: string, resources: GPUBuffer[]) => {
      const pipeline = device.createComputePipeline({ layout: "auto", compute: { module: device.createShaderModule({ code }), entryPoint: "main" } });
      return { pipeline, group: device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: resources.map((buffer, binding) => ({ binding, resource: { buffer } })) }) };
    };
    const outPos = backend.get(position).buffer as GPUBuffer, outNrm = backend.get(normal).buffer as GPUBuffer;
    // The points, then their normals from them (two passes: a pass sees what the one before wrote).
    this.passes = [stage(pocketWGSL, [positions, normals, upload(g.tri), upload(g.bary), upload(g.lift), outPos]), stage(pocketNormalsWGSL, [outPos, upload(g.nbr), outNrm])];
    this.count = g.count;
  }

  /** Appends the pockets' pass to `encoder` (after the cloth shell's, whose normals it reads). */
  encode(encoder: GPUCommandEncoder) {
    for (const { pipeline, group } of this.passes) {
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(Math.ceil(this.count / WORKGROUP));
      pass.end();
    }
  }

  dispose() {
    this.geometry.dispose();
    for (const b of this.buffers) b.destroy();
  }
}
