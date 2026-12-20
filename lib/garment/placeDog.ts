import { dogShape, ellipsePerimeter, torsoGirth, type DogScales } from "../avatar/dog/body";
import type { DogMeasures } from "../avatar/dog/sizes";
import type { GarmentMesh } from "../pattern/mesh";

type V3 = [number, number, number];
const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Gap kept between the dog and a garment laid on it before sewing (m), beyond its ease. */
const GAP = 0.008;
/** Least distance from the dog's skin a point is put at before sewing (m). */
const CLEAR = 0.006;

/**
 * How far to let the ellipse of half axes a, b out (both by the same) for its perimeter to be
 * `girth`: the cloth laid on it unstretched. At least GAP: a garment with no ease starts a
 * little stretched rather than inside the dog.
 */
function letOut(a: number, b: number, girth: number) {
  const perimeter = (d: number) => (a + d) * ellipsePerimeter((b + d) / (a + d));
  if (perimeter(GAP) >= girth) return GAP;
  let lo = GAP, hi = GAP + girth / (2 * Math.PI);
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (perimeter(mid) < girth) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Angle on an ellipse of half axes 1 (across) and `aspect` (deep), from its top, at that share of its perimeter. */
function angleAt(aspect: number) {
  const N = 256;
  const cum = new Float64Array(N + 1);
  for (let i = 0; i < N; i++) {
    const t0 = (2 * Math.PI * i) / N, t1 = (2 * Math.PI * (i + 1)) / N;
    cum[i + 1] = cum[i] + Math.hypot(Math.sin(t1) - Math.sin(t0), aspect * (Math.cos(t1) - Math.cos(t0)));
  }
  const total = cum[N];
  return (share: number) => {
    const s = (((share % 1) + 1) % 1) * total;
    let i = 0;
    while (i < N - 1 && cum[i + 1] < s) i++;
    return ((i + (s - cum[i]) / (cum[i + 1] - cum[i] || 1)) * 2 * Math.PI) / N;
  };
}

/**
 * A dog's garment put on the dog before sewing (lib/pattern/dog.ts), each piece by its zone:
 *  - the back piece and the belly piece wrapped round the torso, on the ellipse of each of its
 *    sections let out by the garment's ease, the back piece from the spine down, the belly piece
 *    from the middle of the chest up — their coordinates are already the dog's (y along it from
 *    the base of the tail, x round it);
 *  - a sleeve wrapped round its front leg, from where the leg comes out of the garment down;
 *  - the bandana round the neck where a collar sits, its point standing out over the chest.
 * Lengths round the body are kept (letOut), so the cloth starts unstretched. What starts too near the
 * dog (the neck, the legs) is then pushed out along the dog's distance field.
 */
export function placeOnDog(mesh: GarmentMesh, m: DogMeasures & { ease?: number }, scales: DogScales): Float32Array {
  const shape = dogShape(m, scales);
  const n = mesh.rest.length / 2;
  const out = new Float32Array(3 * n);
  const ease = m.ease ?? 0;
  // Per piece: its widest at the top and at the bottom (a sleeve's cap and cuff).
  const extent = new Map<number, { top: number; bottom: number; topY: number; minY: number }>();
  for (let i = 0; i < n; i++) {
    const p = mesh.piece[i];
    const e = extent.get(p) ?? { top: 0, bottom: 0, topY: -Infinity, minY: Infinity };
    e.topY = Math.max(e.topY, mesh.rest[2 * i + 1]);
    e.minY = Math.min(e.minY, mesh.rest[2 * i + 1]);
    extent.set(p, e);
  }
  for (let i = 0; i < n; i++) {
    const e = extent.get(mesh.piece[i])!;
    const x = Math.abs(mesh.rest[2 * i]), y = mesh.rest[2 * i + 1];
    if (y > e.topY - 0.005) e.top = Math.max(e.top, x);
    if (y < e.minY + 0.005) e.bottom = Math.max(e.bottom, x);
  }
  const angles = new Map<number, (share: number) => number>();
  const angle = (aspect: number) => {
    const k = Math.round(aspect * 100);
    if (!angles.has(k)) angles.set(k, angleAt(k / 100));
    return angles.get(k)!;
  };

  const neckLen = Math.hypot(...sub(shape.joints.neckTop, shape.joints.neckBase));
  const collar = add(shape.joints.neckBase, shape.neckDir, 0.5 * neckLen);
  const throat = norm(cross(shape.neckDir, [1, 0, 0]).map((v) => -v) as V3);

  for (let i = 0; i < n; i++) {
    const x = mesh.rest[2 * i], y = mesh.rest[2 * i + 1];
    const zone = mesh.zones[mesh.piece[i]];
    const o = 3 * i;
    let p: V3;
    if (zone === "dogBack" || zone === "dogBelly") {
      // Rest coordinates are in m: y along the dog, x round it.
      const u = 1 - y / (m.back / 100);
      const { a, b, cy } = shape.section(u);
      const z = shape.zOf(u);
      const girth = (torsoGirth(m, u) + ease) / 100;
      const d = letOut(a, b, girth);
      const A = a + d, Bd = b + d;
      const share = x / girth;
      const t = angle(Bd / A)(zone === "dogBack" ? share : 0.5 - share);
      // From the top (the spine), the back piece's + side towards −x; the belly's + side towards +x.
      p = [-A * Math.sin(t), cy + Bd * Math.cos(t), z];
    } else if (zone === "dogLegL" || zone === "dogLegR") {
      const side = zone === "dogLegL" ? 1 : -1;
      const leg = shape.frontLeg(side);
      const dir = norm(sub(leg.foot, leg.top));
      // Where the leg comes out of the torso's ellipse, let out as the garment is.
      const u = shape.uOf(leg.top[2]);
      const { a, b, cy } = shape.section(u);
      const girth = (torsoGirth(m, u) + ease) / 100;
      const dd = letOut(a, b, girth);
      const xs = Math.min(0.95, Math.abs(leg.top[0]) / (a + dd));
      const yOut = cy - (b + dd) * Math.sqrt(1 - xs * xs);
      const s0 = Math.max(0, (leg.top[1] - yOut) / Math.max(0.2, -dir[1]));
      const e = extent.get(mesh.piece[i])!;
      const f = (e.topY - y) / Math.max(1e-6, e.topY - e.minY);
      const r = Math.max((2 * (e.top + (e.bottom - e.top) * f)) / (2 * Math.PI), leg.r[0] + (leg.r[1] - leg.r[0]) * f + GAP);
      const c = add(leg.top, dir, s0 + (e.topY - y));
      const outward = norm(sub([side, 0, 0], dir.map((v) => v * dir[0] * side) as V3));
      // The left sleeve goes round from the front to the back as x grows, the right one the other way (lib/pattern/dog.ts).
      const along = norm(cross(outward, dir));
      const phi = x / r;
      p = add(add(c, outward, r * Math.cos(phi)), along, r * Math.sin(phi));
    } else {
      // The bandana: x round the neck from the throat, y up the neck from the collar line.
      const e = extent.get(mesh.piece[i])!;
      const R = Math.max((2 * e.top) / (2 * Math.PI), shape.neckRadius + GAP);
      const th = x / R;
      const radial = add(throat.map((v) => v * Math.cos(th)) as V3, [Math.sin(th), 0, 0]);
      p = add(collar, radial, R);
      if (y >= 0) p = add(p, shape.neckDir, y);
      else p = add(p, radial, -y);
    }
    out[o] = p[0];
    out[o + 1] = p[1];
    out[o + 2] = p[2];
  }
  pushOut(out, shape.sdf);
  return out;
}

/** Points nearer the dog than CLEAR moved out along its distance field. */
function pushOut(out: Float32Array, sdf: (p: V3) => number) {
  const h = 0.002;
  for (let i = 0; i < out.length; i += 3) {
    let p: V3 = [out[i], out[i + 1], out[i + 2]];
    for (let k = 0; k < 6; k++) {
      const d = sdf(p);
      if (d >= CLEAR) break;
      const g = norm([sdf([p[0] + h, p[1], p[2]]) - sdf([p[0] - h, p[1], p[2]]), sdf([p[0], p[1] + h, p[2]]) - sdf([p[0], p[1] - h, p[2]]), sdf([p[0], p[1], p[2] + h]) - sdf([p[0], p[1], p[2] - h])]);
      p = add(p, g, CLEAR - d + 0.002);
    }
    out[i] = p[0];
    out[i + 1] = p[1];
    out[i + 2] = p[2];
  }
}
