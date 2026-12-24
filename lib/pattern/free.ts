import { localized } from "../i18n";
import { termIn } from "../i18n/terms";
import { distanceToPolyline, polylineLength, resample, spline, type P2 } from "./curves";
import { isDoubled, PointSet, type BodyMeasures, type Edge, type Pattern, type PatternEdits, type Piece, type Seam, type Zone, type HumanZone } from "./types";

/**
 * A pattern the user draws: pieces made of points, joined by edges that are straight or bent,
 * sewn edge to edge. Nothing of it is worked out from the body — a draft (t-shirt, skirt…) is;
 * what the body gives is where each piece is put on before sewing, its zone: the pieces of
 * the front and of the back are wrapped round the trunk, those of an arm round that arm, each
 * where its own coordinates say (x across, from the middle of the body or the top of the arm;
 * y up, from the shoulder line) — a piece is drawn where it is worn. The two halves of a hood
 * stand on either side of the head: x from the face opening towards the back of the head, y
 * up from the shoulder line. The pieces of a cape are laid flat on the shoulders, round the
 * neck: the origin on the neck's axis, x across, and what is drawn below the x axis goes
 * towards the front (capeFront) or towards the back (capeBack) — as a cape is cut, in sectors
 * of a circle. The four quarters of a pair of trousers — the front and the back of each leg —
 * are drawn as the front and the back are (x from the middle of the body, y from the shoulder
 * line), and worn round the hips above the crotch and round their leg below it. A collar's stand and a
 * collar are drawn from the middle of the back of the neck (x = 0) round to the front (x > 0:
 * the wearer's left), the stand up from its neck edge (y = 0), the collar down from the edge it
 * is sewn to the stand by (y = 0). A cuff is drawn under the sleeve it is sewn to, x from the
 * top of the arm on round the wrist.
 *
 * Kept as it is drawn (FreePattern) and turned into a Pattern for everything else: the editor
 * drags its points as it does a draft's (their moves are edits, taken in once done: bakeFree),
 * the mesh, the simulation and the exports know no difference.
 */

export const ZONES: Record<HumanZone, string> = {
  front: "Devant",
  back: "Dos",
  armL: "Bras gauche",
  armR: "Bras droit",
  hoodL: "Capuche gauche",
  hoodR: "Capuche droite",
  capeFront: "Cape · devant",
  capeBack: "Cape · dos",
  legFrontL: "Jambe gauche · devant",
  legFrontR: "Jambe droite · devant",
  legBackL: "Jambe gauche · dos",
  legBackR: "Jambe droite · dos",
  collarStand: "Pied de col",
  collar: "Col rabattu",
  cuffL: "Poignet gauche",
  cuffR: "Poignet droit",
};

export const isHood = (zone: Zone): zone is "hoodL" | "hoodR" => zone === "hoodL" || zone === "hoodR";
/** Laid flat on the shoulders (a cape's pieces). */
export const isFlat = (zone: Zone): zone is "capeFront" | "capeBack" => zone === "capeFront" || zone === "capeBack";

/** A quarter of a pair of trousers: the front or the back of a leg, round the hips above the crotch and round the leg below. */
export const isLeg = (zone: Zone): zone is "legFrontL" | "legFrontR" | "legBackL" | "legBackR" =>
  zone === "legFrontL" || zone === "legFrontR" || zone === "legBackL" || zone === "legBackR";

/**
 * How coarse the mesh of a drawn pattern is (Pattern.sim.spacingScale): the cloth of a t-shirt
 * (about `AREA` cm²) is meshed as a t-shirt is, and more cloth with a mesh as much coarser as
 * keeps the number of vertices — a full-length cape is six times a t-shirt.
 */
const MESH = { area: 12000, coarsest: 2.4 };
/** What a cape needs of the simulation (lib/pattern/cape.ts says why): room to fall, damping, time. */
const CAPE_SIM = { fallRoom: 2, crisp: 3, damping: 6, duration: 8, settleTime: 3 };

/**
 * How an edge goes from its first point to its second: through `mid` half-way (a parabola), or
 * along `shape` — a curve copied from a draft, told in the edge's own frame (along it from 0
 * to 1, and across it, in lengths of the edge) so that it follows its two points. Straight
 * when left out.
 */
export type FreeCurve = { mid: P2 } | { shape: P2[] };

export interface FreeEdge {
  id: string;
  curve?: FreeCurve;
}

export interface FreePiece {
  id: string;
  name: string;
  zone: HumanZone;
  /** Corners, counter-clockwise; edge i goes from point i to the next. */
  points: P2[];
  edges: FreeEdge[];
}

export interface FreeSeam {
  a: { piece: string; edge: string };
  b: { piece: string; edge: string };
  /** The second edge is sewn against its direction round its piece. */
  reverse: boolean;
}

export interface FreePattern {
  pieces: FreePiece[];
  seams: FreeSeam[];
  /** Next number for the id of a new piece or edge. */
  next: number;
}

const mid = (a: P2, b: P2): P2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const SAMPLES = 16;

/** The points of an edge from a to b. */
export function edgePoints(a: P2, b: P2, curve?: FreeCurve): P2[] {
  if (!curve) return [a, b];
  if ("mid" in curve) {
    // The parabola through a, mid (at half-way) and b: a quadratic Bézier, its control point 2·mid − (a + b) / 2.
    const c: P2 = [2 * curve.mid[0] - (a[0] + b[0]) / 2, 2 * curve.mid[1] - (a[1] + b[1]) / 2];
    return Array.from({ length: SAMPLES + 1 }, (_, i) => {
      const t = i / SAMPLES, u = 1 - t;
      return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]] as P2;
    });
  }
  const dx = b[0] - a[0], dy = b[1] - a[1];
  return curve.shape.map(([u, v]) => [a[0] + u * dx - v * dy, a[1] + u * dy + v * dx] as P2);
}

/** A polyline told in the frame of the edge from its first point to its last (FreeCurve shape); none when it is straight. */
export function shapeOf(pts: P2[]): FreeCurve | undefined {
  const a = pts[0], b = pts[pts.length - 1];
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  if (pts.length < 3 || !l2) return undefined;
  const shape = pts.map(([x, y]) => [((x - a[0]) * dx + (y - a[1]) * dy) / l2, ((y - a[1]) * dx - (x - a[0]) * dy) / l2] as P2);
  // Straight, to within a thousandth of its length: no curve to keep.
  return shape.some(([, v]) => Math.abs(v) > 1e-3) ? { shape } : undefined;
}

/** The point half-way along a polyline. */
const halfWay = (pts: P2[]): P2 => resample(pts, 2)[1];

const pointKey = (i: number) => `p${i}`;
const curveKey = (edge: string) => `c:${edge}`;

/** The points of a piece and of its edges' bends with the edits of a drag under way; the handles the editor draws. */
function resolve(piece: FreePiece, edits: PatternEdits) {
  const set = new PointSet(piece.id, piece.id, edits);
  const n = piece.points.length;
  const points = piece.points.map((p, i) => set.anchor(pointKey(i), "Point", p));
  const curves = piece.edges.map((edge, i): FreeCurve | undefined => {
    const a0 = piece.points[i], b0 = piece.points[(i + 1) % n], a = points[i], b = points[(i + 1) % n];
    const base = halfWay(edgePoints(a0, b0, edge.curve));
    const at = set.control(curveKey(edge.id), "Courbe du bord", base, mid(a0, b0), mid(a, b));
    // A copied curve keeps its shape until its handle is pulled; then it goes through the handle.
    if (!edge.curve) return edits[`${piece.id}.${curveKey(edge.id)}`] ? { mid: at } : undefined;
    return "shape" in edge.curve && !edits[`${piece.id}.${curveKey(edge.id)}`] ? edge.curve : { mid: at };
  });
  return { points, curves, handles: set.handles };
}

/** The pattern as drawn, with the points moved by `edits` taken in. */
export function bakeFree(free: FreePattern, edits: PatternEdits): FreePattern {
  if (!Object.keys(edits).length) return free;
  return {
    ...free,
    pieces: free.pieces.map((piece) => {
      const { points, curves } = resolve(piece, edits);
      return { ...piece, points, edges: piece.edges.map((e, i) => ({ id: e.id, ...(curves[i] && { curve: curves[i] }) })) };
    }),
  };
}

/** The seams that still join two edges of the pattern. */
function liveSeams(free: FreePattern): FreeSeam[] {
  const has = (s: { piece: string; edge: string }) => free.pieces.find((p) => p.id === s.piece)?.edges.some((e) => e.id === s.edge);
  return free.seams.filter((s) => has(s.a) && has(s.b) && !(s.a.piece === s.b.piece && s.a.edge === s.b.edge));
}

/** How far a drawn piece may be from its own mirror image and still be cut on the fold (cm). */
const SYMMETRY = 0.05;

/**
 * The half of a drawn piece that is its own mirror image about its centre line (x = 0, where
 * it is worn): its edges on the side x ≥ 0, from the bottom of the centre line up to its top,
 * an edge that the centre line crosses (a hem, a neckline) kept up to it. None when the piece
 * is not symmetric — its outline, or what is sewn and what is hemmed on either side — or when
 * the centre line does not cut it in two halves only: it is cut whole then.
 */
function foldHalf(edges: Edge[]): Edge[] | null {
  const eps = 1e-6;
  const outline = edges.flatMap((e) => e.pts.slice(1));
  const closed = [...outline, outline[0]];
  if (outline.some(([x, y]) => distanceToPolyline(closed, [-x, y]) > SYMMETRY)) return null;

  // What each edge has on the side x ≥ 0, cut where it crosses the centre line.
  const runs: Edge[] = [];
  for (const e of edges) {
    let run: P2[] = [];
    const end = () => {
      if (run.length > 1 && run.some((p) => p[0] > eps)) runs.push({ id: e.id, pts: run, allowance: e.allowance });
      run = [];
    };
    e.pts.forEach((b, i) => {
      const a = e.pts[i - 1];
      if (a && ((a[0] > eps && b[0] < -eps) || (a[0] < -eps && b[0] > eps))) {
        const crossing: P2 = [0, a[1] + ((b[1] - a[1]) * a[0]) / (a[0] - b[0])];
        if (a[0] > eps) {
          run.push(crossing);
          end();
        } else run = [crossing];
      }
      if (b[0] >= -eps) run.push(Math.abs(b[0]) <= eps ? [0, b[1]] : b);
      else end();
    });
    end();
  }

  // One chain, from the centre line back to it, going up (the outline runs counter-clockwise).
  const first = runs.flatMap((r, i) => (r.pts[0][0] === 0 ? [i] : []));
  if (first.length !== 1) return null;
  const chain = [...runs.slice(first[0]), ...runs.slice(0, first[0])];
  const last = (r: Edge) => r.pts[r.pts.length - 1];
  for (let i = 1; i < chain.length; i++) if (Math.hypot(chain[i].pts[0][0] - last(chain[i - 1])[0], chain[i].pts[0][1] - last(chain[i - 1])[1]) > eps) return null;
  const bottom = chain[0].pts[0], top = last(chain[chain.length - 1]);
  if (top[0] !== 0 || top[1] <= bottom[1]) return null;

  // Sewn on one side and hemmed on the other: the two halves are not cut alike.
  for (const e of edges)
    for (let i = 1; i < e.pts.length; i++) {
      const a = e.pts[i - 1], b = e.pts[i];
      if (a[0] > -eps || b[0] > -eps) continue;
      const mirrored: P2 = [-(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const twin = chain.reduce((best, r) => (distanceToPolyline(r.pts, mirrored) < distanceToPolyline(best.pts, mirrored) ? r : best));
      if (twin.allowance !== e.allowance) return null;
    }
  return chain;
}

/** A grain line for a half piece: upright, towards its side (the fold's mark is by the centre), over the longest stretch of cloth there. */
function halfGrain(half: Edge[]): [P2, P2] {
  const pts = half.flatMap((e) => e.pts);
  const x = 0.78 * Math.max(...pts.map((p) => p[0]));
  const ys: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (a[0] < x !== b[0] < x) ys.push(a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]));
  }
  ys.sort((p, q) => p - q);
  let y0 = ys[0] ?? 0, y1 = ys[1] ?? 0;
  for (let i = 0; i + 1 < ys.length; i += 2) if (ys[i + 1] - ys[i] > y1 - y0) [y0, y1] = [ys[i], ys[i + 1]];
  const pad = Math.min(4, (y1 - y0) / 4);
  return [[x, y1 - pad], [x, y0 + pad]];
}

/** A seam's id on the pattern: named after its first edge (shoulder, side…: the colours of a draft's seams), numbered. */
const seamId = (s: FreeSeam, k: number) => `${s.a.edge.replace(/[+-]$/, "")}·${k + 1}`;

/** The Pattern of a drawn pattern (see the header). */
export function draftFree(free: FreePattern, edits: PatternEdits, name = "Patron libre"): Pattern {
  const seams = liveSeams(free);
  const sewn = new Set(seams.flatMap((s) => [`${s.a.piece}/${s.a.edge}`, `${s.b.piece}/${s.b.edge}`]));
  const handles: Pattern["handles"] = [];
  const pieces = free.pieces.map((piece): Piece => {
    const { points, curves, handles: own } = resolve(piece, edits);
    handles.push(...own);
    const n = points.length;
    const edges: Edge[] = piece.edges.map((e, i) => ({
      id: e.id,
      pts: edgePoints(points[i], points[(i + 1) % n], curves[i]),
      allowance: sewn.has(`${piece.id}/${e.id}`) || isDoubled(piece.zone) ? "seam" : "hem",
    }));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const e of edges)
      for (const [x, y] of e.pts) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    const cx = (x0 + x1) / 2, pad = Math.min(4, (y1 - y0) / 4);
    // Its own mirror image about its centre line: it can be cut on the fold, as a draft's front or back.
    const half = foldHalf(edges);
    return {
      id: piece.id, name: piece.name, edges, grain: [[cx, y1 - pad], [cx, y0 + pad]], notches: [], quantity: isDoubled(piece.zone) ? 2 : 1, label: [cx, (y0 + y1) / 2], zone: piece.zone,
      symmetric: !!half,
      ...(half && { half, foldGrain: halfGrain(half) }),
    };
  });
  const nameOf = (id: string) => free.pieces.find((p) => p.id === id)?.name ?? "?";
  let area = 0;
  for (const piece of pieces) {
    const pts = piece.edges.flatMap((e) => e.pts.slice(1));
    area += Math.abs(pts.reduce((s, a, i) => s + a[0] * pts[(i + 1) % pts.length][1] - a[1] * pts[(i + 1) % pts.length][0], 0)) / 2;
  }
  return {
    kind: "tshirt",
    name,
    pieces,
    sim: {
      spacingScale: Math.min(MESH.coarsest, Math.max(1, Math.sqrt(area / MESH.area))),
      ...(free.pieces.some((p) => isFlat(p.zone)) && CAPE_SIM),
    },
    seams: seams.map((s, k): Seam => ({ id: seamId(s, k), a: { ...s.a, reverse: false }, b: { ...s.b, reverse: s.reverse } })),
    handles,
    dims: pieces.slice(0, 6).map((p) => ({ label: `${p.name} · contour`, value: polylineLength(p.edges.flatMap((e) => e.pts)) })),
    sizeNote: [`${pieces.length} pièce${pieces.length > 1 ? "s" : ""}, ${seams.length} couture${seams.length > 1 ? "s" : ""}`],
    checks: seams.map((s, k) => ({ seam: seamId(s, k), label: `${nameOf(s.a.piece)} ↔ ${nameOf(s.b.piece)}`, kind: "match" as const })),
  };
}

// --- Changes to the drawing ---------------------------------------------------------------

const withPiece = (free: FreePattern, id: string, change: (p: FreePiece) => FreePiece): FreePattern => ({
  ...free,
  pieces: free.pieces.map((p) => (p.id === id ? change(p) : p)),
});

/** A point more on an edge, at the place of the edge nearest to `at`: the edge becomes two. */
export function insertPoint(free: FreePattern, pieceId: string, edgeId: string, at: P2): FreePattern {
  const id = `e${free.next}`;
  const next = withPiece(free, pieceId, (piece) => {
    const i = piece.edges.findIndex((e) => e.id === edgeId), n = piece.points.length;
    if (i < 0) return piece;
    const a = piece.points[i], b = piece.points[(i + 1) % n];
    const pts = resample(edgePoints(a, b, piece.edges[i].curve), 64);
    let k = 1;
    for (let j = 1; j < pts.length - 1; j++) if (Math.hypot(pts[j][0] - at[0], pts[j][1] - at[1]) < Math.hypot(pts[k][0] - at[0], pts[k][1] - at[1])) k = j;
    // Each half keeps the bend of its part of the edge.
    const bent = (part: P2[]): FreeCurve | undefined => (piece.edges[i].curve ? { mid: halfWay(part) } : undefined);
    const first = bent(pts.slice(0, k + 1)), second = bent(pts.slice(k));
    const points = [...piece.points.slice(0, i + 1), pts[k], ...piece.points.slice(i + 1)];
    const edges = [...piece.edges.slice(0, i), { id: edgeId, ...(first && { curve: first }) }, { id, ...(second && { curve: second }) }, ...piece.edges.slice(i + 1)];
    return { ...piece, points, edges };
  });
  return { ...next, next: free.next + 1 };
}

/** A point less: its two edges become one, straight (a piece keeps three points at least). */
export function removePoint(free: FreePattern, pieceId: string, index: number): FreePattern {
  const piece = free.pieces.find((p) => p.id === pieceId);
  if (!piece || piece.points.length <= 3 || index < 0 || index >= piece.points.length) return free;
  const n = piece.points.length, before = (index + n - 1) % n;
  const gone = piece.edges[index].id;
  const next = withPiece(free, pieceId, (p) => ({
    ...p,
    points: p.points.filter((_, i) => i !== index),
    edges: p.edges.map((e, i) => (i === before ? { id: e.id } : e)).filter((_, i) => i !== index),
  }));
  return { ...next, seams: next.seams.filter((s) => !(s.a.piece === pieceId && s.a.edge === gone) && !(s.b.piece === pieceId && s.b.edge === gone)) };
}

/** An edge made straight again. */
export const straighten = (free: FreePattern, pieceId: string, edgeId: string): FreePattern =>
  withPiece(free, pieceId, (p) => ({ ...p, edges: p.edges.map((e) => (e.id === edgeId ? { id: e.id } : e)) }));

/**
 * Two edges sewn together (each edge is sewn once: their other seams go). The second one
 * against its direction when `reverse` says so — read on the garment, where the two lie
 * (lib/viewer/PatternOverlay.ts) — or, when it cannot tell, when the two run opposite ways on
 * the sheet (the two sides of a sleeve).
 */
export function addSeam(free: FreePattern, a: FreeSeam["a"], b: FreeSeam["b"], reverse?: boolean): FreePattern {
  if (a.piece === b.piece && a.edge === b.edge) return free;
  const direction = (s: { piece: string; edge: string }): P2 => {
    const piece = free.pieces.find((p) => p.id === s.piece)!, i = piece.edges.findIndex((e) => e.id === s.edge), n = piece.points.length;
    return [piece.points[(i + 1) % n][0] - piece.points[i][0], piece.points[(i + 1) % n][1] - piece.points[i][1]];
  };
  const da = direction(a), db = direction(b);
  const same = (s: FreeSeam["a"], t: FreeSeam["a"]) => s.piece === t.piece && s.edge === t.edge;
  const kept = free.seams.filter((s) => ![s.a, s.b].some((side) => same(side, a) || same(side, b)));
  return { ...free, seams: [...kept, { a, b, reverse: reverse ?? da[0] * db[0] + da[1] * db[1] < 0 }] };
}

/**
 * An edge cut into parts whose lengths are as `shares` (any positive numbers, in order along
 * the edge): points are put in at those places, each part keeping the bend of its stretch of
 * the edge. The ids of the parts, in order: the first keeps the edge's id.
 */
export function splitEdge(free: FreePattern, pieceId: string, edgeId: string, shares: number[]): { free: FreePattern; parts: string[] } {
  const piece = free.pieces.find((p) => p.id === pieceId), i = piece?.edges.findIndex((e) => e.id === edgeId) ?? -1;
  const total = shares.reduce((s, x) => s + x, 0);
  if (!piece || i < 0 || shares.length < 2 || !(total > 0)) return { free, parts: [edgeId] };
  const n = piece.points.length, curve = piece.edges[i].curve;
  const course = resample(edgePoints(piece.points[i], piece.points[(i + 1) % n], curve), 257);
  const runs = [0];
  for (let k = 1; k < course.length; k++) runs.push(runs[k - 1] + Math.hypot(course[k][0] - course[k - 1][0], course[k][1] - course[k - 1][1]));
  const length = runs[runs.length - 1];
  // The course from s0 to s1 (cm along it).
  const stretch = (s0: number, s1: number): P2[] => {
    const at = (s: number): P2 => {
      let k = 1;
      while (k < course.length - 1 && runs[k] < s) k++;
      const f = runs[k] > runs[k - 1] ? Math.min(1, Math.max(0, (s - runs[k - 1]) / (runs[k] - runs[k - 1]))) : 0;
      return [course[k - 1][0] + (course[k][0] - course[k - 1][0]) * f, course[k - 1][1] + (course[k][1] - course[k - 1][1]) * f];
    };
    return [at(s0), ...course.filter((_, k) => runs[k] > s0 && runs[k] < s1), at(s1)];
  };
  const cuts = [0];
  for (const share of shares) cuts.push(cuts[cuts.length - 1] + (share / total) * length);
  cuts[cuts.length - 1] = length;
  const parts = shares.map((_, k) => (k === 0 ? edgeId : `e${free.next + k - 1}`));
  const pieces = parts.map((_, k) => stretch(cuts[k], cuts[k + 1]));
  const next = withPiece(free, pieceId, (p) => ({
    ...p,
    points: [...p.points.slice(0, i + 1), ...pieces.slice(1).map((part) => part[0]), ...p.points.slice(i + 1)],
    edges: [...p.edges.slice(0, i), ...pieces.map((part, k) => ({ id: parts[k], ...(curve && { curve: { mid: halfWay(part) } }) })), ...p.edges.slice(i + 1)],
  }));
  return { free: { ...next, next: free.next + parts.length - 1 }, parts };
}

/**
 * How two edges to be sewn compare in length (cm, the second one minus the first): the same
 * within `same`; within `ease` the longer one is eased in — a sleeve head is 1 to 3 cm longer
 * than its armhole; beyond, they do not go together as they are.
 */
export const SEAM_GAP = { same: 0.3, ease: 3 };
export type SeamGapTone = "same" | "ease" | "off";
export const seamGapTone = (diff: number): SeamGapTone => (Math.abs(diff) <= SEAM_GAP.same ? "same" : Math.abs(diff) <= SEAM_GAP.ease ? "ease" : "off");

/**
 * An edge made shorter by `by` (cm): its last point goes back along it, the edge keeps its
 * bend (a bent edge passes half-way through the same place of its old course), and the next
 * edge of the piece follows that point.
 */
export function trimEdge(free: FreePattern, pieceId: string, edgeId: string, by: number): FreePattern {
  return withPiece(free, pieceId, (piece) => {
    const i = piece.edges.findIndex((e) => e.id === edgeId), n = piece.points.length;
    if (i < 0 || by <= 0) return piece;
    const a = piece.points[i], curve = piece.edges[i].curve;
    const course = resample(edgePoints(a, piece.points[(i + 1) % n], curve), 129), length = polylineLength(course);
    const target = length - by;
    if (target <= 0.5) return piece; // nothing would be left of it
    // The place `s` along the old course (cm).
    const at = (s: number): P2 => {
      let run = 0;
      for (let k = 1; k < course.length; k++) {
        const seg = Math.hypot(course[k][0] - course[k - 1][0], course[k][1] - course[k - 1][1]);
        if (run + seg >= s || k === course.length - 1) {
          const f = seg ? Math.min(1, Math.max(0, (s - run) / seg)) : 0;
          return [course[k - 1][0] + (course[k][0] - course[k - 1][0]) * f, course[k - 1][1] + (course[k][1] - course[k - 1][1]) * f];
        }
        run += seg;
      }
      return course[course.length - 1];
    };
    // The edge ending `s` along its old course, and its length then: a bisection on s.
    const cut = (s: number) => {
      const end = at(s);
      const bend: FreeCurve | undefined = curve && "mid" in curve ? { mid: at(s / 2) } : curve;
      return { end, bend, length: polylineLength(edgePoints(a, end, bend)) };
    };
    let lo = 0, hi = length, best = cut(target);
    for (let k = 0; k < 32; k++) {
      best = cut((lo + hi) / 2);
      if (best.length > target) hi = (lo + hi) / 2;
      else lo = (lo + hi) / 2;
    }
    return {
      ...piece,
      points: piece.points.map((p, k) => (k === (i + 1) % n ? best.end : p)),
      edges: piece.edges.map((e, k) => (k === i ? { id: e.id, ...(best.bend && { curve: best.bend }) } : e)),
    };
  });
}

export const flipSeam = (free: FreePattern, seam: FreeSeam): FreePattern => ({ ...free, seams: free.seams.map((s) => (s === seam ? { ...s, reverse: !s.reverse } : s)) });
export const removeSeam = (free: FreePattern, seam: FreeSeam): FreePattern => ({ ...free, seams: free.seams.filter((s) => s !== seam) });

/** The seams of the pattern as its Pattern numbers them (draftFree), for the editor's list. */
export const freeSeams = (free: FreePattern) => liveSeams(free).map((seam, k) => ({ seam, id: seamId(seam, k) }));

const rectangle = (x0: number, x1: number, y0: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/**
 * A half of a hood, round, with room for the head: its neck edge along y = 0, in two edges —
 * the front one (from the face opening, `neckFront` long) is sewn to the front's neckline on
 * its side, the back one to the back's — then the edge that goes up the back of the head and
 * over it, sewn to the other half's, and the free edge round the face.
 */
export function hoodPiece(id: string, name: string, zone: "hoodL" | "hoodR", m: BodyMeasures, neckFront: number, neckBack: number): FreePiece {
  const H = m.headHeight + 8, neck = neckFront + neckBack;
  const D = Math.max(m.headDepth + 10, neck + 2);
  const nape: P2 = [neck, 0], top: P2 = [0, H];
  const back = shapeOf(spline([nape, [D, 0.3 * H], [D, 0.62 * H], [0.7 * D, 0.96 * H], top]));
  return {
    id,
    name,
    zone,
    points: [[0, 0], [neckFront, 0], nape, top],
    edges: [{ id: "neckFront" }, { id: "neckBack" }, { id: "back", ...(back && { curve: back }) }, { id: "face" }],
  };
}

/** The arc of a circle about the origin, from one angle to another (rad), as the curve of the edge between its ends. */
const arc = (r: number, from: number, to: number) => shapeOf(Array.from({ length: SAMPLES + 1 }, (_, i): P2 => [r * Math.cos(from + ((to - from) * i) / SAMPLES), r * Math.sin(from + ((to - from) * i) / SAMPLES)]));

/**
 * A piece of a cape to start from: the back, half a ring round the neck; or a front, a quarter
 * of one — on one side, then on the other.
 */
function capePiece(id: string, name: string, zone: "capeFront" | "capeBack", m: BodyMeasures, mirrored: boolean): FreePiece {
  const r1 = (m.neck + 6) / 6, r2 = r1 + 60;
  const q = Math.PI / 2;
  if (zone === "capeBack")
    return {
      id,
      name,
      zone,
      points: [[0, -r2], [r2, 0], [r1, 0], [0, -r1], [-r1, 0], [-r2, 0]],
      edges: [
        { id: "hem+", curve: arc(r2, -q, 0) },
        { id: "shoulder+" },
        { id: "neck+", curve: arc(r1, 0, -q) },
        { id: "neck-", curve: arc(r1, -q, -2 * q) },
        { id: "shoulder-" },
        { id: "hem-", curve: arc(r2, -2 * q, -q) },
      ],
    };
  // Counter-clockwise either way: the mirror image is told the other way round.
  return mirrored
    ? { id, name, zone, points: [[-r2, 0], [0, -r2], [0, -r1], [-r1, 0]], edges: [{ id: "hem", curve: arc(r2, -2 * q, -q) }, { id: "cf" }, { id: "neck", curve: arc(r1, -q, -2 * q) }, { id: "shoulder" }] }
    : { id, name, zone, points: [[0, -r2], [r2, 0], [r1, 0], [0, -r1]], edges: [{ id: "hem", curve: arc(r2, -q, 0) }, { id: "shoulder" }, { id: "neck", curve: arc(r1, 0, -q) }, { id: "cf" }] };
}

/** A piece more: a rectangle of the size of the zone it is worn on — or, on the head, a half of a hood; on the shoulders, a piece of a cape. */
export function addPiece(free: FreePattern, zone: HumanZone, m: BodyMeasures): FreePattern {
  if (isFlat(zone)) {
    const count = free.pieces.filter((p) => p.zone === zone).length;
    const piece = capePiece(`piece${free.next}`, count ? `${ZONES[zone]} ${count + 1}` : ZONES[zone], zone, m, count % 2 === 1);
    return { ...free, pieces: [...free.pieces, piece], next: free.next + 1 };
  }
  if (isHood(zone)) {
    const count = free.pieces.filter((p) => p.zone === zone).length;
    const piece = hoodPiece(`piece${free.next}`, count ? `${ZONES[zone]} ${count + 1}` : ZONES[zone], zone, m, 0.29 * m.neck, 0.2 * m.neck);
    // Edge ids are per piece: a hood's keep their names (they say what each is sewn to).
    return { ...free, pieces: [...free.pieces, piece], next: free.next + 1 };
  }
  if (isLeg(zone)) {
    const count = free.pieces.filter((p) => p.zone === zone).length;
    const piece = legPieceOf(`piece${free.next}`, count ? `${ZONES[zone]} ${count + 1}` : ZONES[zone], zone, m);
    return { ...free, pieces: [...free.pieces, piece], next: free.next + 1 };
  }
  const arm = zone === "armL" || zone === "armR";
  const w = arm ? (m.upperArm + 8) / 2 : (m.bust + 10) / 4;
  const points = arm ? rectangle(-w, w, -22, -2) : rectangle(-w, w, -(m.hpsToHip + 8), -(m.hpsToArmpit + 6));
  const count = free.pieces.filter((p) => p.zone === zone).length;
  const piece: FreePiece = {
    id: `piece${free.next}`,
    name: count ? `${ZONES[zone]} ${count + 1}` : ZONES[zone],
    zone,
    points,
    edges: points.map((_, i) => ({ id: `e${free.next + 1 + i}` })),
  };
  return { ...free, pieces: [...free.pieces, piece], next: free.next + 1 + points.length };
}

/**
 * A quarter of a pair of trousers to start from, on the body's measurements: the front or the
 * back of a leg, from the waist to the ankle — its centre line down to the crotch, the crotch
 * point past it (further at the back), the inside leg and the side straight down to the hem.
 * Its edges are named as the catalogue's trousers' are (lib/pattern/trousers.ts), "+" on the
 * left leg and "-" on the right, and say what each is sewn to.
 */
export function legPieceOf(id: string, name: string, zone: "legFrontL" | "legFrontR" | "legBackL" | "legBackR", m: BodyMeasures): FreePiece {
  const back = zone === "legBackL" || zone === "legBackR";
  const s = zone === "legFrontL" || zone === "legBackL" ? "+" : "-";
  const H = m.hips + 6;
  const top = -m.hpsToWaist, crotch = top - m.waistToCrotch - 2 - (back ? 1 : 0), hip = top - Math.min(m.waistToHip, m.waistToCrotch - 2), hem = -(m.hpsToFloor - 8);
  const Hh = H / 4 + (back ? 1 : -1), W = (m.waist + 2) / 4 + (back ? 0.5 : -0.5), ext = back ? H / 9 : H / 16;
  const cb = back ? 2.5 : 0, xc = (Hh - ext) / 2, hh = (0.44 * H) / 4 + (back ? 0.5 : -0.5);
  // Hem, side (through the hip), waist, crotch (round under the body), inside leg.
  const points: P2[] = [[xc - hh, hem], [xc + hh, hem], [W + cb, top + 0.6], [cb, top + (back ? 2 : 0)], [-ext, crotch]];
  const edges: FreeEdge[] = [
    { id: `hem${s}` },
    { id: `side${s}`, curve: { mid: [Hh, (hem + top) / 2 + 0.3 * (hip - (hem + top) / 2)] } },
    { id: `waist${s}` },
    { id: `crotch${s}`, curve: { mid: [-0.2 * ext, top + 0.72 * (crotch - top)] } },
    { id: `inseam${s}` },
  ];
  if (s === "+") return { id, name, zone, points, edges };
  // The right leg: the mirror image, told counter-clockwise.
  const mirrored = points.map(([x, y]) => [-x, y] as P2).reverse();
  const flip = (c?: FreeCurve): FreeCurve | undefined => (c && "mid" in c ? { mid: [-c.mid[0], c.mid[1]] } : undefined);
  const n = edges.length;
  // Mirrored point i is the original point n - 1 - i: edge i of the mirror is the original edge n - 2 - i.
  const mirroredEdges = mirrored.map((_, i) => {
    const e = edges[(2 * n - 2 - i) % n];
    return { id: e.id, ...(flip(e.curve) && { curve: flip(e.curve) }) };
  });
  return { id, name, zone, points: mirrored, edges: mirroredEdges };
}

export function removePiece(free: FreePattern, pieceId: string): FreePattern {
  if (free.pieces.length <= 1) return free;
  return { ...free, pieces: free.pieces.filter((p) => p.id !== pieceId), seams: free.seams.filter((s) => s.a.piece !== pieceId && s.b.piece !== pieceId) };
}

export const setZone = (free: FreePattern, pieceId: string, zone: HumanZone): FreePattern => withPiece(free, pieceId, (p) => ({ ...p, zone }));

/** A piece moved up or down the body (cm): where it is drawn is where it is worn. */
export const movePiece = (free: FreePattern, pieceId: string, dy: number): FreePattern =>
  withPiece(free, pieceId, (p) => ({ ...p, points: p.points.map(([x, y]) => [x, y + dy] as P2) }));

/** Height of the top of a piece (cm; 0: the shoulder line, or the top of the arm). */
export const pieceTop = (piece: FreePiece): number => Math.max(...piece.points.map((p) => p[1]));

// --- Where a drawing starts from ----------------------------------------------------------

/**
 * A pattern of simple shapes to start from: a sleeveless tunic — a front and a back with a
 * neckline and armholes, sewn at the shoulders and down the sides — on the body's measurements.
 */
export function simpleFree(m: BodyMeasures): FreePattern {
  const w = (m.bust + 10) / 4, len = m.hpsToHip + 10, ad = m.hpsToArmpit + 6;
  const nw = m.neck / 6 + 2, sw = m.shoulderWidth / 2, sd = 4;
  const panel = (id: string, name: string, zone: HumanZone, nd: number): FreePiece => ({
    id,
    name,
    zone,
    points: [[-w, -len], [w, -len], [w, -ad], [sw, -sd], [nw, 0], [-nw, 0], [-sw, -sd], [-w, -ad]],
    edges: [
      { id: "hem" },
      { id: "side+" },
      { id: "arm+", curve: { mid: [sw + 0.3 * (w - sw) - 1.5, -(sd + ad) / 2 - 2] } },
      { id: "shoulder+" },
      { id: "neck", curve: { mid: [0, -nd] } },
      { id: "shoulder-" },
      { id: "arm-", curve: { mid: [-(sw + 0.3 * (w - sw) - 1.5), -(sd + ad) / 2 - 2] } },
      { id: "side-" },
    ],
  });
  const seam = (edge: string): FreeSeam => ({ a: { piece: "front", edge }, b: { piece: "back", edge }, reverse: false });
  return { pieces: [panel("front", "Devant", "front", nw + 3), panel("back", "Dos", "back", 2.5)], seams: ["shoulder+", "shoulder-", "side+", "side-"].map(seam), next: 1 };
}

/** Where a piece of a draft is worn when it does not say (Piece.zone): by the draft's kind and the piece's id. */
export function defaultZone(kind: Pattern["kind"], id: string): Zone {
  if (kind === "dog") return id === "belly" ? "dogBelly" : id === "sleeveL" ? "dogLegL" : id === "sleeveR" ? "dogLegR" : id === "bandana" ? "dogNeck" : "dogBack";
  if (kind === "trousers") return id === "front-" ? "legFrontR" : id === "back+" ? "legBackL" : id === "back-" ? "legBackR" : "legFrontL";
  if (kind === "cape") return id === "hood+" ? "hoodL" : id === "hood-" ? "hoodR" : id === "back" ? "capeBack" : "capeFront";
  return id === "back" ? "back" : id === "sleeve+" ? "armL" : id === "sleeve-" ? "armR" : "front";
}

/**
 * A drafted pattern as a drawing: the same pieces, edges (their ids kept: its clasps and belts
 * still hold) and seams, every piece on its own — a sleeve and its twin are two drawings from
 * then on. A skirt's or trousers' heights, counted from the waist, are counted from the shoulder line; a
 * cape's pieces are worn on the shoulders and its hood's on the head.
 */
export function copyFree(pattern: Pattern, m: BodyMeasures): FreePattern {
  const down = pattern.kind === "skirt" || pattern.kind === "trousers" ? m.hpsToWaist : 0;
  const names = new Map<string, number>();
  const zone = (id: string) => defaultZone(pattern.kind, id);
  const pieces = pattern.pieces.map((piece): FreePiece => {
    const seen = (names.get(piece.name) ?? 0) + 1;
    names.set(piece.name, seen);
    const lower = (pts: P2[]) => pts.map(([x, y]) => [x, y - down] as P2);
    return {
      id: piece.id,
      name: seen > 1 ? `${piece.name} ${seen}` : piece.name,
      zone: (piece.zone ?? zone(piece.id)) as HumanZone,
      points: lower(piece.edges.map((e) => e.pts[0])),
      edges: piece.edges.map((e) => {
        const curve = shapeOf(e.pts);
        return { id: e.id, ...(curve && { curve }) };
      }),
    };
  });
  const seams = pattern.seams.map((s): FreeSeam => ({ a: { piece: s.a.piece, edge: s.a.edge }, b: { piece: s.b.piece, edge: s.b.edge }, reverse: s.a.reverse !== s.b.reverse }));
  return { pieces, seams, next: 1 };
}

// In the language of the page (lib/i18n): what the editor lists, and names a new piece after.
{
  const fr = { ...ZONES };
  localized(ZONES, {
    en: Object.fromEntries(Object.entries(fr).map(([k, v]) => [k, termIn(v, "en")])) as Record<HumanZone, string>,
    es: Object.fromEntries(Object.entries(fr).map(([k, v]) => [k, termIn(v, "es")])) as Record<HumanZone, string>,
    de: Object.fromEntries(Object.entries(fr).map(([k, v]) => [k, termIn(v, "de")])) as Record<HumanZone, string>,
  });
}
