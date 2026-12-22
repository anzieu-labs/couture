import { cubic, polylineLength, resample, type P2 } from "./curves";
import { bodice, sleeveAutoLength, sleeveCap, tshirtAutoLength } from "./tshirt";
import { mirror, NO_EDITS, PointSet, type BodyMeasures, type Clasp, type Edge, type Gather, type Handle, type Pattern, type PatternEdits, type Piece, type PieceId, type Pocket, type Seam, type SeamSide } from "./types";

/**
 * Shirt block: a top open down the front, buttoned, with a collar. Its body is the t-shirt's
 * (tshirt.ts bodice), its front cut in two halves that lap over each other by twice the button
 * extension — the centre fronts, where the buttons are, one on the other.
 *
 *  - A shirt: a yoke over the shoulder blades, shirt tails, a two-piece collar — the stand,
 *    which buttons at the neck, and the collar turned down over it —, sleeves with a slit at the
 *    back, gathered into a buttoned cuff.
 *  - A plain jacket (a work jacket): roomier, a whole back, a straight hem, sleeves hemmed at
 *    the wrist, the same collar larger, whose stand stops at the centre front: nothing buttons
 *    at the neck.
 *
 * The collar, its stand and the cuffs are bands of two layers, one interfaced (types.ts
 * isDoubled): one piece each here, cut twice. The front edges are finished by a facing, as wide
 * as the button stand asks (finish.ts).
 *
 * Coordinates: the body's and the sleeves' are the t-shirt's. The stand and the collar are drawn
 * from the centre back (x = 0) round to the front, x > 0 on the wearer's left; the cuff, under
 * its sleeve, x from the top of the arm on round the wrist, from the slit to the slit.
 */

export interface ShirtParams {
  /** Total chest ease (cm). */
  chestEase: number;
  /** Total length HPS → hem at the centre (cm); 0 = automatic. */
  length: number;
  /** Taken in at the waist, on each side seam (cm). */
  waist: number;
  /** Added to the neck girth for the collar, buttoned (cm). */
  neckEase: number;
  /** Height of the collar at the centre back, and length of its points (cm). */
  collar: number;
  point: number;
  /** Total ease around the biceps (cm). */
  sleeveEase: number;
  /** Sleeve length from the top of the cap, cuff included (cm); 0 = automatic (to the wrist). */
  sleeveLength: number;
  /** Girth of the buttoned cuff (cm); 0 = automatic. A shirt's only. */
  cuff?: number;
}

/** What makes a garment of this block. */
export interface ShirtStyle {
  name: string;
  /** Yoke, shirt tails, stand buttoned at the neck, slit and cuffs — or none of them: a plain jacket. */
  shirt: boolean;
  autoLength: (b: BodyMeasures) => number;
  /** Button extension past the centre front (cm): how far each front goes under or over the other. */
  lap: number;
  /** Height of the collar's stand (cm). */
  stand: number;
}

/** A shirt's automatic length: to the top of the thigh, tucked in or not. */
export const shirtAutoLength = (b: BodyMeasures) => tshirtAutoLength(b) + 4;
/** A jacket's: over the hips. */
export const jacketAutoLength = (b: BodyMeasures) => tshirtAutoLength(b) + 2;
/** A cuff's girth, buttoned: room for the wrist, which grows with the arm (its girth is not measured). */
export const cuffAuto = (b: BodyMeasures) => Math.round(0.42 * b.upperArm + 10);

export const SHIRT: ShirtStyle = { name: "Chemise", shirt: true, autoLength: shirtAutoLength, lap: 1.5, stand: 3 };
export const JACKET: ShirtStyle = { name: "Veste de travail", shirt: false, autoLength: jacketAutoLength, lap: 2.5, stand: 3 };

export const DEFAULT_SHIRT: ShirtParams = { chestEase: 14, length: 0, waist: 0, neckEase: 2.5, collar: 4.5, point: 7, sleeveEase: 9, sleeveLength: 0, cuff: 0 };
export const DEFAULT_JACKET: ShirtParams = { chestEase: 20, length: 0, waist: 0, neckEase: 6, collar: 6, point: 8, sleeveEase: 14, sleeveLength: 0 };

/** Depth of the yoke under the shoulder point's level (cm). */
const YOKE = 9;
/** How much higher the hem is at the sides (shirt tails, cm). */
const TAIL = 5;
/** The cuff's height, how far its under end goes past the slit, and the slit of the sleeve: its length and how far open it is cut (cm). */
const CUFF = { height: 6.5, lap: 2.4, slit: 10, gap: 0.3 };
/** What the sleeve has more than the cuff, gathered into it (cm). */
const GATHERS = 5;
/** Where the slit is across the bottom of the sleeve, from its middle towards the back (fraction of the half width): the elbow's side. */
const SLIT_AT = 0.5;
/** How the neck edge of a stand and of a collar curves up to the front: from where along it, and to what angle (rad). */
const CURVE = { from: 0.4, stand: 0.17, collar: 0.1 };
/** How far the collar's points spread out past its ends (cm). */
const SPREAD = 1.6;

/** Buttons: from the first to the last along the front edge (fractions of it), how many, how big. */
interface Buttons {
  from: number;
  to: number;
  count: number;
  size: number;
}

/** The front's row of buttons on the centre front, the left front over the right one (a man's) or the right over the left (a woman's). */
function frontRow(lap: number, b: Buttons, over: "+" | "-", vertical: boolean): Clasp {
  // The right front is the mirror image of the left one: its edge runs the other way.
  const at = (s: "+" | "-", t: number) => ({ piece: `front${s}`, edge: `cf${s}`, t: s === "+" ? t : 1 - t, offset: [0, lap] as P2 });
  const under = over === "+" ? "-" : "+";
  return { a: at(over, b.from), b: at(under, b.from), row: { kind: "button", to: { a: at(over, b.to), b: at(under, b.to) }, count: b.count, size: b.size, ...(vertical && { vertical }) } };
}

/** One button. */
const button = (a: Clasp["a"], b: Clasp["b"], size: number): Clasp => ({ a, b, row: { kind: "button", to: { a, b }, count: 1, size } });

/** The buttons a shirt comes with: down the front, at the neck, and one at each cuff. */
export function shirtClasps(over: "+" | "-"): Clasp[] {
  const neck = (s: "+" | "-") => ({ piece: "stand", edge: `neckFront${s}`, t: s === "+" ? 1 : 0, offset: [s === "+" ? -SHIRT.lap : SHIRT.lap, SHIRT.stand / 2] as P2 });
  const under = over === "+" ? "-" : "+";
  return [
    frontRow(SHIRT.lap, { from: 0.1, to: 0.82, count: 6, size: 1.1 }, over, true),
    button(neck(over), neck(under), 1.1),
    ...(["+", "-"] as const).map((s) =>
      button({ piece: `cuff${s}`, edge: "endOver", t: 0.5, offset: [0, CUFF.lap / 2] }, { piece: `cuff${s}`, edge: "endUnder", t: 0.5, offset: [0, CUFF.lap / 2] }, 1.1),
    ),
  ];
}

/** A jacket's: down the front, whose edge begins at the neck with the width of the lap. */
export const jacketClasps = (over: "+" | "-"): Clasp[] => [frontRow(JACKET.lap, { from: 0.07, to: 0.8, count: 5, size: 2 }, over, false)];

/** The sleeve gathered into its cuff, on either side of the slit (its twin's likewise: shaping.ts placeShaping). */
export const SHIRT_SHAPING: readonly Gather[] = [
  { kind: "gather", piece: "sleeve+", edge: "hemBack", from: 0.15, to: 0.95 },
  { kind: "gather", piece: "sleeve+", edge: "hemFront", from: 0.05, to: 0.6 },
];

/** Patch pockets: a shirt's on the left of the chest; a jacket's, that one and two at the bottom. */
export const SHIRT_POCKETS: readonly Pocket[] = [{ piece: "front+", at: [10, -19], width: 11, height: 12.5 }];
export const JACKET_POCKETS: readonly Pocket[] = [
  { piece: "front+", at: [11, -20], width: 12, height: 13.5 },
  { piece: "front+", at: [13, -42], width: 16, height: 16.5 },
  { piece: "front-", at: [-13, -42], width: 16, height: 16.5 },
];

/** A polyline cut in two at a length along it. */
function cutAt(pts: P2[], at: number): [P2[], P2[]] {
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (run + l >= at - 1e-9) {
      const u = l ? Math.min(1, Math.max(0, (at - run) / l)) : 0;
      const p: P2 = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
      return [[...pts.slice(0, i), p], [p, ...pts.slice(i)]];
    }
    run += l;
  }
  return [pts, [pts[pts.length - 1], pts[pts.length - 1]]];
}

/** Length along a polyline to where it first crosses a value of x or y (`axis`); its whole length when it does not. */
function lengthTo(pts: P2[], axis: 0 | 1, value: number): number {
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (a[axis] <= value !== b[axis] <= value) return run + l * ((value - a[axis]) / (b[axis] - a[axis]));
    run += l;
  }
  return run;
}

/** The mirror image of the "+" edges, named "-", in loop order. */
const minus = (edges: Edge[]): Edge[] => edges.map((e) => ({ ...e, id: e.id.replace(/\+$/, "-"), pts: mirror(e.pts) })).reverse();

/**
 * A line from the centre back, level at first, then curving up to `angle` at its end, `length`
 * long: the point and the upward normal at a length along it.
 */
function risingLine(length: number, angle: number): (s: number) => { p: P2; n: P2 } {
  const from = CURVE.from * length;
  const turn = (s: number) => angle * Math.max(0, (s - from) / (length - from));
  const STEP = 0.1;
  const pts: P2[] = [[0, 0]];
  for (let s = 0; s < length * 1.2; s += STEP) {
    const a = turn(s + STEP / 2), [x, y] = pts[pts.length - 1];
    pts.push([x + STEP * Math.cos(a), y + STEP * Math.sin(a)]);
  }
  return (s) => {
    const k = Math.max(0, Math.min(pts.length - 2, Math.floor(s / STEP))), u = s / STEP - k, a = turn(s);
    return { p: [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u], n: [-Math.sin(a), Math.cos(a)] };
  };
}

const span = (from: number, to: number, n: number, at: (s: number) => P2): P2[] => Array.from({ length: n + 1 }, (_, i) => at(from + ((to - from) * i) / n));

/** Half of the stand (x ≥ 0): `back` and `front`, the lengths of neckline it is sewn to on either side of the shoulder; `lap`, how much of the front one is past the centre front. */
function standHalf(back: number, front: number, lap: number, height: number): Edge[] {
  const total = back + front, centre = total - lap;
  const line = risingLine(total, CURVE.stand);
  const up = (s: number, h: number): P2 => {
    const { p, n } = line(s);
    return [p[0] + n[0] * h, p[1] + n[1] * h];
  };
  // Its end: rounded from the neckline up to the centre front, where the collar starts; square there without a lap.
  const end: P2[] = lap > 0 ? span(0, Math.PI / 2, 14, (a) => up(centre + lap * Math.cos(a), height * Math.sin(a))) : [up(total, 0), up(total, height)];
  return [
    { id: "neckBack+", pts: span(0, back, 12, (s) => up(s, 0)), allowance: "seam" },
    { id: "neckFront+", pts: span(back, total, 16, (s) => up(s, 0)), allowance: "seam" },
    { id: "end+", pts: end, allowance: "seam" },
    { id: "top+", pts: span(centre, 0, 24, (s) => up(s, height)), allowance: "seam" },
  ];
}

export function draftShirt(b: BodyMeasures, p: ShirtParams = DEFAULT_SHIRT, edits: PatternEdits = NO_EDITS, style: ShirtStyle = SHIRT): Pattern {
  const { shirt, lap } = style;
  const wc = (b.bust + p.chestEase) / 4;
  const wh = Math.max(wc, (b.hips + p.chestEase * 0.8) / 4);
  const len = p.length > 0 ? p.length : style.autoLength(b);
  // A jacket is worn over a shirt: its shoulders a little wider.
  const sw = b.shoulderWidth / 2 + (shirt ? 1 : 2.2), sd = shirt ? 4.5 : 4.2;
  const ad = b.hpsToArmpit + 5 + (shirt ? 0 : 1.5);
  const waist: P2 | null = p.waist > 0 && b.hpsToWaist > ad + 4 && b.hpsToWaist < len - 4 ? [Math.max(wc - p.waist, (b.waist + 4) / 4), b.hpsToWaist] : null;
  const neckOf = (k: number) => ({ nw: (b.neck / 6 + 0.6) * k, front: (b.neck / 6 + 1.4) * k, back: 2 });
  const common = { sw, sd, wc, wh, ad, len, waist, hip: null, flare: 0, sleeveless: false, tail: shirt ? TAIL : 0 };
  const lengthOf = (edges: Edge[], id: string) => polylineLength(edges.find((e) => e.id === id)!.pts);
  const body = (k: number, e: PatternEdits) => {
    const n = neckOf(k);
    return { front: bodice("front", { ...common, nw: n.nw, nd: n.front }, e, "front+"), back: bodice("back", { ...common, nw: n.nw, nd: n.back }, e) };
  };
  // The neckline as long, from centre front to centre front, as the collar goes round the neck.
  const collarGirth = b.neck + p.neckEase;
  let lo = 0.7, hi = 1.8;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2, d = body(mid, NO_EDITS);
    if (2 * (lengthOf(d.front.edges, "neck+") + lengthOf(d.back.edges, "neck+")) < collarGirth) lo = mid;
    else hi = mid;
  }
  const { front, back } = body((lo + hi) / 2, edits);
  const edgeOf = (edges: Edge[], id: string) => edges.find((e) => e.id === id)!;

  // --- The fronts: past the centre front by the lap.
  const CN = edgeOf(front.edges, "neck+").pts.at(-1)!, CH = edgeOf(front.edges, "hem+").pts[0];
  const top: P2 = [-lap, CN[1]], bottom: P2 = [-lap, CH[1]];
  const frontEdges: Edge[] = [
    { ...edgeOf(front.edges, "hem+"), pts: [bottom, ...edgeOf(front.edges, "hem+").pts] },
    edgeOf(front.edges, "side+"),
    edgeOf(front.edges, "arm+"),
    edgeOf(front.edges, "shoulder+"),
    // The collar's stand goes on to the edge of a shirt's front; it stops at a jacket's centre front, and the edge turns there.
    { ...edgeOf(front.edges, "neck+"), pts: shirt ? [...edgeOf(front.edges, "neck+").pts, top] : edgeOf(front.edges, "neck+").pts },
    { id: "cf+", pts: shirt ? [top, bottom] : [CN, top, bottom], allowance: "seam" },
  ];

  // --- The back, its top cut off as the yoke.
  const half = (id: string) => edgeOf(back.edges, id);
  const yokeY = -(sd + YOKE);
  const [armLow, armHigh] = shirt ? cutAt(half("arm+").pts, lengthTo(half("arm+").pts, 1, yokeY)) : [half("arm+").pts, []];
  const across = armLow.at(-1)!;
  const backHalf: Edge[] = shirt
    ? [half("hem+"), half("side+"), { ...half("arm+"), pts: armLow }, { id: "yoke+", pts: [across, [0, across[1]]], allowance: "seam" }]
    : [half("hem+"), half("side+"), half("arm+"), half("shoulder+"), half("neck+")];
  const yokeHalf: Edge[] = [{ id: "yoke+", pts: [[0, across[1]], across], allowance: "seam" }, { ...half("arm+"), pts: armHigh }, half("shoulder+"), half("neck+")];

  // --- The sleeve: its cap fitted to the armhole, as the t-shirt's; a shirt's slit at the back, its bottom gathered into the cuff.
  const bw = b.upperArm + p.sleeveEase;
  const target = (front.armhole + back.armhole) / 2 + (shirt ? 0.4 : 0.8);
  let c0 = 2, c1 = 25;
  for (let i = 0; i < 40; i++) {
    const mid = (c0 + c1) / 2;
    if (polylineLength(sleeveCap(bw, mid)) < target) c0 = mid;
    else c1 = mid;
  }
  const ch = (c0 + c1) / 2, h = bw / 2;
  const whole = Math.max(p.sleeveLength > 0 ? p.sleeveLength : sleeveAutoLength(b) + (shirt ? 1 : 0), ch + 20);
  const sl = whole - (shirt ? CUFF.height : 0);
  const cuff = p.cuff && p.cuff > 0 ? p.cuff : cuffAuto(b);
  const hw = shirt ? cuff + GATHERS : 0.7 * bw;
  const SP = new PointSet("sleeve", "sleeve+", edits);
  const T0: P2 = [0, 0], C0: P2 = [h, -ch];
  const T = SP.anchor("T", "Haut de tête", T0, "vertical");
  const Cf = SP.anchor("C", "Dessous de bras", C0);
  const k1 = SP.control("c1", "Courbe de tête", [0.34 * h, 0], T0, T, "horizontal");
  const k2 = SP.control("c2", "Courbe de tête", [0.55 * h, -ch], C0, Cf);
  // Square to the underarm seams, which lean in towards the wrist (tshirt.ts).
  const taper = Math.atan2(Math.max(0, h - hw / 2), Math.max(1, sl - ch));
  const Hf = SP.anchor("H", "Bas de manche", [hw / 2, -sl - (hw / 2) * Math.tan(taper / 2)]);
  const Cb: P2 = [-Cf[0], Cf[1]], Hb: P2 = [-Hf[0], Hf[1]];
  const capFront = cubic(T, k1, k2, Cf), capBack = mirror(capFront).reverse();
  const k = (2 * Hf[0]) / 3;
  const hem = cubic(Hb, [Hb[0] + k * Math.cos(taper), Hb[1] + k * Math.sin(taper)], [Hf[0] - k * Math.cos(taper), Hf[1] + k * Math.sin(taper)], Hf);
  const slitX = -SLIT_AT * Hf[0];
  const hemBack = cutAt(hem, lengthTo(hem, 0, slitX - CUFF.gap / 2))[0], hemFront = cutAt(hem, lengthTo(hem, 0, slitX + CUFF.gap / 2))[1];
  const slitTop: P2 = [slitX, hemBack.at(-1)![1] + CUFF.slit];
  // The back of the cap is sewn to the back, then to the yoke: cut where the yoke's seam comes.
  const [capYoke, capLow] = cutAt(capBack, shirt ? (polylineLength(capBack) * polylineLength(armHigh)) / back.armhole : 0);
  const sleeveEdges = (): Edge[] => [
    ...(shirt ? [{ id: "capYoke", pts: capYoke, allowance: "seam" as const }] : []),
    { id: "capBack", pts: shirt ? capLow : capBack, allowance: "seam" },
    { id: "underBack", pts: [Cb, Hb], allowance: "seam" },
    ...(shirt
      ? ([
          { id: "hemBack", pts: hemBack, allowance: "seam" },
          { id: "slit", pts: [hemBack.at(-1)!, slitTop, hemFront[0]], allowance: "seam" },
          { id: "hemFront", pts: hemFront, allowance: "seam" },
        ] as Edge[])
      : [{ id: "hem", pts: hem, allowance: "hem" } as Edge]),
    { id: "underFront", pts: [Hf, Cf], allowance: "seam" },
    { id: "capFront", pts: capFront.slice().reverse(), allowance: "seam" },
  ];

  // --- The cuff: from the slit, round the front of the wrist, to the slit again, and under itself.
  const cuffTop = Math.min(...hem.map((q) => q[1])) - 1;
  const cx0 = -cuff / 4, cx1 = cx0 + cuff;
  const joint = cx0 + (cuff * polylineLength(hemFront)) / (polylineLength(hemFront) + polylineLength(hemBack));
  const low = cuffTop - CUFF.height, under = cx1 + CUFF.lap;
  const cuffEdges = (): Edge[] => [
    { id: "bottom", pts: [[cx0, low], [under, low]], allowance: "seam" },
    { id: "endUnder", pts: [[under, low], [under, cuffTop]], allowance: "seam" },
    { id: "lap", pts: [[under, cuffTop], [cx1, cuffTop]], allowance: "seam" },
    { id: "sewnBack", pts: [[cx1, cuffTop], [joint, cuffTop]], allowance: "seam" },
    { id: "sewnFront", pts: [[joint, cuffTop], [cx0, cuffTop]], allowance: "seam" },
    { id: "endOver", pts: [[cx0, cuffTop], [cx0, low]], allowance: "seam" },
  ];

  // --- The stand, fitted to the neckline, and the collar, fitted to the stand.
  const standEdges = standHalf(polylineLength(half("neck+").pts), polylineLength(frontEdges[4].pts), shirt ? lap : 0, style.stand);
  const CP = new PointSet("collar", "collar", edits);
  const neckHalf = polylineLength(standEdges[3].pts);
  const line = risingLine(neckHalf, CURVE.collar);
  const E = line(neckHalf);
  const tip = CP.anchor("P", "Pointe du col", [E.p[0] - E.n[0] * p.point + SPREAD, E.p[1] - E.n[1] * p.point]);
  const mid = CP.anchor("B", "Milieu dos du col", [0, -p.collar], "vertical");
  const collarEdges: Edge[] = [
    { id: "outer+", pts: cubic(mid, [0.55 * tip[0], mid[1]], [tip[0] - 0.3 * neckHalf, tip[1] + 0.03 * neckHalf], tip), allowance: "seam" },
    { id: "point+", pts: [tip, E.p], allowance: "seam" },
    { id: "neck+", pts: span(neckHalf, 0, 24, (s) => line(s).p), allowance: "seam" },
  ];

  const label = (x: number, y: number): P2 => [x, y];
  const both = (edges: Edge[]) => [...edges, ...minus(edges)];
  const bodyLabelY = -(ad + len) / 2;
  const front2 = (s: "+" | "-"): Piece => {
    const sign = s === "+" ? 1 : -1;
    return {
      id: `front${s}`, name: "Devant", edges: s === "+" ? frontEdges : minus(frontEdges), zone: "front", quantity: 2, symmetric: false,
      grain: [[sign * 4, CN[1] - 6], [sign * 4, -len + 8]], label: label((sign * wc) / 2, bodyLabelY),
      // The centre front, at the neck and at the hem.
      notches: (["neck", "hem"] as const).flatMap((id) => {
        const e = frontEdges.find((x) => x.id === `${id}+`)!, t = lap / polylineLength(e.pts);
        const at = id === "neck" ? 1 - t : t;
        return id === "neck" && !shirt ? [] : [{ edge: `${id}${s}`, t: sign > 0 ? at : 1 - at, count: 1 as const }];
      }),
    };
  };
  const pieces: Piece[] = [
    front2("+"),
    front2("-"),
    { id: "back", name: "Dos", edges: both(backHalf), zone: "back", quantity: 1, symmetric: true, grain: [[0, (shirt ? across[1] : 0) - 8], [0, -len + 8]], label: label(-wc / 2, bodyLabelY), notches: [{ edge: "hem+", t: 0, count: 1 }] },
  ];
  if (shirt)
    pieces.push({ id: "yoke", name: "Empiècement", edges: both(yokeHalf), zone: "back", quantity: 2, symmetric: true, grain: [[0, -3.5], [0, across[1] + 1]], label: label(-sw / 2, across[1] / 2 - 2), notches: [{ edge: "yoke+", t: 0, count: 1 }, { edge: "neck+", t: 1, count: 1 }] });
  for (const s of ["+", "-"] as const)
    pieces.push({ id: `sleeve${s}`, name: "Manche", edges: sleeveEdges(), zone: s === "+" ? "armL" : "armR", quantity: 2, symmetric: !shirt, grain: [[0, -2], [0, -sl + 4]], label: label(-bw / 4, -(ch + sl) / 2), notches: [{ edge: shirt ? "capYoke" : "capBack", t: 0, count: 1 }] });
  if (shirt)
    for (const s of ["+", "-"] as const)
      pieces.push({ id: `cuff${s}`, name: "Poignet", edges: cuffEdges(), zone: s === "+" ? "cuffL" : "cuffR", quantity: 4, symmetric: false, grain: [[cx0 + cuff * 0.75, low + 1], [cx0 + cuff * 0.75, cuffTop - 1]], label: label(cx0 + cuff * 0.35, (low + cuffTop) / 2), notches: [] });
  const height = style.stand;
  pieces.push(
    // On the crosswise grain round the neck: its warp up it, as the collar's.
    { id: "stand", name: "Pied de col", edges: both(standEdges), zone: "collarStand", quantity: 2, symmetric: true, grain: [[2, 0.4], [2, height - 0.4]], label: label(-neckHalf / 2.5, height / 2 + 0.3), notches: [{ edge: "neckBack+", t: 0, count: 1 }, { edge: "neckBack+", t: 1, count: 1 }, { edge: "neckBack-", t: 0, count: 1 }, { edge: "top+", t: 1, count: 1 }] },
    { id: "collar", name: "Col", edges: both(collarEdges), zone: "collar", quantity: 2, symmetric: true, grain: [[2, -0.5], [2, mid[1] + 0.5]], label: label(-neckHalf / 2.5, mid[1] / 2), notches: [{ edge: "neck+", t: 1, count: 1 }] },
  );

  // --- The seams.
  const side = (piece: PieceId, edge: string, reverse = false): SeamSide => ({ piece, edge, reverse });
  const seams: Seam[] = [];
  const shoulders = shirt ? "yoke" : "back";
  for (const s of ["+", "-"] as const) {
    const sleeve = `sleeve${s}`, r = s === "-";
    if (shirt) seams.push({ id: `yoke${s}`, a: side("back", `yoke${s}`), b: side("yoke", `yoke${s}`, true) });
    seams.push(
      { id: `shoulder${s}`, a: side(`front${s}`, `shoulder${s}`), b: side(shoulders, `shoulder${s}`) },
      { id: `armFront${s}`, a: side(`front${s}`, `arm${s}`, r), b: side(sleeve, "capFront") },
      { id: `armBack${s}`, a: side("back", `arm${s}`, r), b: side(sleeve, "capBack", true) },
    );
    if (shirt) seams.push({ id: `armYoke${s}`, a: side("yoke", `arm${s}`, r), b: side(sleeve, "capYoke", true) });
    seams.push({ id: `side${s}`, a: side(`front${s}`, `side${s}`), b: side("back", `side${s}`) }, { id: `underarm${s}`, a: side(sleeve, "underBack"), b: side(sleeve, "underFront", true) });
    if (shirt)
      seams.push(
        { id: `cuffFront${s}`, a: side(sleeve, "hemFront"), b: side(`cuff${s}`, "sewnFront", true) },
        { id: `cuffBack${s}`, a: side(sleeve, "hemBack"), b: side(`cuff${s}`, "sewnBack", true) },
      );
    seams.push(
      { id: `collar${s}`, a: side("stand", `top${s}`), b: side("collar", `neck${s}`) },
      // From the shoulder to the front the stand and the neckline run the same way; from the centre back to the shoulder, against each other.
      { id: `standFront${s}`, a: side(`front${s}`, `neck${s}`), b: side("stand", `neckFront${s}`) },
      { id: `standBack${s}`, a: side(shoulders, `neck${s}`), b: side("stand", `neckBack${s}`, true) },
    );
  }
  const byId = new Map(pieces.map((x) => [x.id, x]));
  const notchSeam = (id: string, t: number, count: 1 | 2) => {
    const seam = seams.find((x) => x.id === id)!;
    for (const e of [seam.a, seam.b]) byId.get(e.piece)!.notches.push({ edge: e.edge, t: e.reverse ? 1 - t : t, count });
  };
  for (const s of ["+", "-"]) {
    notchSeam(`armFront${s}`, 0.5, 1);
    notchSeam(`armBack${s}`, 0.5, 2);
  }

  const chest = 2 * (front.U[0] + back.U[0]), length = -front.CH[1];
  const sleeveLength = T[1] - Math.max(...resample(hem, 2).map((q) => q[1])) + (shirt ? CUFF.height : 0);
  const handles: Handle[] = [...front.handles, ...back.handles.map((x) => (shirt && /\.(N|CN|n1|n2|S|a1)$/.test(x.key) ? { ...x, piece: "yoke" } : x)), ...SP.handles, ...CP.handles];
  return {
    kind: "shirt",
    name: style.name,
    pieces,
    seams,
    handles,
    dims: [
      { label: "Tour de poitrine", value: chest },
      ...(front.W && back.W ? [{ label: "Tour de taille", value: 2 * (front.W[0] + back.W[0]) }] : []),
      { label: "Tour de bas", value: 2 * (front.H[0] + back.H[0]) },
      { label: "Longueur", value: length },
      { label: "Tour de col", value: 2 * neckHalf },
      { label: "Emmanchure", value: front.armhole + back.armhole },
      { label: "Tour de bras", value: 2 * Cf[0] },
      { label: "Longueur de manche", value: sleeveLength },
      ...(shirt ? [{ label: "Tour de poignet", value: cuff }] : []),
    ],
    sizeNote: [{ label: "poitrine finie", cm: chest }, { label: "longueur", cm: length }],
    checks: [
      { seam: "shoulder+", label: "Épaule", kind: "match" },
      { seam: "side+", label: "Côté", kind: "match" },
      { seam: "armFront+", label: "Emmanchure devant", kind: "ease" },
      { seam: "armBack+", label: "Emmanchure dos", kind: "ease" },
      { seam: "standFront+", label: "Pied de col", kind: "match" },
      { seam: "collar+", label: "Col", kind: "match" },
    ],
  };
}
