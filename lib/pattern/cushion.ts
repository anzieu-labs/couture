import { twoSides } from "./plush";
import type { P2 } from "./curves";
import { NO_EDITS, PointSet, type Pattern, type PatternEdits } from "./types";

/**
 * A cushion: two sides of the same shape — a rectangle, until its corners are moved — sewn
 * to each other all the way round, and filled (lib/pattern/plush.ts twoSides). The two sides
 * are the same drawing: a point moved on the top is moved on the bottom.
 *
 * Its corners are tapered, as cushion covers are cut: each brought in along the diagonal by
 * `TAPER` of the side, the sides drawn straight from their middle to it. Filled, a square's
 * corners stand out in thin empty points ("dog ears"), the middle of the sides pulled in by
 * the filling; tapered, they come out square.
 */

/** How far each corner is brought in, across and along (share of the shorter side). */
const TAPER = 0.03;

export interface CushionParams {
  /** Width and height of a side, on the sewing line (cm). */
  width: number;
  height: number;
  /** How full it is (%): 100 is as much as the sides hold without stretching (plush.ts). */
  fill: number;
}

export const DEFAULT_CUSHION: CushionParams = { width: 45, height: 45, fill: 85 };

export const CUSHION = { name: "Coussin" };

export function draftCushion(p: CushionParams = DEFAULT_CUSHION, edits: PatternEdits = NO_EDITS): Pattern {
  const w = p.width / 2, h = p.height / 2;
  const d = TAPER * Math.min(p.width, p.height);
  // One drawing for both sides: its points are shown on the top.
  const P = new PointSet("cushion", "front", edits);
  const CB = P.anchor("CB", "Milieu bas", [0, -h], "vertical");
  const BC = P.anchor("BC", "Coin bas", [w - d, -h + d]);
  const TC = P.anchor("TC", "Coin haut", [w - d, h - d]);
  const CT = P.anchor("CT", "Milieu haut", [0, h], "vertical");
  // The middle of the side, out where the corners were brought in from.
  const MS: P2 = [(BC[0] + TC[0]) / 2 + d, (BC[1] + TC[1]) / 2];
  const width = 2 * MS[0], height = CT[1] - CB[1];
  return twoSides({
    name: CUSHION.name,
    plus: [
      { id: "bottom+", pts: [CB, BC], allowance: "seam" },
      { id: "side+", pts: [BC, MS, TC], allowance: "seam" },
      { id: "top+", pts: [TC, CT], allowance: "seam" },
    ],
    handles: P.handles,
    fill: p.fill,
    dims: [{ label: "Largeur", value: width }, { label: "Hauteur", value: height }],
    sizeNote: [{ label: "largeur", cm: width }, { label: "hauteur", cm: height }],
  });
}
