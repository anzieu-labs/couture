import { messages, plural, tr } from "../i18n";

/** The notes written on the pieces, in the language of the page. */
const W = messages({
  fr: {
    none: "Sans marges de couture",
    allowances: (seam: string, hem: string) => `Marges ${seam} · ourlets ${hem} incluses`,
    cut: (n: number, how: "fold" | "mirror" | null) => `Couper ×${n}${how === "fold" ? " au pli" : how === "mirror" ? " en vis-à-vis" : ""}`,
    buttonhole: (n: number, length: string) => `${n} ${plural(n, "boutonnière", "boutonnières")} de ${length} (côté dessus)`,
    button: (n: number, size: string) => `${n} ${plural(n, "bouton", "boutons")} Ø ${size} (côté dessous)`,
    snap: (n: number, size: string) => `${n} ${plural(n, "pression", "pressions")} Ø ${size}`,
    zip: (length: string) => `Fermeture à glissière ${length}`,
    opening: (len: string) => `OUVERTURE ${len} · NE PAS COUDRE`,
    clasp: "FERMOIR",
  },
  en: {
    none: "No seam allowances",
    allowances: (seam: string, hem: string) => `Allowances ${seam} · hems ${hem} included`,
    cut: (n: number, how: "fold" | "mirror" | null) => `Cut ×${n}${how === "fold" ? " on the fold" : how === "mirror" ? " as a mirrored pair" : ""}`,
    buttonhole: (n: number, length: string) => `${n} ${plural(n, "buttonhole", "buttonholes")} of ${length} (top side)`,
    button: (n: number, size: string) => `${n} ${plural(n, "button", "buttons")} Ø ${size} (under side)`,
    snap: (n: number, size: string) => `${n} ${plural(n, "snap", "snaps")} Ø ${size}`,
    zip: (length: string) => `Zip ${length}`,
    opening: (len: string) => `OPENING ${len} · DO NOT SEW`,
    clasp: "CLASP",
  },
  es: {
    none: "Sin márgenes de costura",
    allowances: (seam: string, hem: string) => `Márgenes ${seam} · dobladillos ${hem} incluidos`,
    cut: (n: number, how: "fold" | "mirror" | null) => `Cortar ×${n}${how === "fold" ? " al doblez" : how === "mirror" ? " en espejo" : ""}`,
    buttonhole: (n: number, length: string) => `${n} ${plural(n, "ojal", "ojales")} de ${length} (lado de encima)`,
    button: (n: number, size: string) => `${n} ${plural(n, "botón", "botones")} Ø ${size} (lado de debajo)`,
    snap: (n: number, size: string) => `${n} ${plural(n, "automático", "automáticos")} Ø ${size}`,
    zip: (length: string) => `Cremallera ${length}`,
    opening: (len: string) => `ABERTURA ${len} · NO COSER`,
    clasp: "CIERRE",
  },
  de: {
    none: "Ohne Nahtzugaben",
    allowances: (seam: string, hem: string) => `Zugaben ${seam} · Säume ${hem} inbegriffen`,
    cut: (n: number, how: "fold" | "mirror" | null) => `Zuschneiden ×${n}${how === "fold" ? " im Bruch" : how === "mirror" ? " als gespiegeltes Paar" : ""}`,
    buttonhole: (n: number, length: string) => `${n} ${plural(n, "Knopfloch", "Knopflöcher")} von ${length} (Oberseite)`,
    button: (n: number, size: string) => `${n} ${plural(n, "Knopf", "Knöpfe")} Ø ${size} (Unterseite)`,
    snap: (n: number, size: string) => `${n} ${plural(n, "Druckknopf", "Druckknöpfe")} Ø ${size}`,
    zip: (length: string) => `Reißverschluss ${length}`,
    opening: (len: string) => `WENDEÖFFNUNG ${len} · NICHT NÄHEN`,
    clasp: "VERSCHLUSS",
  },
});
import { distanceToPolyline, polylineLength, type P2 } from "./curves";
import { seamKinds, type Edge, type EdgeAllowance, type Pattern, type Piece } from "./types";
import { fastenerMarks, type FastenerMarks } from "./fastener";
import { shapingMarks } from "./shaping";
import { finishAllowances, finishPieces, ringLabelOf, type Finish } from "./finish";
import { beltMark, beltPieces } from "./belt";
import { piecePointPosition } from "./clasp";
import { loopBetween, turningOpening } from "./opening";
import { noteLength, type Units } from "../units";

/**
 * Turns the net pattern (stitching lines, as simulated) into cutting pieces:
 * seam allowances outside every edge, match notches cut into the allowance,
 * grain line, fold line, name and cutting notes. All in cm, piece coordinates
 * (y up), loops counter-clockwise (outside = right of the direction of travel).
 */

export interface Allowances {
  /** Seams and neckline (cm). */
  seam: number;
  /** Hems: body and sleeves (cm). */
  hem: number;
  /**
   * How the free edges are finished (finish.ts), each all the way round: what allowance they
   * take, and the pieces they add (rib bands, bias strips, facings). The finishes not chosen
   * are each edge's default (finish.ts defaultFinish).
   */
  finishes?: readonly Finish[];
  /** A miniature's scale (export/index.ts miniAllowances): the finishes' bands and facings narrow with it. */
  finishScale?: number;
}

export const DEFAULT_ALLOWANCES: Allowances = { seam: 1, hem: 2.5 };

/** Depth of a notch cut into the allowance, and spacing of a double notch (cm). */
const NOTCH_DEPTH = 0.5;
const NOTCH_GAP = 0.5;
/** Beyond this many allowances, a sharp corner is bevelled instead of mitred. */
const MITER_LIMIT = 4;

export interface CutPiece {
  id: string;
  name: string;
  /** The piece's number on the pattern, which the assembly steps name it by (assembly.ts pieceNumbers). */
  number: number;
  quantity: number;
  onFold: boolean;
  /** Stitching line per edge (for colouring) — loop order. */
  seamEdges: { id: string; pts: P2[]; seam?: string }[];
  /** Stitching line, closed loop. */
  seamLine: P2[];
  /** Cutting line, closed loop. */
  cutLine: P2[];
  /** Indices of the corners (turn points) in `cutLine`; the rest are curve points. */
  turns: number[];
  /** Notch ticks, from the cutting line into the allowance. */
  notches: [P2, P2][];
  /**
   * What is drawn inside the piece (lib/pattern/shaping.ts): darts' legs and pleats' fold lines
   * (solid), pleats' placement lines (dashed), arrows (from, to), drill holes; gathers' wavy lines.
   */
  inner?: { lines: P2[][]; dashed: P2[][]; arrows: [P2, P2][]; holes: P2[] };
  grain: [P2, P2];
  /** Fold line (centre front / back) when cut on the fold, over the cut line's whole height. */
  fold: [P2, P2] | null;
  /** Index in `cutLine` of the segment lying on the fold (not to be cut), or -1. */
  foldSegment: number;
  label: P2;
  /** Cutting notes, under the name. */
  notes: string[];
  /** Not laid out on the main fabric (marker.ts): a rib band (rib knit), a bias strip (scraps, or bought ready-made). */
  apart?: boolean;
  /** The closures marked on it (fastener.ts): buttonholes and a zip's tape as lines, buttons and snaps as dots. */
  marks?: Pick<FastenerMarks, "lines" | "dots">;
  /** What is drawn on the piece and not cut: where a belt is sewn, the opening left to turn a thing, the clasps. */
  annotations: CutMark[];
}

/**
 * A marking drawn on a cut piece (not cut): lines (a belt along the edges it is sewn on, the
 * opening left in a seam), points (a clasp), and what it is, written at `at` along `angle`
 * (degrees, counter-clockwise, piece coordinates).
 */
export interface CutMark {
  kind: "belt" | "opening" | "clasp";
  lines: P2[][];
  points: P2[];
  label: string;
  at: P2;
  angle: number;
}

/** How far inside the stitching line a belt's or an opening's line is drawn, and its words (cm). */
const MARK_INSET = 0.5;
const MARK_TEXT = 1.1;

/** A mark's words along a polyline, inside the piece (left of its direction of travel), the right way up. */
function along(pts: P2[], inset: number): { at: P2; angle: number } {
  const { p, tangent } = pointAt(pts, 0.5);
  const at: P2 = [p[0] - tangent[1] * inset, p[1] + tangent[0] * inset];
  let angle = (Math.atan2(tangent[1], tangent[0]) * 180) / Math.PI;
  if (angle > 90) angle -= 180;
  else if (angle <= -90) angle += 180;
  return { at, angle };
}

const sub = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
const add = (a: P2, b: P2, s = 1): P2 => [a[0] + s * b[0], a[1] + s * b[1]];
const cross = (a: P2, b: P2) => a[0] * b[1] - a[1] * b[0];
const dot = (a: P2, b: P2) => a[0] * b[0] + a[1] * b[1];
const unit = (v: P2): P2 => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};
/** Outward normal of a segment of a counter-clockwise loop. */
const outward = (a: P2, b: P2): P2 => unit([b[1] - a[1], a[0] - b[0]]);
const near = (a: P2, b: P2, eps = 1e-6) => Math.abs(a[0] - b[0]) < eps && Math.abs(a[1] - b[1]) < eps;

/** Intersection of the lines (p, p + r) and (q, q + s); null when parallel. */
function intersect(p: P2, r: P2, q: P2, s: P2): P2 | null {
  const d = cross(r, s);
  if (Math.abs(d) < 1e-9 * Math.hypot(...r) * Math.hypot(...s)) return null;
  return add(p, r, cross(sub(q, p), s) / d);
}

/** Mirror of point p about the line (o, o + u). */
function reflect(p: P2, o: P2, u: P2): P2 {
  const n = unit(u);
  const v = sub(p, o);
  const along = dot(v, n);
  return [o[0] + 2 * along * n[0] - v[0], o[1] + 2 * along * n[1] - v[1]];
}

/** Polyline offset by d to the outside (mitred joints between its own segments). */
function offsetPolyline(pts: P2[], d: number): P2[] {
  if (d === 0) return pts.map((p) => [p[0], p[1]] as P2);
  return pts.map((p, i) => {
    const nPrev = i > 0 ? outward(pts[i - 1], p) : null;
    const nNext = i < pts.length - 1 ? outward(p, pts[i + 1]) : null;
    if (!nPrev || !nNext) return add(p, (nPrev ?? nNext)!, d);
    const m = unit(add(nPrev, nNext));
    const c = Math.max(dot(m, nPrev), 1 / MITER_LIMIT);
    return add(p, m, d / c);
  });
}

/** Point, unit tangent at an arc-length fraction t of a polyline. */
function pointAt(pts: P2[], t: number): { p: P2; tangent: P2 } {
  const target = Math.min(Math.max(t, 0), 1) * polylineLength(pts);
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (run + l >= target || i === pts.length - 1) {
      const f = l > 0 ? Math.min(1, (target - run) / l) : 0;
      return { p: add(pts[i - 1], sub(pts[i], pts[i - 1]), f), tangent: unit(sub(pts[i], pts[i - 1])) };
    }
    run += l;
  }
  return { p: pts[0], tangent: [1, 0] };
}

interface OffsetEdge {
  edge: Edge;
  d: number;
  pts: P2[];
}

/**
 * Joins the offset edges into the cutting line. Ordinary corners are mitred (the two
 * offset lines extended until they meet). At a hem corner the seam allowance is mirrored
 * about the hem line: once the hem is folded up, its edges lie exactly on the seam
 * allowance of the piece above (otherwise a tapered seam gives a hem too narrow).
 */
function joinCorners(edges: OffsetEdge[]): { cut: P2[]; turns: number[] } {
  const n = edges.length;
  // Per edge: possibly replaced first / last points, plus points inserted after the edge.
  const starts: (P2 | null)[] = new Array(n).fill(null);
  const ends: (P2 | null)[] = new Array(n).fill(null);
  const extra: P2[][] = edges.map(() => []);
  // Whether the joint after the edge is an ordinary mitre: a point offset from both edges.
  const mitred: boolean[] = new Array(n).fill(false);

  for (let i = 0; i < n; i++) {
    const A = edges[i], B = edges[(i + 1) % n];
    const V = A.edge.pts[A.edge.pts.length - 1];
    const a0 = A.pts[A.pts.length - 2], a1 = A.pts[A.pts.length - 1];
    const b0 = B.pts[0], b1 = B.pts[1];
    const ra = sub(a1, a0), rb = sub(b1, b0);
    if (A.d === 0 && B.d === 0) continue;

    const hemA = A.edge.allowance === "hem", hemB = B.edge.allowance === "hem";
    if (hemA !== hemB) {
      // Mirrored hem corner. L = hem (stitching) line through V; S = seam allowance line.
      const hem = hemA ? A : B, seam = hemA ? B : A;
      const hemDir = hemA ? sub(V, A.edge.pts[A.edge.pts.length - 2]) : sub(B.edge.pts[1], V);
      const sOff = hemA ? b0 : a1;
      const sDir = hemA ? rb : ra;
      const hOff = hemA ? a1 : b0;
      const Q = intersect(sOff, sDir, V, hemDir); // seam allowance meets the fold of the hem
      const mirrored = Q && reflect(add(Q, sDir), V, hemDir); // seam allowance line, mirrored
      const R = Q && mirrored && intersect(Q, sub(mirrored, Q), hOff, hemDir); // ... meets the hem's cut edge
      if (Q && R && Math.hypot(...sub(Q, V)) < MITER_LIMIT * Math.max(hem.d, seam.d) + 1) {
        if (hemA) {
          ends[i] = R;
          extra[i].push(Q);
          starts[(i + 1) % n] = Q;
        } else {
          ends[i] = Q;
          extra[i].push(R);
          starts[(i + 1) % n] = R;
        }
        continue;
      }
    }

    const X = intersect(a0, ra, b0, rb);
    if (!X) {
      if (!near(a1, b0)) extra[i].push(b0); // parallel, different offsets: step
      continue;
    }
    if (Math.hypot(...sub(X, V)) > MITER_LIMIT * Math.max(A.d, B.d)) continue; // bevel: keep both ends
    ends[i] = X;
    starts[(i + 1) % n] = X;
    mitred[i] = true;
  }

  const cut: P2[] = [];
  const turns: number[] = [];
  // The edges each point is the offset of: its own, both for a mitred joint, none for a hem's corner.
  const from: number[][] = [];
  const push = (p: P2, turn: boolean, edge: number[]) => {
    if (cut.length && near(cut[cut.length - 1], p, 1e-4)) {
      if (turn && turns[turns.length - 1] !== cut.length - 1) turns.push(cut.length - 1);
      return;
    }
    if (turn) turns.push(cut.length);
    cut.push(p);
    from.push(edge);
  };
  // A junction is a corner unless the stitching line goes on smoothly there (centre front /
  // back between mirrored halves, top of the sleeve cap): under ~10° it is curve sampling.
  const smooth = edges.map((A, i) => {
    const B = edges[(i + 1) % n].edge.pts, a = A.edge.pts;
    const u = unit(sub(a[a.length - 1], a[a.length - 2])), v = unit(sub(B[1], B[0]));
    return Math.abs(cross(u, v)) < 0.17 && dot(u, v) > 0;
  });
  edges.forEach((e, i) => {
    const pts = e.pts.slice();
    if (starts[i]) pts[0] = starts[i]!;
    if (ends[i]) pts[pts.length - 1] = ends[i]!;
    pts.forEach((p, k) => {
      const before = (i - 1 + n) % n, after = (i + 1) % n;
      const of = k === 0 && starts[i] ? (mitred[before] ? [before, i] : []) : k === pts.length - 1 && ends[i] ? (mitred[i] ? [i, after] : []) : [i];
      push(p, (k === 0 && !smooth[before]) || (k === pts.length - 1 && !smooth[i]), of);
    });
    for (const p of extra[i]) push(p, true, []);
  });
  if (cut.length > 1 && near(cut[0], cut[cut.length - 1], 1e-4)) {
    cut.pop();
    from.pop();
    if (turns[turns.length - 1] === cut.length) turns.pop();
  }
  const outline = cut.map((p, i) => ({ p, turn: turns.includes(i), from: from[i] }));
  const sound = dropSpikes(dropCollapsed(removeLoops(outline), edges));
  return { cut: sound.map((q) => q.p), turns: sound.flatMap((q, i) => (q.turn ? [i] : [])) };
}

/** A point of the cutting line: whether it is a corner, and the edges it is the offset of (none: a hem's corner, a crossing). */
interface CutPoint {
  p: P2;
  turn: boolean;
  from: number[];
}

/**
 * Leaves out the offset points that are nearer an edge of theirs than its allowance. Where a
 * hollow curve is tighter than the allowance all the way (the neckline of a miniature: a
 * 0.7 cm radius under a 1 cm allowance), its offset does not cross itself, it comes out on
 * the other side of the curve, and no loop is there to cut out: the allowance fills the
 * hollow, and the cutting line runs straight past it, between its neighbours.
 */
function dropCollapsed(pts: CutPoint[], edges: OffsetEdge[]): CutPoint[] {
  const kept = pts.filter((q) => q.from.every((e) => distanceToPolyline(edges[e].edge.pts, q.p) >= edges[e].d * (1 - 1e-3)));
  return kept.length >= 3 ? kept : pts;
}

/** Leaves out the points where the outline turns back on itself (what a collapsed curve leaves between its two joints). */
function dropSpikes(pts: CutPoint[]): CutPoint[] {
  const out = pts.slice();
  for (let i = 0; out.length > 3 && i < out.length; ) {
    const n = out.length;
    const u = sub(out[i].p, out[(i - 1 + n) % n].p), v = sub(out[(i + 1) % n].p, out[i].p);
    const lu = Math.hypot(...u), lv = Math.hypot(...v);
    if (lu > 0 && lv > 0 && dot(u, v) < -0.999 * lu * lv) {
      out.splice(i, 1);
      i = Math.max(0, i - 1); // its neighbours meet now: the one before may be a spike in turn
    } else i++;
  }
  return out;
}

/** Proper crossing point of the segments ab and cd, if any. */
function segmentsCross(a: P2, b: P2, c: P2, d: P2): P2 | null {
  const r = sub(b, a), s = sub(d, c);
  const den = cross(r, s);
  if (Math.abs(den) < 1e-12) return null;
  const t = cross(sub(c, a), s) / den, u = cross(sub(c, a), r) / den;
  return t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9 ? add(a, r, t) : null;
}

/** Area of a closed outline, positive when it runs counter-clockwise (as the pieces do). */
function signedArea(pts: CutPoint[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) a += cross(pts[i].p, pts[(i + 1) % pts.length].p);
  return a / 2;
}

/**
 * Cuts the small loops out of a closed outline. Offsetting a concave curve whose
 * radius is smaller than the allowance (back neckline near the shoulder) makes the
 * offset cross itself: a crossing parts the outline in two, the piece and a loop
 * turned inside out, and the side holding the most cloth is kept (the loop counts for
 * less than nothing: it is drawn the other way round). The crossing becomes a corner.
 * Not the side with the most points: a miniature's neckline has more than its body.
 */
function removeLoops(outline: CutPoint[]): CutPoint[] {
  let pts = outline;
  for (let guard = 0; guard < 50; guard++) {
    const n = pts.length;
    let found = false;
    for (let i = 0; i < n && !found; i++)
      for (let j = i + 2; j < n && !found; j++) {
        if (i === 0 && j === n - 1) continue; // adjacent through the wrap
        const X = segmentsCross(pts[i].p, pts[i + 1].p, pts[j].p, pts[(j + 1) % n].p);
        if (!X) continue;
        found = true;
        const corner: CutPoint = { p: X, turn: true, from: [] };
        // Points i+1..j form one side of the crossing, the rest the other.
        const outer = [...pts.slice(0, i + 1), corner, ...pts.slice(j + 1)], inner = [corner, ...pts.slice(i + 1, j + 1)];
        pts = signedArea(outer) >= signedArea(inner) ? outer : inner;
      }
    if (!found) break;
  }
  return pts;
}

/**
 * A half piece's cutting line, stopped at the fold (x = 0). An allowance wider than the
 * neckline is deep (a miniature) fills it and spills over the centre line: what is past the
 * fold is the other half's. (A hem's mirrored corner may sit a few hundredths of a millimetre
 * past the fold: left as it is.) And the fold is one segment, the whole height of the piece:
 * where a hem meets it squarely, the hem's turn-up lies on the fold too, and is not cut.
 */
function stopAtFold({ cut, turns }: { cut: P2[]; turns: number[] }): { cut: P2[]; turns: number[] } {
  let pts = cut.map((p, i) => ({ p, turn: turns.includes(i) }));
  if (cut.some((q) => q[0] < -0.005)) {
    const kept: typeof pts = [];
    pts.forEach(({ p: a, turn }, i) => {
      const b = cut[(i + 1) % cut.length];
      if (a[0] >= 0) kept.push({ p: a, turn });
      if (a[0] >= 0 !== b[0] >= 0) kept.push({ p: [0, a[1] + ((b[1] - a[1]) * a[0]) / (a[0] - b[0])], turn: true });
    });
    pts = kept;
  }
  const onFold = (q: { p: P2 }) => Math.abs(q.p[0]) < 1e-6;
  const n = pts.length;
  const out = pts.filter((q, i) => !(onFold(q) && onFold(pts[(i - 1 + n) % n]) && onFold(pts[(i + 1) % n])));
  return { cut: out.map((q) => q.p), turns: out.flatMap((q, i) => (q.turn ? [i] : [])) };
}

/**
 * How far the cutting line is from p, straight out of the stitching line: the allowance d,
 * except where the cutting line has given way (a loop cut out, a collapsed curve) and passes
 * nearer or farther. A notch starts there, on the edge that is cut. (Within a tenth of the
 * allowance it is the allowance: a mitred bend of the stitching line is that much off it.)
 */
function reach(cut: P2[], p: P2, out: P2, d: number): number {
  if (d === 0) return 0;
  let best = Infinity;
  for (let i = 0; i < cut.length; i++) {
    const a = cut[i], r = sub(cut[(i + 1) % cut.length], a);
    const den = cross(out, r);
    if (Math.abs(den) < 1e-12) continue;
    const t = cross(sub(a, p), r) / den, u = cross(sub(a, p), out) / den;
    if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9) best = Math.min(best, t);
  }
  return Number.isFinite(best) && Math.abs(best - d) > 0.1 * d ? best : d;
}

/** Half of a symmetric piece (its "+" edges, or the half it tells: x ≥ 0), closed by its centre line as a fold. */
function halfPiece(piece: Piece): Piece {
  const kept = piece.half ?? piece.edges.filter((e) => e.id.endsWith("+"));
  const top = kept[kept.length - 1].pts[kept[kept.length - 1].pts.length - 1];
  const bottom = kept[0].pts[0];
  const ids = new Set(kept.map((e) => e.id));
  const xMax = Math.max(...kept.flatMap((e) => e.pts.map((p) => p[0])));
  return {
    ...piece,
    edges: [...kept, { id: "fold", pts: [top, bottom], allowance: "none" }],
    notches: piece.notches.filter((n) => ids.has(n.edge)),
    // Fold on the left (centre), grain line towards the side seam, label in between.
    grain: piece.foldGrain ?? [[0.78 * xMax, piece.grain[0][1]], [0.78 * xMax, piece.grain[1][1]]],
    label: piece.foldLabel ?? [0.4 * xMax, piece.label[1]],
  };
}

/** The edge of a piece a point of its stitching line lies on, and the direction of travel there. */
function nearestEdge(piece: Piece, q: P2): { edge: Edge; tangent: P2 } {
  let best = { edge: piece.edges[0], tangent: [1, 0] as P2, d: Infinity };
  for (const edge of piece.edges)
    for (let i = 1; i < edge.pts.length; i++) {
      const a = edge.pts[i - 1], r = sub(edge.pts[i], a), l2 = dot(r, r);
      if (!l2) continue;
      const u = Math.min(1, Math.max(0, dot(sub(q, a), r) / l2));
      const d = Math.hypot(...sub(q, add(a, r, u)));
      if (d < best.d) best = { edge, tangent: unit(r), d };
    }
  return best;
}

/**
 * What is drawn on a piece and not cut. Belts: a line along each edge of the piece a band is
 * sewn on, a little inside, with what the belt is. The opening of a thing sewn shut (opening.ts):
 * the stretch of the seam left open, its ends notched. Clasps: a point at each end on the piece.
 * `original`: the piece as drafted, which the belts and clasps name; `piece`: as cut (a half on
 * the fold keeps its "+" edges, the points on the other half are left out).
 */
function piecesMarks(pattern: Pattern, original: Piece, piece: Piece, opening: ReturnType<typeof turningOpening>, units?: Units): CutMark[] {
  const t = tr(W);
  const marks: CutMark[] = [];
  const kept = new Set(piece.edges.map((e) => e.id));
  for (const band of pattern.bands ?? []) {
    const lines = band.edges
      .filter((e) => e.piece === original.id && kept.has(e.edge))
      .map((e) => piece.edges.find((x) => x.id === e.edge)!.pts)
      .filter((pts) => pts.length >= 2 && polylineLength(pts) > 1)
      .map((pts) => offsetPolyline(pts, -MARK_INSET));
    if (!lines.length) continue;
    const longest = lines.reduce((a, b) => (polylineLength(b) > polylineLength(a) ? b : a));
    marks.push({ kind: "belt", lines, points: [], label: beltMark(band.stretch), ...along(longest, MARK_TEXT - MARK_INSET) });
  }
  if (opening && opening.pieces.includes(original.id) && piece === original) {
    const loop = piece.edges.flatMap((e, i) => (i === 0 ? e.pts : e.pts.slice(1)));
    const gap = loopBetween(loop, opening.from, opening.to);
    marks.push({ kind: "opening", lines: [gap], points: [], label: t.opening(noteLength(opening.length, units ?? "cm", 0)), ...along(gap, MARK_TEXT) });
  }
  const points: P2[] = [];
  for (const c of pattern.clasps ?? [])
    for (const end of [c.a, c.b]) {
      if (end.piece !== original.id) continue;
      const q = piecePointPosition({ ...pattern, pieces: [piece] }, end);
      if (q && (piece === original || q[0] >= -1e-6)) points.push(q);
    }
  if (points.length) marks.push({ kind: "clasp", lines: [], points, label: t.clasp, at: points[0], angle: 0 });
  return marks;
}

const allowanceOf = (a: EdgeAllowance, al: Allowances) => (a === "seam" ? al.seam : a === "hem" ? al.hem : 0);

export function allowanceNote(al: Allowances, units: Units = "cm"): string {
  const t = tr(W);
  if (al.seam === 0 && al.hem === 0) return t.none;
  return t.allowances(noteLength(al.seam, units), noteLength(al.hem, units));
}

/**
 * Cutting pieces of a pattern. The duplicate sleeve is dropped (quantity 2); with
 * `fold`, the symmetric body pieces are halved and cut on the fold. `units`: the unit
 * the notes written on the pieces tell their allowances in (cm when left out).
 */
export function cutPieces(pattern: Pattern, al: Allowances, opts: { fold: boolean; units?: Units }): CutPiece[] {
  const seen = new Set<string>();
  const out: CutPiece[] = [];
  const kinds = seamKinds(pattern);
  // The free edges take the allowance of their finish; the finishes' own pieces are cut after the pattern's.
  const finished = finishAllowances(pattern, al.finishes);
  // Under a belt, an edge takes a seam allowance: the band is sewn on it.
  for (const band of pattern.bands ?? []) for (const e of band.edges) finished.set(`${e.piece}/${e.edge}`, "seam");
  const extra = new Map<string, string[]>();
  const pieces = [
    // A rib band sewn on as a piece of its own (finish.ts withRibBands) is cut as its finish's piece, below.
    ...pattern.pieces.filter((p) => !p.finish).map((p) => ({ ...p, edges: p.edges.map((e) => ({ ...e, allowance: finished.get(`${p.id}/${e.id}`) ?? e.allowance })) })),
    ...finishPieces(pattern, al.finishes, al.finishScale).map(({ piece, notes }) => (extra.set(piece.id, notes), piece)),
    ...beltPieces(pattern, (edges) => ringLabelOf(pattern, edges), opts.units, al.finishScale).map(({ piece, notes }) => (extra.set(piece.id, notes), piece)),
  ];
  const opening = turningOpening(pattern, opts.units);
  for (const original of pieces) {
    // A piece cut twice for the simulation (the two sleeves) is told once; a finish's piece is one already.
    if (!extra.has(original.id) && seen.has(original.name)) continue;
    seen.add(original.name);
    const onFold = opts.fold && original.symmetric && original.quantity === 1;
    const piece = onFold ? halfPiece(original) : original;

    const offs: OffsetEdge[] = piece.edges.map((edge) => {
      const d = allowanceOf(edge.allowance, al);
      return { edge, d, pts: offsetPolyline(edge.pts, d) };
    });
    const joined = joinCorners(offs);
    const { cut, turns } = onFold ? stopAtFold(joined) : joined;
    const seamLine = piece.edges.flatMap((e, i) => (i === 0 ? e.pts : e.pts.slice(1)));
    seamLine.pop(); // closing point = first point

    // The closures on it — the half of it that is drawn, on the fold —, and the notch where a zip stops.
    const closures = extra.has(piece.id) ? null : fastenerMarks(pattern, original.id, onFold);
    const notches: [P2, P2][] = [];
    for (const nt of [...piece.notches, ...(closures?.notches ?? []).map((n) => ({ ...n, count: 1 as const }))]) {
      const edge = piece.edges.find((e) => e.id === nt.edge);
      if (!edge) continue;
      const d = allowanceOf(edge.allowance, al);
      const length = polylineLength(edge.pts);
      const ts = nt.count === 1 ? [nt.t] : [nt.t - NOTCH_GAP / 2 / length, nt.t + NOTCH_GAP / 2 / length];
      for (const t of ts) {
        const { p, tangent } = pointAt(edge.pts, t);
        const out: P2 = [tangent[1], -tangent[0]];
        const c = add(p, out, reach(cut, p, out, d));
        notches.push([c, add(c, out, -NOTCH_DEPTH)]);
      }
    }

    // Darts, pleats and gathers: drawn inside the piece, a notch where each meets the edge. On the
    // fold, those of the half that is cut (the other half's are its mirror image).
    const inner = { lines: [] as P2[][], dashed: [] as P2[][], arrows: [] as [P2, P2][], holes: [] as P2[] };
    for (const item of pattern.shaping ?? []) {
      if (item.piece !== original.id) continue;
      const marks = shapingMarks(pattern, item);
      if (!marks || (onFold && marks.notches.every((nt) => nt.p[0] < -1e-6))) continue;
      inner.lines.push(...marks.lines, ...(marks.wave ? [marks.wave] : []));
      inner.dashed.push(...marks.dashed);
      inner.arrows.push(...marks.arrows);
      inner.holes.push(...marks.holes);
      const d = allowanceOf(original.edges.find((e) => e.id === item.edge)?.allowance ?? "seam", al);
      for (const { p, tangent } of marks.notches) {
        const out: P2 = [tangent[1], -tangent[0]];
        const c = add(p, out, reach(cut, p, out, d));
        notches.push([c, add(c, out, -NOTCH_DEPTH)]);
      }
    }
    const marks = piecesMarks(pattern, original, piece, opening, opts.units);
    // An opening's ends are notched, like a seam's match points.
    for (const m of marks)
      if (m.kind === "opening")
        for (const end of [m.lines[0][0], m.lines[0][m.lines[0].length - 1]]) {
          const { edge, tangent } = nearestEdge(piece, end);
          const out: P2 = [tangent[1], -tangent[0]];
          const c = add(end, out, reach(cut, end, out, allowanceOf(edge.allowance, al)));
          notches.push([c, add(c, out, -NOTCH_DEPTH)]);
        }

    // On the fold, the centre line (allowance 0) is part of the cut loop: find that segment.
    let fold: [P2, P2] | null = null, foldSegment = -1;
    if (onFold) {
      const onCentre = (q: P2) => Math.abs(q[0]) < 1e-6;
      foldSegment = cut.findIndex((q, i) => onCentre(q) && onCentre(cut[(i + 1) % cut.length]));
      if (foldSegment >= 0) fold = [cut[foldSegment], cut[(foldSegment + 1) % cut.length]];
    }
    // Asymmetric pieces cut twice: a mirrored pair (fabric folded, or the piece turned over).
    const cutNote = tr(W).cut(piece.quantity, onFold ? "fold" : !piece.symmetric && piece.quantity > 1 ? "mirror" : null);
    out.push({
      id: piece.id,
      name: piece.name,
      number: out.length + 1,
      quantity: piece.quantity,
      onFold,
      seamEdges: piece.edges
        .filter((e) => e.allowance !== "none")
        .map((e) => ({ id: e.id, pts: e.pts, seam: kinds.get(`${original.id}/${e.id}`) })),
      seamLine,
      cutLine: cut,
      turns,
      notches,
      ...((inner.lines.length || inner.holes.length) && { inner }),
      grain: piece.grain,
      fold,
      foldSegment,
      label: piece.label,
      notes: [pattern.name, cutNote, ...(extra.get(piece.id) ?? [allowanceNote(al, opts.units)]), ...(closures ? closureNotes(closures, opts.units) : [])],
      ...(closures && (closures.lines.length || closures.dots.length) && { marks: { lines: closures.lines, dots: closures.dots } }),
      // A rib band is cut from rib knit; a bias strip, at 45° and as long as the edge, from the scraps or bought ready-made.
      ...((piece.id.startsWith("rib:") || piece.id.startsWith("bias:")) && { apart: true }),
      annotations: marks,
    });
  }
  return out;
}

/** What a piece's closures ask for, a line each: "5 boutonnières de 1,8 cm (côté dessus)". */
function closureNotes(marks: FastenerMarks, units: Units = "cm"): string[] {
  const t = tr(W);
  return marks.told.map(({ kind, count, size }) =>
    kind === "zip" ? t.zip(noteLength(size, units, 0)) : kind === "buttonhole" ? t.buttonhole(count, noteLength(size, units)) : t[kind](count, noteLength(size, units)),
  );
}

/** Bounding box of a cut piece (cut line and notches). */
export function pieceBounds(p: CutPiece): { minX: number; minY: number; maxX: number; maxY: number } {
  const pts = [...p.cutLine, ...p.seamLine];
  return {
    minX: Math.min(...pts.map((q) => q[0])), maxX: Math.max(...pts.map((q) => q[0])),
    minY: Math.min(...pts.map((q) => q[1])), maxY: Math.max(...pts.map((q) => q[1])),
  };
}
