import { mirror, type Edge, type Notch, type Pattern, type Piece, type Seam } from "./types";

/**
 * A tote bag (« tote bag », « sac cabas »): a front and a back, the same rectangle, held apart
 * by a gusset (« soufflet ») that runs down one side, across the bottom and up the other, and
 * two handles, one on each side, their ends caught in the hem of the top. Not lined: the top of
 * the front, the back and the gusset is hemmed, and left open.
 *
 * Coordinates (cm): x across, y up, the bottom of the front at y = 0. The front and the back are
 * the same drawing, symmetric about x = 0, their edges named as twoSides' (lib/pattern/plush.ts):
 * "+" edges from the bottom of the centre line to its top, then their mirror images. The top is
 * cut where the handles' ends are sewn ("handle").
 *
 * The gusset is drawn as the waist bag's (lib/pattern/bag.ts): where it stands round the front
 * before sewing (Piece.rim), x along the front's outline from the bottom middle, y its width,
 * from the back (y = 0) to the front. Each handle is a strip, x along it, laid before sewing as
 * an arch from the top of its side (Piece.arch, lib/garment/place.ts placeAlone).
 */

export interface ToteParams {
  /** Width and height of the front, on the sewing line (cm). */
  width: number;
  height: number;
  /** Width of the gusset: how thick the bag is (cm). */
  depth: number;
  /** Length of a handle between the top of the bag and the top of the bag (cm), and its width once sewn. */
  handle: number;
  handleWidth: number;
  /** Distance between the middles of a handle's two ends (cm). */
  spacing: number;
}

export const DEFAULT_TOTE: ToteParams = { width: 38, height: 40, depth: 10, handle: 60, handleWidth: 3, spacing: 14 };

export const TOTE = { name: "Tote bag" };

/** How full of things it is drawn (share of what the box holds), as the waist bag is (bag.ts). */
const CONTENTS = 0.6;

const seam = (id: string, a: [string, string, boolean], b: [string, string, boolean]): Seam => ({
  id,
  a: { piece: a[0], edge: a[1], reverse: a[2] },
  b: { piece: b[0], edge: b[1], reverse: b[2] },
});

/** The "+" edges with their mirror images: a loop, counter-clockwise from the bottom of the centre line. */
const loop = (plus: Edge[]): Edge[] => [...plus, ...plus.map((e): Edge => ({ ...e, id: e.id.replace("+", "-"), pts: mirror(e.pts) })).reverse()];

export function draftTote(p: ToteParams = DEFAULT_TOTE): Pattern {
  const w = p.width / 2, H = p.height, D = p.depth, hw = p.handleWidth;
  // A handle's ends stay inside the top, clear of the corners; its arch, a half circle between them, no longer than it.
  const s = Math.min(p.spacing / 2, w - hw, p.handle / Math.PI);
  const L = p.handle;

  const panel = (id: "front" | "back", name: string): Piece => ({
    id,
    name,
    edges: loop([
      { id: "bottom+", pts: [[0, 0], [w, 0]], allowance: "seam" },
      { id: "side+", pts: [[w, 0], [w, H]], allowance: "seam" },
      { id: "top+", pts: [[w, H], [s + hw / 2, H]], allowance: "hem" },
      { id: "handle+", pts: [[s + hw / 2, H], [s - hw / 2, H]], allowance: "hem" },
      { id: "mouth+", pts: [[s - hw / 2, H], [0, H]], allowance: "hem" },
    ]),
    grain: [[0, H - 6], [0, 6]],
    notches: [
      { edge: "bottom+", t: 0, count: id === "front" ? 1 : 2 },
      { edge: "side+", t: 0, count: id === "front" ? 1 : 2 },
    ],
    quantity: 1,
    symmetric: true,
    label: [-w / 2, H / 2],
  });

  // The gusset: down a side, across the bottom, up the other side, round the front.
  const G = w + H;
  const gussetNotches: Notch[] = [
    { edge: "backBottom+", t: 0, count: 2 },
    { edge: "backBottom+", t: 1, count: 2 },
    { edge: "frontBottom+", t: 0, count: 1 },
    { edge: "frontBottom+", t: 1, count: 1 },
  ];
  const gusset: Piece = {
    id: "gusset",
    name: "Soufflet",
    edges: loop([
      { id: "backBottom+", pts: [[0, 0], [w, 0]], allowance: "seam" },
      { id: "backSide+", pts: [[w, 0], [G, 0]], allowance: "seam" },
      { id: "mouth+", pts: [[G, 0], [G, D]], allowance: "hem" },
      { id: "frontSide+", pts: [[G, D], [w, D]], allowance: "seam" },
      { id: "frontBottom+", pts: [[w, D], [0, D]], allowance: "seam" },
    ]),
    // Along the gusset, on the length of the fabric: cut whole, not on a fold across the grain.
    grain: [[G / 8, D / 2], [G - 4, D / 2]],
    notches: gussetNotches,
    quantity: 1,
    symmetric: false,
    label: [-G / 2, D / 2],
    rim: { at: 0, dir: 1 },
  };

  // A handle: its ends caught in the top hem (their allowance is the hem's), its long edges turned under twice.
  const handle = (id: "handleFront" | "handleBack", on: "front" | "back"): Piece => ({
    id,
    name: "Anse",
    edges: loop([
      { id: "inner+", pts: [[0, 0], [L / 2, 0]], allowance: "hem" },
      { id: "end+", pts: [[L / 2, 0], [L / 2, hw]], allowance: "hem" },
      { id: "outer+", pts: [[L / 2, hw], [0, hw]], allowance: "hem" },
    ]),
    grain: [[L / 16, hw / 2], [L / 2 - 3, hw / 2]],
    notches: [{ edge: "inner+", t: 0, count: 1 }],
    quantity: 2,
    symmetric: true,
    label: [-L / 4, hw / 2],
    arch: { on, from: [s, H], to: [-s, H] },
  });

  const pieces: Piece[] = [panel("front", "Devant"), panel("back", "Dos"), gusset, handle("handleFront", "front"), handle("handleBack", "back")];
  const seams: Seam[] = [];
  for (const sd of ["+", "-"]) {
    // Each pair told from the same end: the gusset's edges run along x, the panels' round their loop.
    seams.push(
      seam(`bottomBack${sd}`, ["gusset", `backBottom${sd}`, false], ["back", `bottom${sd}`, false]),
      seam(`sideBack${sd}`, ["gusset", `backSide${sd}`, false], ["back", `side${sd}`, false]),
      seam(`bottomFront${sd}`, ["gusset", `frontBottom${sd}`, true], ["front", `bottom${sd}`, false]),
      seam(`sideFront${sd}`, ["gusset", `frontSide${sd}`, true], ["front", `side${sd}`, false]),
      // A handle's end, from its inner edge, against the top, from the middle of the bag out.
      seam(`handleFront${sd}`, ["handleFront", `end${sd}`, false], ["front", `handle${sd}`, true]),
      seam(`handleBack${sd}`, ["handleBack", `end${sd}`, false], ["back", `handle${sd}`, true]),
    );
  }

  const litres = (p.width * H * D) / 1000;
  const sewn = 2 * (2 * G) + 4 * hw;
  return {
    kind: "cushion",
    name: TOTE.name,
    pieces,
    seams,
    handles: [],
    dims: [
      { label: "Largeur", value: p.width },
      { label: "Hauteur", value: H },
      { label: "Profondeur", value: D },
      { label: "Soufflet (longueur)", value: 2 * G },
      { label: "Anse (longueur)", value: L },
      { label: "Longueur à coudre", value: sewn },
    ],
    sizeNote: [
      { label: "largeur", cm: p.width },
      { label: "hauteur", cm: H },
      { label: "profondeur", cm: D },
      `${litres.toFixed(1).replace(".", ",")} L`,
      { label: "anses", cm: L },
    ],
    checks: [],
    // Drawn holding things, as the waist bag is: it shows as a full bag, not as a flat one. Laid
    // already sewn, its sides apart, they collide from the start of the fall.
    sim: { stuffing: (litres * CONTENTS) / 1000, damping: 3, selfDelay: 0 },
  };
}
