export type P2 = [number, number];

export function cubic(p0: P2, p1: P2, p2: P2, p3: P2, n = 32): P2[] {
  const out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    out.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]);
  }
  return out;
}

export function polylineLength(pts: P2[]): number {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return l;
}

/** Distance from a point to a polyline. */
export function distanceToPolyline(pts: P2[], q: P2): number {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], rx = pts[i][0] - a[0], ry = pts[i][1] - a[1];
    const l2 = rx * rx + ry * ry;
    const t = l2 > 0 ? Math.min(1, Math.max(0, ((q[0] - a[0]) * rx + (q[1] - a[1]) * ry) / l2)) : 0;
    best = Math.min(best, Math.hypot(q[0] - a[0] - t * rx, q[1] - a[1] - t * ry));
  }
  return best;
}

/** Resamples a polyline into `segments` equal arc-length segments (segments + 1 points). */
export function resample(pts: P2[], segments: number): P2[] {
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1];
  const out: P2[] = [];
  let j = 1;
  for (let s = 0; s <= segments; s++) {
    const target = (total * s) / segments;
    while (j < pts.length - 1 && cum[j] < target) j++;
    const t = (target - cum[j - 1]) / (cum[j] - cum[j - 1] || 1);
    out.push([pts[j - 1][0] + t * (pts[j][0] - pts[j - 1][0]), pts[j - 1][1] + t * (pts[j][1] - pts[j - 1][1])]);
  }
  return out;
}

/** A smooth curve through the points (Catmull-Rom), `samples` segments between each two. */
export function spline(pts: P2[], samples = 8): P2[] {
  const out: P2[] = [pts[0]];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1: P2 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: P2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    out.push(...cubic(p1, c1, c2, p2, samples).slice(1));
  }
  return out;
}
