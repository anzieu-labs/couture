import type { BodyShape } from "../avatar/anny";
import { shoulderScale, type TorsoFrame } from "../avatar/bodyMeasures";
import { MeshSlicer } from "../geometry/slice";
import { isFlat, isHood, isLeg } from "../pattern/free";
import type { GarmentMesh } from "../pattern/mesh";
import { lapping } from "../sim/layers";
import { isDoubled, type GarmentKind, type Zone } from "../pattern/types";

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Quarter perimeter of an ellipse (Ramanujan). */
const quarterPerimeter = (a: number, b: number) => (Math.PI / 4) * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));

/**
 * A thing that stands by itself (pattern/types.ts standsAlone) — a cushion: its sides laid
 * flat over the floor, one above the other, each where its own coordinates put it (x across,
 * y towards the back), the first piece on top. Sewing closes them on each other; the filling
 * then gives the thing its shape, and it comes down on the plinth.
 *
 * A bag's bands (types.ts Piece.rim) stand upright round the first piece, between it and the
 * second, as high as the widest of them: it is laid on its back as a box, its seams already
 * together. (Stood up, a half-moon bag tips over, and a slippery cloth tangles as it falls.)
 * A tote's handles (types.ts Piece.arch) are laid flat as arches out beyond the top of their
 * side, each at its height; the front's comes down on the back's. (Folded back over the front,
 * or stood up and leaning over it, it crossed the front where it turns over the edge, and slid
 * off it as the open bag sank.)
 */
export function placeAlone(mesh: GarmentMesh, floorY: number): Float32Array {
  const n = mesh.rest.length / 2;
  const out = new Float32Array(n * 3);
  const rims = mesh.rims;
  const rim = rims ? rimPath(mesh) : null;
  let apart = LAID.apart;
  if (rims) for (let i = 0; i < n; i++) if (rims[mesh.piece[i]]) apart = Math.max(apart, mesh.rest[2 * i + 1]);
  const arch = mesh.arches ? archOf(mesh) : null;
  const base = floorY + LAID.height;
  for (let i = 0; i < n; i++) {
    const strap = arch?.[mesh.piece[i]];
    if (strap) {
      const [x, y] = strap(mesh.rest[2 * i], mesh.rest[2 * i + 1]);
      out[3 * i] = x;
      out[3 * i + 1] = base + (strap.onFirst ? apart : 0);
      out[3 * i + 2] = -y;
      continue;
    }
    const band = rims?.[mesh.piece[i]];
    if (band && rim) {
      const [x, y] = rim(band.at / 100 + band.dir * mesh.rest[2 * i]);
      out[3 * i] = x;
      out[3 * i + 1] = base + mesh.rest[2 * i + 1];
      out[3 * i + 2] = -y;
      continue;
    }
    out[3 * i] = mesh.rest[2 * i];
    out[3 * i + 1] = base + (mesh.piece[i] === 0 ? apart : 0);
    out[3 * i + 2] = -mesh.rest[2 * i + 1];
  }
  // Straps reach far out from the thing: the whole of it centred over the plinth, all on it.
  if (arch) {
    let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (let i = 0; i < n; i++) {
      lo = [Math.min(lo[0], out[3 * i]), Math.min(lo[1], out[3 * i + 2])];
      hi = [Math.max(hi[0], out[3 * i]), Math.max(hi[1], out[3 * i + 2])];
    }
    for (let i = 0; i < n; i++) {
      out[3 * i] -= (lo[0] + hi[0]) / 2;
      out[3 * i + 2] -= (lo[1] + hi[1]) / 2;
    }
  }
  return out;
}

type Strap = ((x: number, y: number) => [number, number]) & { onFirst: boolean };

/**
 * Where the vertices of each strap (types.ts Piece.arch) are laid, by piece: in the plane of the
 * piece it is sewn to, two straight legs out from its edge and a half circle over them, as long
 * as the strap, out from the edge, away from the middle of that piece; its width across that
 * line, the inside of the arch towards the middle of the arch.
 */
function archOf(mesh: GarmentMesh): (Strap | null)[] {
  const pieces = mesh.pieceIds.length;
  const lo = Array.from({ length: pieces }, () => [Infinity, Infinity]), hi = Array.from({ length: pieces }, () => [-Infinity, -Infinity]);
  const sum = Array.from({ length: pieces }, () => [0, 0, 0]);
  for (let i = 0; i < mesh.rest.length / 2; i++) {
    const k = mesh.piece[i], x = mesh.rest[2 * i], y = mesh.rest[2 * i + 1];
    lo[k][0] = Math.min(lo[k][0], x);
    lo[k][1] = Math.min(lo[k][1], y);
    hi[k][0] = Math.max(hi[k][0], x);
    hi[k][1] = Math.max(hi[k][1], y);
    sum[k][0] += x;
    sum[k][1] += y;
    sum[k][2]++;
  }
  return mesh.arches!.map((a, k) => {
    const on = a ? mesh.pieceIds.indexOf(a.on) : -1;
    if (!a || on < 0) return null;
    const from = [a.from[0] / 100, a.from[1] / 100], to = [a.to[0] / 100, a.to[1] / 100];
    const mx = (from[0] + to[0]) / 2, my = (from[1] + to[1]) / 2;
    const r = Math.hypot(from[0] - mx, from[1] - my) || 1e-6;
    const u = [(from[0] - mx) / r, (from[1] - my) / r];
    // Out from the edge: away from the middle of the piece it is sewn to.
    const cx = sum[on][0] / sum[on][2], cy = sum[on][1] / sum[on][2];
    const side = -u[1] * (mx - cx) + u[0] * (my - cy) >= 0 ? 1 : -1;
    const nx = -u[1] * side, ny = u[0] * side;
    const length = hi[k][0] - lo[k][0], middle = (lo[k][1] + hi[k][1]) / 2;
    const leg = Math.max(0, (length - Math.PI * r) / 2);
    const strap = ((x: number, y: number): [number, number] => {
      const t = hi[k][0] - x, across = y - middle;
      let px: number, py: number, dx: number, dy: number;
      if (t <= leg) {
        [px, py, dx, dy] = [from[0] + t * nx, from[1] + t * ny, u[0], u[1]];
      } else if (t >= length - leg) {
        const back = length - t;
        [px, py, dx, dy] = [to[0] + back * nx, to[1] + back * ny, -u[0], -u[1]];
      } else {
        const phi = Math.min(Math.PI, (t - leg) / r);
        dx = Math.cos(phi) * u[0] + Math.sin(phi) * nx;
        dy = Math.cos(phi) * u[1] + Math.sin(phi) * ny;
        px = mx + leg * nx + r * dx;
        py = my + leg * ny + r * dy;
      }
      return [px + across * dx, py + across * dy];
    }) as Strap;
    strap.onFirst = on === 0;
    return strap;
  });
}

/** The point (piece coordinates, m) at a length round the outline of the first piece, from the start of its loop. */
function rimPath(mesh: GarmentMesh): (s: number) => [number, number] {
  const loop: number[] = [];
  for (const e of mesh.edges) if (e.piece === mesh.pieceIds[0]) loop.push(...Array.from(e.vertices).slice(0, -1));
  const pts = loop.map((v) => [mesh.rest[2 * v], mesh.rest[2 * v + 1]] as [number, number]);
  const at = [0];
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1], b = pts[i % pts.length];
    at.push(at[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = at[pts.length];
  return (s) => {
    const t = ((s % total) + total) % total;
    let k = 1;
    while (k < pts.length && at[k] < t) k++;
    const a = pts[k - 1], b = pts[k % pts.length];
    const f = (t - at[k - 1]) / (at[k] - at[k - 1] || 1);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };
}

/** Where the sides of a thing that stands by itself are laid (placeAlone): height of the lower one over the floor, and how far apart they are (m). */
const LAID = { height: 0.03, apart: 0.03 };

/** Minimum clearance between the body and the panels before sewing (m). */
const MIN_CLEARANCE = 0.015;

/**
 * Elliptic cylinder around the torso whose quarter perimeter equals the
 * panels' half width, so wrapping them does not stretch the fabric; and the
 * angle reached at each arc length (to wrap without distortion).
 */
function torsoWrap(torso: TorsoFrame, halfWidth: number, clearance = MIN_CLEARANCE) {
  let lo = clearance, hi = 0.3;
  for (let i = 0; i < 40; i++) {
    const d = (lo + hi) / 2;
    if (quarterPerimeter(torso.halfWidth + d, torso.halfDepth + d) < halfWidth) lo = d;
    else hi = d;
  }
  return ellipseWrap(torso.halfWidth + lo, torso.halfDepth + lo);
}

/** An elliptic cylinder, and the angle reached on it at each arc length. */
function ellipseWrap(rx: number, rz: number) {
  // Arc length → angle table on [0, π/2] (angle measured from the centre front).
  const N = 256;
  const arc = new Float64Array(N + 1);
  for (let k = 1; k <= N; k++) {
    const t0 = ((k - 1) / N) * (Math.PI / 2), t1 = (k / N) * (Math.PI / 2);
    arc[k] = arc[k - 1] + Math.hypot(rx * (Math.sin(t1) - Math.sin(t0)), rz * (Math.cos(t1) - Math.cos(t0)));
  }
  const angleAt = (s: number) => {
    const target = Math.min(Math.abs(s), arc[N]);
    let k = 1;
    while (k < N && arc[k] < target) k++;
    const t = (target - arc[k - 1]) / (arc[k] - arc[k - 1] || 1);
    return Math.sign(s) * ((k - 1 + t) / N) * (Math.PI / 2);
  };
  return { rx, rz, angleAt };
}

/**
 * Room between the trunk and the sleeves before sewing (m): what the arm keeps inside its sleeve
 * drawn aside, how far down the arm it is (an adult's: further down, the arm is clear of the
 * trunk) and over what length that fades, how far the trunk stays from a sleeve, the least half width it is narrowed to (a
 * share of the torso's), the rows its width is told by, and how fast it
 * changes with the height (gently: the panels slope with it, and start stretched by as much).
 */
const SIDE = { arm: 0.004, free: 0.35, fade: 0.15, gap: 0.006, narrowest: 0.7, row: 0.01, slope: 0.15 };

/**
 * The wrap of the trunk (torsoWrap) at each height: as wide as it asks, but no further out than
 * the sleeves (`inner`: how near the middle they come, by row) — deeper then, for its length to
 * stay the panels'. A sleeve hangs along the trunk: laid through it, it would be sewn through it.
 */
function trunkWraps(torso: TorsoFrame, halfWidth: number, inner: Map<number, number>) {
  const wrap = torsoWrap(torso, halfWidth);
  if (!inner.size) return () => wrap;
  const least = SIDE.narrowest * torso.halfWidth;
  const room = [...inner].map(([row, x]) => ({ y: row * SIDE.row, half: Math.max(least, x - SIDE.gap) }));
  const wraps = new Map<number, ReturnType<typeof torsoWrap>>();
  return (y: number) => {
    let half = wrap.rx;
    for (const r of room) half = Math.min(half, r.half + SIDE.slope * Math.abs(y - r.y));
    if (half > wrap.rx - 1e-4) return wrap;
    const key = Math.round(half * 1e4);
    let w = wraps.get(key);
    if (!w) wraps.set(key, (w = ellipseWrap(half, depthFor(half, halfWidth))));
    return w;
  };
}

/** Half depth of the ellipse of that half width whose quarter perimeter is `quarter`. */
function depthFor(halfWidth: number, quarter: number): number {
  let lo = 0, hi = 2 * quarter;
  for (let i = 0; i < 40; i++) {
    const d = (lo + hi) / 2;
    if (quarterPerimeter(halfWidth, d) < quarter) lo = d;
    else hi = d;
  }
  return lo;
}

/**
 * Axis of the arm (shoulder → elbow → wrist) as a function of the distance s
 * from the shoulder joint, with a cross-section frame (up: outer side of the
 * arm, fwd: front) that turns smoothly around the elbow. Long sleeves follow
 * the forearm instead of continuing straight past the elbow.
 */
function armPath(shape: BodyShape, side: "L" | "R") {
  const j = shape.joints;
  const J = j[`upperarm01.${side}`], E = j[`lowerarm01.${side}`], W = j[`wrist.${side}`];
  const dA = norm(sub(E, J)), dB = norm(sub(W, E));
  const lenA = Math.hypot(...sub(E, J));
  const BEND = 0.05; // half-length of the elbow transition (m)
  const frameOf = (d: V3) => {
    const up = norm(sub([0, 1, 0], [d[0] * d[1], d[1] * d[1], d[2] * d[1]]));
    return { up, fwd: cross(d, up) };
  };
  // Same handedness all along the sleeve, chosen so that fwd faces the front.
  const flip = frameOf(dA).fwd[2] < 0 ? -1 : 1;
  return (s: number) => {
    const center: V3 = s <= lenA
      ? [J[0] + dA[0] * s, J[1] + dA[1] * s, J[2] + dA[2] * s]
      : [E[0] + dB[0] * (s - lenA), E[1] + dB[1] * (s - lenA), E[2] + dB[2] * (s - lenA)];
    const t = Math.min(1, Math.max(0, (s - lenA + BEND) / (2 * BEND)));
    const k = t * t * (3 - 2 * t);
    const d = norm([dA[0] + (dB[0] - dA[0]) * k, dA[1] + (dB[1] - dA[1]) * k, dA[2] + (dB[2] - dA[2]) * k]);
    const { up, fwd } = frameOf(d);
    return { center, up, fwd: [fwd[0] * flip, fwd[1] * flip, fwd[2] * flip] as V3 };
  };
}

/**
 * Initial 3D placement before sewing (like the "arrangement points" of a 3D
 * garment CAD), per garment kind. Lengths are preserved, so the fabric starts
 * unstretched.
 */
export function placeGarment(mesh: GarmentMesh, shape: BodyShape, torso: TorsoFrame, kind: GarmentKind, indices?: ArrayLike<number>): Float32Array {
  if (kind === "cape" || kind === "skirt") {
    const out = kind === "cape" ? placeCape(mesh, shape, torso) : placeSkirt(mesh, torso);
    placeBands(mesh, out);
    return out;
  }
  const out = placeTShirt(mesh, shape, torso);
  // Trousers, drafted from the waist or drawn from the shoulder line (lib/pattern/free.ts).
  if (mesh.zones.some(isLeg) && indices) placeLegs(mesh, out, lowerBody(shape, indices, torso), kind === "trousers" ? torso.waistY : torso.hpsY);
  placeCollar(mesh, out, torso);
  placeCuffs(mesh, out, shape);
  placeBands(mesh, out);
  return out;
}

/** How far apart two layers of a garment that lap over each other start (m): a buttoned front, the ends of a stand or of a cuff. */
const LAP = 0.008;

/** The range of x of a piece (m). */
function across(mesh: GarmentMesh, piece: number): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < mesh.piece.length; i++) if (mesh.piece[i] === piece) [lo, hi] = [Math.min(lo, mesh.rest[2 * i]), Math.max(hi, mesh.rest[2 * i])];
  return [lo, hi];
}

/**
 * Where a collar is put on (m): the height of the stand's neck edge from the shoulder line at the
 * back and at the front, its room round the neck, and how far over all the rest the collar waits.
 */
const COLLAR = { back: 0.02, front: -0.015, clear: 0.006, above: 0.01 };

/**
 * A shirt's collar (lib/pattern/shirt.ts): the stand upright round the neck, from the middle of
 * the back to its two ends at the front. The collar is sewn last (sim/model.ts LATE), and waits
 * above, turned down round the head: put on at once, it was in the way of the neckline, which has to
 * go under it to reach the stand. The crease between the two is their seam, which nothing holds flat.
 */
function placeCollar(mesh: GarmentMesh, out: Float32Array, torso: TorsoFrame) {
  const stands = mesh.zones.flatMap((z, p) => (z === "collarStand" ? [p] : [])), collars = mesh.zones.flatMap((z, p) => (z === "collar" ? [p] : []));
  const first = stands[0] ?? collars[0];
  if (first === undefined) return;
  const n = mesh.piece.length;
  // The ring goes from the centre back to the centre front along the edge the two are sewn by: as long as the collar's.
  let half = 0;
  for (let k = 0; k + 1 < mesh.seams.length; k += 2) {
    const [a, b] = [mesh.seams[k], mesh.seams[k + 1]];
    const [za, zb] = [mesh.zones[mesh.piece[a]], mesh.zones[mesh.piece[b]]];
    if ((za === "collar" && zb === "collarStand") || (za === "collarStand" && zb === "collar")) half = Math.max(half, Math.abs(mesh.rest[2 * a]), Math.abs(mesh.rest[2 * b]));
  }
  if (!half) half = Math.max(...across(mesh, first).map(Math.abs));
  const ring = torsoWrap({ ...torso, halfWidth: torso.neckHalfWidth, halfDepth: torso.neckHalfDepth }, half / 2, COLLAR.clear);
  // A neck too thick for the collar: laid out all round it all the same, the seams draw it in.
  const quarter = Math.max(half / 2, quarterPerimeter(ring.rx, ring.rz)), round = (2 * quarter) / half;
  // Angle from the back, by the length from the centre back; past the centre front, on along the ring.
  const angle = (s: number) => {
    const l = Math.abs(s) * round, a = l <= quarter ? ring.angleAt(l) : Math.PI - ring.angleAt(2 * quarter - l);
    return Math.sign(s) * a;
  };
  // The collar: above all the rest, round the head.
  let above = -Infinity, low = Infinity;
  for (let i = 0; i < n; i++) {
    const zone = mesh.zones[mesh.piece[i]];
    if (zone === "front" || zone === "back") above = Math.max(above, out[3 * i + 1]);
    else if (zone === "collarStand") above = Math.max(above, torso.hpsY + COLLAR.back + mesh.rest[2 * i + 1]);
    else if (zone === "collar") low = Math.min(low, mesh.rest[2 * i + 1]);
  }
  const headDepth = (torso.headFrontZ - torso.headBackZ) / 2, headZ = (torso.headFrontZ + torso.headBackZ) / 2;
  const hoop = torsoWrap({ ...torso, halfWidth: torso.headHalfWidth, halfDepth: headDepth }, half / 2), hoopQuarter = quarterPerimeter(hoop.rx, hoop.rz);
  const { ends } = lapping(mesh);
  for (let i = 0; i < n; i++) {
    const p = mesh.piece[i], zone = mesh.zones[p];
    if (zone === "collar") {
      const x = mesh.rest[2 * i], l = Math.abs(x), a = Math.sign(x) * (l <= hoopQuarter ? hoop.angleAt(l) : Math.PI - hoop.angleAt(2 * hoopQuarter - l));
      out[3 * i] = hoop.rx * Math.sin(a);
      out[3 * i + 1] = above + COLLAR.above + mesh.rest[2 * i + 1] - low;
      out[3 * i + 2] = headZ - hoop.rz * Math.cos(a);
      continue;
    }
    if (zone !== "collarStand") continue;
    const x = mesh.rest[2 * i], y = mesh.rest[2 * i + 1];
    // The end that laps over starts outside the other.
    const lap = ((ends.get(p) ?? 0) * (x / half) * LAP) / 2;
    // Leaning out, the end goes round a wider ring: as long as it is, it turns less.
    const mean = (ring.rx + ring.rz) / 2;
    const a = angle((x * mean) / (mean + lap));
    out[3 * i] = (ring.rx + lap) * Math.sin(a);
    out[3 * i + 1] = torso.hpsY + COLLAR.back + ((COLLAR.front - COLLAR.back) * (1 - Math.cos(a))) / 2 + y;
    out[3 * i + 2] = torso.neckCenterZ - (ring.rz + lap) * Math.cos(a);
  }
}

/** Cuffs (lib/pattern/shirt.ts): a tube round the forearm just under the sleeve, open where the cuff buttons. */
function placeCuffs(mesh: GarmentMesh, out: Float32Array, shape: BodyShape) {
  const small = shoulderScale(shape.joints);
  const { ends } = lapping(mesh);
  mesh.zones.forEach((zone, p) => {
    if (zone !== "cuffL" && zone !== "cuffR") return;
    const arm = armPath(shape, zone === "cuffL" ? "L" : "R");
    const [lo, hi] = across(mesh, p), radius = (hi - lo) / (2 * Math.PI), middle = (lo + hi) / 2;
    for (let i = 0; i < mesh.piece.length; i++) {
      if (mesh.piece[i] !== p) continue;
      const x = mesh.rest[2 * i], r = radius + ((ends.get(p) ?? 0) * ((x - middle) / (hi - lo)) * LAP);
      const { center, up, fwd } = arm(-0.03 * small - mesh.rest[2 * i + 1]);
      const c = Math.cos(x / radius) * r, sn = Math.sin(x / radius) * r;
      for (let a = 0; a < 3; a++) out[3 * i + a] = center[a] + up[a] * c + fwd[a] * sn;
    }
  });
}

/**
 * The bands an edge's finish adds (mesh.finishBands: a neckline's rib band), put on along the
 * edge they are sewn to, once the garment is placed: each point of a band where its seam puts it
 * on that edge, and up from there, away from the piece it is sewn to (out of a neckline, down
 * from a hem). Laid as long as the edge — the band is shorter: sewing draws it in, as a rib band
 * is stretched on —, where nothing else is: it starts where it will be sewn.
 */
export function placeBands(mesh: GarmentMesh, out: Float32Array) {
  const bands = mesh.finishBands;
  if (!bands?.some(Boolean)) return;
  const at = (v: number): V3 => [out[3 * v], out[3 * v + 1], out[3 * v + 2]];
  // Each sewn point of a band: the garment's point it is sewn to.
  const partner = new Map<number, number>();
  for (let k = 0; k + 1 < mesh.seams.length; k += 2) {
    const a = mesh.seams[k], b = mesh.seams[k + 1];
    const inA = bands[mesh.piece[a]], inB = bands[mesh.piece[b]];
    if (inA && !inB) partner.set(a, b);
    else if (inB && !inA) partner.set(b, a);
  }
  // The middle of each piece as placed: what a band stands away from.
  const sum = new Map<number, [number, number, number, number]>();
  for (let i = 0; i < out.length / 3; i++) {
    const c = sum.get(mesh.piece[i]) ?? [0, 0, 0, 0];
    c[0] += out[3 * i];
    c[1] += out[3 * i + 1];
    c[2] += out[3 * i + 2];
    c[3]++;
    sum.set(mesh.piece[i], c);
  }
  const middle = (p: number): V3 => {
    const c = sum.get(p)!;
    return [c[0] / c[3], c[1] / c[3], c[2] / c[3]];
  };
  for (let p = 0; p < bands.length; p++) {
    if (!bands[p]) continue;
    // Along the band's sewn edge (its x), where it is sewn and which way is away from the garment.
    const anchors: { x: number; pos: V3; away: V3 }[] = [];
    for (const [v, w] of partner) {
      if (mesh.piece[v] !== p) continue;
      const pos = at(w);
      anchors.push({ x: mesh.rest[2 * v], pos, away: norm(sub(pos, middle(mesh.piece[w]))) });
    }
    if (!anchors.length) continue;
    anchors.sort((a, b) => a.x - b.x);
    for (let i = 0; i < mesh.piece.length; i++) {
      if (mesh.piece[i] !== p) continue;
      const x = mesh.rest[2 * i], y = mesh.rest[2 * i + 1];
      let k = 0;
      while (k < anchors.length - 1 && anchors[k + 1].x < x) k++;
      const a = anchors[k], b = anchors[Math.min(k + 1, anchors.length - 1)];
      const t = b.x > a.x ? Math.min(1, Math.max(0, (x - a.x) / (b.x - a.x))) : 0;
      const away = norm([a.away[0] + (b.away[0] - a.away[0]) * t, a.away[1] + (b.away[1] - a.away[1]) * t, a.away[2] + (b.away[2] - a.away[2]) * t]);
      for (let c = 0; c < 3; c++) out[3 * i + c] = a.pos[c] + (b.pos[c] - a.pos[c]) * t + away[c] * y;
    }
  }
}

/**
 * T-shirt, and any top made of pieces worn on the trunk, on an arm or on the head (mesh.zones):
 * the pieces of the front and of the back wrapped on an elliptic cylinder around the torso,
 * those of an arm on a tube following it (a sleeve's underarm seam at the bottom) — each where
 * its own coordinates put it. Unstretched unless the garment is narrower than the body (e.g. a
 * tight sleeve). The halves of a hood stand flat in vertical planes on either side of the head,
 * as a cape's do (placeCape), face edge at the front: sewing closes them over the head and
 * brings their neck edges down to the neckline. The pieces of a drawn cape are laid flat round
 * the neck as placeCape lays the cape's, the hood just above them.
 */
function placeTShirt(mesh: GarmentMesh, shape: BodyShape, torso: TorsoFrame): Float32Array {
  const n = mesh.rest.length / 2;
  const out = new Float32Array(n * 3);
  const r = mesh.rest;

  // Per-piece half width of the flat pattern.
  const halfWidth = new Map<number, number>();
  for (let i = 0; i < n; i++) halfWidth.set(mesh.piece[i], Math.max(halfWidth.get(mesh.piece[i]) ?? 0, Math.abs(r[2 * i])));
  const panelHalfWidth = Math.max(
    ...[...halfWidth].filter(([p]) => mesh.zones[p] === "front" || mesh.zones[p] === "back").map(([, w]) => w),
    0.05,
  );
  const top = torso.hpsY + 0.02;
  const { over } = lapping(mesh);

  const arms = { armL: armPath(shape, "L"), armR: armPath(shape, "R") };
  // A dropped shoulder (an oversized t-shirt: lib/pattern/tshirt.ts dropShoulder) runs past
  // the shoulder point, where a set-in sleeve's cap starts, 5 cm outside the shoulder joint
  // (bodyMeasures.ts shoulderWidth): the sleeve starts as much further down the arm.
  let shoulderX = 0;
  for (const e of mesh.edges) if ((e.piece === "front" || e.piece === "front+") && e.edge === "shoulder+") for (const v of e.vertices) shoulderX = Math.max(shoulderX, Math.abs(r[2 * v]));
  // A child's shoulder point is nearer its joint, its sleeve cap shorter (bodyMeasures.ts shoulderScale).
  const small = shoulderScale(shape.joints);
  const sleeveStart = Math.max(0, shoulderX - (Math.abs(shape.joints["upperarm01.L"][0]) + 0.05 * small));
  const hoodX = torso.headHalfWidth + 0.025, faceZ = torso.headFrontZ + 0.01;
  // A cape's pieces: flat above the shoulders, and its hood from there.
  const laid = mesh.zones.some(isFlat) ? laidHeight(mesh, shape, torso, (i) => isFlat(mesh.zones[mesh.piece[i]])) : null;
  const hoodY = laid === null ? top : laid + 0.02;

  // The sleeves first: the trunk is laid between them.
  const inner = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const zone = mesh.zones[mesh.piece[i]];
    if (zone !== "armL" && zone !== "armR") continue;
    const o = 3 * i;
    const hw = halfWidth.get(mesh.piece[i])!;
    // Circumference = sleeve width, unless the arm is wider (tight sleeve).
    const radius = Math.max(hw / Math.PI, torso.upperArmRadius + 0.008);
    const along = -0.03 * small - r[2 * i + 1] + sleeveStart;
    // Drawn aside from the trunk, along the upper arm, by the room there is round it.
    const aside = Math.max(0, radius - torso.upperArmRadius - SIDE.arm) * Math.min(1, Math.max(0, (SIDE.free - along / small) / SIDE.fade));
    const phi = r[2 * i] / radius;
    const { center, up, fwd } = arms[zone](along);
    const c = Math.cos(phi) * radius + aside, sn = Math.sin(phi) * radius;
    for (let a = 0; a < 3; a++) out[o + a] = center[a] + up[a] * c + fwd[a] * sn;
    const row = Math.round(out[o + 1] / SIDE.row);
    inner.set(row, Math.min(inner.get(row) ?? Infinity, Math.abs(out[o])));
  }
  const wrapAt = trunkWraps(torso, panelHalfWidth, inner);

  for (let i = 0; i < n; i++) {
    const zone = mesh.zones[mesh.piece[i]];
    const x = r[2 * i], y = r[2 * i + 1];
    const o = 3 * i;
    if (zone === "front" || zone === "back") {
      const wrap = wrapAt(top + y);
      const theta = wrap.angleAt(x), lap = over.has(mesh.piece[i]) ? LAP : 0;
      out[o] = (wrap.rx + lap) * Math.sin(theta);
      out[o + 1] = top + y;
      out[o + 2] = torso.centerZ + (zone === "front" ? 1 : -1) * (wrap.rz + lap) * Math.cos(theta);
    } else if (isHood(zone)) {
      out[o] = zone === "hoodL" ? hoodX : -hoodX;
      out[o + 1] = hoodY + y;
      out[o + 2] = faceZ - Math.abs(x);
    } else if (isFlat(zone)) {
      out[o] = x;
      out[o + 1] = laid!;
      out[o + 2] = torso.neckCenterZ + (zone === "capeBack" ? y : -y);
    } else if (isDoubled(zone)) {
      // A collar, a cuff: placeCollar, placeCuffs.
    } else if (isLeg(zone)) {
      // Trousers: placeLegs, once every piece is placed.
    }
    // A sleeve: placed above.
  }
  return out;
}

/**
 * Second step of the placement, once the body's distance field is there to tell its inside
 * from its outside (prepare.ts builds it around the garment as placeGarment leaves it).
 *
 * A cape is laid flat above everything it could cut through, which puts it level with the
 * chin: left there, its neckline came down onto the jaw and stayed hooked on the chin, the
 * hood pulled over the face — a neckline is shorter than the way round chin and nape. It is
 * worn round the neck, under the chin: the disc is brought down to the height, from just above
 * the shoulder line, where the fewest of its points start inside the body (the lowest of them;
 * a few always do, by a few millimetres: the throat is not as round as the neckline), and the
 * hood comes down with it.
 * Told by the zones of the pieces (mesh.zones): a drawn cape is seated like the catalogue's,
 * and a garment with nothing laid on the shoulders is left where it is.
 */
export function seatGarment(mesh: GarmentMesh, placed: Float32Array, torso: TorsoFrame, body: { sample(x: number, y: number, z: number): number }) {
  const n = placed.length / 3;
  // The cape's pieces, and what comes down with them (its hood) — a drawn cape's are told by their zones.
  const disc: number[] = [], worn: number[] = [];
  for (let i = 0; i < n; i++) {
    const zone = mesh.zones[mesh.piece[i]];
    if (isFlat(zone)) disc.push(3 * i);
    if (isFlat(zone) || isHood(zone)) worn.push(3 * i);
  }
  if (!disc.length) return;
  const laid = placed[disc[0] + 1];
  let seat = laid, fewest = Infinity;
  for (let y = torso.hpsY + CAPE_SEAT.lowest; y < laid; y += CAPE_SEAT.step) {
    let inside = 0;
    for (const o of disc) if (body.sample(placed[o], y, placed[o + 2]) < 0) inside++;
    if (inside < fewest) [fewest, seat] = [inside, y];
  }
  for (const o of worn) placed[o + 1] += seat - laid;
}

/** Heights tried for the disc of a cape (seatGarment): from `lowest` above the HPS up to where it is laid, every `step` (m). */
const CAPE_SEAT = { lowest: 0.005, step: 0.005 };

/**
 * The height a cape's pieces are laid flat at: above every point of the body under them near
 * the neck (shoulders, trapezius), the head excluded (chin and skull are higher up, but inside
 * or above the hood). `ring` tells the vertices that go round the neck: the nearest to the
 * neck's axis gives the neckline's radius.
 */
function laidHeight(mesh: GarmentMesh, shape: BodyShape, torso: TorsoFrame, ring: (vertex: number) => boolean): number {
  const r = mesh.rest;
  let r1 = Infinity;
  for (let i = 0; i < r.length / 2; i++) if (ring(i)) r1 = Math.min(r1, Math.hypot(r[2 * i], r[2 * i + 1]));
  let top = torso.hpsY;
  const p = shape.positions;
  for (let v = 0; v < p.length; v += 3) {
    const d = Math.hypot(p[v], p[v + 2] - torso.neckCenterZ);
    if (d > r1 - 0.01 && d < 0.45 && p[v + 1] < torso.hpsY + 0.05) top = Math.max(top, p[v + 1]);
  }
  return top + 0.015;
}

/**
 * Cape (lib/pattern/cape.ts): the full circle is flat, so it is laid horizontally
 * around the neck, above the highest point of the body under it bar the head (seatGarment
 * then brings it down round the neck), with no distortion: the circle's centre (pattern
 * origin) on the neck axis, the back towards −z, the fronts towards +z. Gravity drapes it
 * once sewn. The hood halves stand in vertical planes on either side of the head, face edge
 * at the front: sewing closes the back seam over the head and joins the neck edge to the cape.
 */
function placeCape(mesh: GarmentMesh, shape: BodyShape, torso: TorsoFrame): Float32Array {
  const n = mesh.rest.length / 2;
  const out = new Float32Array(n * 3);
  const r = mesh.rest;
  const backIdx = mesh.pieceIds.indexOf("back");

  const z0 = torso.neckCenterZ;
  const capeY = laidHeight(mesh, shape, torso, (i) => mesh.piece[i] === backIdx);

  const hx = torso.headHalfWidth + 0.025;
  const hoodY = capeY + 0.02;
  const faceZ = torso.headFrontZ + 0.01;

  for (let i = 0; i < n; i++) {
    const id = mesh.pieceIds[mesh.piece[i]];
    const x = r[2 * i], y = r[2 * i + 1];
    const o = 3 * i;
    if (id === "back") {
      out[o] = x; out[o + 1] = capeY; out[o + 2] = z0 + y;
    } else if (id === "front+" || id === "front-") {
      out[o] = x; out[o + 1] = capeY; out[o + 2] = z0 - y;
    } else {
      // hood+: u = x ≥ 0 (towards the back); hood-: its mirror image, u = −x.
      const left = id === "hood+";
      out[o] = left ? hx : -hx;
      out[o + 1] = hoodY + y;
      out[o + 2] = faceZ - Math.abs(x);
    }
  }
  return out;
}

/**
 * Skirt (lib/pattern/skirt.ts): each horizontal row of the panels (pattern y =
 * height below the waist) is wrapped on an ellipse around the body section at that
 * height (legs together below the crotch), its quarter perimeter equal to the
 * row's half width — the waist hugs the waist, the flare stands off the legs. The
 * slope of an A-line is small: rows to ellipses stretches the fabric by ~2 %.
 */
function placeSkirt(mesh: GarmentMesh, torso: TorsoFrame): Float32Array {
  const n = mesh.rest.length / 2;
  const out = new Float32Array(n * 3);
  const r = mesh.rest;
  const sections = torso.lowerSections;
  const sectionAt = (y: number) => {
    const k = Math.min(sections.length - 1, Math.max(0, Math.round((torso.waistY - y) / 0.02)));
    return sections[k];
  };

  // Half width of each 1 cm row of each panel.
  const ROW = 0.01;
  const rowKey = (p: number, y: number) => p * 100000 + Math.round(-y / ROW);
  const half = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const k = rowKey(mesh.piece[i], r[2 * i + 1]);
    half.set(k, Math.max(half.get(k) ?? 0, Math.abs(r[2 * i])));
  }
  // Wrap per row (both panels share the side seam: use the wider of the two, so it closes).
  const wraps = new Map<number, ReturnType<typeof torsoWrap> & { cz: number }>();
  const wrapFor = (y: number) => {
    const key = Math.round(-y / ROW);
    let w = wraps.get(key);
    if (!w) {
      const s = sectionAt(torso.waistY + y);
      let hw = 0;
      for (let p = 0; p < mesh.pieceIds.length; p++) hw = Math.max(hw, half.get(p * 100000 + key) ?? 0);
      const frame = { ...torso, halfWidth: s.halfWidth, halfDepth: (s.zMax - s.zMin) / 2 };
      w = { ...torsoWrap(frame, Math.max(hw, 0.01)), cz: (s.zMax + s.zMin) / 2 };
      wraps.set(key, w);
    }
    return w;
  };

  for (let i = 0; i < n; i++) {
    const id = mesh.pieceIds[mesh.piece[i]];
    const x = r[2 * i], y = r[2 * i + 1];
    const w = wrapFor(y);
    const theta = w.angleAt(x);
    const o = 3 * i;
    out[o] = w.rx * Math.sin(theta);
    out[o + 1] = torso.waistY + y;
    out[o + 2] = w.cz + (id === "front" ? 1 : -1) * w.rz * Math.cos(theta);
  }
  return out;
}

// --- Trousers -----------------------------------------------------------------------------

/** Height of the slices the lower body is told by (m). */
const SLICE = 0.01;
/** How far from a leg's axis (m) a section of the body is still that leg's — a hand hanging beside the thigh is further. */
const LEG_REACH = 0.11;

/**
 * Where the legs part, as the cloth goes down (m): above `above` over the crotch it is wrapped
 * round the hips as a skirt is, below `below` under it round each leg, and in between from the
 * one to the other — so that the cloth starts unstretched across the crotch, where the two are
 * nothing alike.
 */
const PART = { above: 0.06, below: 0.04 };
/** The lowest a leg is measured: above the ankle (m) — lower, the foot makes it a boot. */
const ANKLE_ROOM = 0.05;
/** The least distance from the mid-plane (m) the cloth of a leg starts at, where the thighs touch: the two legs' cloth must not start crossed. */
const LEG_GAP = 0.004;
/** How far into a piece from its top and its bottom (m) the rows are that say where it goes across, and how far past its ring's ends (rad) a corner may go. */
const EDGE_ROWS = 0.03;
const BEYOND = 0.6;
/** How far off the hips (m), beyond the least clearance, the cloth may start where the ring is open at its inner end (above the crotch): the rest of a row goes past that end. */
const STAND_OFF = 0.02;

/** One side of the lower body in a slice: how far it reaches from the mid-plane (u = |x|) and from back to front (m). */
interface Extent {
  uMin: number;
  uMax: number;
  zMin: number;
  zMax: number;
}

type Side = "L" | "R";

/**
 * The lower body of the body as it stands, slice by slice (cut through its triangles), each
 * side of the mid-plane: above the crotch a half of the hips — the section that straddles the
 * mid-plane —, below it a leg — the section round that leg's axis (hip, knee, ankle joints), not
 * a hand hanging beside it.
 */
function lowerBody(shape: BodyShape, indices: ArrayLike<number>, torso: TorsoFrame) {
  const top = torso.waistY + 0.04;
  const count = Math.max(1, Math.ceil((top - torso.floorY) / SLICE) + 1);
  const slicer = new MeshSlicer(shape.positions, indices);
  const j = shape.joints;
  const axis = (side: Side, y: number) => {
    const hip = j[`upperleg01.${side}`], knee = j[`lowerleg01.${side}`], ankle = j[`foot.${side}`];
    const [p, q] = y > knee[1] ? [hip, knee] : [knee, ankle];
    const t = Math.min(1, Math.max(0, (y - p[1]) / (q[1] - p[1] || 1)));
    return p[0] + (q[0] - p[0]) * t;
  };
  const slices = { L: [] as (Extent | null)[], R: [] as (Extent | null)[] };
  for (let k = 0; k < count; k++) {
    const y = top - k * SLICE;
    const found: Record<Side, Extent | null> = { L: null, R: null };
    const grow = (side: Side, u0: number, u1: number, z0: number, z1: number) => {
      const e = (found[side] ??= { uMin: Infinity, uMax: -Infinity, zMin: Infinity, zMax: -Infinity });
      e.uMin = Math.min(e.uMin, u0);
      e.uMax = Math.max(e.uMax, u1);
      e.zMin = Math.min(e.zMin, z0);
      e.zMax = Math.max(e.zMax, z1);
    };
    for (const loop of slicer.horizontal(y)) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, cx = 0;
      for (const [x, z] of loop.pts) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x);
        z0 = Math.min(z0, z); z1 = Math.max(z1, z);
        cx += x / loop.pts.length;
      }
      if (x0 < 0 && x1 > 0) {
        // The trunk: half of it on either side.
        grow("L", 0, x1, z0, z1);
        grow("R", 0, -x0, z0, z1);
      } else
        for (const side of ["L", "R"] as const)
          if (Math.abs(cx - axis(side, y)) < LEG_REACH) grow(side, side === "L" ? x0 : -x1, side === "L" ? x1 : -x0, z0, z1);
    }
    slices.L.push(found.L);
    slices.R.push(found.R);
  }
  const lowest = torso.floorY + ANKLE_ROOM;
  /** The slice nearest to height y that the body is in. */
  const at = (side: Side, y: number): Extent => {
    const k0 = Math.min(count - 1, Math.max(0, Math.round((top - Math.max(lowest, Math.min(top, y))) / SLICE)));
    for (let d = 0; d < count; d++)
      for (const k of [k0 - d, k0 + d]) if (slices[side][k]) return slices[side][k]!;
    return { uMin: 0, uMax: 0.15, zMin: torso.centerZ - 0.1, zMax: torso.centerZ + 0.1 };
  };
  return { at, crotchY: torso.crotchY };
}

/** An ellipse round a part of the body, in a slice (u across, from the mid-plane on its side; z front to back), and the angle the cloth starts from. */
interface Ring {
  cu: number;
  cz: number;
  a: number;
  b: number;
  /** Angle of the inner end (rad, from the front, towards the side): 0 the centre front (hips), −π/2 the inside of the leg. */
  inner: number;
}

/**
 * The ring a quarter of trousers is wrapped on at height y (m): a quarter of an ellipse round
 * the hips — from the centre front (or back) to the side — above the crotch, a half round the
 * leg — from its inside to its outside — below it, one turning into the other across the crotch.
 */
function legRing(body: ReturnType<typeof lowerBody>, side: Side, y: number): Ring {
  const hips = body.at(side, Math.max(y, body.crotchY + 0.01));
  const leg = body.at(side, Math.min(y, body.crotchY - 0.02));
  const t = Math.min(1, Math.max(0, (body.crotchY + PART.above - y) / (PART.above + PART.below)));
  const w = t * t * (3 - 2 * t);
  const mix = (p: number, q: number) => p + (q - p) * w;
  const inner = -w * (Math.PI / 2);
  // The ring's outer and inner ends go from the hips' to the leg's — the outer from the side of
  // the hips to the outside of the thigh, the inner from the centre line to the inside of the
  // thigh —, the ellipse through them. (Its centre and width mixed instead, the ring stood out
  // past the side of the hips across the crotch, by up to 8 cm: a puff below the hip once draped.)
  const outer = mix(hips.uMax, leg.uMax), from = mix(0, leg.uMin);
  const a = (outer - from) / (1 - Math.sin(inner));
  return {
    cu: outer - a,
    cz: mix((hips.zMin + hips.zMax) / 2, (leg.zMin + leg.zMax) / 2),
    a,
    b: mix((hips.zMax - hips.zMin) / 2, (leg.zMax - leg.zMin) / 2),
    inner,
  };
}

/**
 * The ring standing `d` off the body, as a table of the arc length (m) from its inner end,
 * every `N`th of its angle; `beyond` (rad) more on either side, for cloth that goes past its
 * ends (the corners of a piece): `start` is the arc length at the inner end, `length` from there
 * to the outer one.
 */
function ringArc(r: Ring, d: number, N = 64, beyond = 0) {
  const arc = new Float64Array(N + 1);
  const from = r.inner - beyond, to = Math.PI / 2 + beyond;
  const at = (k: number) => from + ((to - from) * k) / N;
  for (let k = 1; k <= N; k++) {
    const p = at(k - 1), q = at(k);
    arc[k] = arc[k - 1] + Math.hypot((r.a + d) * (Math.sin(q) - Math.sin(p)), (r.b + d) * (Math.cos(q) - Math.cos(p)));
  }
  const share = beyond / (to - from);
  const start = arc[Math.round(share * N)];
  return { arc, at, start, length: arc[N - Math.round(share * N)] - start };
}

/**
 * Trousers (lib/pattern/trousers.ts, or drawn: the leg zones of lib/pattern/free.ts): each
 * horizontal row of a quarter — the front or the back of a leg — wrapped on its ring at that
 * height (legRing), standing off the body as far as makes the ring as long as the widest of
 * the row's front and back (so that the side seams and the inseams meet), the row centred on
 * the ring. `origin`: the height the pieces' y = 0 is at (m).
 */
function placeLegs(mesh: GarmentMesh, out: Float32Array, body: ReturnType<typeof lowerBody>, origin: number) {
  const n = mesh.rest.length / 2;
  const r = mesh.rest;
  const ROW = 0.01;
  const sideOf = (zone: Zone): Side => (zone === "legFrontL" || zone === "legBackL" ? "L" : "R");
  const frontOf = (zone: Zone) => zone === "legFrontL" || zone === "legFrontR";
  // Each piece's outline (m), to tell where it goes across at a height: the mesh's rows are too sparse for it.
  const outlines = mesh.pieceIds.map((id) => {
    const loop: number[] = [];
    for (const e of mesh.edges) if (e.piece === id) loop.push(...Array.from(e.vertices).slice(0, -1));
    return loop.map((v) => [r[2 * v], r[2 * v + 1]] as [number, number]);
  });
  /** From where to where a piece goes across at height y (u, from the mid-plane on its side): the stretch of it that holds `u` (the widest when left out). */
  /**
   * How a piece goes across at height y (u, from the mid-plane on its side): from where to where,
   * how much cloth there is on the way — a dart's V cut in it is not cloth —, and how much of it
   * comes before a point. The cloth is wrapped as it is once sewn: a dart's two legs come
   * together on the ring, closed before the garment is sewn.
   */
  const across = (piece: number, sign: number, y: number) => {
    const pts = outlines[piece], xs: number[] = [];
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k], q = pts[(k + 1) % pts.length];
      if (p[1] <= y !== q[1] <= y) xs.push(sign * (p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0])));
    }
    xs.sort((p, q) => p - q);
    const runs: [number, number][] = [];
    for (let k = 0; k + 1 < xs.length; k += 2) runs.push([xs[k], xs[k + 1]]);
    const cloth = runs.reduce((sum, [a, b]) => sum + b - a, 0);
    // Past either end (a corner, read on a row further in): on in a straight line.
    const before = (u: number) => {
      if (!runs.length) return 0;
      const first = runs[0][0], last = runs[runs.length - 1][1];
      if (u <= first) return u - first;
      if (u >= last) return cloth + u - last;
      return runs.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, u) - a), 0);
    };
    return { cloth, before };
  };
  const rowOf = (i: number) => Math.round(-r[2 * i + 1] / ROW);
  // Each piece's height: its top and bottom rows are slivers (a corner) that say nothing of where the piece goes across.
  const spans = outlines.map((pts) => [Math.min(...pts.map((q) => q[1])) + EDGE_ROWS, Math.max(...pts.map((q) => q[1])) - EDGE_ROWS]);
  // The widest of a side's pieces at a row's height, front or back: what its ring must be as long as.
  const widest = new Map<string, number>();
  const widthAt = (side: Side, k: number) => {
    const id = `${side}:${k}`;
    if (!widest.has(id)) {
      // The widest front and the widest back: the ring is as long as the two of them on average,
      // so that the cloth goes round the leg as long as it is (sized on the wider back, the front
      // too stood off the thigh). The narrower one leaves a little gap at either seam, the wider
      // goes a little past the ring's ends: sewing closes it.
      const w = { front: 0, back: 0 };
      mesh.zones.forEach((zone, p) => {
        if (!isLeg(zone) || sideOf(zone) !== side) return;
        const face = frontOf(zone) ? "front" : "back";
        w[face] = Math.max(w[face], across(p, side === "L" ? 1 : -1, -k * ROW).cloth);
      });
      widest.set(id, w.front && w.back ? (w.front + w.back) / 2 : Math.max(w.front, w.back));
    }
    return widest.get(id)!;
  };
  const rings = new Map<string, { ring: Ring; d: number; table: ReturnType<typeof ringArc> }>();
  const ringFor = (side: Side, k: number) => {
    const id = `${side}:${k}`;
    let found = rings.get(id);
    if (!found) {
      const ring = legRing(body, side, origin - k * ROW);
      const width = widthAt(side, k);
      let lo = MIN_CLEARANCE, hi = 0.4;
      for (let it = 0; it < 40; it++) {
        const d = (lo + hi) / 2;
        if (ringArc(ring, d, 32).length < width) lo = d;
        else hi = d;
      }
      // Round the hips and across the crotch, the ring is open at its inner end: what a row has
      // more than the ring there (the crotch's extension) goes on past that end, towards and under
      // the crotch, as it is worn — not round the side of the hips, where it stood off by up to
      // 8 cm and stayed there as a puff below the hip once draped.
      const parted = (-ring.inner * 2) / Math.PI;
      lo = Math.min(lo, MIN_CLEARANCE + STAND_OFF / Math.max(1e-3, 1 - parted));
      // Kept off the other leg's cloth, where the thighs touch: the inner end, once the legs part, off the mid-plane.
      ring.cu += Math.max(0, LEG_GAP * parted - (ring.cu + (ring.a + lo) * Math.sin(ring.inner)));
      found = { ring, d: lo, table: ringArc(ring, lo, 96, BEYOND) };
      rings.set(id, found);
    }
    return found;
  };
  for (let i = 0; i < n; i++) {
    const zone = mesh.zones[mesh.piece[i]];
    if (!isLeg(zone)) continue;
    const side = sideOf(zone), sign = side === "L" ? 1 : -1;
    const k = rowOf(i);
    const [low, high] = spans[mesh.piece[i]];
    const row = across(mesh.piece[i], sign, Math.min(high, Math.max(low, r[2 * i + 1])));
    const { ring, d, table } = ringFor(side, k);
    const N = table.arc.length - 1;
    // Along the ring, the row centred on it — or, longer than the ring, its side on the ring's
    // outer end and the rest past the inner one.
    const w = row.cloth;
    const s = Math.min(table.arc[N], Math.max(0, table.start + (w > table.length ? table.length - w : (table.length - w) / 2) + row.before(sign * r[2 * i])));
    let j = 1;
    while (j < N && table.arc[j] < s) j++;
    const f = (s - table.arc[j - 1]) / (table.arc[j] - table.arc[j - 1] || 1);
    const phi = table.at(j - 1 + f);
    const o = 3 * i;
    out[o] = sign * (ring.cu + (ring.a + d) * Math.sin(phi));
    out[o + 1] = origin + r[2 * i + 1];
    out[o + 2] = ring.cz + (frontOf(zone) ? 1 : -1) * (ring.b + d) * Math.cos(phi);
  }
}
