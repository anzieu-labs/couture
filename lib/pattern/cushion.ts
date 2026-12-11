import { twoSides } from "./plush";
import { NO_EDITS, PointSet, type Pattern, type PatternEdits } from "./types";

/**
 * A cushion: two sides of the same shape — a rectangle, until its corners are moved — sewn
 * to each other all the way round, and filled (lib/pattern/plush.ts twoSides). The two sides
 * are the same drawing: a point moved on the top is moved on the bottom.
 */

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
  // One drawing for both sides: its points are shown on the top.
  const P = new PointSet("cushion", "front", edits);
  const CB = P.anchor("CB", "Milieu bas", [0, -h], "vertical");
  const BC = P.anchor("BC", "Coin bas", [w, -h]);
  const TC = P.anchor("TC", "Coin haut", [w, h]);
  const CT = P.anchor("CT", "Milieu haut", [0, h], "vertical");
  const width = 2 * Math.max(BC[0], TC[0]), height = Math.max(TC[1], CT[1]) - Math.min(BC[1], CB[1]);
  return twoSides({
    name: CUSHION.name,
    plus: [
      { id: "bottom+", pts: [CB, BC], allowance: "seam" },
      { id: "side+", pts: [BC, TC], allowance: "seam" },
      { id: "top+", pts: [TC, CT], allowance: "seam" },
    ],
    handles: P.handles,
    fill: p.fill,
    dims: [{ label: "Largeur", value: width }, { label: "Hauteur", value: height }],
    sizeNote: [{ label: "largeur", cm: width }, { label: "hauteur", cm: height }],
  });
}
