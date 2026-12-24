import type { DogMeasures } from "../avatar/dog/sizes";
import type { P2 } from "./curves";

/**
 * Types shared by every garment pattern (t-shirt, cape…): pieces, seams,
 * editable points, and what the simulation and the interface need to know.
 * Units: cm, piece coordinates with y up, loops counter-clockwise.
 */

/** Body measurements used to draft (cm). */
export interface BodyMeasures {
  bust: number;
  waist: number;
  hips: number;
  neck: number;
  upperArm: number;
  /** Distance between shoulder points (garment shoulder width). */
  shoulderWidth: number;
  /** Vertical distance HPS → armpit. */
  hpsToArmpit: number;
  /** Vertical distance HPS → hip joint (sets the default length). */
  hpsToHip: number;
  /** Vertical distance HPS → floor. */
  hpsToFloor: number;
  /** Vertical distance HPS → top of the head. */
  headHeight: number;
  /** Head depth (forehead → back of the skull) and width (ears included). */
  headDepth: number;
  headWidth: number;
  /** Vertical distances from the natural waist (narrowest girth) to the fullest hip and to the knee. */
  waistToHip: number;
  waistToKnee: number;
  /** Vertical distances HPS → natural waist, and natural waist → floor. */
  hpsToWaist: number;
  waistToFloor: number;
  /** Shoulder joint → elbow → wrist, along the arm. */
  armLength: number;
  /** Vertical distance from the natural waist down to the crotch (the body rise, seated: a trouser's rise). */
  waistToCrotch: number;
  /** Girth of a thigh at its fullest, just under the crotch. */
  thigh: number;
}

/**
 * Garment kinds (also selects the 3D placement before sewing). A cushion is not a garment: it
 * is sewn shut, filled and stands by itself, with no body in it (standsAlone). A dog's garment
 * is worn by the dog mannequin (lib/avatar/dog), not by the human one (onDog).
 */
export type GarmentKind = "tshirt" | "shirt" | "cape" | "skirt" | "trousers" | "cushion" | "dog";

/**
 * Whether what is sewn stands by itself instead of being worn: nothing of the body is in it
 * — it is laid over the floor to be sewn (lib/garment/place.ts), collides with nothing but the
 * floor (lib/garment/prepare.ts), and the mannequin is not shown with it (lib/viewer).
 */
export const standsAlone = (kind: GarmentKind) => kind === "cushion";

/** Whether it is worn by the dog (lib/avatar/dog, Pattern.dog): sewn on it, shown with it instead of the mannequin. */
export const onDog = (kind: GarmentKind) => kind === "dog";

export type PieceId = string;

/**
 * Where a piece is put on the body before sewing (lib/garment/place.ts): wrapped round the
 * trunk at the front or at the back, round an arm; a half of a hood, standing on one side of
 * the head; a piece of a cape, laid flat on the shoulders round the neck, towards the front or
 * towards the back; or a quarter of a pair of trousers — the front or the back of one leg
 * (L: the wearer's left, the x > 0 side), wrapped round the hips above the crotch and round
 * that leg below it. A collar's stand is put round the neck and the collar turned down outside
 * it, a cuff round the wrist, open where it buttons: bands of two layers (isDoubled).
 */
export type Zone = HumanZone | DogZone;
/** The zones of the human mannequin (what a drawn pattern is worn on: lib/pattern/free.ts). */
export type HumanZone = "front" | "back" | "armL" | "armR" | "hoodL" | "hoodR" | "capeFront" | "capeBack" | "legFrontL" | "legFrontR" | "legBackL" | "legBackR" | "collarStand" | "collar" | "cuffL" | "cuffR";

/**
 * Where a piece of a dog's garment is put on the dog (lib/garment/placeDog.ts): over its back,
 * under its chest, round a front leg (L: x > 0), round its neck.
 */
export type DogZone = "dogBack" | "dogBelly" | "dogLegL" | "dogLegR" | "dogNeck";

/** A piece worn round an arm or a leg — a sleeve, its cuff, a leg of trousers —: it moves with the limb it goes round. */
export const isRoundLimb = (zone: Zone | undefined): boolean =>
  zone !== undefined && ["armL", "armR", "cuffL", "cuffR", "legFrontL", "legFrontR", "legBackL", "legBackR", "dogLegL", "dogLegR"].includes(zone);

/**
 * A band made of two layers sewn round their edges and turned, one of them interfaced: a collar,
 * its stand, a cuff. Drawn and simulated as one piece — stiffer and heavier (lib/pattern/mesh.ts
 * GarmentMesh.plies) —, cut twice; its free edges are seams between its two layers, with nothing
 * left to finish on them (lib/pattern/finish.ts).
 */
export const isDoubled = (zone: Zone | undefined): zone is "collarStand" | "collar" | "cuffL" | "cuffR" =>
  zone === "collarStand" || zone === "collar" || zone === "cuffL" || zone === "cuffR";

/** Which allowance the cut line adds outside the edge (see `lib/pattern/markings.ts`). */
export type EdgeAllowance = "seam" | "hem" | "none";

export interface Edge {
  id: string;
  /** Points in loop (counter-clockwise) order. */
  pts: P2[];
  allowance: EdgeAllowance;
}

/** Match mark on an edge: `t` is the arc-length fraction in loop order. */
export interface Notch {
  edge: string;
  t: number;
  /** 1 = front / centre, 2 = back (sewing convention). */
  count: 1 | 2;
}

export interface Piece {
  id: PieceId;
  name: string;
  edges: Edge[];
  /** Grain line (warp direction). */
  grain: [P2, P2];
  notches: Notch[];
  /** How many to cut (a piece listed twice for the simulation — sleeves — is cut ×2). */
  quantity: number;
  /** Mirror-symmetric about x = 0: the "+" edges form a half piece that can be cut on the fold. */
  symmetric: boolean;
  /**
   * The edges of the half piece (x ≥ 0, from the bottom of the centre line to its top) when
   * they are not the "+" edges: a drawn piece's edges are named as they come, and its centre
   * line may cut one in two (lib/pattern/free.ts).
   */
  half?: Edge[];
  /** Where the piece's name and cutting notes go. */
  label: P2;
  /** Where it is put on before sewing; told by its id when left out ("front", "back", "sleeve+": the left arm). */
  zone?: Zone;
  /** Grain line and label of the half piece cut on the fold (default: derived from the width). */
  foldGrain?: [P2, P2];
  foldLabel?: P2;
  /**
   * A band that stands round the rim of the first piece of a thing that stands by itself — a
   * bag's gusset (lib/pattern/bag.ts): laid before sewing with its x along the first piece's
   * outline (`at`: where its x = 0 is, cm round the loop from its start; `dir`: 1 the loop's way,
   * -1 the other) and its y upright, from the second piece (lib/garment/place.ts placeAlone).
   */
  rim?: { at: number; dir: 1 | -1 };
  /**
   * A strap whose two ends are sewn to the edge of another piece of a thing that stands by
   * itself — a tote's handle (lib/pattern/tote.ts): laid before sewing as an arch in the plane of
   * that piece (`on`), from its edge, its x = +length/2 end at `from`, its x = -length/2 end at
   * `to` (that piece's coordinates, cm), its y across it from the inside of the arch
   * (lib/garment/place.ts placeAlone).
   */
  arch?: { on: PieceId; from: P2; to: P2 };
  /**
   * A piece sewn onto another one, flat on it, not edge to edge — a patch pocket
   * (lib/pattern/pocket.ts): the id of the piece it is on. Its coordinates are that piece's: it
   * is drawn where it is sewn. Not sewn in 3D: drawn on that piece (pocket.ts withoutPatches).
   */
  patch?: PieceId;
  /**
   * A piece an edge's finish adds and that is sewn on in 3D like the others — a neckline's rib
   * band (lib/pattern/finish.ts withRibBands): the key of the free ring it is sewn along. Put on
   * along that ring before sewing (lib/garment/place.ts placeBands), whatever its zone. Its
   * cutting is the finish's (cut twice as wide, folded: finish.ts finishPieces), and the ring
   * stays a free edge for the finishes' choice.
   */
  finish?: string;
}

export interface SeamSide {
  piece: PieceId;
  edge: string;
  /** Traverse the edge against the loop order. */
  reverse: boolean;
}

export interface Seam {
  /** `<kind><side>`: the kind (id without its "+" / "-" side) sets the colour and legend. */
  id: string;
  a: SeamSide;
  b: SeamSide;
}

/**
 * A band sewn along edges that keeps their total length — a waistband: the fabric may
 * gather along it, but the garment cannot open up there (a skirt's waist does not stretch
 * over the hips). Simulated as one constraint on the summed length of the edges.
 */
export interface Band {
  edges: { piece: PieceId; edge: string }[];
  /**
   * Elasticity: how far the band may stretch beyond the edges' length (0.1: 10 %; 0: rigid).
   * Negative: the band is that much shorter than the edges, which gather on it.
   */
  stretch: number;
}

/**
 * A point of a piece, told from its outline: an edge, the fraction `t` of its length (in loop
 * order) and, from there, an offset in the edge's own frame (cm: along the edge, then towards
 * the inside of the piece). Told that way it follows the piece when the pattern is edited or
 * the morphology changes — the corner of a neckline stays the corner of the neckline.
 * See lib/pattern/clasp.ts.
 */
export interface PiecePoint {
  piece: PieceId;
  edge: string;
  t: number;
  offset: P2;
}

/**
 * A clasp: two points of the garment fastened together when it is put on (a cape closed at
 * the neck). Sewn like a single stitch: the points are brought together with the seams.
 * With a `row`, it is a closure along an opening (lib/pattern/fastener.ts): buttons, snaps or a
 * zip, from (a, b) to (row.to.a, row.to.b).
 */
export interface Clasp {
  /** On the side that laps over: the first buttonhole, the first snap's stud, the top of one tape of a zip. */
  a: PiecePoint;
  /** Where it fastens: the first button, the snap's socket, the top of the other tape. */
  b: PiecePoint;
  row?: FastenerRow;
}

/** What closes an opening: buttons (and their buttonholes), snaps, or a zip. */
export type FastenerKind = "button" | "snap" | "zip";

/** A row of fastenings, or a zip, from its clasp's two points (the first ones, the top) to `to` (the last ones, the bottom). */
export interface FastenerRow {
  kind: FastenerKind;
  to: { a: PiecePoint; b: PiecePoint };
  /** Buttons or snaps along it, the two ends included (a zip: 1). */
  count: number;
  /** Diameter of a button or a snap (cm); a zip: unused (0). */
  size: number;
  /** Buttonholes along the row instead of across it (a shirt's placket). */
  vertical?: boolean;
  /** A zip: how much of it is open, from its top (0: closed, 1: all open). */
  open?: number;
}

/**
 * A patch pocket (lib/pattern/pocket.ts): a rectangle of cloth sewn onto a piece on three
 * sides, its top left open. `at`: the middle of its opening, in the piece's coordinates (cm).
 */
export interface Pocket {
  piece: PieceId;
  at: P2;
  width: number;
  height: number;
}

/**
 * A belt: an elastic sewn along a free edge of the garment — a waist, a hem, a neckline — and
 * all the way round it, through the seams (lib/pattern/belt.ts). Told by one of the edges it
 * runs along and by its elasticity; it becomes a band (Band) of the pattern.
 */
export interface Belt {
  piece: PieceId;
  edge: string;
  /**
   * How far the belt may stretch beyond the length of its edges (0.1: 10 %; 0: rigid, a
   * waistband) or, negative, how much shorter than them it is: the cloth gathers on it.
   */
  stretch: number;
}

/**
 * A dart (lib/pattern/shaping.ts): a V taken in from an edge, its two legs sewn together from the
 * edge to its point. Told from the edge it opens on: the middle of its opening (`t`, the fraction
 * of the edge's length in loop order), how wide it opens there and how long it is (cm), how far
 * its point is off the perpendicular to the edge (`shift`, cm along the edge in loop order), and
 * the way it is pressed once sewn (`press`: 1 the edge's loop order, -1 the other way).
 */
export interface Dart {
  kind: "dart";
  piece: PieceId;
  edge: string;
  t: number;
  width: number;
  length: number;
  shift: number;
  press: 1 | -1;
}

/**
 * A pleat (lib/pattern/shaping.ts): cloth folded at an edge. `width`: the cloth it takes in (cm:
 * the edge is that much shorter once it is folded); `length`: how far it is stitched down from
 * the edge (0: only basted at the edge, it opens right under it). A knife pleat is folded one way
 * (`press`, as a dart's); a box pleat, both ways onto its middle.
 */
export interface Pleat {
  kind: "pleat";
  piece: PieceId;
  edge: string;
  t: number;
  width: number;
  length: number;
  style: "knife" | "box";
  press: 1 | -1;
}

/**
 * Gathers (lib/pattern/shaping.ts): a stretch of a sewn edge, from `from` to `to` (fractions of
 * its length in loop order), that takes up all the length it has over the edge it is sewn to —
 * the rest of the seam sews flat.
 */
export interface Gather {
  kind: "gather";
  piece: PieceId;
  edge: string;
  from: number;
  to: number;
}

/** What shapes the cloth from inside a piece's outline: darts, pleats, gathers (the 2D editor's tools). */
export type Shaping = Dart | Pleat | Gather;

/** A dart, pleat or gather where it lies on a piece: `source`, the one put on the pattern it comes from (its index). */
export type Placed = Shaping & { source: number };

/**
 * Pattern edits: displacement (cm) of named draft points, keyed `group.point`.
 * Relative to the drafted position, so edits survive a change of morphology.
 */
export type PatternEdits = Readonly<Record<string, P2>>;

export const NO_EDITS: PatternEdits = {};

/** Point the editor can drag (the mirrored half / twin piece follows). */
export interface Handle {
  key: string;
  /** Piece it is drawn on. */
  piece: PieceId;
  label: string;
  /** Current position, piece coordinates. */
  pos: P2;
  /** Curve control point: the anchor it is tied to (moves with it). */
  anchor: P2 | null;
  /** Allowed movement: points on a centre line only move vertically, the control
   *  points next to it only horizontally (the mirrored curve stays smooth). */
  axis: "free" | "vertical" | "horizontal";
}

/** A part of a pattern's size description: words, or a length (cm) written in the unit of the settings. */
export type SizePart = string | { label: string; cm: number };

/** Seam whose two sides are compared in the editor ("match": same length; "ease": b − a; "stretch": a band, a shorter, stretched along b). */
export interface SeamCheck {
  seam: string;
  label: string;
  kind: "match" | "ease" | "stretch";
}

export interface Pattern {
  kind: GarmentKind;
  name: string;
  pieces: Piece[];
  seams: Seam[];
  /** Edges held to their length by a band (waistband). */
  bands?: Band[];
  /** Clasps added on the pattern (the 2D editor's tool). */
  clasps?: readonly Clasp[];
  /**
   * Darts, pleats and gathers put on the pattern (the 2D editor's tools), each on every piece it
   * is on — mirrored on a symmetric piece, copied on a piece's twin (lib/pattern/shaping.ts
   * placeShaping). Drawn on the pieces; the 3D sews the pattern opened at them (openPattern).
   */
  shaping?: readonly Placed[];
  /** Editable points (all pieces). */
  handles: Handle[];
  /** Key dimensions, for display (cm). */
  dims: { label: string; value: number }[];
  /** Short size description (exports). */
  sizeNote: SizePart[];
  checks: SeamCheck[];
  /** The webbing it is carried by, bought, with its clip buckle and its slider: its width (mm) and length (cm) — a bag's strap. */
  webbing?: { width: number; length: number };
  /** A dog's garment (onDog): the dog it is drafted for, and sewn on. */
  dog?: DogMeasures & { ease?: number };
  /** Simulation hints. */
  sim?: {
    /** Mesh spacing multiplier (large garments use a coarser mesh). */
    spacingScale?: number;
    /** How far below its starting position the garment may fall (m): sizes the collision field. */
    fallRoom?: number;
    /** Velocity damping (1/s) and maximum simulated time (s), when the default does not suit. */
    damping?: number;
    duration?: number;
    /**
     * How many times as stiff in bending as its fabric the garment is simulated. A cape is, 3 times: as limp
     * as a real one, it comes out of a run in small folds that untangling does not undo (a jersey one
     * above all: lib/sim/tether.ts).
     */
    crisp?: number;
    /** Time to fall into the drape after sewing, before the body may move (s). */
    settleTime?: number;
    /**
     * The filling put in a thing sewn shut — a cushion —, as its volume (m³): the cloth is blown
     * up to it once sewn (lib/sim/model.ts STUFFING). None when left out.
     */
    stuffing?: number;
    /** Seconds between the seams closing and self-collisions starting, when the default (lib/sim/model.ts SELF_DELAY) does not suit. */
    selfDelay?: number;
  };
}

export const mirror = (pts: P2[]): P2[] => pts.map(([x, y]) => [-x, y] as P2).reverse();

/** Mirror image of a loop of edges about x = 0 (still counter-clockwise, same ids). */
export const mirrorEdges = (edges: Edge[]): Edge[] => edges.map((e) => ({ ...e, pts: mirror(e.pts) })).reverse();

/** Cubic Bézier handle length for a quarter ellipse. */
export const KAPPA = 0.5523;

/** Resolves the named points of a piece: drafted position + edit, recording the handles. */
export class PointSet {
  readonly handles: Handle[] = [];
  private readonly group: string;
  private readonly piece: PieceId;
  private readonly edits: PatternEdits;

  /** `group`: prefix of the edit keys; `piece`: the piece the handles are drawn on. */
  constructor(group: string, piece: PieceId, edits: PatternEdits) {
    this.group = group;
    this.piece = piece;
    this.edits = edits;
  }

  private delta(id: string, axis: Handle["axis"]): P2 {
    const d = this.edits[`${this.group}.${id}`] ?? [0, 0];
    return axis === "vertical" ? [0, d[1]] : axis === "horizontal" ? [d[0], 0] : d;
  }

  anchor(id: string, label: string, base: P2, axis: Handle["axis"] = "free"): P2 {
    const d = this.delta(id, axis);
    const pos: P2 = [base[0] + d[0], base[1] + d[1]];
    this.handles.push({ key: `${this.group}.${id}`, piece: this.piece, label, pos, anchor: null, axis });
    return pos;
  }

  /** Curve control point: follows its anchor's displacement, plus its own edit. */
  control(id: string, label: string, base: P2, anchorBase: P2, anchorPos: P2, axis: Handle["axis"] = "free"): P2 {
    const d = this.delta(id, axis);
    const pos: P2 = [base[0] + anchorPos[0] - anchorBase[0] + d[0], base[1] + anchorPos[1] - anchorBase[1] + d[1]];
    this.handles.push({ key: `${this.group}.${id}`, piece: this.piece, label, pos, anchor: anchorPos, axis });
    return pos;
  }
}

/** Arc length of an edge of a piece. */
export function seamSideLength(pattern: Pattern, side: SeamSide): number {
  const pts = pattern.pieces.find((p) => p.id === side.piece)!.edges.find((e) => e.id === side.edge)!.pts;
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return l;
}

/** `${piece}/${edge}` → seam kind (seam id without its side), for colouring. */
export function seamKinds(pattern: Pattern): Map<string, string> {
  const out = new Map<string, string>();
  for (const s of pattern.seams) {
    const kind = s.id.replace(/[+-]$/, "");
    out.set(`${s.a.piece}/${s.a.edge}`, kind);
    out.set(`${s.b.piece}/${s.b.edge}`, kind);
  }
  return out;
}
