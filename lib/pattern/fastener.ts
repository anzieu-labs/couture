import { frameAt, piecePointAt, piecePointPosition, twinPoint } from "./clasp";
import { polylineLength, type P2 } from "./curves";
import type { Clasp, FastenerKind, FastenerRow, Pattern, Piece, PieceId, PiecePoint, Seam } from "./types";

/**
 * Closures along an opening (types.ts FastenerRow): a row of buttons with their buttonholes, a
 * row of snaps, or a zip. Each is a clasp whose two points are the first fastening — on the side
 * that laps over (`a`: the buttonholes, the snaps' studs, one tape) and on the side under it
 * (`b`: the buttons, the sockets, the other tape) — and whose row runs to the last one. The
 * fastenings between are spread evenly from the first to the last, along the edge when both
 * ends are on the same edge (they follow a curved front), else in a straight line.
 *
 * What becomes of it:
 *  - on the pattern and the exports, buttonholes, buttons, snaps and the zip's line are drawn
 *    where they go (`fastenerMarks`), and the sewing order says how to put them on;
 *  - in 3D, every button and every snap is fastened as a clasp is, and a zip is closed by
 *    clasps all along what is not open of it (`stitches`). A zip put in a seam is held by the
 *    seam: it is drawn on the cloth, not simulated (an open zip in a seam is not either).
 */

/** What each kind starts with, and how it may be set (cm). `inset`: how far in from the edge clicked its row goes. */
export const FASTENERS: Record<FastenerKind, { size: number; min: number; max: number; step: number; spacing: number; inset: (size: number) => number }> = {
  // The button's centre on the centre line, a button's width in from the edge (its extension).
  button: { size: 1.5, min: 0.8, max: 4, step: 0.25, spacing: 8, inset: (size) => Math.max(1.2, size) },
  snap: { size: 1, min: 0.6, max: 2, step: 0.2, spacing: 6, inset: (size) => Math.max(1, size) },
  // Its teeth on the stitching line.
  zip: { size: 0, min: 0, max: 0, step: 0, spacing: 0, inset: () => 0 },
};
/** Buttons or snaps in a row. */
export const ROW_COUNT = { min: 2, max: 24 };
/** A buttonhole runs this far past the button's centre, towards the edge (cm); the rest of it, the button's width, inwards. */
const BUTTONHOLE_PAST = 0.3;
/** A zip closed in 3D: one clasp every this (cm) along what is closed of it. */
const ZIP_STEP = 1.5;
/** The width of a zip's tape drawn on the pattern, in from the stitching line (cm), and of its stop. */
const ZIP_TAPE = 0.6;

/** A clasp that is a row of fastenings or a zip. */
export type Row = Clasp & { row: FastenerRow };
export const isRow = (c: Clasp): c is Row => !!c.row;

/** How many buttons or snaps fit between two points this far apart (cm), at the kind's spacing. */
export const rowCount = (kind: FastenerKind, length: number) =>
  kind === "zip" ? 1 : Math.min(ROW_COUNT.max, Math.max(ROW_COUNT.min, Math.round(length / FASTENERS[kind].spacing) + 1));

/** The point at `u` (0: `p`, 1: `q`) between two points of a piece: along their edge when they share one, else in a straight line. */
export function between(pattern: Pattern, p: PiecePoint, q: PiecePoint, u: number): PiecePoint | null {
  if (p.piece === q.piece && p.edge === q.edge)
    return { piece: p.piece, edge: p.edge, t: p.t + (q.t - p.t) * u, offset: [p.offset[0] + (q.offset[0] - p.offset[0]) * u, p.offset[1] + (q.offset[1] - p.offset[1]) * u] };
  const piece = pattern.pieces.find((x) => x.id === p.piece);
  const a = piecePointPosition(pattern, p), b = piecePointPosition(pattern, q);
  if (!piece || !a || !b) return null;
  return piecePointAt(piece, [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
}

/** The point of an edge of a piece nearest to a position (cm), on a corner within `snap` of one. */
export function pointOnEdge(piece: Piece, edge: string, pos: P2, snap = 0): PiecePoint {
  const pts = piece.edges.find((e) => e.id === edge)?.pts ?? [];
  let best = { t: 0, d: Infinity }, before = 0;
  const total = polylineLength(pts);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], dx = pts[i][0] - a[0], dy = pts[i][1] - a[1], l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
    const u = l2 ? Math.min(1, Math.max(0, ((pos[0] - a[0]) * dx + (pos[1] - a[1]) * dy) / l2)) : 0;
    const d = Math.hypot(pos[0] - a[0] - u * dx, pos[1] - a[1] - u * dy);
    if (d < best.d) best = { t: total ? (before + u * l) / total : 0, d };
    before += l;
  }
  let t = best.t;
  for (const end of [0, 1]) {
    const c = pts[end ? pts.length - 1 : 0];
    if (c && Math.hypot(pos[0] - c[0], pos[1] - c[1]) <= snap) t = end;
  }
  return { piece: piece.id, edge, t, offset: [0, 0] };
}

/** The fastenings of a row of buttons or snaps, first to last: where each is on the side that laps over (`a`) and on the side under it (`b`). */
export function rowPoints(pattern: Pattern, c: Row): { a: PiecePoint; b: PiecePoint }[] {
  const n = c.row.kind === "zip" ? 2 : Math.max(1, c.row.count);
  const out: { a: PiecePoint; b: PiecePoint }[] = [];
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? i / (n - 1) : 0;
    const a = between(pattern, c.a, c.row.to.a, u), b = between(pattern, c.b, c.row.to.b, u);
    if (a && b) out.push({ a, b });
  }
  return out;
}

/** Length of one side of a row, from its first point to its last (cm): along the edge when they share one. */
export function rowLength(pattern: Pattern, p: PiecePoint, q: PiecePoint): number {
  const pts: P2[] = [];
  for (let i = 0; i <= 16; i++) {
    const at = between(pattern, p, q, i / 16);
    const pos = at && piecePointPosition(pattern, at);
    if (pos) pts.push(pos);
  }
  return polylineLength(pts);
}

/** The seam a zip is put in, when its two sides are the two edges of one (a skirt's back seam); null when it closes free edges (a jacket's front). */
export function zipSeam(pattern: Pattern, c: Clasp): Seam | null {
  const is = (s: Seam["a"], p: PiecePoint) => s.piece === p.piece && s.edge === p.edge;
  return pattern.seams.find((s) => (is(s.a, c.a) && is(s.b, c.b)) || (is(s.a, c.b) && is(s.b, c.a))) ?? null;
}

/**
 * The point across a seam from a point of one of its edges: the same fraction of the seam on the
 * other edge (the seam joins its edges end to end, one of them maybe run backwards). Null when
 * the edge is not sewn.
 */
export function acrossSeam(pattern: Pattern, p: PiecePoint): PiecePoint | null {
  for (const s of pattern.seams)
    for (const [self, other] of [[s.a, s.b], [s.b, s.a]] as const)
      if (self.piece === p.piece && self.edge === p.edge) {
        const u = self.reverse ? 1 - p.t : p.t;
        return { piece: other.piece, edge: other.edge, t: other.reverse ? 1 - u : u, offset: [0, 0] };
      }
  return null;
}

/**
 * What the simulation fastens: every clasp's two points — a plain clasp's, each button's and
 * each snap's — and, for a zip that closes free edges, points all along what is closed of it,
 * from its bottom up to where it is open.
 */
export function stitches(pattern: Pattern, clasps: readonly Clasp[]): { a: PiecePoint; b: PiecePoint }[] {
  const out: { a: PiecePoint; b: PiecePoint }[] = [];
  for (const c of clasps) {
    if (!isRow(c)) out.push({ a: c.a, b: c.b });
    else if (c.row.kind !== "zip") out.push(...rowPoints(pattern, c));
    else if (!zipSeam(pattern, c)) {
      const open = Math.min(1, Math.max(0, c.row.open ?? 0));
      const n = Math.max(1, Math.ceil((rowLength(pattern, c.a, c.row.to.a) * (1 - open)) / ZIP_STEP));
      for (let i = 0; i <= n; i++) {
        const u = 1 - ((1 - open) * i) / n;
        const a = between(pattern, c.a, c.row.to.a, u), b = between(pattern, c.b, c.row.to.b, u);
        if (a && b) out.push({ a, b });
      }
    }
  }
  return out;
}

/**
 * A row's point as it is drawn on `piece`: its own, or its twin's (the other front of a pair cut
 * twice, of which one is drawn) brought over. Null when it is on neither.
 */
function onPiece(pattern: Pattern, piece: PieceId, p: PiecePoint, twins = true): PiecePoint | null {
  if (p.piece === piece) return p;
  if (!twins) return null;
  const twin = twinPoint(pattern, p);
  return twin?.piece === piece ? twin : null;
}

/** A buttonhole at a button's place on the side that laps over: across the row (towards the edge it was put along) or along it. */
function buttonhole(pattern: Pattern, p: PiecePoint, size: number, vertical: boolean): [P2, P2] | null {
  const at = piecePointPosition(pattern, p);
  const edge = pattern.pieces.find((x) => x.id === p.piece)?.edges.find((e) => e.id === p.edge);
  if (!at || !edge) return null;
  const { tangent } = frameAt(edge.pts, p.t);
  if (vertical) {
    const h = (size + BUTTONHOLE_PAST) / 2;
    return [[at[0] - tangent[0] * h, at[1] - tangent[1] * h], [at[0] + tangent[0] * h, at[1] + tangent[1] * h]];
  }
  // The inside of the piece is on the left of the edge's direction of travel (loops are counter-clockwise).
  const n: P2 = [-tangent[1], tangent[0]];
  return [[at[0] - n[0] * BUTTONHOLE_PAST, at[1] - n[1] * BUTTONHOLE_PAST], [at[0] + n[0] * size, at[1] + n[1] * size]];
}

/** The marks of the closures on a piece, in its coordinates (cm): what is drawn on it, as the exports and the editor draw it. */
export interface FastenerMarks {
  /** Buttonholes, a zip's tape and its stop: lines to mark on the cloth. */
  lines: [P2, P2][];
  /** Buttons and snaps: where each is sewn, and its diameter. */
  dots: { at: P2; size: number }[];
  /** Notches on the cutting line: where a zip in a seam stops. */
  notches: { edge: string; t: number }[];
  /** What the piece takes, for its notes: buttonholes and buttons, snaps, zips, by kind. */
  told: { kind: FastenerKind | "buttonhole"; count: number; size: number }[];
}

/**
 * The marks of the closures that touch a piece — or its twin, drawn as one with it (the two
 * fronts of a cape: the buttonholes of the one and the buttons of the other are marked on the
 * piece cut twice). `fold`: the piece is cut on the fold, only its right half drawn (x ≥ 0):
 * what is on its left half is marked where it falls once folded, on the right half.
 */
export function fastenerMarks(pattern: Pattern, piece: PieceId, fold = false): FastenerMarks {
  const marks: FastenerMarks = { lines: [], dots: [], notches: [], told: [] };
  const place = (p: P2): P2 => (fold && p[0] < 0 ? [-p[0], p[1]] : p);
  // The edges of the right half are the left half's mirrored ("side-" → "side+"), run the other way.
  const notch = (edge: string, t: number) => (fold && edge.endsWith("-") ? { edge: `${edge.slice(0, -1)}+`, t: 1 - t } : { edge, t });
  const tell = (kind: FastenerMarks["told"][number]["kind"], size: number) => {
    const same = marks.told.find((x) => x.kind === kind && Math.abs(x.size - size) < 1e-6);
    if (same) same.count++;
    else marks.told.push({ kind, count: 1, size });
  };
  for (const c of pattern.clasps ?? []) {
    if (!isRow(c)) continue;
    const { kind, size } = c.row;
    // Closed on itself (a cuff): its twin has a row of its own.
    const twins = c.a.piece !== c.b.piece;
    if (kind === "zip") {
      const seam = zipSeam(pattern, c);
      for (const [from, to] of [[c.a, c.row.to.a], [c.b, c.row.to.b]] as const) {
        const p = onPiece(pattern, piece, from, twins), q = onPiece(pattern, piece, to, twins);
        if (!p || !q) continue;
        const length = rowLength(pattern, p, q);
        const pts: P2[] = [];
        for (let i = 0; i <= 24; i++) {
          const at = between(pattern, p, q, i / 24);
          if (at) pts.push(piecePointPosition(pattern, { ...at, offset: [at.offset[0], at.offset[1] + ZIP_TAPE] })!);
        }
        for (let i = 1; i < pts.length; i++) marks.lines.push([place(pts[i - 1]), place(pts[i])]);
        // Its stop: a bar across the tape at its bottom, and a notch there when it is put in a seam.
        const bottom = piecePointPosition(pattern, q)!, end = pts[pts.length - 1];
        marks.lines.push([place([2 * end[0] - bottom[0], 2 * end[1] - bottom[1]]), place(bottom)]);
        if (seam && q.offset[0] === 0 && q.offset[1] === 0) marks.notches.push(notch(q.edge, q.t));
        tell("zip", length);
        break; // one side of the zip is enough on a piece cut twice
      }
      continue;
    }
    for (const { a, b } of rowPoints(pattern, c)) {
      const p = onPiece(pattern, piece, a, twins), q = onPiece(pattern, piece, b, twins);
      if (p) {
        const at = piecePointPosition(pattern, p);
        if (kind === "button") {
          const hole = buttonhole(pattern, p, size, !!c.row.vertical);
          if (hole) {
            marks.lines.push([place(hole[0]), place(hole[1])]);
            tell("buttonhole", size + BUTTONHOLE_PAST);
          }
        } else if (at) {
          marks.dots.push({ at: place(at), size });
          tell("snap", size);
        }
      }
      if (q) {
        const at = piecePointPosition(pattern, q);
        if (at) {
          marks.dots.push({ at: place(at), size });
          // A snap's two halves on the same piece cut twice: one snap.
          if (kind === "button" || !p) tell(kind, size);
        }
      }
    }
  }
  return marks;
}

/** A closure as the editor and the sewing order name it: its kind, and the pieces of its two sides. */
export function rowSides(pattern: Pattern, c: Clasp): { a: string; b: string; same: boolean } {
  const name = (id: string) => pattern.pieces.find((p) => p.id === id)?.name ?? "?";
  return { a: name(c.a.piece), b: name(c.b.piece), same: name(c.a.piece) === name(c.b.piece) };
}

/** A row with its fastenings counted again for its length, its size set, or its zip opened: the same row otherwise. */
export const withRow = (c: Row, change: Partial<FastenerRow>): Row => ({ ...c, row: { ...c.row, ...change } });

/** The size a row's fastenings may take, rounded to the kind's step. */
export function clampSize(kind: FastenerKind, size: number): number {
  const f = FASTENERS[kind];
  return f.step ? Math.round(Math.min(f.max, Math.max(f.min, size)) / f.step) * f.step : 0;
}

/** What the 3D draws of the closures on the cloth (pattern coordinates, cm; lib/viewer/FastenerDecal.ts). */
export interface FastenerDecals {
  /** The buttons, as they show: through their buttonholes, on the side that laps over. */
  buttons: { piece: PieceId; at: P2; size: number }[];
  /** Each side of each zip: the line of its teeth along its edge, top to bottom. */
  zips: { piece: PieceId; pts: P2[] }[];
  /** Each zip's slider: on the first side, where it is open down to. */
  pulls: { piece: PieceId; at: P2 }[];
}

/** Points of a zip's side drawn in 3D: its teeth along the edge, in this many straight pieces. */
const ZIP_SEGMENTS = 8;

/** The closures of a pattern as the 3D draws them. Snaps are hidden under the cloth: none. */
export function fastenerDecals(pattern: Pattern): FastenerDecals {
  const out: FastenerDecals = { buttons: [], zips: [], pulls: [] };
  for (const c of pattern.clasps ?? []) {
    if (!isRow(c)) continue;
    if (c.row.kind === "button")
      for (const { a } of rowPoints(pattern, c)) {
        const at = piecePointPosition(pattern, a);
        if (at) out.buttons.push({ piece: a.piece, at, size: c.row.size });
      }
    if (c.row.kind !== "zip") continue;
    for (const [from, to] of [[c.a, c.row.to.a], [c.b, c.row.to.b]] as const) {
      const pts: P2[] = [];
      for (let i = 0; i <= ZIP_SEGMENTS; i++) {
        const at = between(pattern, from, to, i / ZIP_SEGMENTS);
        const pos = at && piecePointPosition(pattern, at);
        if (pos) pts.push(pos);
      }
      if (pts.length > 1) out.zips.push({ piece: from.piece, pts });
    }
    const pull = between(pattern, c.a, c.row.to.a, Math.min(1, Math.max(0, c.row.open ?? 0)));
    const at = pull && piecePointPosition(pattern, pull);
    if (at) out.pulls.push({ piece: c.a.piece, at });
  }
  return out;
}
