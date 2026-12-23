import { COLLAR, TRUNK, type Layers } from "./layers";
import { LAYER, PrimitiveHash, type SelfCollisionModel } from "./selfCollision";

/**
 * Global intersection analysis: finds where the cloth went through another layer, so that the
 * self-collision passes bring it back instead of keeping it there.
 *
 *  1. Edges crossing a (non-adjacent) triangle: together they draw the contours along which two
 *     layers go through each other.
 *  2. The vertices of the edge and of the triangle are released (w = FREE): no side is enforced on
 *     them until the next analysis.
 *  3. They are given the way to move that shortens the contour (Volino & Magnenat-Thalmann 2006,
 *     "Resolving surface collisions through intersection contour minimization"): it shrinks until
 *     it is gone. That needs neither a closed contour nor an inside: a sleeve and the trunk pulled
 *     through each other cross along a line that ends at the armhole, and stayed so when they were
 *     only released (about 200 crossings of an oversize t-shirt pulled by its side, against 0 to 15).
 *
 * Output (also uploaded to the GPU): 4 floats per vertex, the way to move (xyz, at most 1 long) and
 * a label (w; 0: nothing to say).
 *
 * Where one layer is known to go over another for good (layers.ts), there is nothing to find out: the
 * one that goes over always carries the label of its rank and the way it faces, away from the body.
 */

/** Label of the vertices released from side enforcement, around a contour. */
export const FREE = -1;

/** Least cosine between an edge and the normal of the triangle it crosses for the slide of their crossing point along the edge to count. */
const MIN_CROSSING = 0.1;

export function findTangles(pos: Float32Array, triangles: Uint32Array, self: SelfCollisionModel, worn: boolean, out?: Float32Array): Float32Array {
  const result = findContours(pos, triangles, self, out);
  if (self.layers) labelLayers(pos, self.layers, worn, result, worn && !self.trunkOrder ? self.layers.lasting : self.layers.ranked.length);
  return result;
}

/**
 * Labels the `count` first of the vertices that go over another layer (layers.ts), with the way they
 * face now: all of them with the analysis, but those that keep their rank at every self-collision
 * pass too (shaders.ts selfLayersWGSL does the same). Known
 * 0.1 s late, a collar pulled by hand had turned meanwhile: it was pushed the wrong way, and ended
 * up standing on one side, rolled on the other.
 */
export function labelLayers(pos: Float32Array, { rank, outward, ranked, lasting, fanStart, fans, neck }: Layers, worn: boolean, result: Float32Array, count = lasting) {
  let cx = 0, cz = 0;
  for (const v of neck) { cx += pos[3 * v] / neck.length; cz += pos[3 * v + 2] / neck.length; }
  for (let k = 0; k < count; k++) {
    const i = ranked[k], o = 4 * i;
    // What the analysis released of the trunk stays so.
    if (rank[i] === TRUNK && result[o + 3] === FREE) continue;
    const px = pos[3 * i], py = pos[3 * i + 1], pz = pos[3 * i + 2];
    let x = 0, y = 0, z = 0;
    for (let f = fanStart[k]; f < fanStart[k + 1]; f++) {
      const a = 3 * fans[2 * f], b = 3 * fans[2 * f + 1];
      const ux = pos[a] - px, uy = pos[a + 1] - py, uz = pos[a + 2] - pz;
      const vx = pos[b] - px, vy = pos[b + 1] - py, vz = pos[b + 2] - pz;
      x += uy * vz - uz * vy; y += uz * vx - ux * vz; z += ux * vy - uy * vx;
    }
    const l = outward[i] / (Math.hypot(x, y, z) || 1);
    x *= l; y *= l; z *= l;
    // A collar turned up has no order.
    const up = worn && rank[i] === COLLAR && x * (px - cx) + z * (pz - cz) < 0;
    result[o] = up ? 0 : x; result[o + 1] = up ? 0 : y; result[o + 2] = up ? 0 : z;
    result[o + 3] = up ? 0 : LAYER + rank[i];
  }
}

function findContours(pos: Float32Array, triangles: Uint32Array, self: SelfCollisionModel, out?: Float32Array): Float32Array {
  const n = pos.length / 3;
  const { edges: E, canon } = self;
  const rank = self.layers?.rank;
  const result = out ?? new Float32Array(4 * n);
  result.fill(0);

  const hash = new PrimitiveHash(self.buckets, triangles, 3, self.triCell, 0);
  hash.build(pos);
  const seen = new Int32Array(triangles.length / 3).fill(-1);
  const P = (i: number, a: number) => pos[3 * i + a];
  for (let e = 0; e < E.length / 2; e++) {
    const a = E[2 * e], b = E[2 * e + 1];
    const ca = canon[a], cb = canon[b];
    const lo = [0, 1, 2].map((k) => Math.floor(Math.min(P(a, k), P(b, k)) / hash.cell));
    const hi = [0, 1, 2].map((k) => Math.floor(Math.max(P(a, k), P(b, k)) / hash.cell));
    for (let x = lo[0]; x <= Math.min(hi[0], lo[0] + 2); x++)
      for (let y = lo[1]; y <= Math.min(hi[1], lo[1] + 2); y++)
        for (let z = lo[2]; z <= Math.min(hi[2], lo[2] + 2); z++) {
          const bucket = hash.bucketOf((x + 0.5) * hash.cell, (y + 0.5) * hash.cell, (z + 0.5) * hash.cell);
          for (let k = hash.starts[bucket], end = k + hash.counts[bucket]; k < end; k++) {
            const t = hash.entries[k];
            if (seen[t] === e) continue;
            seen[t] = e;
            const i0 = triangles[3 * t], i1 = triangles[3 * t + 1], i2 = triangles[3 * t + 2];
            const c0 = canon[i0], c1 = canon[i1], c2 = canon[i2];
            if (c0 === ca || c1 === ca || c2 === ca || c0 === cb || c1 === cb || c2 === cb) continue;
            // One is known to go over the other for good: labelLayers. (Not always the trunk under a sleeve: trunkOrder.)
            if (rank) {
              const re = Math.max(rank[a], rank[b]), rt = Math.max(rank[i0], rank[i1], rank[i2]);
              if (re !== rt && (self.trunkOrder || Math.max(re, rt) > TRUNK)) continue;
            }
            const ox = P(i0, 0), oy = P(i0, 1), oz = P(i0, 2);
            const e1x = P(i1, 0) - ox, e1y = P(i1, 1) - oy, e1z = P(i1, 2) - oz;
            const e2x = P(i2, 0) - ox, e2y = P(i2, 1) - oy, e2z = P(i2, 2) - oz;
            const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
            const da = (P(a, 0) - ox) * nx + (P(a, 1) - oy) * ny + (P(a, 2) - oz) * nz;
            const db = (P(b, 0) - ox) * nx + (P(b, 1) - oy) * ny + (P(b, 2) - oz) * nz;
            if (da * db >= 0) continue;
            // Crossing point inside the triangle?
            const f = da / (da - db);
            const qx = P(a, 0) + f * (P(b, 0) - P(a, 0)) - ox, qy = P(a, 1) + f * (P(b, 1) - P(a, 1)) - oy, qz = P(a, 2) + f * (P(b, 2) - P(a, 2)) - oz;
            const d00 = e1x * e1x + e1y * e1y + e1z * e1z, d01 = e1x * e2x + e1y * e2y + e1z * e2z, d11 = e2x * e2x + e2y * e2y + e2z * e2z;
            const d20 = qx * e1x + qy * e1y + qz * e1z, d21 = qx * e2x + qy * e2y + qz * e2z;
            const den = d00 * d11 - d01 * d01;
            const v = (d11 * d20 - d01 * d21) / den, w = (d00 * d21 - d01 * d20) / den;
            if (v < 0 || w < 0 || v + w > 1) continue;
            shorten(pos, triangles, self, e, t, nx, ny, nz, result);
          }
        }
  }
  // Where many crossings pull the same way, no faster than for one.
  for (let o = 0; o < 4 * n; o += 4) {
    const l = Math.hypot(result[o], result[o + 1], result[o + 2]);
    if (l > 1) for (let k = 0; k < 3; k++) result[o + k] /= l;
  }
  return result;
}

/**
 * The crossing of edge `e` with triangle `t`, of normal (nx, ny, nz): releases their vertices, and adds
 * to each the way that shortens the contour — the edge's one way, the triangle's the other. At the
 * crossing, the contour leaves into each triangle of the edge along r, where that triangle and `t`
 * meet; moved by g, the edge takes the crossing point along, which also slides on the edge (its way: d):
 *   g = Σ r − 2 (d·r) / (d·n) n.
 */
function shorten(pos: Float32Array, T: Uint32Array, { edges: E, edgeTriangleStart, edgeTriangles }: SelfCollisionModel, e: number, t: number, nx: number, ny: number, nz: number, result: Float32Array) {
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  const a = E[2 * e], b = E[2 * e + 1];
  const ax = pos[3 * a], ay = pos[3 * a + 1], az = pos[3 * a + 2];
  let dx = pos[3 * b] - ax, dy = pos[3 * b + 1] - ay, dz = pos[3 * b + 2] - az;
  const dl = Math.hypot(dx, dy, dz) || 1;
  dx /= dl; dy /= dl; dz /= dl;
  const dn = dx * nx + dy * ny + dz * nz;
  let gx = 0, gy = 0, gz = 0;
  for (let k = edgeTriangleStart[e]; k < edgeTriangleStart[e + 1]; k++) {
    const f = 3 * edgeTriangles[k], i = 3 * T[f], j = 3 * T[f + 1], l = 3 * T[f + 2];
    const ux = pos[j] - pos[i], uy = pos[j + 1] - pos[i + 1], uz = pos[j + 2] - pos[i + 2];
    const vx = pos[l] - pos[i], vy = pos[l + 1] - pos[i + 1], vz = pos[l + 2] - pos[i + 2];
    const mx = uy * vz - uz * vy, my = uz * vx - ux * vz, mz = ux * vy - uy * vx;
    let rx = my * nz - mz * ny, ry = mz * nx - mx * nz, rz = mx * ny - my * nx;
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    // Into the triangle: on the side of the edge its middle is on.
    const cx = (pos[i] + pos[j] + pos[l]) / 3 - ax, cy = (pos[i + 1] + pos[j + 1] + pos[l + 1]) / 3 - ay, cz = (pos[i + 2] + pos[j + 2] + pos[l + 2]) / 3 - az;
    const along = cx * dx + cy * dy + cz * dz;
    if (rx * (cx - along * dx) + ry * (cy - along * dy) + rz * (cz - along * dz) < 0) { rx = -rx; ry = -ry; rz = -rz; }
    const slide = Math.abs(dn) > MIN_CROSSING ? (2 * (dx * rx + dy * ry + dz * rz)) / dn : 0;
    gx += rx - slide * nx; gy += ry - slide * ny; gz += rz - slide * nz;
  }
  const release = (v: number, way: number) => {
    const o = 4 * v;
    result[o] += way * gx; result[o + 1] += way * gy; result[o + 2] += way * gz;
    result[o + 3] = FREE;
  };
  release(a, 1); release(b, 1);
  for (let c = 0; c < 3; c++) release(T[3 * t + c], -1);
}
