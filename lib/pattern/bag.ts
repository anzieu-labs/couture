import { polylineLength, type P2 } from "./curves";
import { mirror, type Edge, type Notch, type Pattern, type Piece, type Seam } from "./types";

/**
 * A waist bag (« banane »): a front and a back of the same rounded half-moon shape, held apart
 * by a band all the way round them — the gusset (« soufflet ») under them, from one end to the
 * other, and over them the two halves of the zip band, a zip sewn between them. The ends of the
 * gusset are sewn to the ends of the zip band: a ring. The strap is bought: a 25 mm webbing,
 * caught in the ends of the ring, closed by a clip buckle and adjusted by a slider.
 *
 * Coordinates (cm): x across, y up. The front and the back are the same drawing, symmetric about
 * x = 0, their edges named as twoSides' (lib/pattern/plush.ts): "+" edges from the bottom of the
 * centre line to its top, then their mirror images. The ends of the bag are where it is widest
 * (y = 0): the gusset runs under them, the zip band over them.
 *
 * The bands are drawn where they stand round the front before sewing (Piece.rim): x along its
 * outline — the gusset from the bottom middle, the zip band from the top middle — and y their
 * height over the back; the zip band's lower half from 0 to half the depth, its upper half from
 * there to the depth. Stood up that way (lib/garment/place.ts placeAlone), the bag is sewn as a box.
 */

export interface BagParams {
  /** Width and height of the front, on the sewing line (cm). */
  width: number;
  height: number;
  /** Width of the gusset and of the zip band: how thick the bag is (cm). */
  depth: number;
  /** How much of the height is under the ends (%): the deeper the bottom, the more of a half-moon. */
  belly: number;
  /** Waist the strap goes round (cm): sets the length of the webbing. */
  waist: number;
}

export const DEFAULT_BAG: BagParams = { width: 32, height: 15, depth: 7, belly: 70, waist: 90 };

export const BAG = { name: "Banane" };

/** Width of the webbing (mm) and the length added to the waist to adjust it and to catch its ends in the seams (cm). */
const WEBBING = { width: 25, adjust: 25, caught: 2 * 3 };

/** How full of things it is drawn (share of what the box holds): it stands rounded, not empty and flat. */
const CONTENTS = 0.7;

/** Points of a quarter of a superellipse from the end (t = 0) to the middle (t = ±π/2), `n` its exponent. */
function quarter(halfWidth: number, rise: number, n: number, up: boolean, N = 24): P2[] {
  const out: P2[] = [];
  for (let i = 0; i <= N; i++) {
    const t = (Math.PI / 2) * (i / N);
    const c = Math.cos(t), s = Math.sin(t);
    out.push([i === N ? 0 : halfWidth * c ** (2 / n), (up ? 1 : -1) * rise * s ** (2 / n)]);
  }
  return out;
}

/** A band round the front (Piece.rim): `length` × the heights [y0, y1], its ends split at `split` (the gusset's, where the zip band's halves meet). */
function band(
  id: string,
  name: string,
  length: number,
  y0: number,
  y1: number,
  names: { low: string; high: string },
  rim: Piece["rim"],
  split?: number,
): Piece {
  const L = length / 2;
  const end: Edge[] = split === undefined
    ? [{ id: "end+", pts: [[L, y0], [L, y1]], allowance: "seam" }]
    : [
        { id: "endLow+", pts: [[L, y0], [L, split]], allowance: "seam" },
        { id: "endHigh+", pts: [[L, split], [L, y1]], allowance: "seam" },
      ];
  const plus: Edge[] = [
    { id: `${names.low}+`, pts: [[0, y0], [L, y0]], allowance: "seam" },
    ...end,
    { id: `${names.high}+`, pts: [[L, y1], [0, y1]], allowance: "seam" },
  ];
  const minus = plus.map((e): Edge => ({ ...e, id: e.id.replace("+", "-"), pts: mirror(e.pts) })).reverse();
  const inset = Math.min(1.5, (y1 - y0) / 4);
  return {
    id,
    name,
    edges: [...plus, ...minus],
    grain: [[0, y1 - inset], [0, y0 + inset]],
    notches: [
      { edge: `${names.low}+`, t: 0, count: 1 },
      { edge: `${names.high}+`, t: 1, count: 1 },
    ],
    quantity: 1,
    symmetric: true,
    label: [-L / 2, (y0 + y1) / 2],
    rim,
  };
}

const seam = (id: string, a: [string, string, boolean], b: [string, string, boolean]): Seam => ({
  id,
  a: { piece: a[0], edge: a[1], reverse: a[2] },
  b: { piece: b[0], edge: b[1], reverse: b[2] },
});

export function draftBag(p: BagParams = DEFAULT_BAG): Pattern {
  const w = p.width / 2, D = p.depth;
  const below = (p.height * Math.min(90, Math.max(40, p.belly))) / 100, above = p.height - below;
  // The bottom a rounded curve, the top flatter, with squarer shoulders.
  const bottom = quarter(w, below, 2.2, false).reverse();
  const top = quarter(w, above, 3, true);
  const sides: Edge[] = [
    { id: "bottom+", pts: bottom, allowance: "seam" },
    { id: "top+", pts: top, allowance: "seam" },
  ];
  const edges = [...sides, ...sides.map((e): Edge => ({ ...e, id: e.id.replace("+", "-"), pts: mirror(e.pts) })).reverse()];
  const notches: Notch[] = [
    { edge: "bottom+", t: 0, count: 1 },
    { edge: "top+", t: 1, count: 1 },
  ];
  const panel = (id: "front" | "back", name: string): Piece => ({
    id,
    name,
    edges,
    grain: [[0, above - Math.min(2, above / 2)], [0, -below + 2]],
    notches: id === "front" ? notches : [...notches.map((n) => ({ ...n, count: 2 as const }))],
    quantity: 1,
    symmetric: true,
    label: [-w / 2, -below / 3],
  });

  // The gusset goes under the front from one end to the other; the zip band over it.
  const gusset = 2 * polylineLength(bottom), zip = 2 * polylineLength(top);
  const perimeter = gusset + zip;
  const pieces: Piece[] = [
    panel("front", "Devant"),
    panel("back", "Dos"),
    band("gusset", "Soufflet", gusset, 0, D, { low: "back", high: "front" }, { at: 0, dir: 1 }, D / 2),
    band("zipBack", "Bande zip dos", zip, 0, D / 2, { low: "back", high: "zip" }, { at: perimeter / 2, dir: -1 }),
    band("zipFront", "Bande zip devant", zip, D / 2, D, { low: "zip", high: "front" }, { at: perimeter / 2, dir: -1 }),
  ];
  const seams: Seam[] = [];
  for (const s of ["+", "-"]) {
    // Each pair told from the same end: the bands' edges run along x, the front's round its loop.
    seams.push(
      seam(`gussetBack${s}`, ["gusset", `back${s}`, false], ["back", `bottom${s}`, false]),
      seam(`gussetFront${s}`, ["gusset", `front${s}`, true], ["front", `bottom${s}`, false]),
      seam(`bandBack${s}`, ["zipBack", `back${s}`, true], ["back", `top${s}`, false]),
      seam(`bandFront${s}`, ["zipFront", `front${s}`, false], ["front", `top${s}`, false]),
      seam(`zip${s}`, ["zipBack", `zip${s}`, true], ["zipFront", `zip${s}`, false]),
      seam(`endLow${s}`, ["gusset", `endLow${s}`, false], ["zipBack", `end${s}`, false]),
      seam(`endHigh${s}`, ["gusset", `endHigh${s}`, false], ["zipFront", `end${s}`, false]),
    );
  }

  // What the box holds (litres): the front's area through the depth.
  let area = 0;
  const loop = edges.flatMap((e) => e.pts.slice(0, -1));
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length];
    area += (a[0] * b[1] - b[0] * a[1]) / 2;
  }
  const litres = (Math.abs(area) * D) / 1000;
  const strap = p.waist + WEBBING.adjust + WEBBING.caught - p.width;
  const sewn = seams.reduce((l, s) => l + polylineLength(pieces.find((q) => q.id === s.b.piece)!.edges.find((e) => e.id === s.b.edge)!.pts), 0);
  return {
    kind: "cushion",
    name: BAG.name,
    pieces,
    seams,
    handles: [],
    dims: [
      { label: "Largeur", value: p.width },
      { label: "Hauteur", value: p.height },
      { label: "Profondeur", value: D },
      { label: "Soufflet (longueur)", value: gusset },
      { label: "Fermeture à glissière", value: Math.ceil(zip + 2) },
      { label: `Sangle ${WEBBING.width} mm`, value: Math.ceil(strap) },
      { label: "Longueur à coudre", value: sewn },
    ],
    sizeNote: [
      { label: "largeur", cm: p.width },
      { label: "profondeur", cm: D },
      `${litres.toFixed(1).replace(".", ",")} L`,
      { label: "fermeture", cm: Math.ceil(zip + 2) },
      { label: `sangle ${WEBBING.width} mm`, cm: Math.ceil(strap) },
      `boucle clip et boucle de réglage ${WEBBING.width} mm`,
    ],
    checks: [],
    webbing: { width: WEBBING.width, length: strap },
    sim: { stuffing: (litres * CONTENTS) / 1000, damping: 3 },
  };
}
