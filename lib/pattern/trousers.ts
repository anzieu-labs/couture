import { cubic, polylineLength, type P2 } from "./curves";
import { mirror, NO_EDITS, PointSet, type Belt, type BodyMeasures, type Edge, type Pattern, type PatternEdits, type Piece, type Seam } from "./types";

/**
 * Trousers: two legs, each a front and a back — four pieces —, sewn down the sides and the
 * inside legs (the inseams), and to the other leg along the crotch seam, from the centre front
 * waist under the body to the centre back waist. No darts and no fly: the waist-to-hip
 * difference is taken in the side seams and at the centre back, and a waistband holds it.
 *
 * The front's crotch reaches a little past the centre line (its extension, about a sixteenth
 * of the hips), the back's twice as far and a little lower, where the seat is: the back crotch
 * is dropped until the two inseams of a leg are as long as each other. The centre back is
 * slanted and raised over the small of the back.
 *
 * Coordinates (cm): x across (the wearer's left is +x), y up, origin at the centre front of
 * the waist; the left leg's pieces mostly at x ≥ 0, the right one's their mirror images. Each
 * piece is drawn as seen from the front, the back too: placed round the hips above the crotch
 * and round its leg below it (lib/garment/place.ts).
 */

export interface TrousersParams {
  /** Waist → hem at the side (cm); 0 = automatic. */
  length: number;
  /** Total ease at the waist, at the hips, and down the crotch (cm). */
  waistEase: number;
  hipEase: number;
  riseEase: number;
  /** Girth of a leg at the knee and at the hem (cm); 0 = automatic. */
  knee: number;
  hem: number;
}

export const DEFAULT_TROUSERS: TrousersParams = { length: 0, waistEase: 2, hipEase: 6, riseEase: 2, knee: 0, hem: 0 };

/** The waistband trousers come with (types.ts Belt), as a skirt does: they would slide off the hips without it. */
export const TROUSERS_BELTS: readonly Belt[] = [{ piece: "front+", edge: "waist+", stretch: 0 }];

/**
 * A full length's automatic length: down to the ankle bone, not lower. Walking, a hem that
 * reaches the foot folds over itself at every step (tools/sim-bench, jersey: some 600 crossings
 * with the hem 6 cm off the floor, against a fifth of that at 10 cm in denim).
 */
export const trousersAutoLength = (m: BodyMeasures) => Math.round(m.waistToFloor - 10);
/** Shorts: a hand's breadth below the crotch. */
export const shortsAutoLength = (m: BodyMeasures) => Math.round(m.waistToCrotch + 14);
/** A straight leg's girth at the knee and at the hem, from the hips. */
export const kneeAuto = (m: BodyMeasures) => Math.round(Math.max(0.5 * m.hips, 0.8 * m.thigh + 6));
export const hemAuto = (m: BodyMeasures) => Math.round(Math.max(0.44 * m.hips, 0.7 * m.thigh + 4));
/** Shorts: the hem is as wide as the thigh there, and some. */
export const shortsHemAuto = (m: BodyMeasures) => Math.round(m.thigh + 14);

export interface TrousersStyle {
  name: string;
  autoLength: (m: BodyMeasures) => number;
  autoHem: (m: BodyMeasures) => number;
}

export const TROUSERS: TrousersStyle = { name: "Pantalon droit", autoLength: trousersAutoLength, autoHem: hemAuto };
export const SHORTS: TrousersStyle = { name: "Short", autoLength: shortsAutoLength, autoHem: shortsHemAuto };

/** How far the back crotch may be dropped to even the inseams (cm), and the search's step. */
const DROP = { max: 4, step: 0.05 };

interface LegSizes {
  /** Waist and hip widths of the piece, from the centre line (cm). */
  W: number;
  Hh: number;
  /** Waist → hip, waist → crotch, waist → knee, waist → hem (cm). */
  hd: number;
  D: number;
  K: number;
  L: number;
  /** Crotch extension past the centre line; the centre line's top: how far in from x = 0 and how high (cm). */
  ext: number;
  topIn: number;
  topUp: number;
  /** Half widths of the leg at the knee and at the hem (cm). */
  kh: number;
  hh: number;
}

/** The outline of a front or a back of the left leg (`drop`: how much lower its crotch point is). */
function legPiece(kind: "front" | "back", s: LegSizes, drop: number, edits: PatternEdits) {
  const { W, Hh, hd, D, K, L, ext, topIn, topUp, kh, hh } = s;
  const P = new PointSet(kind, `${kind}+`, edits);
  // The crease line: half-way across the leg at the crotch.
  const xc = (Hh - ext) / 2;
  const knee = L > K + 4;
  const CW = P.anchor("CW", kind === "front" ? "Milieu devant · taille" : "Milieu dos · taille", [topIn, topUp]);
  const C1 = P.anchor("C1", "Début de fourche", [0, -Math.min(hd, 0.6 * D)]);
  const X = P.anchor("X", "Fourche", [-ext, -D - drop]);
  const KI = knee ? P.anchor("KI", "Genou · intérieur", [xc - kh, -K]) : null;
  const HI = P.anchor("HI", "Bas · intérieur", [xc - hh, -L]);
  const HO = P.anchor("HO", "Bas · côté", [xc + hh, -L]);
  const KO = knee ? P.anchor("KO", "Genou · côté", [xc + kh, -K]) : null;
  const HS = P.anchor("HS", "Hanche", [Hh, -hd]);
  const WS = P.anchor("WS", "Taille · côté", [W + topIn, 0.6]);

  const r = C1[1] - X[1];
  // The crotch: down the centre line, then round under the body to the crotch point, level there.
  const crotch = [CW, ...cubic(C1, [C1[0], C1[1] - 0.55 * r], [X[0] + 0.45 * ext, X[1]], X)];
  // Inside leg: from the crotch point in towards the knee (or the hem), then straight down.
  const inner = KI ?? HI;
  const dy = X[1] - inner[1];
  const inseam = [...cubic(X, [X[0] + 0.35 * (inner[0] - X[0]), X[1] - 0.3 * dy], [inner[0], inner[1] + 0.4 * dy], inner), ...(KI ? [HI] : [])];
  // Side: straight up from the hem (to the knee), curving out to the hip, then in to the waist.
  const outer = KO ?? HO;
  const up = HS[1] - outer[1];
  const side = [...(KO ? [HO] : []), ...cubic(outer, [outer[0], outer[1] + 0.4 * up], [HS[0], HS[1] - 0.35 * up], HS), ...cubic(HS, [Hh, -0.55 * hd], [W + topIn + 0.35 * (Hh - W - topIn), 0.6 - 0.25 * hd], WS).slice(1)];
  const waist: P2[] = [WS, CW];
  const plus: Edge[] = [
    { id: "hem+", pts: [HI, HO], allowance: "hem" },
    { id: "side+", pts: side, allowance: "seam" },
    { id: "waist+", pts: waist, allowance: "seam" },
    { id: "crotch+", pts: crotch, allowance: "seam" },
    { id: "inseam+", pts: inseam, allowance: "seam" },
  ];
  return { edges: plus, handles: P.handles, xc, X, HS, side, inseam, crotch, waist, hem: [HI, HO] as P2[] };
}

/** The same piece for the right leg: the mirror image, its edges named "-". */
const minus = (edges: Edge[]): Edge[] => edges.map((e) => ({ ...e, id: e.id.replace("+", "-"), pts: mirror(e.pts) })).reverse();

export function draftTrousers(b: BodyMeasures, p: TrousersParams = DEFAULT_TROUSERS, edits: PatternEdits = NO_EDITS, style: TrousersStyle = TROUSERS): Pattern {
  const H = b.hips + p.hipEase, Wt = b.waist + p.waistEase;
  const D = b.waistToCrotch + p.riseEase;
  const hd = Math.min(b.waistToHip, D - 4);
  const L = Math.max(D + 6, p.length > 0 ? p.length : style.autoLength(b));
  const K = b.waistToKnee;
  // Never narrower than the thigh can pass through, at the knee and at the hem (with some room).
  const kneeG = p.knee > 0 ? p.knee : kneeAuto(b);
  const hemG = p.hem > 0 ? p.hem : style.autoHem(b);
  // At the hem of shorts the leg is near its widest: no narrower than the thigh and some.
  const hemAt = L < K ? Math.max(hemG, b.thigh + 6) : hemG;
  const front: LegSizes = { W: Wt / 4 - 0.5, Hh: H / 4 - 1, hd, D, K, L, ext: H / 16, topIn: 0, topUp: 0, kh: (kneeG / 2 - 1) / 2, hh: (hemAt / 2 - 1) / 2 };
  const back: LegSizes = { W: Wt / 4 + 0.5, Hh: H / 4 + 1, hd, D, K, L, ext: H / 9, topIn: 2.5, topUp: 2, kh: (kneeG / 2 + 1) / 2, hh: (hemAt / 2 + 1) / 2 };

  const f = legPiece("front", front, 0, edits);
  // The back crotch dropped until its inseam is as long as the front's.
  const target = polylineLength(f.inseam);
  let drop = 0, best = Infinity;
  for (let d = 0; d <= DROP.max; d += DROP.step) {
    const gap = Math.abs(polylineLength(legPiece("back", back, d, NO_EDITS).inseam) - target);
    if (gap < best) [best, drop] = [gap, d];
  }
  const k = legPiece("back", back, drop, edits);

  const piece = (id: string, name: string, d: ReturnType<typeof legPiece>, edges: Edge[], zone: Piece["zone"], sign: 1 | -1, count: 1 | 2): Piece => ({
    id,
    name,
    edges,
    grain: [[sign * d.xc, -D - 4], [sign * d.xc, -L + 5]],
    notches: [
      { edge: sign > 0 ? "side+" : "side-", t: sign > 0 ? polylineLength(d.side.slice(0, d.side.indexOf(d.HS) + 1)) / polylineLength(d.side) : 1 - polylineLength(d.side.slice(0, d.side.indexOf(d.HS) + 1)) / polylineLength(d.side), count },
    ],
    quantity: 2,
    symmetric: false,
    label: [sign * d.xc, -(hd + D) / 2 - 2],
    zone,
  });
  const pieces = [
    piece("front+", "Devant", f, f.edges, "legFrontL", 1, 1),
    piece("front-", "Devant", f, minus(f.edges), "legFrontR", -1, 1),
    piece("back+", "Dos", k, k.edges, "legBackL", 1, 2),
    piece("back-", "Dos", k, minus(k.edges), "legBackR", -1, 2),
  ];
  const seam = (id: string, a: string, b2: string, edge: string, reverse = false): Seam => ({ id, a: { piece: a, edge, reverse: false }, b: { piece: b2, edge: edge.replace("+", reverse ? "-" : "+"), reverse } });
  const seams: Seam[] = [
    ...(["+", "-"] as const).flatMap((s) => [
      { id: `side${s}`, a: { piece: `front${s}`, edge: `side${s}`, reverse: false }, b: { piece: `back${s}`, edge: `side${s}`, reverse: false } },
      { id: `inseam${s}`, a: { piece: `front${s}`, edge: `inseam${s}`, reverse: false }, b: { piece: `back${s}`, edge: `inseam${s}`, reverse: false } },
    ]),
    // The crotch seam, the left leg's to its mirror image: run against each other.
    seam("crotchFront", "front+", "front-", "crotch+", true),
    seam("crotchBack", "back+", "back-", "crotch+", true),
  ];

  const waist = 2 * (polylineLength(f.waist) + polylineLength(k.waist));
  const rise = polylineLength(f.crotch) + polylineLength(k.crotch);
  return {
    kind: "trousers",
    name: style.name,
    pieces,
    seams,
    handles: [...f.handles, ...k.handles],
    dims: [
      { label: "Tour de taille", value: waist },
      { label: "Tour de hanches", value: 2 * (front.Hh + back.Hh) },
      { label: "Fourche (devant + dos)", value: rise },
      { label: "Entrejambe", value: target },
      { label: "Longueur", value: L },
      { label: "Tour du bas", value: polylineLength(f.hem) + polylineLength(k.hem) },
    ],
    sizeNote: [{ label: "taille", cm: waist }, { label: "longueur", cm: L }],
    checks: [
      { seam: "side+", label: "Côté", kind: "match" },
      { seam: "inseam+", label: "Entrejambe", kind: "match" },
    ],
  };
}
