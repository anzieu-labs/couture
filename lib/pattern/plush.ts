import { polylineLength, type P2 } from "./curves";
import { mirror, type Edge, type Handle, type Pattern, type Piece, type Seam } from "./types";

/**
 * A thing made of two sides of the same shape sewn to each other: all the way round and
 * filled — a cushion, a heart —, or left flat — a washable wipe, a pouch open at the top.
 * Nothing of it is worked out from a body: it is not worn (types.ts standsAlone).
 *
 * Coordinates (cm): x across, y up. Each side is symmetric about x = 0 and drawn as the
 * skirt's panels are: its "+" edges, from the bottom of the centre line to its top, then
 * their mirror images. The two sides are the same drawing, so that their edges always meet.
 *
 * A real one is sewn right sides together with an opening left to turn it right side out (and
 * fill it), closed by hand afterwards: not drawn — the simulation sews it as it ends up.
 */

/** Area of a closed outline (cm²). */
function area(loop: P2[]): number {
  let a = 0;
  for (let i = 0; i < loop.length; i++) {
    const p = loop[i], q = loop[(i + 1) % loop.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a) / 2;
}

/**
 * The most two flat sides of area A hold without stretching, as a share of A^(3/2), when they
 * are about as wide as they are long. Two squares of side a hold about 0.2 a³ (the "paper
 * bag" problem: the cloth wrinkles along the seams, and the sides come in — a 45 cm cushion
 * is some 39 cm across once full); two discs (a foil balloon) 0.22 A^(3/2).
 */
const PILLOW = 0.2;

/** What two sides of that outline hold (litres): `capacity` when the shape tells it better than its area does (a long thing). */
export const capacityOf = (outline: P2[]) => (PILLOW * area(outline) ** 1.5) / 1000;

export interface TwoSides {
  name: string;
  /** The "+" edges of a side, from the bottom of the centre line (x = 0) to its top. */
  plus: Edge[];
  /** The points the editor can drag (drawn on the top side). */
  handles?: Handle[];
  /** How full it is (%), of what it holds (`capacity`, litres: capacityOf its outline when left out). Left out: not filled, it lies flat. */
  fill?: number;
  capacity?: number;
  /** The "+" edges left unsewn, with their mirror images: an opening (a pouch's top), hemmed. */
  open?: readonly string[];
  /** Mesh spacing multiplier (Pattern.sim.spacingScale): finer for a small thing. */
  spacingScale?: number;
  dims: Pattern["dims"];
  sizeNote: Pattern["sizeNote"];
}

export function twoSides({ name, plus: drawn, handles = [], fill, capacity, open = [], spacingScale, dims, sizeNote }: TwoSides): Pattern {
  const plus = drawn.map((e): Edge => (open.includes(e.id) ? { ...e, allowance: "hem" } : e));
  const minus: Edge[] = plus.map((e) => ({ ...e, id: e.id.replace("+", "-"), pts: mirror(e.pts) })).reverse();
  const edges = [...plus, ...minus];
  const outline = edges.flatMap((e) => e.pts.slice(0, -1));
  let top = -Infinity, bottom = Infinity, wide = 0;
  for (const [x, y] of outline) {
    top = Math.max(top, y);
    bottom = Math.min(bottom, y);
    wide = Math.max(wide, Math.abs(x));
  }
  const first = plus[0].pts[0], last = plus[plus.length - 1].pts[plus[plus.length - 1].pts.length - 1];
  const piece = (id: "front" | "back", side: string): Piece => ({
    id,
    name: side,
    edges,
    // Along the centre line, inside the piece.
    grain: [[0, last[1] - Math.min(4, (last[1] - first[1]) / 4)], [0, first[1] + Math.min(4, (last[1] - first[1]) / 4)]],
    notches: [
      { edge: plus[plus.length - 1].id, t: 1, count: 1 },
      { edge: plus[0].id, t: 0, count: 1 },
    ],
    quantity: 1,
    symmetric: true,
    label: [-wide / 2, (first[1] + last[1]) / 2],
  });
  const seams: Seam[] = edges.filter((e) => e.allowance === "seam").map((e) => ({
    id: e.id,
    a: { piece: "front", edge: e.id, reverse: false },
    b: { piece: "back", edge: e.id, reverse: false },
  }));
  // Litres of filling: as much as the sides hold, by how full it is asked.
  const stuffing = fill === undefined ? 0 : ((capacity ?? capacityOf(outline)) * fill) / 100;
  const sewn = seams.reduce((l, seam) => l + polylineLength(edges.find((e) => e.id === seam.id)!.pts), 0);
  return {
    kind: "cushion",
    name,
    pieces: [piece("front", "Dessus"), piece("back", "Dessous")],
    seams,
    handles,
    dims: [...dims, { label: "Longueur à coudre", value: sewn }],
    sizeNote: stuffing > 0 ? [...sizeNote, `garnissage ${stuffing.toFixed(1).replace(".", ",")} L`] : sizeNote,
    checks: [],
    // More damping than a garment's: no body holds the thing while it is sewn and filled, only the floor it lies on.
    sim: { ...(stuffing > 0 && { stuffing: stuffing / 1000 }), ...(spacingScale !== undefined && { spacingScale }), damping: 3 },
  };
}

// --- A round cushion ------------------------------------------------------------------------

export interface RoundParams {
  diameter: number;
  fill: number;
}
export const DEFAULT_ROUND: RoundParams = { diameter: 40, fill: 85 };
export const ROUND = { name: "Coussin rond" };

export function draftRound(p: RoundParams = DEFAULT_ROUND): Pattern {
  const r = p.diameter / 2, N = 48;
  const half: P2[] = Array.from({ length: N + 1 }, (_, i) => {
    const a = -Math.PI / 2 + (Math.PI * i) / N;
    return [i === 0 || i === N ? 0 : r * Math.cos(a), r * Math.sin(a)] as P2;
  });
  return twoSides({
    name: ROUND.name,
    plus: [{ id: "side+", pts: half, allowance: "seam" }],
    fill: p.fill,
    dims: [{ label: "Diamètre", value: p.diameter }],
    sizeNote: [{ label: "diamètre", cm: p.diameter }],
  });
}

// --- A heart --------------------------------------------------------------------------------

export interface HeartParams {
  width: number;
  fill: number;
}
export const DEFAULT_HEART: HeartParams = { width: 40, fill: 80 };
export const HEART = { name: "Cœur" };

export function draftHeart(p: HeartParams = DEFAULT_HEART): Pattern {
  // The classic curve (x = 16 sin³t, y = 13 cos t − 5 cos 2t − 2 cos 3t − cos 4t): 32 across, from its point (t = π) up to the dip between its lobes (t = 0).
  const k = p.width / 32, N = 64;
  const half: P2[] = Array.from({ length: N + 1 }, (_, i) => {
    const t = Math.PI * (1 - i / N);
    const x = i === 0 || i === N ? 0 : 16 * Math.sin(t) ** 3;
    return [x * k, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * k] as P2;
  });
  const height = 17 * k + Math.max(...half.map((q) => q[1]));
  return twoSides({
    name: HEART.name,
    plus: [{ id: "side+", pts: half, allowance: "seam" }],
    fill: p.fill,
    dims: [{ label: "Largeur", value: p.width }, { label: "Hauteur", value: height }],
    sizeNote: [{ label: "largeur", cm: p.width }],
  });
}

// --- A washable wipe ------------------------------------------------------------------------

export interface WipeParams {
  /** Side of the square (cm). */
  size: number;
  /** Radius of its corners (cm). */
  corner: number;
}
export const DEFAULT_WIPE: WipeParams = { size: 10, corner: 2 };
export const WIPE = { name: "Lingette lavable" };

/** A square with round corners, two layers sewn all the way round and left flat: a make-up wipe (terry on one side, cotton on the other). */
export function draftWipe(p: WipeParams = DEFAULT_WIPE): Pattern {
  const h = p.size / 2, r = Math.max(0, Math.min(p.corner, h - 0.5)), N = 8;
  // A quarter turn round (cx, cy) from the angle `from`; the corner itself when it is not rounded.
  const arc = (cx: number, cy: number, from: number): P2[] =>
    r > 0 ? Array.from({ length: N + 1 }, (_, i) => [cx + r * Math.cos(from + (Math.PI / 2) * (i / N)), cy + r * Math.sin(from + (Math.PI / 2) * (i / N))] as P2) : [[cx, cy]];
  const half: P2[] = [[0, -h], ...arc(h - r, -h + r, -Math.PI / 2), ...arc(h - r, h - r, 0), [0, h]];
  return twoSides({
    name: WIPE.name,
    plus: [{ id: "side+", pts: half, allowance: "seam" }],
    spacingScale: 0.5,
    dims: [{ label: "Côté", value: p.size }, { label: "Arrondi des coins", value: r }],
    sizeNote: [{ label: "côté", cm: p.size }],
  });
}

// --- A flat pouch ---------------------------------------------------------------------------

export interface PouchParams {
  width: number;
  height: number;
}
export const DEFAULT_POUCH: PouchParams = { width: 22, height: 15 };
export const POUCH = { name: "Pochette plate" };

/** Two rectangles sewn along the bottom and both sides, the top left open and hemmed: a flat pouch (a zip would close it). */
export function draftPouch(p: PouchParams = DEFAULT_POUCH): Pattern {
  const w = p.width / 2, h = p.height / 2;
  return twoSides({
    name: POUCH.name,
    plus: [
      { id: "bottom+", pts: [[0, -h], [w, -h]], allowance: "seam" },
      { id: "side+", pts: [[w, -h], [w, h]], allowance: "seam" },
      { id: "top+", pts: [[w, h], [0, h]], allowance: "seam" },
    ],
    open: ["top+"],
    spacingScale: 0.7,
    dims: [{ label: "Largeur", value: p.width }, { label: "Hauteur", value: p.height }],
    sizeNote: [{ label: "largeur", cm: p.width }, { label: "hauteur", cm: p.height }],
  });
}
