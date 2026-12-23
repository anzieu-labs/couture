import type { BodySdf } from "./bodySdf";
import { MOTION_DELAY } from "../avatar/motion";
import type { ClothModel, ClothParams } from "./model";

/**
 * Motion mode, the way a video game dresses a character that runs: the garment as it hangs at
 * rest is tethered to the skeleton, and no self-collision is solved — a frame then costs half
 * as much. A tether is a length of cloth that cannot be outrun: each vertex stays within its
 * distance along the cloth of the place the garment hangs from, so nothing stretches without
 * end, comes off or is flung away, however fast the body moves. Inside that length the cloth
 * is simulated as ever (it swings, and the body pushes it out of itself: contacts are solved
 * after the tethers), but for a spring that calls it back to its drape (below): nothing else keeps
 * its layers apart, and a running cape was rolled into balls. What is lost is the layers' order — cloth may pass through cloth. So it
 * is for the run only; standing and walking, where a garment's fit is judged, keep the whole
 * simulation.
 *
 * Each vertex hangs from a support: the place where the garment rests on the body that it is
 * nearest to along the cloth, the higher ones first — a cape hangs from the shoulders, not
 * from the forearm it brushes against; a skirt from the waist. The support follows its bones;
 * the vertex may be `base` from it, plus its distance to it along the cloth as draped and
 * `slack` of that (the draped cloth already hangs a little stretched).
 *
 * The drape: the way the garment hung when bound, carried by the bones, its layers in order.
 * A spring calls each vertex to its place there (`spring`, rad/s), no harder than `give` metres away (1.6 g): cloth over a raised forearm is not
 * torn off it. And once the run is over the
 * garment goes all the way back to it, over `back` seconds, before the whole simulation takes
 * over: untangling does not undo what a run leaves (a cape without any of this: 15 000 crossings
 * running, 2 500 for good afterwards, in a ball round each hand, which the self-collisions held
 * there). It is hauled no harder than `haul` metres away (3 g at the most): pulled for its whole
 * way, the front of a cape went through the fingers of a raised hand. The feet let it by
 * meanwhile (posedBody.ts FOOT_HEIGHT). Each vertex follows the bones of the body nearest to it, the limbs' only as far as it
 * lies close to them (`close` to `far`, m) — what hangs further off follows the trunk, else a
 * cape or a skirt is torn between an arm and a leg —, evened out along the cloth (`even` rounds
 * over its edges).
 *
 * That is for a garment that hangs clear of the body, a cape (`loose`: at least that share of it
 * lies as far off as the limbs carry nothing). Cloth that goes round a limb is kept in order by
 * it, and called back to a drape that ignores the stride it was run through by the legs: a long
 * skirt came out of a run with a shin through its front, for 10 crossings left without this.
 *
 * Bound while the body stands still — where the cloth is then is its place in the standing
 * pose, the one the bone transforms are counted from (lib/avatar/motion.ts).
 */
export const TETHER = {
  /** How near the contact offset a vertex must be to count as resting on the body (m). */
  touch: 0.006,
  base: 0.02,
  slack: 0.05,
  /** Metres of cloth a support is worth per metre it is below the highest one: what hangs, hangs from above. */
  hang: 3,
  spring: 25,
  give: 0.025,
  back: 1.3,
  haul: 0.05,
  close: 0.02,
  far: 0.05,
  loose: 0.6,
  even: 60,
};

/** Simulated time from which a garment put on a body can be bound: a little before the body may first move (reading the cloth back and binding it takes a while). */
export const bindFrom = (p: ClothParams) => p.sewTime + p.settleTime + MOTION_DELAY - 0.4;

/**
 * The spring that takes the cloth back to its drape, `t` seconds after the end of a run (rad/s;
 * 0: it is over). It stiffens evenly from nothing to `spring` over TETHER.back. The cloth is to be
 * damped by twice that all the while (1/s: critically), so that it glides home and stays there.
 */
export const backSpring = (t: number) => (t < 0 || t > TETHER.back - 1e-6 ? 0 : (TETHER.spring * t) / TETHER.back);

/**
 * Per vertex, 32 bits each: the place of its support when bound (x, y, z) and how far it may be
 * from it (< 0: free); its own place then (x, y, z) and whether the
 * garment is called back to it (1; 0: it is not, see `loose`), the same for all; the four bones that carry it
 * there (a byte each) and their weights (likewise), as integers, and two spares.
 */
export const TETHER_STRIDE = 12;

/** A binary heap of (key, vertex) pairs, smallest key first. */
class Heap {
  private readonly keys: number[] = [];
  private readonly items: number[] = [];
  get size() {
    return this.keys.length;
  }
  push(key: number, item: number) {
    const { keys, items } = this;
    let i = keys.length;
    keys.push(key);
    items.push(item);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= keys[i]) break;
      [keys[p], keys[i]] = [keys[i], keys[p]];
      [items[p], items[i]] = [items[i], items[p]];
      i = p;
    }
  }
  pop(): [number, number] {
    const { keys, items } = this;
    const top: [number, number] = [keys[0], items[0]];
    const key = keys.pop()!, item = items.pop()!;
    if (keys.length) {
      keys[0] = key;
      items[0] = item;
      for (let i = 0; ; ) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < keys.length && keys[l] < keys[m]) m = l;
        if (r < keys.length && keys[r] < keys[m]) m = r;
        if (m === i) break;
        [keys[m], keys[i]] = [keys[i], keys[m]];
        [items[m], items[i]] = [items[i], items[m]];
        i = m;
      }
    }
    return top;
  }
}

/**
 * The tethers of a garment as it hangs now, the body standing (see the header): TETHER_STRIDE
 * floats per vertex. `offset` is the distance to the skin contacts keep the cloth at.
 */
export function bindTethers(m: ClothModel, pos: Float32Array, body: BodySdf, offset: number): Float32Array {
  const n = m.vertexCount;
  // The cloth as a graph: its edges at their length as draped, its seams (stitched vertices are one place).
  const count = new Uint32Array(n + 1);
  const pairs = [m.edges, m.seams];
  for (const list of pairs) for (let k = 0; k < list.length; k++) count[list[k] + 1]++;
  for (let v = 0; v < n; v++) count[v + 1] += count[v];
  const fill = count.slice(0, n), to = new Uint32Array(count[n]);
  for (const list of pairs)
    for (let k = 0; k < list.length; k += 2) {
      to[fill[list[k]]++] = list[k + 1];
      to[fill[list[k + 1]]++] = list[k];
    }
  const dist = (a: number, b: number) => Math.hypot(pos[3 * a] - pos[3 * b], pos[3 * a + 1] - pos[3 * b + 1], pos[3 * a + 2] - pos[3 * b + 2]);

  // Supports: the vertices resting on the body. The highest one costs nothing; the others, the cloth it would take to hang from above them.
  const resting: number[] = [];
  let top = -Infinity;
  for (let v = 0; v < n; v++)
    if (body.sample(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]) < offset + TETHER.touch) {
      resting.push(v);
      top = Math.max(top, pos[3 * v + 1]);
    }
  const cost = new Float64Array(n).fill(Infinity), along = new Float64Array(n), support = new Int32Array(n).fill(-1);
  const heap = new Heap();
  for (const v of resting) {
    cost[v] = TETHER.hang * (top - pos[3 * v + 1]);
    support[v] = v;
    heap.push(cost[v], v);
  }
  while (heap.size) {
    const [c, v] = heap.pop();
    if (c > cost[v]) continue;
    for (let k = count[v]; k < count[v + 1]; k++) {
      const u = to[k], d = dist(v, u);
      if (c + d >= cost[u]) continue;
      cost[u] = c + d;
      along[u] = along[v] + d;
      support[u] = support[v];
      heap.push(cost[u], u);
    }
  }

  const out = new Float32Array(TETHER_STRIDE * n);
  const recalled = isLoose(n, pos, body) ? 1 : 0;
  if (recalled) carriers(m, pos, body, count, to, new Uint32Array(out.buffer));
  for (let v = 0; v < n; v++) {
    const o = TETHER_STRIDE * v, s = support[v];
    out.set([pos[3 * v], pos[3 * v + 1], pos[3 * v + 2], recalled], o + 4);
    // Cloth that rests on nothing (a piece not sewn to the rest, lying on the floor) is left free.
    if (s < 0) {
      out[o + 3] = -1;
      continue;
    }
    out.set([pos[3 * s], pos[3 * s + 1], pos[3 * s + 2]], o);
    out[o + 3] = TETHER.base + (1 + TETHER.slack) * along[v];
  }
  return out;
}

/** Whether tethers bound by bindTethers call the garment back to its drape. */
export const recalls = (tethers: Float32Array) => tethers[7] > 0;

function isLoose(n: number, pos: Float32Array, body: BodySdf): boolean {
  let off = 0;
  // (The field reads no further than its band, which is TETHER.far.)
  for (let v = 0; v < n; v++) if (body.sample(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]) > 0.98 * TETHER.far) off++;
  return !!body.skin && off >= TETHER.loose * n;
}

/** The bones that carry each vertex back to its drape (TETHER_STRIDE), over the cloth's graph (`count`, `to`: see bindTethers). */
function carriers(m: ClothModel, pos: Float32Array, body: BodySdf, count: Uint32Array, to: Uint32Array, out: Uint32Array) {
  const { skin, trunk } = body;
  if (!skin) return;
  const n = m.vertexCount, { min, h } = body, dims = [body.nx, body.ny, body.nz];
  // The bones of the body's nearest point: those of the field's nearest cell.
  const cell = new Uint32Array(n), near = new Float32Array(n), column = new Map<number, number>();
  for (let v = 0; v < n; v++) {
    const [i, j, k] = [0, 1, 2].map((a) => Math.min(dims[a] - 1, Math.max(0, Math.round((pos[3 * v + a] - min[a]) / h))));
    cell[v] = i + dims[0] * (j + dims[1] * k);
    for (let c = 0; c < 4; c++) {
      const bone = (skin[2 * cell[v]] >>> (8 * c)) & 0xff;
      if ((skin[2 * cell[v] + 1] >>> (8 * c)) & 0xff) for (const b of [bone, trunk ? trunk[bone] : bone]) if (!column.has(b)) column.set(b, column.size);
    }
    const x = Math.min(1, Math.max(0, (body.sample(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]) - TETHER.close) / (TETHER.far - TETHER.close)));
    near[v] = 1 - x * x * (3 - 2 * x);
  }
  const B = column.size, bones = [...column.keys()];
  let w = new Float32Array(n * B), next = new Float32Array(n * B);
  for (let v = 0; v < n; v++)
    for (let c = 0; c < 4; c++) {
      const share = (skin[2 * cell[v] + 1] >>> (8 * c)) & 0xff;
      if (!share) continue;
      const bone = (skin[2 * cell[v]] >>> (8 * c)) & 0xff;
      w[v * B + column.get(bone)!] += (near[v] * share) / 255;
      w[v * B + column.get(trunk ? trunk[bone] : bone)!] += ((1 - near[v]) * share) / 255;
    }
  for (let round = 0; round < TETHER.even; round++) {
    for (let v = 0; v < n; v++) {
      const from = count[v], end = count[v + 1], share = 1 / (end - from + 1);
      for (let b = 0; b < B; b++) next[v * B + b] = w[v * B + b];
      for (let k = from; k < end; k++) for (let b = 0, u = to[k] * B; b < B; b++) next[v * B + b] += w[u + b];
      for (let b = 0; b < B; b++) next[v * B + b] *= share;
    }
    [w, next] = [next, w];
  }
  for (let v = 0; v < n; v++) {
    const best = bones.map((_, b) => b).sort((a, b) => w[v * B + b] - w[v * B + a]).slice(0, 4);
    const sum = best.reduce((s, b) => s + w[v * B + b], 0) || 1;
    // In 255ths, the largest taking what rounding leaves.
    const shares = best.map((b) => Math.round((255 * w[v * B + b]) / sum));
    shares[0] += 255 - shares.reduce((s, x) => s + x, 0);
    let ids = 0, weights = 0;
    best.forEach((b, c) => {
      ids |= bones[b] << (8 * c);
      weights |= shares[c] << (8 * c);
    });
    out[TETHER_STRIDE * v + 8] = ids >>> 0;
    out[TETHER_STRIDE * v + 9] = weights >>> 0;
  }
}
