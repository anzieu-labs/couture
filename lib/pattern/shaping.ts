import { insidePiece, piecePointAt, twinPoint } from "./clasp";
import { polylineLength, type P2 } from "./curves";
import type { Dart, Edge, Gather, Notch, Pattern, Piece, PiecePoint, Placed, Pleat, Seam, Shaping } from "./types";

/**
 * Darts, pleats and gathers (types.ts Dart, Pleat, Gather): put on an edge of a piece in the 2D
 * editor, drawn on the cut pieces, sewn in 3D.
 *
 * Where they are: each is told from its edge, so that it follows the pattern's edits. One put on
 * a symmetric piece is mirrored on its other half, one put on a piece cut twice is copied on its
 * twin (the other sleeve, the other front of a cape): placeShaping says where each lies.
 *
 * How they are drawn (shapingMarks): as on a printed pattern, the outline goes on across them —
 * a dart is its two legs inside the piece, with a notch at each and a drill hole short of its
 * point; a pleat, its fold line and the line it is brought onto, an arrow from one to the other;
 * gathers, a wavy line along the edge between two notches.
 *
 * How they are sewn (openPattern): the cloth a dart or a pleat takes in is cut out of the piece
 * as a V — a pleat's, with straight sides as far as it is stitched down — whose legs are sewn
 * together, as the darts of the catalogue's skirts and trousers are: once sewn, the cloth folded
 * inside is out of sight, and the garment is the same. Under a pleat that is only basted at the
 * edge, the cloth is whole: the fullness it takes in at the edge opens under it. The edges it
 * cuts are split, and so are the edges they are sewn to, at the same places along the seam: each
 * stretch of a seam is sewn to its own. A gathered stretch takes up all that the edge is longer
 * than the one it is sewn to; the rest of the seam sews flat.
 *
 * Not simulated: which way a dart or a pleat is pressed (the cloth inside is not there), the
 * crease of a pleat under its stitching.
 */

/** A dart as it is put on, and the sizes it may take (cm). */
export const DART = { width: 2, length: 10, min: { width: 0.4, length: 2 }, max: { width: 10, length: 40 }, step: 0.5 };
/** A pleat as it is put on (the cloth it takes in, how far it is stitched down), and the sizes it may take (cm). */
export const PLEAT = { width: 6, length: 0, min: { width: 1, length: 0 }, max: { width: 24, length: 40 }, step: 1 };
/** Room left between a dart's or a pleat's opening and the ends of its edge, or another opening (cm). */
const ROOM = 0.8;
/** The shortest stretch of an edge that can be gathered (cm). */
const LEAST_GATHER = 3;
/** The least a gathered stretch is drawn in to: a fifth of its length (five times as full is no longer gathers). */
const LEAST_RATIO = 0.2;
/** How close (cm, along either side) two places where a seam is split may be: nearer, they are one. */
const LEAST_PART = 1;
/** How far short of a dart's point its drill hole is (cm), and its radius. */
const HOLE = { back: 1, radius: 0.15 };
/** How far into the piece a pleat's lines are drawn when it is not stitched down (cm). */
const PLEAT_LINE = 5;

// ---- Polylines, by arc length.

function cumulative(pts: P2[]): number[] {
  const out = [0];
  for (let i = 1; i < pts.length; i++) out.push(out[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return out;
}

/** The point at arc length `s` of a polyline, and the unit direction of travel there. */
function along(pts: P2[], s: number): { p: P2; tangent: P2 } {
  const cum = cumulative(pts);
  const total = cum[cum.length - 1];
  const target = Math.min(Math.max(s, 0), total);
  let i = 1;
  while (i < pts.length - 1 && (cum[i] < target || cum[i] === cum[i - 1])) i++;
  const l = cum[i] - cum[i - 1] || 1;
  const f = Math.min(1, Math.max(0, (target - cum[i - 1]) / l));
  const a = pts[i - 1], b = pts[i];
  return { p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], tangent: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
}

/** The stretch of a polyline from arc length s0 to s1 (s0 < s1). */
function stretch(pts: P2[], s0: number, s1: number): P2[] {
  const cum = cumulative(pts);
  const out: P2[] = [along(pts, s0).p];
  for (let i = 1; i < pts.length - 1; i++) if (cum[i] > s0 + 1e-9 && cum[i] < s1 - 1e-9) out.push(pts[i]);
  out.push(along(pts, s1).p);
  return out;
}

/** Arc length of the point of a polyline nearest to `q`. */
export function nearestArc(pts: P2[], q: P2): number {
  let best = { s: 0, d: Infinity }, run = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], rx = pts[i][0] - a[0], ry = pts[i][1] - a[1];
    const l2 = rx * rx + ry * ry, l = Math.sqrt(l2);
    const f = l2 > 0 ? Math.min(1, Math.max(0, ((q[0] - a[0]) * rx + (q[1] - a[1]) * ry) / l2)) : 0;
    const d = Math.hypot(q[0] - a[0] - f * rx, q[1] - a[1] - f * ry);
    if (d < best.d) best = { s: run + f * l, d };
    run += l;
  }
  return best.s;
}

const add = (a: P2, b: P2, k = 1): P2 => [a[0] + k * b[0], a[1] + k * b[1]];
/** The inside of a piece is on the left of its outline's direction of travel (loops are counter-clockwise). */
const inward = (tangent: P2): P2 => [-tangent[1], tangent[0]];

function edgeOf(pattern: Pattern, piece: string, edge: string): { piece: Piece; edge: Edge } | null {
  const p = pattern.pieces.find((q) => q.id === piece);
  const e = p?.edges.find((q) => q.id === edge);
  return p && e && e.pts.length > 1 ? { piece: p, edge: e } : null;
}

// ---- Openings: the V a dart or a pleat takes in from its edge.

/** What a dart or a pleat takes in: from arc length s0 to s1 of its edge, the legs sewn together (A → point, point → B), the point. */
export interface Opening {
  s0: number;
  s1: number;
  legA: P2[];
  legB: P2[];
  apex: P2;
  /** The middle of the opening on the edge, and the edge's direction and the way in there. */
  mid: P2;
  tangent: P2;
  normal: P2;
}

/** The opening of a dart or a pleat on its edge; null when it does not lie within the edge, `room` off its ends. */
export function openingOf(edge: Edge, item: Dart | Pleat, room = ROOM): Opening | null {
  const L = polylineLength(edge.pts);
  const c = item.t * L, s0 = c - item.width / 2, s1 = c + item.width / 2;
  if (!(item.width > 0) || s0 < room - 1e-6 || s1 > L - room + 1e-6) return null;
  const A = along(edge.pts, s0).p, B = along(edge.pts, s1).p;
  const { p: mid, tangent } = along(edge.pts, c);
  const normal = inward(tangent);
  if (item.kind === "dart") {
    const apex = add(add(mid, normal, item.length), tangent, item.shift);
    return { s0, s1, legA: [A, apex], legB: [apex, B], apex, mid, tangent, normal };
  }
  // A pleat: straight down as far as it is stitched, then closed in a short V.
  const close = Math.min(2, Math.max(0.5, item.width / 4));
  const apex = add(mid, normal, item.length + close);
  const down = item.length > 0;
  return {
    s0,
    s1,
    legA: down ? [A, add(A, normal, item.length), apex] : [A, apex],
    legB: down ? [apex, add(B, normal, item.length), B] : [apex, B],
    apex,
    mid,
    tangent,
    normal,
  };
}

/** Whether the segments ab and cd cross (not at an end of either). */
function crosses(a: P2, b: P2, c: P2, d: P2): boolean {
  const cr = (o: P2, p: P2, q: P2) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const d1 = cr(c, d, a), d2 = cr(c, d, b), d3 = cr(a, b, c), d4 = cr(a, b, d);
  return d1 * d2 < -1e-12 && d3 * d4 < -1e-12;
}

/** Whether an opening's legs lie inside its piece, crossing none of its edges. */
function insideOf(piece: Piece, o: Opening): boolean {
  if (!insidePiece(piece, o.apex)) return false;
  const legs = [o.legA, o.legB];
  for (const leg of legs)
    for (let i = 1; i < leg.length; i++) {
      if (i < leg.length - 1 && !insidePiece(piece, leg[i])) return false;
      for (const e of piece.edges) for (let k = 1; k < e.pts.length; k++) if (crosses(leg[i - 1], leg[i], e.pts[k - 1], e.pts[k])) return false;
    }
  // The two legs apart (a dart's point pushed past its own opening would cross them).
  return !(o.legA.length === 2 && o.legB.length === 2 && crosses(o.legA[0], o.legA[1], o.legB[0], o.legB[1]));
}

// ---- Where they lie.

const sewnEdges = (pattern: Pattern) => new Set(pattern.seams.flatMap((s) => [`${s.a.piece}/${s.a.edge}`, `${s.b.piece}/${s.b.edge}`]));

/** Whether one put on the pattern lies on it as it is: on its edge, inside its piece; gathers, on a sewn edge. */
function fits(pattern: Pattern, item: Shaping, sewn: Set<string> = sewnEdges(pattern)): boolean {
  const at = edgeOf(pattern, item.piece, item.edge);
  if (!at) return false;
  if (item.kind === "gather") {
    const L = polylineLength(at.edge.pts);
    return sewn.has(`${item.piece}/${item.edge}`) && item.from >= 0 && item.to <= 1 && (item.to - item.from) * L >= LEAST_GATHER - 1e-6;
  }
  const o = openingOf(at.edge, item);
  return !!o && insideOf(at.piece, o);
}

/** The same one on the other half of a symmetric piece; null when it lies across its centre line. */
function mirrored(pattern: Pattern, item: Shaping): Shaping | null {
  const at = edgeOf(pattern, item.piece, item.edge)!;
  const L = polylineLength(at.edge.pts);
  const point = (t: number) => {
    const p = along(at.edge.pts, t * L).p;
    return { p, there: piecePointAt(at.piece, [-p[0], p[1]], 0.5) };
  };
  if (item.kind === "gather") {
    const a = point(item.from), b = point(item.to);
    if (a.there.edge !== b.there.edge || a.there.offset[0] || a.there.offset[1] || b.there.offset[0] || b.there.offset[1]) return null;
    const from = Math.min(a.there.t, b.there.t), to = Math.max(a.there.t, b.there.t);
    if (a.there.edge === item.edge && from < item.to && to > item.from) return null;
    return { ...item, edge: a.there.edge, from, to };
  }
  const { p, there } = point(item.t);
  if (Math.abs(p[0]) < item.width / 2 + ROOM || there.offset[0] || there.offset[1]) return null;
  return { ...item, edge: there.edge, t: there.t, press: (-item.press) as 1 | -1, ...(item.kind === "dart" && { shift: -item.shift }) };
}

/** The same one on the piece's twin (the other of a pair cut twice), if it has one. */
function twinned(pattern: Pattern, item: Shaping): Shaping | null {
  const on = (t: number): PiecePoint => ({ piece: item.piece, edge: item.edge, t, offset: [0, 0] });
  if (item.kind === "gather") {
    const a = twinPoint(pattern, on(item.from)), b = twinPoint(pattern, on(item.to));
    return a && b ? { ...item, piece: a.piece, from: Math.min(a.t, b.t), to: Math.max(a.t, b.t) } : null;
  }
  const there = twinPoint(pattern, on(item.t));
  if (!there) return null;
  // The same outline again, or its mirror image (whose edges run the other way).
  const same = Math.abs(there.t - item.t) < 1e-9;
  return same ? { ...item, piece: there.piece } : { ...item, piece: there.piece, t: there.t, press: (-item.press) as 1 | -1, ...(item.kind === "dart" && { shift: -item.shift }) };
}

/** Arc lengths an item takes on its edge (an opening with the room round it; gathers, their stretch). */
function span(pattern: Pattern, item: Shaping): [number, number] {
  const L = polylineLength(edgeOf(pattern, item.piece, item.edge)!.edge.pts);
  return item.kind === "gather" ? [item.from * L, item.to * L] : [item.t * L - item.width / 2 - ROOM / 2, item.t * L + item.width / 2 + ROOM / 2];
}

/**
 * Where each of the darts, pleats and gathers put on the pattern lies: on its own piece, then on
 * the other half of a symmetric piece and on the piece's twin. One that no longer lies on the
 * pattern as it is (its edge gone, its point out of the piece, gathers on an edge no longer
 * sewn) is left out, with its copies; so is a copy that would overlap one before it.
 */
export function placeShaping(pattern: Pattern, list: readonly Shaping[]): Placed[] {
  const out: Placed[] = [];
  const sewn = sewnEdges(pattern);
  const overlaps = (item: Shaping) => {
    const [a0, a1] = span(pattern, item);
    return out.some((q) => q.piece === item.piece && q.edge === item.edge && (q.kind === "gather") === (item.kind === "gather") && span(pattern, q)[0] < a1 && span(pattern, q)[1] > a0);
  };
  list.forEach((item, source) => {
    if (!fits(pattern, item, sewn) || overlaps(item)) return;
    const copies: Shaping[] = [item];
    const piece = pattern.pieces.find((p) => p.id === item.piece)!;
    if (piece.symmetric) {
      const m = mirrored(pattern, item);
      if (m) copies.push(m);
    }
    for (const c of copies.slice()) {
      const t = twinned(pattern, c);
      if (t && t.piece !== c.piece) copies.push(t);
    }
    out.push({ ...item, source });
    for (const c of copies.slice(1)) if (fits(pattern, c, sewn) && !overlaps(c)) out.push({ ...c, source });
  });
  return out;
}

/** The pattern with its darts, pleats and gathers placed (Pattern.shaping); itself when it has none. */
export function withShaping(pattern: Pattern, list: readonly Shaping[]): Pattern {
  const shaping = placeShaping(pattern, list);
  return shaping.length ? { ...pattern, shaping } : pattern;
}

/** Whether a dart, pleat or gather lies on the pattern as it is (on its own, the others left aside). */
export const shapingFits = (pattern: Pattern, item: Shaping) => fits(pattern, item);

/** The ones put on the pattern that lie on it as it is (their index in the list). */
export const validShaping = (pattern: Pattern, list: readonly Shaping[]): Set<number> => new Set(placeShaping(pattern, list).map((p) => p.source));

/** A new dart, pleat or gather of the usual size, on an edge at `t` (fractions of its length): null when it does not fit there. */
export function newShaping(pattern: Pattern, kind: Shaping["kind"], piece: string, edge: string, t: number): Shaping | null {
  const at = edgeOf(pattern, piece, edge);
  if (!at) return null;
  const L = polylineLength(at.edge.pts);
  if (kind === "gather") return { kind, piece, edge, from: 0, to: 1 };
  const size = kind === "dart" ? DART : PLEAT;
  // On a short edge, narrower; kept off its ends.
  const width = Math.min(size.width, Math.max(size.min.width, L / 2 - 2 * ROOM));
  const half = width / 2 + ROOM;
  if (L < 2 * half) return null;
  const centre = Math.min(L - half, Math.max(half, t * L)) / L;
  const item: Shaping =
    kind === "dart"
      ? { kind, piece, edge, t: centre, width, length: DART.length, shift: 0, press: 1 }
      : { kind, piece, edge, t: centre, width, length: PLEAT.length, style: "knife", press: 1 };
  // A dart as long as the piece lets it be, up to its usual length.
  if (item.kind === "dart") {
    for (let length = DART.length; length >= DART.min.length; length -= 1) {
      const tried = { ...item, length };
      if (fits(pattern, tried, new Set())) return tried;
    }
    return null;
  }
  return fits(pattern, item, new Set()) ? item : null;
}

// ---- Lengths.

/** Arc length of an edge once its darts and pleats are sewn: what it sews to the edge across the seam. */
export function sewnLength(pattern: Pattern, piece: string, edge: string): number {
  const at = edgeOf(pattern, piece, edge);
  if (!at) return 0;
  const taken = (pattern.shaping ?? []).filter((p) => p.kind !== "gather" && p.piece === piece && p.edge === edge).reduce((sum, p) => sum + (p as Dart | Pleat).width, 0);
  return polylineLength(at.edge.pts) - taken;
}

/**
 * Gathers as they are sewn: the stretch gathered (cm, as cut) and what it is drawn in to, so that
 * the edge sews to the edge across the seam (its darts and pleats sewn); null when that edge is
 * as long or longer — there is nothing to gather.
 */
export function gathered(pattern: Pattern, g: Gather): { length: number; to: number } | null {
  const at = edgeOf(pattern, g.piece, g.edge);
  const seam = pattern.seams.find((s) => (s.a.piece === g.piece && s.a.edge === g.edge) || (s.b.piece === g.piece && s.b.edge === g.edge));
  if (!at || !seam) return null;
  const other = seam.a.piece === g.piece && seam.a.edge === g.edge ? seam.b : seam.a;
  const L = polylineLength(at.edge.pts);
  const length = (g.to - g.from) * L;
  // What of the edge is not gathered sews flat; what is left of the other edge is the gathers'.
  const flat = sewnLength(pattern, g.piece, g.edge) - length;
  const to = sewnLength(pattern, other.piece, other.edge) - flat;
  return to < length - 0.5 ? { length, to: Math.max(LEAST_RATIO * length, to) } : null;
}

// ---- Drawn.

/** How one is drawn on its piece (piece coordinates, cm). */
export interface ShapingMarks {
  /** Lines drawn solid: a dart's legs, a pleat's fold lines. */
  lines: P2[][];
  /** Lines drawn dashed: a pleat's placement lines, where it is stitched down. */
  dashed: P2[][];
  /** Arrows (from, to): which way a pleat is folded, which way a dart is pressed. */
  arrows: [P2, P2][];
  /** Drill holes. */
  holes: P2[];
  /** Notches on the edge: where on it the cloth taken in starts and ends, or the gathers. */
  notches: { p: P2; tangent: P2 }[];
  /** The wavy line of gathers, along the edge inside the piece. */
  wave: P2[] | null;
}

/** How a placed dart, pleat or gather is drawn; null when it no longer lies on the pattern. */
export function shapingMarks(pattern: Pattern, item: Shaping): ShapingMarks | null {
  const at = edgeOf(pattern, item.piece, item.edge);
  if (!at) return null;
  const marks: ShapingMarks = { lines: [], dashed: [], arrows: [], holes: [], notches: [], wave: null };
  const L = polylineLength(at.edge.pts);
  if (item.kind === "gather") {
    const s0 = item.from * L, s1 = item.to * L;
    for (const s of [s0, s1]) marks.notches.push(along(at.edge.pts, s));
    // A wave inside the edge: a period every 1.2 cm, 0.25 cm deep, 0.6 cm in.
    const n = Math.max(4, Math.round((s1 - s0) / 0.3));
    marks.wave = Array.from({ length: n + 1 }, (_, i) => {
      const s = s0 + ((s1 - s0) * i) / n;
      const { p, tangent } = along(at.edge.pts, s);
      return add(p, inward(tangent), 0.6 + 0.25 * Math.sin((2 * Math.PI * (s - s0)) / 1.2));
    });
    return marks;
  }
  // Drawn wherever it was placed (a miniature's pieces are too small for the room kept round it).
  const o = openingOf(at.edge, item, 0);
  if (!o) return null;
  const A = o.legA[0], B = o.legB[o.legB.length - 1];
  marks.notches.push(along(at.edge.pts, o.s0), along(at.edge.pts, o.s1));
  if (item.kind === "dart") {
    marks.lines.push([A, o.apex, B]);
    const back = Math.hypot(o.apex[0] - o.mid[0], o.apex[1] - o.mid[1]);
    marks.holes.push(add(o.apex, [(o.mid[0] - o.apex[0]) / back, (o.mid[1] - o.apex[1]) / back], Math.min(HOLE.back, back / 3)));
    // Pressed: an arrow inside the dart, near the edge, the way the cloth inside goes.
    const base = add(o.mid, o.normal, Math.min(2, item.length / 4));
    marks.arrows.push([add(base, o.tangent, -item.press * item.width * 0.2), add(base, o.tangent, item.press * item.width * 0.45)]);
    return marks;
  }
  // A pleat: its lines into the piece, as far as it is stitched down (or PLEAT_LINE); the fold is
  // brought onto the placement line, the way of the arrow. A box pleat: both sides onto its middle.
  const depth = item.length > 0 ? item.length : PLEAT_LINE;
  const line = (p: P2): P2[] => [p, add(p, o.normal, depth)];
  const arrowAt = add(o.mid, o.normal, Math.min(depth, 2.5));
  if (item.style === "box") {
    marks.lines.push(line(A), line(B));
    marks.dashed.push(line(o.mid));
    marks.arrows.push([add(arrowAt, o.tangent, -item.width / 2), add(arrowAt, o.tangent, -0.15)], [add(arrowAt, o.tangent, item.width / 2), add(arrowAt, o.tangent, 0.15)]);
  } else {
    const fold = item.press > 0 ? A : B, onto = item.press > 0 ? B : A;
    marks.lines.push(line(fold));
    marks.dashed.push(line(onto));
    const from = add(fold, o.normal, Math.min(depth, 2.5)), to = add(onto, o.normal, Math.min(depth, 2.5));
    marks.arrows.push([from, add(to, [from[0] - to[0], from[1] - to[1]], 0.08)]);
  }
  // Where the stitching stops: across both lines.
  if (item.length > 0) marks.lines.push([add(A, o.normal, item.length), add(B, o.normal, item.length)]);
  return marks;
}

// ---- Sewn: the pattern opened at its darts and pleats.

/** An edge's id once split: its part `k` ("side~2+"), a leg of its opening `k` ("side~p2a+"). */
const partId = (edge: string, part: string) => {
  const sign = /[+-]$/.test(edge) ? edge.slice(-1) : "";
  return `${sign ? edge.slice(0, -1) : edge}~${part}${sign}`;
};

/** The edge of the pattern an edge of the opened pattern comes from (itself when it was not split). */
export const edgeOrigin = (edge: string) => edge.replace(/~[^+-]*(?=[+-]?$)/, "");

/** Whether an edge of the opened pattern is a leg of a dart or a pleat. */
export const isLeg = (edge: string) => /~p\d+[ab][+-]?$/.test(edge);

/** An edge as it is cut up: its openings, its gathers, and how much of the cloth each stretch counts for once sewn. */
interface Cut {
  piece: Piece;
  edge: Edge;
  L: number;
  openings: (Opening & { kind: "dart" | "pleat"; n: number })[];
  gathers: [number, number][];
  /** How far its gathers are drawn in (1: not). */
  ratio: number;
}

/** Breakpoints of an edge and the weight of the cloth after each: 0 in an opening, the ratio in gathers, 1 elsewhere. */
function weights(c: Cut): { s: number; w: number }[] {
  const at = new Set<number>([0, c.L]);
  for (const o of c.openings) at.add(o.s0).add(o.s1);
  for (const [a, b] of c.gathers) at.add(a).add(b);
  const sorted = [...at].sort((a, b) => a - b);
  return sorted.slice(0, -1).map((s, i) => {
    const m = (s + sorted[i + 1]) / 2;
    const w = c.openings.some((o) => m > o.s0 && m < o.s1) ? 0 : c.gathers.some(([a, b]) => m > a && m < b) ? c.ratio : 1;
    return { s, w };
  }).concat([{ s: c.L, w: 0 }]);
}

/** The length the edge sews along up to arc length s (its openings taken out, its gathers drawn in). */
function sewnUpTo(c: Cut, s: number): number {
  const w = weights(c);
  let u = 0;
  for (let i = 0; i + 1 < w.length; i++) u += w[i].w * Math.max(0, Math.min(s, w[i + 1].s) - w[i].s);
  return u;
}

/** The arc length at which the edge has sewn `u` (in cloth that counts: never inside an opening). */
function arcAt(c: Cut, u: number): number {
  const w = weights(c);
  let run = 0;
  for (let i = 0; i + 1 < w.length; i++) {
    const l = (w[i + 1].s - w[i].s) * w[i].w;
    if (w[i].w > 0 && run + l >= u) return w[i].s + (u - run) / w[i].w;
    run += l;
  }
  return c.L;
}

/** A place where a seam is split (fraction of its sewn length, in the seam's direction), and the opening it is on either side, if any. */
interface Split {
  u: number;
  a: number | null;
  b: number | null;
}

/**
 * The pattern as it is sewn in 3D: each dart and pleat cut out of its piece and its legs sewn
 * together, the edges they open split and the seams split with them at the same places along
 * the seam, gathers drawn in. Bands, notches and clasps follow their edges.
 */
export function openPattern(pattern: Pattern): Pattern {
  const placed = pattern.shaping ?? [];
  if (!placed.length) return pattern;
  const key = (piece: string, edge: string) => `${piece}/${edge}`;
  const cuts = new Map<string, Cut>();
  let count = 0;
  const cutOf = (piece: Piece, edge: Edge) => {
    const k = key(piece.id, edge.id);
    if (!cuts.has(k)) cuts.set(k, { piece, edge, L: polylineLength(edge.pts), openings: [], gathers: [], ratio: 1 });
    return cuts.get(k)!;
  };
  for (const item of placed) {
    const at = edgeOf(pattern, item.piece, item.edge);
    if (!at) continue;
    const c = cutOf(at.piece, at.edge);
    if (item.kind === "gather") c.gathers.push([item.from * c.L, item.to * c.L]);
    else {
      const o = openingOf(at.edge, item);
      if (o) c.openings.push({ ...o, kind: item.kind, n: ++count });
    }
  }
  for (const c of cuts.values()) c.openings.sort((a, b) => a.s0 - b.s0);

  // Gathers draw in as far as makes the edge as long as the one it is sewn to.
  const seamOf = new Map<string, { seam: Seam; side: "a" | "b" }>();
  for (const s of pattern.seams) {
    seamOf.set(key(s.a.piece, s.a.edge), { seam: s, side: "a" });
    seamOf.set(key(s.b.piece, s.b.edge), { seam: s, side: "b" });
  }
  for (const c of cuts.values()) {
    if (!c.gathers.length) continue;
    const across = seamOf.get(key(c.piece.id, c.edge.id));
    const other = across && across.seam[across.side === "a" ? "b" : "a"];
    const there = other && edgeOf(pattern, other.piece, other.edge);
    const otherCut = there && cuts.get(key(there.piece.id, there.edge.id));
    if (!there || otherCut?.gathers.length) continue; // gathered on both sides: sewn as they come
    const otherLength = otherCut ? sewnUpTo(otherCut, otherCut.L) : polylineLength(there.edge.pts);
    const full = sewnUpTo(c, c.L);
    const gatheredLength = c.gathers.reduce((sum, [a, b]) => sum + b - a - c.openings.reduce((o, op) => o + Math.max(0, Math.min(b, op.s1) - Math.max(a, op.s0)), 0), 0);
    if (gatheredLength > 0) c.ratio = Math.min(1, Math.max(LEAST_RATIO, (otherLength - (full - gatheredLength)) / gatheredLength));
  }

  // Each edge cut up: its stretches of cloth, in loop order, with its openings between them.
  type Part = { kind: "cloth"; s0: number; s1: number; id: string } | { kind: "open"; o: Cut["openings"][number] };
  const parts = new Map<string, Part[]>();
  /** The edge cut at `bounds` (arc length ranges, in loop order: an opening's, or a single place), into stretches and openings. */
  const cutUp = (c: Cut, bounds: { s0: number; s1: number; o: Cut["openings"][number] | null }[]) => {
    const sorted = bounds.slice().sort((a, b) => a.s0 - b.s0);
    if (!sorted.length) return;
    const out: Part[] = [];
    let from = 0, k = 0;
    for (const b of sorted) {
      out.push({ kind: "cloth", s0: from, s1: b.s0, id: partId(c.edge.id, String(++k)) });
      if (b.o) out.push({ kind: "open", o: b.o });
      from = b.s1;
    }
    out.push({ kind: "cloth", s0: from, s1: c.L, id: partId(c.edge.id, String(++k)) });
    parts.set(key(c.piece.id, c.edge.id), out);
  };

  // Seams: split at the places either side is split at, in the seam's direction.
  const splitSeams = new Map<Seam, true>();
  for (const s of pattern.seams) {
    const sides = (["a", "b"] as const).map((side) => {
      const at = edgeOf(pattern, s[side].piece, s[side].edge);
      return at ? cuts.get(key(at.piece.id, at.edge.id)) ?? { piece: at.piece, edge: at.edge, L: polylineLength(at.edge.pts), openings: [], gathers: [], ratio: 1 } : null;
    });
    const [A, B] = sides;
    if (!A || !B || (!A.openings.length && !A.gathers.length && !B.openings.length && !B.gathers.length)) continue;
    const total = (c: Cut) => sewnUpTo(c, c.L) || 1;
    // A place along the side, as a fraction of the seam in its direction.
    const toSeam = (c: Cut, reverse: boolean, s: number) => {
      const u = sewnUpTo(c, s) / total(c);
      return reverse ? 1 - u : u;
    };
    const marks: { u: number; side: "a" | "b"; o: number | null }[] = [];
    ([["a", A], ["b", B]] as const).forEach(([side, c]) => {
      c.openings.forEach((o, i) => marks.push({ u: toSeam(c, s[side].reverse, o.s0), side, o: i }));
      for (const [g0, g1] of c.gathers) for (const g of [g0, g1]) if (g > 1e-6 && g < c.L - 1e-6) marks.push({ u: toSeam(c, s[side].reverse, g), side, o: null });
    });
    marks.sort((p, q) => p.u - q.u);
    // Places nearer than LEAST_PART along either side are one (unless they are two openings of the same side).
    const near = LEAST_PART / Math.min(total(A), total(B));
    const splits: Split[] = [];
    for (const m of marks) {
      const last = splits[splits.length - 1];
      if (last && m.u - last.u < near && !(m.o !== null && last[m.side] !== null)) {
        if (m.o !== null) last[m.side] = m.o;
        continue;
      }
      splits.push({ u: m.u, a: m.side === "a" ? m.o : null, b: m.side === "b" ? m.o : null });
    }
    // Only the places strictly inside the seam split it.
    const inner = splits.filter((sp) => sp.a !== null || sp.b !== null || (sp.u > 1e-6 && sp.u < 1 - 1e-6));
    for (const [side, c] of [["a", A], ["b", B]] as const) {
      const reverse = s[side].reverse;
      cutUp(
        c,
        inner.map((sp) => {
          const own = sp[side];
          if (own !== null) return { s0: c.openings[own].s0, s1: c.openings[own].s1, o: c.openings[own] };
          const s0 = arcAt(c, (reverse ? 1 - sp.u : sp.u) * total(c));
          return { s0, s1: s0, o: null };
        }),
      );
    }
    splitSeams.set(s, true);
  }
  // The free edges: at their openings.
  for (const c of cuts.values()) {
    const k = key(c.piece.id, c.edge.id);
    if (!parts.has(k) && c.openings.length) cutUp(c, c.openings.map((o) => ({ s0: o.s0, s1: o.s1, o })));
  }

  // The pieces with their edges cut up.
  const legId = (edge: string, n: number, leg: "a" | "b") => partId(edge, `p${n}${leg}`);
  const pieces = pattern.pieces.map((piece) => {
    if (!piece.edges.some((e) => parts.has(key(piece.id, e.id)))) return piece;
    const edges: Edge[] = piece.edges.flatMap((e) => {
      const list = parts.get(key(piece.id, e.id));
      if (!list) return [e];
      return list.flatMap((p): Edge[] =>
        p.kind === "cloth"
          ? [{ id: p.id, pts: stretch(e.pts, p.s0, p.s1), allowance: e.allowance }]
          : [
              { id: legId(e.id, p.o.n, "a"), pts: p.o.legA, allowance: "seam" },
              { id: legId(e.id, p.o.n, "b"), pts: p.o.legB, allowance: "seam" },
            ],
      );
    });
    // Where a point of an edge is now: the stretch of cloth it is on (null: inside an opening).
    const remap = <T extends { edge: string; t: number }>(m: T): T | null => {
      const list = parts.get(key(piece.id, m.edge));
      if (!list) return m;
      const L = polylineLength(piece.edges.find((e) => e.id === m.edge)!.pts), s = m.t * L;
      const part = list.find((p) => p.kind === "cloth" && s >= p.s0 - 1e-6 && s <= p.s1 + 1e-6) as Extract<Part, { kind: "cloth" }> | undefined;
      return part ? { ...m, edge: part.id, t: part.s1 > part.s0 ? (s - part.s0) / (part.s1 - part.s0) : 0 } : null;
    };
    return { ...piece, edges, notches: piece.notches.map((n) => remap<Notch>(n)).filter((n): n is Notch => !!n) };
  });

  // Seams: each split one stretch by stretch, in the seam's direction; then the legs of each opening.
  const clothIn = (side: Seam["a"]) => {
    const list = (parts.get(key(side.piece, side.edge)) ?? []).filter((p): p is Extract<Part, { kind: "cloth" }> => p.kind === "cloth");
    return side.reverse ? list.reverse() : list;
  };
  const seams: Seam[] = pattern.seams.flatMap((s) => {
    if (!splitSeams.has(s)) return [s];
    const a = clothIn(s.a), b = clothIn(s.b);
    if (a.length !== b.length) return [s];
    return a.map((pa, i) => ({ id: s.id, a: { ...s.a, edge: pa.id }, b: { ...s.b, edge: b[i].id } }));
  });
  for (const c of cuts.values())
    for (const o of c.openings)
      seams.push({ id: `${o.kind}·${o.n}`, a: { piece: c.piece.id, edge: legId(c.edge.id, o.n, "a"), reverse: false }, b: { piece: c.piece.id, edge: legId(c.edge.id, o.n, "b"), reverse: true } });

  // Bands along the stretches of cloth of their edges; clasps at the same places.
  const stretchesOf = (piece: string, edge: string) => {
    const list = parts.get(key(piece, edge));
    return list ? list.flatMap((p) => (p.kind === "cloth" ? [{ piece, edge: p.id }] : [])) : [{ piece, edge }];
  };
  const bands = pattern.bands?.map((b) => ({ ...b, edges: b.edges.flatMap((e) => stretchesOf(e.piece, e.edge)) }));
  const claspPoint = (p: PiecePoint): PiecePoint => {
    const list = parts.get(key(p.piece, p.edge));
    if (!list) return p;
    const L = polylineLength(edgeOf(pattern, p.piece, p.edge)!.edge.pts), s = p.t * L;
    // Inside an opening: at its nearer end.
    let best = { edge: p.edge, t: p.t, d: Infinity };
    for (const part of list) {
      if (part.kind !== "cloth") continue;
      const at = Math.min(part.s1, Math.max(part.s0, s)), d = Math.abs(at - s);
      if (d < best.d) best = { edge: part.id, t: part.s1 > part.s0 ? (at - part.s0) / (part.s1 - part.s0) : 0, d };
    }
    return { ...p, edge: best.edge, t: best.t };
  };
  const clasps = pattern.clasps?.map((c) => ({
    ...c,
    a: claspPoint(c.a),
    b: claspPoint(c.b),
    ...(c.row && { row: { ...c.row, to: { a: claspPoint(c.row.to.a), b: claspPoint(c.row.to.b) } } }),
  }));

  return { ...pattern, pieces, seams, ...(bands && { bands }), ...(clasps && { clasps }) };
}
