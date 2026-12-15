import { torsoSection } from "../avatar/measure";
import type { BodyShape } from "../avatar/anny";
import { convexHullPerimeter, type MeshSlicer, type P2 } from "../geometry/slice";

/**
 * Ease (aisance): how much more the garment measures round the body than the body itself, at
 * the heights where it is measured — the chest, the waist, the hips —, each girth taken as a
 * tape measure takes it, pulled straight across the hollows (convex hull of the section).
 * The body's is its section that straddles the mid-plane (not the arms); the garment's is the
 * section of its pieces that go round the trunk or the hips — not the sleeves, nor a hood —,
 * all of them at once: the pieces are separate meshes sewn together, so their cuts are chains
 * that meet at the seams, and the hull goes round them all.
 * What it answers: "will it fit me?" — a t-shirt is some 10 cm larger than the chest, a jersey
 * top can be smaller.
 */

export type EaseLevel = "chest" | "waist" | "hips";
export const EASE_LEVELS: readonly EaseLevel[] = ["chest", "waist", "hips"];

export interface Ease {
  level: EaseLevel;
  /** Height of the cut (m, body frame). */
  y: number;
  /** Girths (cm): the body's, the garment's; ease = garment − body. */
  body: number;
  garment: number;
}

type Joints = BodyShape["joints"];
const hipJointY = (j: Joints) => (j["upperleg01.L"][1] + j["upperleg01.R"][1]) / 2;

/** The height where the girth between y0 and y1 is the largest or the smallest (as bodyMeasures.ts measures them). */
function levelOf(slicer: MeshSlicer, y0: number, y1: number, mode: "max" | "min", steps = 24): number {
  let best = mode === "max" ? 0 : Infinity, at = (y0 + y1) / 2;
  for (let s = 0; s <= steps; s++) {
    const y = y0 + ((y1 - y0) * s) / steps;
    const g = torsoSection(slicer, y).girth;
    if (!g) continue;
    if (mode === "max" ? g > best : g < best) [best, at] = [g, y];
  }
  return at;
}

/**
 * Heights of the chest, the waist and the hips on this body (m): the fullest section under the
 * arms (stopping where the arms join the trunk), the narrowest between the spine joints, and
 * the fullest round the hip joints.
 */
export function easeLevels(slicer: MeshSlicer, j: Joints): Record<EaseLevel, number> {
  const shoulderY = (j["upperarm01.L"][1] + j["upperarm01.R"][1]) / 2;
  let chest = j["spine02"][1], chestG = 0, prev = 0;
  for (let s = 0; s <= 24; s++) {
    const y = j["spine02"][1] + ((shoulderY - j["spine02"][1]) * s) / 24;
    const sec = torsoSection(slicer, y);
    if (!sec.girth) continue;
    if (prev && sec.halfWidth > prev * 1.2) break; // the arms have joined the loop
    prev = sec.halfWidth;
    if (sec.girth > chestG) [chestG, chest] = [sec.girth, y];
  }
  return {
    chest,
    waist: levelOf(slicer, j["spine04"][1], j["spine02"][1], "min"),
    hips: levelOf(slicer, hipJointY(j) - 0.15, j["spine05"][1] + 0.02, "max"),
  };
}

/**
 * Girth of a garment at height y (m): the convex hull of where the plane cuts the triangles
 * whose three vertices are kept (`keep`: the pieces round the trunk). 0 when nothing is cut.
 */
export function garmentGirth(positions: Float32Array, triangles: Uint32Array, keep: (vertex: number) => boolean, y: number): number {
  const pts: P2[] = [];
  for (let t = 0; t < triangles.length; t += 3) {
    const a = triangles[t], b = triangles[t + 1], c = triangles[t + 2];
    if (!keep(a) || !keep(b) || !keep(c)) continue;
    const ya = positions[3 * a + 1], yb = positions[3 * b + 1], yc = positions[3 * c + 1];
    if ((ya < y && yb < y && yc < y) || (ya > y && yb > y && yc > y)) continue;
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const yp = positions[3 * p + 1], yq = positions[3 * q + 1];
      if ((yp < y) === (yq < y) || yp === yq) continue;
      const s = (y - yp) / (yq - yp);
      pts.push([positions[3 * p] + s * (positions[3 * q] - positions[3 * p]), positions[3 * p + 2] + s * (positions[3 * q + 2] - positions[3 * p + 2])]);
    }
  }
  return pts.length >= 3 ? convexHullPerimeter(pts) : 0;
}

/** Pieces that do not go round the trunk or the hips: a sleeve, a hood (by their ids: lib/pattern). */
export const offTrunk = (pieceId: string) => /^(sleeve|hood|arm)/i.test(pieceId);

/**
 * The ease of a garment worn on a body standing still, at each level the garment reaches
 * (a level the garment does not go round — a cropped top at the hips — is left out).
 */
export function garmentEase(
  slicer: MeshSlicer,
  joints: Joints,
  garment: { positions: Float32Array; triangles: Uint32Array; piece: Uint8Array; pieceIds: string[] },
): Ease[] {
  const levels = easeLevels(slicer, joints);
  const trunk = garment.pieceIds.map((id) => !offTrunk(id));
  const keep = (v: number) => trunk[garment.piece[v]];
  const out: Ease[] = [];
  for (const level of EASE_LEVELS) {
    const y = levels[level];
    const body = torsoSection(slicer, y).girth;
    const worn = garmentGirth(garment.positions, garment.triangles, keep, y);
    // Not round the body there: nothing cut, or a cut that does not enclose it (a cape's open front lies on it).
    if (!body || !worn || worn < body * 0.9) continue;
    out.push({ level, y, body: body * 100, garment: worn * 100 });
  }
  return out;
}
