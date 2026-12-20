import { dogMeasures, type DogBuild, type DogMeasures } from "./sizes";

/**
 * The dog mannequin: a body built from a dog's measures (sizes.ts), not a scanned or licensed
 * model — none that is both parametric and free to publish exists (SMAL, the Max Planck model,
 * may not be shared with third parties).
 *
 * The body is a signed distance function (a torso swept along the back with elliptical
 * sections, a neck, a head with its muzzle and ears, four legs and a tail, blended together),
 * turned into one closed mesh by surface nets — one skin, as the collisions need
 * (lib/sim/bodySdf.ts). The girths are then measured on the mesh as a tape would (the convex
 * hull of a cut, so across the hollows) and the body rebuilt until they are the asked ones.
 *
 * Frame: meters, y up, the dog facing +z, the floor at y = 0, the base of its tail at
 * z = −back/2 and its withers at z = +back/2: its feet stand round the origin, on the plinth.
 */

export interface DogBody {
  measures: DogMeasures;
  /** Girth corrections the mesh was built with (dogShape): the same body, without its mesh. */
  scales: DogScales;
  /** xyz, meters. */
  positions: Float32Array;
  /** Vertex normals (outward). */
  normals: Float32Array;
  indices: Uint32Array;
  /** Landmarks (m), by label: where garments are placed and measured. */
  joints: Record<string, [number, number, number]>;
  /** Girths measured on the mesh (cm), to check against `measures`. */
  measured: { chest: number; waist: number; neck: number; height: number };
}

type V3 = [number, number, number];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Polynomial smooth minimum (blend radius k). */
function smin(a: number, b: number, k: number) {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return lerp(b, a, h) - k * h * (1 - h);
}

/** Round cone between a (radius r1) and b (radius r2) (Quilez). */
function roundCone(p: V3, a: V3, b: V3, r1: number, r2: number) {
  const ba = sub(b, a);
  const l2 = dot(ba, ba);
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  const pa = sub(p, a);
  const y = dot(pa, ba);
  const z = y - l2;
  const w = add([pa[0] * l2, pa[1] * l2, pa[2] * l2], ba, -y);
  const x2 = dot(w, w);
  const y2 = y * y * l2;
  const z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

/** Approximate distance to an axis-aligned ellipsoid (Quilez). */
function ellipsoid(p: V3, c: V3, r: V3) {
  const q = sub(p, c);
  const k0 = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]);
  const k1 = Math.hypot(q[0] / (r[0] * r[0]), q[1] / (r[1] * r[1]), q[2] / (r[2] * r[2]));
  return k1 === 0 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
}

/** Perimeter of an ellipse of half axes 1 and `aspect` (Ramanujan). */
export function ellipsePerimeter(aspect: number) {
  const h = ((1 - aspect) / (1 + aspect)) ** 2;
  return Math.PI * (1 + aspect) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
}

/** Piecewise-linear profile through (u, value) keys. */
function profile(keys: [number, number][], u: number) {
  if (u <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++)
    if (u <= keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], (u - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
  return keys[keys.length - 1][1];
}

/** Where along the back (u: 0 at the withers, 1 at the base of the tail) the girths are taken. */
export const U_FRONT = -0.16;
export const U_FRONT_LEG = 0.1;
export const U_CHEST = 0.3;
export const U_WAIST = 0.66;
export const U_HIND_LEG = 0.9;
export const U_BACK = 1.06;
/** Radius of a front leg at its top and at the paw, over the chest girth. */
export const FRONT_LEG_R = [0.04, 0.026];

/** Girth of the torso along the back (u, as above), from the chest and waist girths. */
function girthKeys(C: number, W: number): [number, number][] {
  const hips = lerp(W, C, 0.4);
  return [
    [U_FRONT, 0.82 * C],
    [U_FRONT_LEG, 0.97 * C],
    [U_CHEST, C],
    [lerp(U_CHEST, U_WAIST, 0.5), lerp(C, W, 0.55)],
    [U_WAIST, W],
    [U_HIND_LEG, hips],
    [U_BACK, 0.9 * hips],
  ];
}

/** Girth of the dog's torso (cm) at u along its back, as its measures tell it: what a garment is drafted on (lib/pattern/dog.ts). */
export const torsoGirth = (m: DogMeasures, u: number) => profile(girthKeys(m.chest, m.waist), u);
/** Length of the rounded ends of the torso, in u. */
const CAP = 0.12;

export interface DogScales {
  chest: number;
  waist: number;
  neck: number;
}
type Scales = DogScales;

/**
 * The body's distance function and its landmarks (m), for its mesh, for placing a garment on it
 * (lib/garment/placeDog.ts) and for its girth corrections.
 */
export function dogShape(m: DogMeasures, s: Scales) {
  const cm = 0.01;
  const B = m.back * cm;
  const H = m.height * cm;
  const C = m.chest * cm * s.chest;
  const W = m.waist * cm * s.waist;
  const r = m.chestAspect;
  const girth = girthKeys(C, W);
  const aspect: [number, number][] = [
    [U_FRONT, r],
    [U_CHEST, r],
    [U_WAIST, lerp(r, 1, 0.5)],
    [U_HIND_LEG, 1],
  ];
  // The top line: the withers at H, the croup a little lower.
  const top = (u: number) => H * lerp(1, 0.96, clamp(u, 0, 1));
  // Centred on the plinth (the cloth's floor round the origin, lib/sim/model.ts PLINTH).
  const zOf = (u: number) => B * (0.5 - u);
  const uOf = (z: number) => 0.5 - z / B;
  /** Half width, half depth and centre height of the torso's section at u (unrounded). */
  const section = (u: number) => {
    const asp = profile(aspect, u);
    const a = profile(girth, u) / ellipsePerimeter(asp);
    const b = a * asp;
    return { a, b, cy: top(u) - b };
  };
  const torso = (p: V3) => {
    const u = clamp(uOf(p[2]), U_FRONT, U_BACK);
    const { a, b } = section(u);
    // Rounded ends: the section shrinks as an ellipsoid's over the last CAP of each end.
    let f = 1;
    if (u < U_FRONT + CAP) f = Math.sqrt(Math.max(0, 1 - ((U_FRONT + CAP - u) / CAP) ** 2));
    else if (u > U_BACK - CAP) f = Math.sqrt(Math.max(0, 1 - ((u - (U_BACK - CAP)) / CAP) ** 2));
    const aa = Math.max(a * f, 1e-4);
    const bb = Math.max(b * f, 1e-4);
    // Sections shrink from the top line down, as a dog's front and rump do.
    const cyy = top(u) - bb;
    const rho = Math.hypot(p[0] / aa, (p[1] - cyy) / bb);
    const d = (rho - 1) * Math.min(aa, bb);
    const zOut = Math.max(zOf(U_BACK) - p[2], p[2] - zOf(U_FRONT), 0);
    return zOut > 0 ? Math.hypot(Math.max(d, 0), zOut) + 1e-4 : d;
  };

  // Neck: a tube rising forward from the withers.
  const rn = (m.neck * cm * s.neck) / (2 * Math.PI);
  const front = section(0);
  const neckBase: V3 = [0, H - front.b * 0.55, zOf(0.02)];
  const neckDir: V3 = [0, Math.sin((55 * Math.PI) / 180), Math.cos((55 * Math.PI) / 180)];
  const neckLen = Math.max(0.4 * B, 3 * rn) * (m.chestAspect < 1 ? 0.65 : 1);
  const neckTop = add(neckBase, neckDir, neckLen);
  // Head: the skull, the muzzle forward and a little down, floppy ears.
  const R = rn * 1.4;
  const skull = add(neckTop, neckDir, 0.35 * R);
  const muzzleBase = add(skull, [0, -0.3 * R, 0.55 * R]);
  const muzzleTip = add(muzzleBase, [0, -0.15 * R * m.muzzle, Math.max(0.25, m.muzzle) * R]);
  // Legs: front ones straight under the shoulder, hind ones bent at the stifle and the hock.
  const leg = (u: number) => section(u);
  const fl = leg(U_FRONT_LEG);
  const hl = leg(U_HIND_LEG);
  const paw = 0.026 * C + 0.004;
  const frontTop = (side: number): V3 => [side * fl.a * 0.6, fl.cy - fl.b * 0.15, zOf(U_FRONT_LEG)];
  const frontFoot = (side: number): V3 => [side * fl.a * 0.55, paw, zOf(U_FRONT_LEG) + 0.03 * B];
  const hindTop = (side: number): V3 => [side * hl.a * 0.55, hl.cy, zOf(U_HIND_LEG)];
  const stifle = (side: number): V3 => [side * hl.a * 0.6, Math.max(0.5 * hl.cy, 2.5 * paw), zOf(U_HIND_LEG) + 0.07 * B];
  const hock = (side: number): V3 => [side * hl.a * 0.55, Math.max(0.24 * H, 2 * paw), zOf(U_HIND_LEG) - 0.06 * B];
  const hindFoot = (side: number): V3 => [side * hl.a * 0.55, paw, zOf(U_HIND_LEG) - 0.03 * B];
  const tailBase: V3 = [0, top(1) - 0.1 * hl.b, zOf(1)];
  const tailTip = add(tailBase, [0, 0.45 * B * 0.5, -0.45 * B * 0.87]);
  const k = 0.022 * C;

  const sdf = (p: V3) => {
    let d = torso(p);
    d = smin(d, roundCone(p, neckBase, neckTop, rn, rn * 0.9), k);
    d = smin(d, ellipsoid(p, skull, [0.95 * R, 0.9 * R, 1.05 * R]), 0.6 * k);
    d = smin(d, roundCone(p, muzzleBase, muzzleTip, 0.55 * R, 0.38 * R), 0.5 * k);
    for (const side of [-1, 1]) {
      d = smin(d, ellipsoid(p, add(skull, [side * 0.85 * R, -0.15 * R, -0.15 * R]), [0.16 * R, 0.75 * R, 0.5 * R]), 0.3 * k);
      d = smin(d, roundCone(p, frontTop(side), frontFoot(side), FRONT_LEG_R[0] * C, FRONT_LEG_R[1] * C), k);
      d = smin(d, ellipsoid(p, add(frontFoot(side), [0, 0, 0.5 * paw]), [1.2 * paw, paw, 1.6 * paw]), 0.3 * k);
      d = smin(d, roundCone(p, hindTop(side), stifle(side), 0.075 * C, 0.045 * C), k);
      d = smin(d, roundCone(p, stifle(side), hock(side), 0.045 * C, 0.03 * C), 0.5 * k);
      d = smin(d, roundCone(p, hock(side), hindFoot(side), 0.03 * C, 0.028 * C), 0.5 * k);
      d = smin(d, ellipsoid(p, add(hindFoot(side), [0, 0, 0.5 * paw]), [1.2 * paw, paw, 1.6 * paw]), 0.3 * k);
    }
    d = smin(d, roundCone(p, tailBase, tailTip, 0.03 * C, 0.01 * C), 0.5 * k);
    return d;
  };

  const joints: Record<string, V3> = {
    withers: [0, top(0), zOf(0)],
    tailBase,
    chest: [0, section(U_CHEST).cy, zOf(U_CHEST)],
    waist: [0, section(U_WAIST).cy, zOf(U_WAIST)],
    neckBase,
    neckTop,
    head: skull,
    nose: muzzleTip,
    frontLegL: frontTop(1),
    frontLegR: frontTop(-1),
    frontFootL: frontFoot(1),
    frontFootR: frontFoot(-1),
    hindLegL: hindTop(1),
    hindLegR: hindTop(-1),
    hindFootL: hindFoot(1),
    hindFootR: hindFoot(-1),
  };
  // Room round everything, the head's size following the neck's and not the chest's: the mesh
  // must not touch the box (surface nets leaves its outermost cells open).
  const pad = 0.05 * C + 0.6 * R + 0.01;
  const halfWidth = Math.max(section(U_CHEST).a, hl.a, R);
  const bounds: { min: V3; max: V3 } = {
    min: [-(halfWidth + pad), -0.03, Math.min(tailTip[2], zOf(1)) - pad],
    max: [halfWidth + pad, Math.max(H, skull[1] + R, tailTip[1]) + pad, Math.max(muzzleTip[2], skull[2] + R, zOf(U_FRONT)) + pad],
  };
  return { sdf, joints, bounds, neckDir, neckRadius: rn, H, B, section, zOf, uOf, frontLeg: (side: number) => ({ top: frontTop(side), foot: frontFoot(side), r: [FRONT_LEG_R[0] * C, FRONT_LEG_R[1] * C] as [number, number] }) };
}

/** Closed triangle mesh of the zero set of `sdf` (naive surface nets). */
function surfaceNets(sdf: (p: V3) => number, min: V3, max: V3, h: number) {
  const nx = Math.ceil((max[0] - min[0]) / h) + 1;
  const ny = Math.ceil((max[1] - min[1]) / h) + 1;
  const nz = Math.ceil((max[2] - min[2]) / h) + 1;
  const val = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // The floor cuts the paws flat.
  const field = (i: number, j: number, k: number) => {
    const y = min[1] + j * h;
    return Math.max(sdf([min[0] + i * h, y, min[2] + k * h]), -y);
  };
  // The field on a coarse grid first: far from the surface, a fine cell takes its coarse
  // neighbour's value — only its sign matters there.
  const S = 4;
  const cx = Math.ceil((nx - 1) / S) + 1, cy = Math.ceil((ny - 1) / S) + 1, cz = Math.ceil((nz - 1) / S) + 1;
  const coarse = new Float32Array(cx * cy * cz);
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) coarse[i + cx * (j + cy * k)] = field(i * S, j * S, k * S);
  const far = 2 * S * h * Math.sqrt(3);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const c = coarse[Math.round(i / S) + cx * (Math.round(j / S) + cy * Math.round(k / S))];
        val[at(i, j, k)] = Math.abs(c) > far ? c : field(i, j, k);
      }
  const cellVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cell = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos: number[] = [];
  const corners: V3[] = [];
  for (let c = 0; c < 8; c++) corners.push([c & 1, (c >> 1) & 1, (c >> 2) & 1]);
  const edges: [number, number][] = [];
  for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) if ([0, 1, 2].filter((d) => corners[a][d] !== corners[b][d]).length === 1) edges.push([a, b]);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const v = corners.map((c) => val[at(i + c[0], j + c[1], k + c[2])]);
        let inside = 0;
        for (const x of v) if (x < 0) inside++;
        if (inside === 0 || inside === 8) continue;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (const [a, b] of edges) {
          if (v[a] < 0 === v[b] < 0) continue;
          const t = v[a] / (v[a] - v[b]);
          sx += lerp(corners[a][0], corners[b][0], t);
          sy += lerp(corners[a][1], corners[b][1], t);
          sz += lerp(corners[a][2], corners[b][2], t);
          n++;
        }
        cellVert[cell(i, j, k)] = pos.length / 3;
        pos.push(min[0] + (i + sx / n) * h, min[1] + (j + sy / n) * h, min[2] + (k + sz / n) * h);
      }
  const idx: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const v0 = val[at(i, j, k)] < 0;
        // Edges along x, y, z from this grid point, each shared by four cells.
        if (i < nx - 1 && v0 !== val[at(i + 1, j, k)] < 0)
          quad(cellVert[cell(i, j - 1, k - 1)], cellVert[cell(i, j, k - 1)], cellVert[cell(i, j, k)], cellVert[cell(i, j - 1, k)], !v0);
        if (j < ny - 1 && v0 !== val[at(i, j + 1, k)] < 0)
          quad(cellVert[cell(i - 1, j, k - 1)], cellVert[cell(i - 1, j, k)], cellVert[cell(i, j, k)], cellVert[cell(i, j, k - 1)], !v0);
        if (k < nz - 1 && v0 !== val[at(i, j, k + 1)] < 0)
          quad(cellVert[cell(i - 1, j - 1, k)], cellVert[cell(i, j - 1, k)], cellVert[cell(i, j, k)], cellVert[cell(i - 1, j, k)], !v0);
      }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx) };
}

/**
 * Girth of the mesh across the plane through `origin` of normal `normal`, as a tape takes it:
 * the perimeter of the convex hull of the cut, keeping only what lies within `reach` of the
 * origin (not a leg or the head cut by the same plane further away).
 */
export function girthAt(positions: Float32Array, indices: Uint32Array, origin: V3, normal: V3, reach: number) {
  const n = normal.map((x) => x / len(normal)) as V3;
  const e1 = (Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]) as V3;
  const d1 = add(e1, n, -dot(e1, n));
  const u = d1.map((x) => x / len(d1)) as V3;
  const v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const pts: [number, number][] = [];
  const P = (i: number): V3 => [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]];
  for (let t = 0; t < indices.length; t += 3) {
    const tri = [P(indices[t]), P(indices[t + 1]), P(indices[t + 2])];
    const s = tri.map((p) => dot(sub(p, origin), n));
    for (let e = 0; e < 3; e++) {
      const a = e, b = (e + 1) % 3;
      if (s[a] < 0 === s[b] < 0) continue;
      const q = add(tri[a], sub(tri[b], tri[a]), s[a] / (s[a] - s[b]));
      const r = sub(q, origin);
      const x = dot(r, u), y = dot(r, v);
      if (Math.hypot(x, y) <= reach) pts.push([x, y]);
    }
  }
  return hullPerimeter(pts);
}

function hullPerimeter(pts: [number, number][]) {
  if (pts.length < 3) return 0;
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: [number, number][] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  const hull = lower.slice(0, -1).concat(upper.slice(0, -1));
  let per = 0;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    per += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return per;
}

/** Cells along the dog's longest side: the mesh's resolution. */
const CELLS = 150;

/** Builds the dog for its measures, its girths corrected until the mesh has them. */
export function buildDog(m: DogMeasures, iterations = 3): DogBody {
  const s: Scales = { chest: 1, waist: 1, neck: 1 };
  let mesh = { positions: new Float32Array(), indices: new Uint32Array() };
  let shape = dogShape(m, s);
  let measured = { chest: 0, waist: 0, neck: 0, height: 0 };
  for (let it = 0; it <= iterations; it++) {
    shape = dogShape(m, s);
    const { min, max } = shape.bounds;
    // The girths are corrected on a coarse mesh, the last one is fine.
    const h = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / (it === iterations ? CELLS : 70);
    mesh = surfaceNets(shape.sdf, min, max, h);
    const reach = (m.chest * 0.01) / Math.PI;
    const J = shape.joints;
    // The neck is measured where a collar sits: past where it leaves the torso, across its axis.
    const collar = add(J.neckBase, shape.neckDir, 0.6 * dist(J.neckBase, J.neckTop));
    measured = {
      chest: girthAt(mesh.positions, mesh.indices, J.chest, [0, 0, 1], reach) * 100,
      waist: girthAt(mesh.positions, mesh.indices, J.waist, [0, 0, 1], reach) * 100,
      // Within the neck's own tube: a short neck's cut also crosses the torso further out.
      neck: girthAt(mesh.positions, mesh.indices, collar, shape.neckDir, 1.4 * shape.neckRadius) * 100,
      height: maxYNear(mesh.positions, J.withers[2] - 0.08 * m.back * 0.01, 0.01) * 100,
    };
    if (it === iterations) break;
    s.chest *= m.chest / measured.chest;
    s.waist *= m.waist / measured.waist;
    // Bounded: a correction that does not converge leaves the neck near what was asked.
    s.neck = clamp(s.neck * (m.neck / measured.neck), 0.7, 1.4);
  }
  return { measures: m, scales: s, positions: mesh.positions, normals: vertexNormals(mesh.positions, mesh.indices), indices: mesh.indices, joints: shape.joints, measured };
}

const dist = (a: V3, b: V3) => len(sub(a, b));

/** Area-weighted vertex normals. */
function vertexNormals(positions: Float32Array, indices: Uint32Array) {
  const out = new Float32Array(positions.length);
  for (let t = 0; t < indices.length; t += 3) {
    const [i, j, k] = [3 * indices[t], 3 * indices[t + 1], 3 * indices[t + 2]];
    const e1: V3 = [positions[j] - positions[i], positions[j + 1] - positions[i + 1], positions[j + 2] - positions[i + 2]];
    const e2: V3 = [positions[k] - positions[i], positions[k + 1] - positions[i + 1], positions[k + 2] - positions[i + 2]];
    const n: V3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const v of [i, j, k]) for (let c = 0; c < 3; c++) out[v + c] += n[c];
  }
  for (let v = 0; v < out.length; v += 3) {
    const l = Math.hypot(out[v], out[v + 1], out[v + 2]) || 1;
    for (let c = 0; c < 3; c++) out[v + c] /= l;
  }
  return out;
}

function maxYNear(positions: Float32Array, z: number, tol: number) {
  let y = 0;
  for (let i = 0; i < positions.length; i += 3) if (Math.abs(positions[i + 2] - z) < tol) y = Math.max(y, positions[i + 1]);
  return y;
}

export const dogOfSize = (back: number, build: DogBuild) => buildDog(dogMeasures(back, build));
