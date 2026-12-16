import type { P2 } from "./curves";
import { standsAlone, type Pattern, type Piece } from "./types";
import type { Units } from "../units";

/**
 * The opening left in the seam of a thing sewn shut (a cushion, a heart, a wipe), to turn it
 * right side out through it — and fill it —, closed by hand afterwards. Drawn on the cutting
 * pattern (markings.ts: a notch at each end, a line along it and its length) and told in the
 * sewing order (assembly.ts). Not simulated: the 3D thing is sewn as it ends up, closed.
 *
 * Where: on the straightest stretch of the outline — a side of a cushion, the flattest part of
 * a round one —, the lowest when several are as straight (the bottom of a cushion, where it is
 * least seen). As long as a hand needs (10 cm, 4 in), no more than a sixth of the outline (a wipe 12 cm across).
 */

/** Length of the opening (cm), in the unit the pattern is told in. */
export const openingLength = (units: Units = "cm") => (units === "in" ? 4 * 2.54 : 10);
/** At most this share of the outline is left open (a small wipe). */
const MOST = 1 / 6;
/** A stretch of the outline is straight while it turns less than this from its first direction (radians). */
const STRAIGHT = (8 * Math.PI) / 180;

export interface TurningOpening {
  /** The pieces it is drawn on: the two sides, which share the seam all round. */
  pieces: string[];
  /** Arc-length positions (cm) of its two ends along the piece's stitching line, from its first point. */
  from: number;
  to: number;
  /** Its length (cm). */
  length: number;
}

/** A piece's stitching line, closed: every edge's points, the closing point repeated. */
export function stitchLoop(piece: Piece): P2[] {
  const pts = piece.edges.flatMap((e, i) => (i === 0 ? e.pts : e.pts.slice(1)));
  const [a, b] = [pts[0], pts[pts.length - 1]];
  if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6) pts.push(a);
  return pts;
}

/**
 * Whether a pattern is sewn shut all round with an opening to turn it: it stands by itself,
 * is sewn, has no zip (turned through it) and no edge left free (a pouch's open top: turned
 * through that).
 */
function needsOpening(pattern: Pattern): boolean {
  if (!standsAlone(pattern.kind) || !pattern.seams.length) return false;
  if (pattern.seams.some((s) => s.id.replace(/·\d+$/, "").replace(/[+-]$/, "") === "zip")) return false;
  const sewn = new Set(pattern.seams.flatMap((s) => [`${s.a.piece}/${s.a.edge}`, `${s.b.piece}/${s.b.edge}`]));
  const banded = new Set((pattern.bands ?? []).flatMap((b) => b.edges.map((e) => `${e.piece}/${e.edge}`)));
  return pattern.pieces.every((p) => p.edges.every((e) => e.allowance === "none" || sewn.has(`${p.id}/${e.id}`) || banded.has(`${p.id}/${e.id}`)));
}

const sameLoop = (a: P2[], b: P2[]) => a.length === b.length && a.every((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]) < 1e-6);

/** The opening of a thing sewn shut; null for anything else (a garment, a pouch, a bag with its zip). */
export function turningOpening(pattern: Pattern, units: Units = "cm"): TurningOpening | null {
  if (!needsOpening(pattern)) return null;
  const first = pattern.pieces[0];
  const loop = stitchLoop(first);
  const n = loop.length - 1;
  if (n < 3) return null;
  // Arc length at each point.
  const at = [0];
  for (let i = 1; i <= n; i++) at.push(at[i - 1] + Math.hypot(loop[i][0] - loop[i - 1][0], loop[i][1] - loop[i - 1][1]));
  const total = at[n];
  const dir = (i: number) => Math.atan2(loop[i + 1][1] - loop[i][1], loop[i + 1][0] - loop[i][0]);
  // The straightest stretch: from each segment, as far round as the outline keeps within STRAIGHT of it.
  let best = { length: -1, mid: 0, y: Infinity };
  for (let i = 0; i < n; i++) {
    const d0 = dir(i);
    let length = 0, k = 0;
    for (; k < n; k++) {
      const j = (i + k) % n;
      const turn = Math.abs(Math.atan2(Math.sin(dir(j) - d0), Math.cos(dir(j) - d0)));
      if (turn > STRAIGHT) break;
      length += at[j + 1] - at[j];
    }
    const mid = at[i] + length / 2;
    const y = pointAlong(loop, at, mid % total)[1];
    // Within 5 %, the lower one (the bottom of a cushion rather than its side).
    if (length > best.length * 1.05 || (length > best.length * 0.95 && y < best.y)) best = { length, mid: mid % total, y };
  }
  const length = Math.min(openingLength(units), total * MOST);
  const from = (best.mid - length / 2 + total) % total, to = (best.mid + length / 2) % total;
  // Drawn on every side of the same shape (the two sides of a cushion are the same drawing).
  const pieces = pattern.pieces.filter((p) => p === first || sameLoop(stitchLoop(p), loop)).map((p) => p.id);
  return { pieces, from, to, length };
}

/** The point at an arc length along a closed loop (`at`: arc length at each point). */
export function pointAlong(loop: P2[], at: number[], s: number): P2 {
  let i = 1;
  while (i < at.length - 1 && at[i] < s) i++;
  const l = at[i] - at[i - 1] || 1, u = Math.min(1, Math.max(0, (s - at[i - 1]) / l));
  return [loop[i - 1][0] + (loop[i][0] - loop[i - 1][0]) * u, loop[i - 1][1] + (loop[i][1] - loop[i - 1][1]) * u];
}

/** The stitching line between two arc lengths of a closed loop, going forward (across its first point if need be). */
export function loopBetween(loop: P2[], from: number, to: number): P2[] {
  const at = [0];
  for (let i = 1; i < loop.length; i++) at.push(at[i - 1] + Math.hypot(loop[i][0] - loop[i - 1][0], loop[i][1] - loop[i - 1][1]));
  const total = at[at.length - 1];
  const end = to >= from ? to : to + total;
  const out: P2[] = [pointAlong(loop, at, from)];
  // The loop's points strictly between the two ends, twice round so that a stretch across its first point is whole.
  const n = loop.length - 1;
  for (let k = 1; k <= 2 * n; k++) {
    const s = at[k % n] + (k >= n ? total : 0);
    if (s >= end) break;
    if (s > from) out.push(loop[k % n]);
  }
  out.push(pointAlong(loop, at, to));
  return out;
}

