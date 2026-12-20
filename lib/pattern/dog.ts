import { FRONT_LEG_R, torsoGirth, U_FRONT, U_FRONT_LEG } from "../avatar/dog/body";
import { DOG_BUILDS, dogMeasures, type DogMeasures } from "../avatar/dog/sizes";
import { polylineLength, type P2 } from "./curves";
import { mirror, type Edge, type Pattern, type Piece, type Seam, type SeamCheck } from "./types";

/**
 * Garments for a dog (lib/avatar/dog): a coat, a sweater, a bandana. Drafted from the dog's
 * measures — its size (back length) and build (sizes.ts), the chest and neck taken in or let
 * out —, which the pattern carries (Pattern.dog): the dog it is sewn on is built from them.
 *
 * Coat and sweater are cut as dog garments are: a back piece over the spine and the flanks, cut
 * on the fold, and a belly piece under the chest, joined by a seam down each side that leaves a
 * hole for each front leg (and, on the sweater, takes a short sleeve). Coordinates (cm): y along
 * the dog, from the base of its tail (y = 0) towards its head — the z of the dog's frame —, x
 * across, round the body from the middle of the piece. The side seams run through the middle of
 * the front legs, so the belly piece is the band of the chest between them.
 */

export interface DogGarmentParams {
  /** Size: back length, withers → base of the tail (cm). */
  back: number;
  /** Build (sizes.ts DOG_BUILDS, by index). */
  build: number;
  /** Chest and neck girths let out (or taken in) from the size's (cm). */
  chest: number;
  neck: number;
  /** Ease round the chest (cm). */
  ease: number;
  /** How much of the back it covers (%). */
  length: number;
  /** Sleeves' length (cm; 0: none). */
  sleeves: number;
}

export const DEFAULT_DOG_COAT: DogGarmentParams = { back: 40, build: 0, chest: 0, neck: 0, ease: 8, length: 100, sleeves: 0 };
export const DEFAULT_DOG_SWEATER: DogGarmentParams = { back: 35, build: 0, chest: 0, neck: 0, ease: 4, length: 88, sleeves: 6 };
export const DEFAULT_BANDANA = { back: 40, build: 0, chest: 0, neck: 0, ease: 4, drop: 40 };
export type BandanaParams = typeof DEFAULT_BANDANA;

export const DOG_COAT = { name: "Manteau pour chien" };
export const DOG_SWEATER = { name: "Pull pour chien" };
export const BANDANA = { name: "Bandana pour chien" };

/** The dog a garment is drafted on: its size and build, the girths as let out. */
export function dogOf(p: { back: number; build: number; chest: number; neck: number }): DogMeasures {
  const build = DOG_BUILDS[Math.min(DOG_BUILDS.length - 1, Math.max(0, Math.round(p.build)))];
  const m = dogMeasures(p.back, build);
  const chest = Math.max(15, m.chest + p.chest);
  return { ...m, chest, waist: (m.waist * chest) / m.chest, neck: Math.max(10, m.neck + p.neck) };
}

/** Arc length from the bottom of an ellipse of half axes 1 (across) and `aspect` (deep) to where it is `x` across, over its perimeter. */
function arcShare(x: number, aspect: number) {
  const N = 400;
  let total = 0, upTo = 0;
  for (let i = 0; i < N; i++) {
    const t0 = (2 * Math.PI * i) / N, t1 = (2 * Math.PI * (i + 1)) / N;
    const d = Math.hypot(Math.sin(t1) - Math.sin(t0), aspect * (Math.cos(t1) - Math.cos(t0)));
    total += d;
    if (Math.sin(t1) <= x && t1 <= Math.PI / 2) upTo += d;
  }
  return upTo / total;
}

const pts = (n: number, f: (t: number) => P2): P2[] => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const half = (edges: Edge[]): Edge[] => [...edges, ...edges.map((e) => ({ ...e, id: e.id.replace("+", "-"), pts: mirror(e.pts) })).reverse()];
const lengthOf = (edges: Edge[], id: string) => polylineLength(edges.find((e) => e.id === id)!.pts);

interface Body {
  /** Back piece, belly piece, sleeves (if any). */
  pieces: Piece[];
  seams: Seam[];
  checks: SeamCheck[];
  neckline: number;
}

/** Coat or sweater: back and belly pieces, sleeves when asked. */
function dogBody(m: DogMeasures, p: DogGarmentParams, bellyEnd: number): Body {
  const B = m.back;
  const zOf = (u: number) => B * (1 - u);
  const girth = (z: number) => torsoGirth(m, 1 - z / B) + p.ease;
  // Where the middle of a front leg is round the chest, from the bottom (sizes the belly piece).
  const legShare = arcShare(0.6, m.chestAspect);
  const hd = (z: number) => (0.5 - legShare) * girth(z);
  const hv = (z: number) => legShare * girth(z);
  // The leg hole: round the top of the leg, roomier with the ease.
  const rLeg = FRONT_LEG_R[0] * m.chest;
  const zL = zOf(U_FRONT_LEG);
  // The front: the side seam ends on the chest, the belly piece goes up to the throat, the back
  // piece to the withers.
  const zF = zOf(U_FRONT * 0.75);
  const zT = zOf(U_FRONT * 0.95);
  // The hole leaves at least 2 cm of side seam in front of it (a small dog's chest is short).
  const hr = Math.min(1.3 * rLeg + 1 + p.ease / 10, zF - zL - 2);
  const dd = Math.min(0.9 * rLeg + 0.5 + p.ease / 12, 0.45 * hd(zL));
  const dv = Math.min(0.85 * hv(zL), dd);
  const zHem = Math.min(zL - hr - 4, zOf(p.length / 100));
  const zV = Math.max(zHem, Math.min(zL - hr - 2, zOf(bellyEnd)));
  const side = (f: (z: number) => number, z0: number, z1: number): P2[] => pts(Math.max(2, Math.ceil(Math.abs(z1 - z0) / 1.5)), (t) => [f(z0 + (z1 - z0) * t), z0 + (z1 - z0) * t]);
  const hole = (f: (z: number) => number, depth: number, z0: number, z1: number): P2[] =>
    pts(16, (t) => {
      const z = z0 + (z1 - z0) * t;
      const s = (z - zL) / hr;
      return [f(z) - depth * Math.sqrt(Math.max(0, 1 - s * s)), z];
    });
  const sewn = p.sleeves > 0 ? "seam" : "hem";
  const neckDrop = 0.06 * B;

  const back: Edge[] = half([
    { id: "hem+", pts: [[0, zHem], [hd(zHem), zHem]], allowance: "hem" },
    ...(zV > zHem + 0.5 ? [{ id: "flank+", pts: side(hd, zHem, zV), allowance: "hem" as const }] : []),
    { id: "sideBack+", pts: side(hd, zV, zL - hr), allowance: "seam" },
    { id: "leg+", pts: hole(hd, dd, zL - hr, zL + hr), allowance: sewn },
    { id: "sideFront+", pts: side(hd, zL + hr, zF), allowance: "seam" },
    { id: "neck+", pts: pts(10, (t) => [hd(zF) * (1 - t) ** 1.4, zF - (zF - B + neckDrop) * Math.sin((t * Math.PI) / 2)]), allowance: "hem" },
  ]);
  const belly: Edge[] = half([
    { id: "hem+", pts: [[0, zV], [hv(zV), zV]], allowance: "hem" },
    { id: "sideBack+", pts: side(hv, zV, zL - hr), allowance: "seam" },
    { id: "legBack+", pts: hole(hv, dv, zL - hr, zL), allowance: sewn },
    { id: "legFront+", pts: hole(hv, dv, zL, zL + hr), allowance: sewn },
    { id: "sideFront+", pts: side(hv, zL + hr, zF), allowance: "seam" },
    { id: "neck+", pts: pts(8, (t) => [hv(zF) * (1 - t), zF + (zT - zF) * Math.sin((t * Math.PI) / 2)]), allowance: "hem" },
  ]);
  const piece = (id: string, name: string, edges: Edge[], zone: Piece["zone"], y0: number, y1: number, w: number): Piece => ({
    id,
    name,
    edges,
    grain: [[0, y0 + 2], [0, y1 - 2]],
    notches: [{ edge: "sideFront+", t: 0, count: 1 }],
    quantity: 1,
    symmetric: true,
    label: [-w / 2, (y0 + y1) / 2],
    zone,
  });
  const pieces = [piece("back", "Dos", back, "dogBack", zHem, B, hd(zL)), piece("belly", "Ventre", belly, "dogBelly", zV, zF, hv(zL))];
  // Both pieces' "+" sides are the dog's right (x < 0, lib/garment/placeDog.ts): each side seam
  // joins an edge of one to the same edge of the other, both drawn from the tail to the head.
  const across = (edge: string, kind: string): Seam[] => ["+", "-"].map((s) => ({ id: `${kind}${s}`, a: { piece: "back", edge: `${edge}${s}`, reverse: false }, b: { piece: "belly", edge: `${edge}${s}`, reverse: false } }));
  const seams = [...across("sideBack", "dogSideBack"), ...across("sideFront", "dogSideFront")];
  if (p.sleeves > 0) {
    const Ld = lengthOf(back, "leg+");
    const Lv = lengthOf(belly, "legBack+") + lengthOf(belly, "legFront+");
    const W = Ld + Lv, Wc = Math.max(2 * Math.PI * FRONT_LEG_R[1] * m.chest + p.ease / 2 + 2, 0.75 * W), Ls = p.sleeves;
    const sleeve = (id: string): Piece => ({
      id,
      name: "Manche",
      edges: [
        { id: "cuff", pts: [[-Wc / 2, -Ls], [Wc / 2, -Ls]], allowance: "hem" },
        { id: "underA", pts: [[Wc / 2, -Ls], [W / 2, 0]], allowance: "seam" },
        { id: "capA", pts: [[W / 2, 0], [Ld / 2, 0]], allowance: "seam" },
        { id: "capTop", pts: pts(8, (t) => [Ld / 2 - Ld * t, 0]), allowance: "seam" },
        { id: "capB", pts: [[-Ld / 2, 0], [-W / 2, 0]], allowance: "seam" },
        { id: "underB", pts: [[-W / 2, 0], [-Wc / 2, -Ls]], allowance: "seam" },
      ],
      grain: [[0, -Ls + 1], [0, -1]],
      notches: [{ edge: "capTop", t: 0.5, count: 1 }],
      quantity: 1,
      symmetric: false,
      label: [0, -Ls / 2],
      zone: id === "sleeveL" ? "dogLegL" : "dogLegR",
    });
    pieces.push(sleeve("sleeveL"), sleeve("sleeveR"));
    // The left sleeve (x > 0) meets the "−" side of the hole, the right one its "+" side; each
    // goes round its leg from the outside (its cap's middle, on the back piece) to the inside.
    // (Worked out from where each is laid: lib/garment/placeDog.ts.)
    let caps = 0;
    const cap = (s: string, edge: string, piece: string, other: string): Seam => ({ id: `dogArmhole·${++caps}`, a: { piece: s, edge, reverse: false }, b: { piece, edge: other, reverse: piece === "back" } });
    seams.push(
      cap("sleeveL", "capTop", "back", "leg-"),
      cap("sleeveL", "capA", "belly", "legBack-"),
      cap("sleeveL", "capB", "belly", "legFront-"),
      cap("sleeveR", "capTop", "back", "leg+"),
      cap("sleeveR", "capA", "belly", "legFront+"),
      cap("sleeveR", "capB", "belly", "legBack+"),
      { id: "dogUnderarm·1", a: { piece: "sleeveL", edge: "underA", reverse: false }, b: { piece: "sleeveL", edge: "underB", reverse: true } },
      { id: "dogUnderarm·2", a: { piece: "sleeveR", edge: "underA", reverse: false }, b: { piece: "sleeveR", edge: "underB", reverse: true } },
    );
  }
  const checks: SeamCheck[] = [
    { seam: "dogSideBack+", label: "Côté, derrière la patte", kind: "match" },
    { seam: "dogSideFront+", label: "Côté, devant la patte", kind: "match" },
  ];
  const neckline = 2 * (lengthOf(back, "neck+") + lengthOf(belly, "neck+"));
  return { pieces, seams, checks, neckline };
}

function dogGarment(name: string, p: DogGarmentParams, bellyEnd: number): Pattern {
  const m = dogOf(p);
  const { pieces, seams, checks, neckline } = dogBody(m, p, bellyEnd);
  return {
    kind: "dog",
    name,
    pieces,
    seams,
    handles: [],
    dims: [
      { label: "Longueur de dos", value: m.back },
      { label: "Tour de poitrine", value: m.chest },
      { label: "Tour de cou", value: m.neck },
      { label: "Encolure", value: neckline },
    ],
    sizeNote: [`taille ${Math.round(m.back)}`, { label: "poitrine", cm: m.chest }, { label: "cou", cm: m.neck }],
    checks,
    dog: { ...m, ease: p.ease },
    sim: { fallRoom: 0.1, ...(m.back < 30 && { spacingScale: 0.8 }) },
  };
}

/** A coat: over the back to the base of the tail, held round the chest by the belly piece. */
export const draftDogCoat = (p: DogGarmentParams = DEFAULT_DOG_COAT) => dogGarment(DOG_COAT.name, p, 0.42);

/** A sweater: shorter, the belly piece to the waist, short sleeves. */
export const draftDogSweater = (p: DogGarmentParams = DEFAULT_DOG_SWEATER) => dogGarment(DOG_SWEATER.name, p, 0.62);

/**
 * A bandana: a band round the neck, closed at the back of it, with a point hanging over the
 * chest. Cut on the fold down the middle of the point.
 */
export function draftBandana(p: BandanaParams = DEFAULT_BANDANA): Pattern {
  const m = dogOf(p);
  const L = m.neck + p.ease, h = 4;
  const T = 0.3 * L, D = (p.drop / 100) * L;
  const edges = half([
    { id: "point+", pts: [[0, -D], [T, 0]], allowance: "hem" },
    { id: "band+", pts: [[T, 0], [L / 2, 0]], allowance: "hem" },
    { id: "end+", pts: [[L / 2, 0], [L / 2, h]], allowance: "seam" },
    { id: "top+", pts: [[L / 2, h], [0, h]], allowance: "hem" },
  ]);
  return {
    kind: "dog",
    name: BANDANA.name,
    pieces: [{ id: "bandana", name: "Bandana", edges, grain: [[0, -D + 2], [0, h - 1]], notches: [], quantity: 1, symmetric: true, label: [-L / 6, h / 2], zone: "dogNeck" }],
    seams: [{ id: "dogNape", a: { piece: "bandana", edge: "end+", reverse: false }, b: { piece: "bandana", edge: "end-", reverse: true } }],
    handles: [],
    dims: [
      { label: "Tour de cou", value: m.neck },
      { label: "Longueur du bandeau", value: L },
      { label: "Pointe", value: D },
    ],
    sizeNote: [`taille ${Math.round(m.back)}`, { label: "cou", cm: m.neck }],
    checks: [],
    dog: m,
    sim: { fallRoom: 0.1, spacingScale: 0.7 },
  };
}
