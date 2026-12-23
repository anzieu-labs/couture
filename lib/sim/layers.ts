import type { GarmentMesh } from "../pattern/mesh";
import { isDoubled } from "../pattern/types";

/**
 * Which cloth goes over which, where a garment is made to lie over itself: a front buttoned
 * over the other one, the end of a cuff or of a collar's stand over its other end, a collar
 * turned down over all the rest. Self-collisions keep each layer on the side it is on; here the
 * right side is known, so it is given to them (untangle.ts, selfCollision.ts pairSide) — what
 * the seams dragged through the layer under it while the garment was sewn comes back over it,
 * instead of staying crossed.
 *
 * Once the garment is on (`worn`, model.ts isWorn), it may be pulled about:
 *  - the trunk has no order any more (but on the coarse mesh: selfCollision.ts trunkOrder). Laid and sewn on their sides, it and the sleeves are kept there
 *    by self-collisions; told the order for good, a sleeve pulled by hand folded the trunk with it at
 *    the armhole, where it faced the other way: it was drawn through the sleeve, and the knot grew
 *    once let go (0 to 51 crossings before the pull, 1340 to 1960 after);
 *  - a collar has none where it is turned up: it faces the neck there, and would be pushed through its
 *    own stand. It has it again as it comes back down.
 */
export interface Layers {
  /** Per vertex: 0 for what has no order; else the higher one goes over whatever is lower. */
  rank: Uint8Array;
  /**
   * Per vertex: the way it goes over the others, along the normal of its piece's triangles (1) or
   * against it (-1): away from the body, but for the trunk — under the sleeves, on the body's side.
   */
  outward: Int8Array;
  /** The vertices that have a rank: those that keep it once the garment is on, `lasting` of them, then the trunk's. */
  ranked: Uint32Array;
  lasting: number;
  /** The way each of `ranked` faces: its triangles, by their two other corners, from fanStart[k] to fanStart[k + 1] (in pairs). */
  fanStart: Uint32Array;
  fans: Uint32Array;
  /** Points round the neck, on the seam of the collar: their middle tells where it is turned up. */
  neck: Uint32Array;
}

/**
 * The trunk against what has no order, the sleeves: whatever the arms do, a sleeve is on the outer
 * side of it. Under the arms the two hang against each other from their seam down: once swapped
 * there, nothing told it — the crossing ends on the seam and encloses nothing (untangle.ts).
 */
export const TRUNK = 1;
const LAP = 2;
export const COLLAR = 3;
/** Most points of the collar's seam in `neck`. */
const NECK_POINTS = 16;
/** How much wider than the lap itself the strip that goes over is taken. */
const STRIP = 1.4;

/**
 * Which pieces lap over the others, and which ends of a band lap over the other end, told by the
 * clasps (a clasp's first point is on the side that laps over: pattern/types.ts Clasp): the
 * pieces of the trunk that go outside, and, by piece, the side (the sign of x) of a band's end
 * that goes outside.
 */
export function lapping(mesh: GarmentMesh): { over: Set<number>; ends: Map<number, 1 | -1> } {
  const over = new Set<number>(), ends = new Map<number, 1 | -1>();
  for (let k = 0; k + 1 < mesh.clasps.length; k += 2) {
    const a = mesh.clasps[k], b = mesh.clasps[k + 1], p = mesh.piece[a], q = mesh.piece[b];
    if (p === q) {
      if (isDoubled(mesh.zones[p])) ends.set(p, mesh.rest[2 * a] < mesh.rest[2 * b] ? -1 : 1);
    } else if (mesh.zones[p] === "front" && mesh.zones[q] === "front" && !over.has(q)) over.add(p);
  }
  return { over, ends };
}

/**
 * The strips by which a garment laps over itself at its buttons, by vertex: 1 on the side that
 * goes over, -1 on the one under it, 0 elsewhere. As wide on either side of a button as the button
 * is from the edge.
 */
export function lapStrips(mesh: GarmentMesh): Int8Array {
  const { piece, rest } = mesh, strips = new Int8Array(piece.length);
  const { over, ends } = lapping(mesh);
  if (!over.size && !ends.size) return strips;
  for (let k = 0; k < mesh.clasps.length; k++) {
    const v = mesh.clasps[k], p = piece[v];
    if (!over.has(piece[mesh.clasps[k & ~1]]) && !ends.has(p)) continue;
    let edge = Infinity;
    for (const e of mesh.edges) if (e.piece === mesh.pieceIds[p]) for (const w of e.vertices) edge = Math.min(edge, Math.hypot(rest[2 * w] - rest[2 * v], rest[2 * w + 1] - rest[2 * v + 1]));
    // On its edge, a clasp holds two edges side by side: neither laps.
    if (edge < 1e-3) continue;
    for (let i = 0; i < piece.length; i++) if (piece[i] === p && Math.abs(rest[2 * i] - rest[2 * v]) <= STRIP * edge) strips[i] = k & 1 ? -1 : 1;
  }
  return strips;
}

/**
 * From what height up (m, in the piece) each front goes over the other one, in a garment with
 * sleeves: halfway between its first two buttons. There the collar's seams drag them through each
 * other. Below, self-collisions, on from the start (prepare.ts), keep them as they are laid: given
 * an order too, a tail that a leg or a hand folded up was pulled through itself, and knotted.
 */
function lapFrom(mesh: GarmentMesh): Map<number, number> {
  const heights = new Map<number, number[]>();
  for (const v of mesh.clasps) {
    const p = mesh.piece[v];
    if (mesh.zones[p] === "front") heights.set(p, [...(heights.get(p) ?? []), mesh.rest[2 * v + 1]]);
  }
  return new Map(Array.from(heights, ([p, y]) => {
    const [first, second = -Infinity] = y.sort((a, b) => b - a);
    return [p, (first + second) / 2];
  }));
}

/** The layers of a garment as it is put on (`placed`, before sewing: lib/garment/place.ts); null when nothing of it lies over the rest. */
export function buildLayers(mesh: GarmentMesh, placed: Float32Array, strips = lapStrips(mesh)): Layers | null {
  const n = mesh.piece.length;
  const sleeved = mesh.zones.some((z) => z === "armL" || z === "armR");
  const from = sleeved ? lapFrom(mesh) : new Map<number, number>();
  const rank = Uint8Array.from(strips, (s, i) => (s > 0 && mesh.rest[2 * i + 1] >= (from.get(mesh.piece[i]) ?? -Infinity) ? LAP : 0));
  for (let i = 0; i < n; i++) if (mesh.zones[mesh.piece[i]] === "collar") rank[i] = COLLAR;
  if (sleeved) for (let i = 0; i < n; i++) if (!rank[i] && ["front", "back"].includes(mesh.zones[mesh.piece[i]])) rank[i] = TRUNK;
  if (!rank.some((r) => r)) return null;

  // Away from the middle of what goes round the body: the trunk as a whole, a band by itself.
  const ring = mesh.zones.map((z, p) => (z === "front" || z === "back" ? -1 : p));
  const middle = new Map<number, [number, number, number, number]>();
  for (let i = 0; i < n; i++) {
    const c = middle.get(ring[mesh.piece[i]]) ?? [0, 0, 0, 0];
    for (let a = 0; a < 3; a++) c[a] += placed[3 * i + a];
    c[3]++;
    middle.set(ring[mesh.piece[i]], c);
  }
  const facing = new Float64Array(mesh.zones.length);
  const T = mesh.triangles;
  for (let t = 0; t < T.length; t += 3) {
    const [i, j, k] = [3 * T[t], 3 * T[t + 1], 3 * T[t + 2]], p = mesh.piece[T[t]], c = middle.get(ring[p])!;
    const u = [0, 1, 2].map((a) => placed[j + a] - placed[i + a]), v = [0, 1, 2].map((a) => placed[k + a] - placed[i + a]);
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (let a = 0; a < 3; a++) facing[p] += normal[a] * (placed[i + a] - c[a] / c[3]);
  }
  const outward = Int8Array.from(mesh.piece, (p, i) => (facing[p] < 0 ? -1 : 1) * (rank[i] === TRUNK ? -1 : 1));

  const lasting = Array.from(rank.keys()).filter((i) => rank[i] > TRUNK), trunk = Array.from(rank.keys()).filter((i) => rank[i] === TRUNK);
  const ranked = Uint32Array.from([...lasting, ...trunk]);
  const around: number[][] = Array.from({ length: n }, () => []);
  for (let t = 0; t < T.length; t += 3) for (let c = 0; c < 3; c++) around[T[t + c]].push(T[t + ((c + 1) % 3)], T[t + ((c + 2) % 3)]);
  const fanStart = new Uint32Array(ranked.length + 1);
  ranked.forEach((v, k) => (fanStart[k + 1] = fanStart[k] + around[v].length / 2));
  const seam = [...new Set(mesh.seams)].filter((v) => rank[v] === COLLAR);
  const step = Math.max(1, seam.length / NECK_POINTS);
  const neck = Uint32Array.from({ length: Math.min(seam.length, NECK_POINTS) }, (_, k) => seam[Math.floor(k * step)]);
  return { rank, outward, ranked, lasting: lasting.length, fanStart, fans: Uint32Array.from(Array.from(ranked, (v) => around[v]).flat()), neck };
}
