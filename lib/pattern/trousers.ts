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

export const DEFAULT_TROUSERS: TrousersParams = { length: 0, waistEase: 2, hipEase: 4, riseEase: 2, knee: 0, hem: 0 };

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
/**
 * A straight leg's girth at the knee and at the hem, from the hips: nearly the same, so that the
 * leg falls straight. With the hem at 44 % of the hips, the leg narrowed down to the ankle and the
 * hem stood out round it: on legs that stand apart, it looked flared.
 */
export const kneeAuto = (m: BodyMeasures) => Math.round(Math.max(0.5 * m.hips, 0.8 * m.thigh + 6));
export const hemAuto = (m: BodyMeasures) => Math.round(Math.max(0.46 * m.hips, 0.7 * m.thigh + 4));
/** Shorts: the hem is as wide as the thigh there, and some. */
export const shortsHemAuto = (m: BodyMeasures) => Math.round(m.thigh + 14);

export interface TrousersStyle {
  name: string;
  autoLength: (m: BodyMeasures) => number;
  autoHem: (m: BodyMeasures) => number;
}

export const TROUSERS: TrousersStyle = { name: "Pantalon droit", autoLength: trousersAutoLength, autoHem: hemAuto };
export const SHORTS: TrousersStyle = { name: "Short", autoLength: shortsAutoLength, autoHem: shortsHemAuto };

/** How far in from the hip (cm) the side of a straight leg is at the knee. */
const SIDE_IN = 1.5;

/**
 * Waist darts. The waist is far narrower than the hips — a woman's by 25 to 35 cm —, and that
 * difference cannot all be taken in at the side seams: it is the belly and the seat that the
 * waist curves in from, not the sides. Curved in by all of it, the side stood off the high hip
 * (the cloth bulged at the sides, gathered at the centre back). As patternmaking methods share
 * it (W. Aldrich, Metric Pattern Cutting; skirt and trouser blocks of French fashion courses):
 * the centre back is slanted in (LegSizes.topIn), each side seam takes up to `side`, and the
 * rest goes into darts — at the back, longer, where the seat is; at the front, short and
 * shallow —, each at most `width` wide, two at most.
 */
const DARTS = {
  front: { side: 2.5, width: 2.5, most: 2, length: 9, at: [0.5, 0.35] },
  back: { side: 2, width: 3, most: 2, length: 13, at: [0.5, 0.33] },
};
/** The least worth a dart (cm): under it, the side takes it. */
const LEAST_DART = 0.6;

/** The darts of a piece whose waist is `excess` narrower than its hip (cm), the side taking its share. */
function waistDarts(excess: number, rule: (typeof DARTS)["front"], hd: number): LegSizes["darts"] {
  const total = Math.min(rule.width * rule.most, excess - rule.side);
  if (total < LEAST_DART) return [];
  const n = Math.min(rule.most, Math.ceil(total / rule.width));
  // One dart half-way along the waist; two at a third and two thirds (`at`: the first's place; the second as far from the side).
  const places = n === 1 ? [rule.at[0]] : [rule.at[1], 1 - rule.at[1]];
  const length = Math.min(rule.length, hd - 3);
  return places.map((at) => ({ at, width: total / n, length }));
}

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
  /** Waist darts: where along the waist (fraction of W from the centre line), how wide at the waist and how long (cm). */
  darts: { at: number; width: number; length: number }[];
}

/** The outline of a front or a back of the left leg (`drop`: how much lower its crotch point is). */
function legPiece(kind: "front" | "back", s: LegSizes, drop: number, edits: PatternEdits) {
  const { W, Hh, hd, D, K, L, ext, topIn, topUp, kh, hh, darts } = s;
  // The waist is as wide as the piece's share of the waist with its darts open.
  const open = W + darts.reduce((sum, d) => sum + d.width, 0);
  const P = new PointSet(kind, `${kind}+`, edits);
  const knee = L > K + 4;
  // The crease line: half-way across the leg at the crotch — or further out, so that the side
  // falls straight from the hip (SIDE_IN in from it at the knee) and the leg narrows on its
  // inside only. Centred on the crotch, the side came in under the hip as much as the inside
  // leg did, and on the wide hips of the woman's mannequin the leg looked puffed above the knee
  // and flared below it.
  const xc = Math.max((Hh - ext) / 2, Hh - SIDE_IN - (knee ? kh : hh));
  const CW = P.anchor("CW", kind === "front" ? "Milieu devant · taille" : "Milieu dos · taille", [topIn, topUp]);
  const C1 = P.anchor("C1", "Début de fourche", [0, -Math.min(hd, 0.6 * D)]);
  const X = P.anchor("X", "Fourche", [-ext, -D - drop]);
  const KI = knee ? P.anchor("KI", "Genou · intérieur", [xc - kh, -K]) : null;
  const HI = P.anchor("HI", "Bas · intérieur", [xc - hh, -L]);
  const HO = P.anchor("HO", "Bas · côté", [xc + hh, -L]);
  const KO = knee ? P.anchor("KO", "Genou · côté", [xc + kh, -K]) : null;
  const HS = P.anchor("HS", "Hanche", [Hh, -hd]);
  const WS = P.anchor("WS", "Taille · côté", [open + topIn, 0.6]);

  const r = C1[1] - X[1];
  // The crotch: down the centre line, then round under the body to the crotch point, level there.
  const crotch = [CW, ...cubic(C1, [C1[0], C1[1] - 0.55 * r], [X[0] + 0.45 * ext, X[1]], X)];
  // Inside leg: from the crotch point in towards the knee (or the hem), then straight down.
  const inner = KI ?? HI;
  const dy = X[1] - inner[1];
  const inseam = [...cubic(X, [X[0] + 0.35 * (inner[0] - X[0]), X[1] - 0.3 * dy], [inner[0], inner[1] + 0.4 * dy], inner), ...(KI ? [HI] : [])];
  // Side: straight up from the hem to the knee and on towards the hip, turning upright only
  // just under it, then in to the waist nearly straight — the body is: curved out as a skirt's
  // hip is, the side stood 4 to 5 cm off the high hip, where the pockets are. (Kept upright from the hip far down the thigh, the side
  // left the most cloth where the leg is already narrower than the hips: it puffed out there.)
  const outer = KO ?? HO;
  const up = HS[1] - outer[1];
  const side = [...(KO ? [HO] : []), ...cubic(outer, [outer[0] + 0.45 * (HS[0] - outer[0]), outer[1] + 0.45 * up], [HS[0], HS[1] - 0.15 * up], HS), ...cubic(HS, [Hh, HS[1] + 0.2 * hd], [WS[0] + 0.35 * (HS[0] - WS[0]), WS[1] + 0.35 * (HS[1] - WS[1])], WS).slice(1)];
  // The waist, from the side to the centre line, cut by the darts: each a V whose two legs are
  // sewn together (draftTrousers), taking in the cloth the waist has more than the body there.
  const yAt = (x: number) => CW[1] + ((WS[1] - CW[1]) * (x - CW[0])) / (WS[0] - CW[0] || 1);
  const waistEdges: Edge[] = [];
  let from = WS, x = topIn;
  const tops = darts.map((d) => {
    const centre = x + d.at * W + d.width / 2;
    x += d.width;
    return { centre, ...d };
  });
  tops.sort((p, q) => q.centre - p.centre).forEach((d, k) => {
    const outer: P2 = [d.centre + d.width / 2, yAt(d.centre + d.width / 2)], inner: P2 = [d.centre - d.width / 2, yAt(d.centre - d.width / 2)];
    const apex: P2 = [d.centre, yAt(d.centre) - d.length];
    waistEdges.push({ id: k ? `waist${k + 1}+` : "waist+", pts: [from, outer], allowance: "seam" });
    waistEdges.push({ id: `dart${k + 1}a+`, pts: [outer, apex], allowance: "seam" }, { id: `dart${k + 1}b+`, pts: [apex, inner], allowance: "seam" });
    from = inner;
  });
  waistEdges.push({ id: darts.length ? `waist${darts.length + 1}+` : "waist+", pts: [from, CW], allowance: "seam" });
  const waist: P2[] = [WS, CW];
  const plus: Edge[] = [
    { id: "hem+", pts: [HI, HO], allowance: "hem" },
    { id: "side+", pts: side, allowance: "seam" },
    ...waistEdges,
    { id: "crotch+", pts: crotch, allowance: "seam" },
    { id: "inseam+", pts: inseam, allowance: "seam" },
  ];
  return { edges: plus, handles: P.handles, xc, X, HS, side, inseam, crotch, waist, waistEdges, darts: darts.length, hem: [HI, HO] as P2[] };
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
  const front: LegSizes = { W: Wt / 4 - 0.5, Hh: H / 4 - 1, hd, D, K, L, ext: H / 16, topIn: 0, topUp: 0, kh: (kneeG / 2 - 1) / 2, hh: (hemAt / 2 - 1) / 2, darts: [] };
  const back: LegSizes = { W: Wt / 4 + 0.5, Hh: H / 4 + 1, hd, D, K, L, ext: H / 9, topIn: 2.5, topUp: 1.5, kh: (kneeG / 2 + 1) / 2, hh: (hemAt / 2 + 1) / 2, darts: [] };
  front.darts = waistDarts(front.Hh - front.W, DARTS.front, hd);
  back.darts = waistDarts(back.Hh - back.W - back.topIn, DARTS.back, hd);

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
    // The darts: the two legs of each sewn together, from the waist down to its point.
    ...(["+", "-"] as const).flatMap((s) =>
      [["front", f.darts], ["back", k.darts]].flatMap(([piece, n]) =>
        Array.from({ length: n as number }, (_, i): Seam => ({ id: `${piece}Dart${i + 1}${s}`, a: { piece: `${piece}${s}`, edge: `dart${i + 1}a${s}`, reverse: false }, b: { piece: `${piece}${s}`, edge: `dart${i + 1}b${s}`, reverse: true } })),
      ),
    ),
  ];

  // The waist once sewn: its stretches between the darts.
  const closed = (d: ReturnType<typeof legPiece>) => d.waistEdges.filter((e) => e.id.startsWith("waist")).reduce((sum, e) => sum + polylineLength(e.pts), 0);
  const waist = 2 * (closed(f) + closed(k));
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
