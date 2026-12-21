import type { BodyShape } from "../avatar/anny";
import { convexHull, convexHullPerimeter, type MeshSlicer, type P2, type Vec3 } from "../geometry/slice";
import { easeLevels, offTrunk, type EaseLevel } from "./ease";

/**
 * The tape measure on the garment worn (viewer/TapeMeasure.ts), as CLO 3D's: round it at a
 * height — the garment, the body under it, the ease between them, and the cut itself, seen from
 * above —, or between two points of the cloth.
 *
 * The garment's pieces are separate meshes sewn together: a plane cuts each of them in a chain
 * of points that ends at its seams. The chains are joined end to end where their ends meet
 * (JOIN), the nearest first, which gives the garment's own loops: a trouser leg, a sleeve, the
 * trunk. A free edge — a cape's open front — leaves its chain open.
 */

export interface TapeMesh {
  /** xyz (m), body frame. */
  positions: ArrayLike<number>;
  triangles: ArrayLike<number>;
}
export interface TapeGarment extends TapeMesh {
  /** Piece of each vertex, and the pieces' ids. */
  piece: Uint8Array;
  pieceIds: string[];
}

type Joints = BodyShape["joints"];
type Side = "L" | "R";

/** Two ends of cut pieces this near each other are sewn there (m): a seam's two sides are a few mm apart. */
const JOIN = 0.025;
/** A garment's girth under this share of the body's does not go round it (ease.ts). */
const AROUND = 0.9;

/** The slider stops this far from the garment's ends (m), where the cut still goes round. */
const EDGE = 0.005;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// --- Cutting a mesh by a plane ------------------------------------------------

/** Where a plane cuts a mesh: points on its edges, each linked to its neighbours along the cut (two, or one at a free edge). */
interface Cut {
  points: Vec3[];
  links: number[][];
  /** The two points of the cut on a triangle, by triangle. */
  byTriangle: Map<number, [number, number]>;
}

/** The cut of the triangles whose vertices are kept by the plane through `origin`, square to `normal`; the pieces' ends joined when `sewn`. */
function cut(mesh: TapeMesh, origin: Vec3, normal: Vec3, keep: ((vertex: number) => boolean) | null, sewn: boolean): Cut {
  const P = mesh.positions, T = mesh.triangles, count = P.length / 3;
  const [nx, ny, nz] = normal, d = dot(origin, normal);
  const above = new Float64Array(count);
  for (let v = 0; v < count; v++) above[v] = P[3 * v] * nx + P[3 * v + 1] * ny + P[3 * v + 2] * nz - d;
  const points: Vec3[] = [], links: number[][] = [], byTriangle: Cut["byTriangle"] = new Map();
  const byEdge = new Map<number, number>();
  const at = (a: number, b: number) => {
    const key = a < b ? a * count + b : b * count + a;
    let k = byEdge.get(key);
    if (k === undefined) {
      const s = above[a] / (above[a] - above[b]);
      k = points.length;
      points.push([0, 1, 2].map((c) => P[3 * a + c] + s * (P[3 * b + c] - P[3 * a + c])) as Vec3);
      links.push([]);
      byEdge.set(key, k);
    }
    return k;
  };
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t], b = T[t + 1], c = T[t + 2];
    const sa = above[a] < 0, sb = above[b] < 0, sc = above[c] < 0;
    if (sa === sb && sb === sc) continue;
    if (keep && !(keep(a) && keep(b) && keep(c))) continue;
    // The vertex alone on its side: the plane crosses its two edges.
    const [one, x, y] = sb === sc ? [a, b, c] : sa === sc ? [b, c, a] : [c, a, b];
    const p = at(one, x), q = at(one, y);
    links[p].push(q);
    links[q].push(p);
    byTriangle.set(t / 3, [p, q]);
  }
  if (sewn) join(points, links);
  return { points, links, byTriangle };
}

/** Links the ends of the cut pieces that meet at a seam, the nearest first, each end once. */
function join(points: Vec3[], links: number[][]) {
  const chain = chainOf(links);
  const length = new Map<number, number>();
  links.forEach((l, i) => l.forEach((j) => j > i && length.set(chain[i], (length.get(chain[i]) ?? 0) + dist(points[i], points[j]))));
  const ends = links.flatMap((l, i) => (l.length === 1 ? [i] : []));
  const pairs: [number, number, number][] = [];
  for (let i = 0; i < ends.length; i++)
    for (let j = i + 1; j < ends.length; j++) {
      const a = ends[i], b = ends[j], apart = dist(points[a], points[b]);
      // A sliver's own two ends are near each other: not a seam. A tube sewn from one piece (a sleeve) is one.
      if (apart <= JOIN && (chain[a] !== chain[b] || length.get(chain[a])! > 4 * JOIN)) pairs.push([apart, a, b]);
    }
  for (const [, a, b] of pairs.sort((x, y) => x[0] - y[0])) {
    if (links[a].length > 1 || links[b].length > 1) continue;
    links[a].push(b);
    links[b].push(a);
  }
}

/** Which chain each point is in: the lowest point of it that can be walked to. */
function chainOf(links: number[][]): Int32Array {
  const chain = new Int32Array(links.length).fill(-1);
  for (let i = 0; i < links.length; i++) {
    if (chain[i] >= 0) continue;
    const todo = [i];
    chain[i] = i;
    while (todo.length) for (const n of links[todo.pop()!]) if (chain[n] < 0) todo.push(((chain[n] = i), n));
  }
  return chain;
}

export interface Strand {
  points: Vec3[];
  closed: boolean;
}

/** The cut as strands, their points in order. */
function strands({ points, links }: Cut): Strand[] {
  const seen = new Uint8Array(points.length), out: Strand[] = [];
  const walk = (from: number, closed: boolean) => {
    const strand: Vec3[] = [];
    for (let k: number | undefined = from; k !== undefined; k = links[k].find((n) => !seen[n])) {
      seen[k] = 1;
      strand.push(points[k]);
    }
    if (strand.length > 1) out.push({ points: strand, closed });
  };
  for (let i = 0; i < points.length; i++) if (!seen[i] && links[i].length === 1) walk(i, false);
  for (let i = 0; i < points.length; i++) if (!seen[i]) walk(i, true);
  return out;
}

// --- Round the garment --------------------------------------------------------

/**
 * Where the tape goes round. On the trunk and the legs, level, at a height (m, body frame) — kept
 * by its name when it is the chest's, the waist's or the hips', which another body has elsewhere.
 * On an arm, square to it, at a share of the way from the shoulder to the wrist. On a dog, square
 * to its back, at a place along it. `seed`: where the garment was pointed at — which leg.
 */
export type TapePlace =
  | { on: "trunk"; y: number; level?: EaseLevel; seed: Vec3 }
  | { on: "arm"; side: Side; t: number }
  | { on: "dog"; z: number }
  | { on: "thing"; y: number };

export interface TapeRound {
  place: TapePlace;
  /** Where along the body, as the slider sets it (m: a height, a distance from the shoulder, along the back), and how far the garment goes. */
  at: number;
  range: [number, number];
  /** Heights of the chest, the waist and the hips the garment reaches (m, body frame). */
  levels: Partial<Record<EaseLevel, number>>;
  /** Girths (cm), the tape pulled straight across the hollows; null: nothing there. The ease is the garment's minus the body's. */
  body: number | null;
  garment: number | null;
  /** The cloth goes all round the body there: the ease means something. */
  around: boolean;
  /** Round what: an arm, a leg, both legs together (a skirt), the trunk, the shoulders (the arms with it). */
  part: "trunk" | "shoulders" | "arm" | "leg" | "legs" | "dog" | "thing";
  /** The cut (m, on its plane: x to the right, y down; from above, the front at the bottom). */
  section: { body: P2[][]; cloth: { points: P2[]; closed: boolean }[] };
  /** The tape on the garment (or on the bare body), closed: xyz, body frame. */
  tape: Vec3[];
}

/** The body as the tape needs it. The rest pose is where its girths are taken everywhere in Couture (avatar/measure.ts); it stands with its arms down. */
export interface TapeBody {
  rest: TapeMesh;
  slicer: MeshSlicer;
  restJoints: Joints;
  stand: TapeMesh;
  joints: Joints;
}

export interface TapeScene {
  garment: TapeGarment | null;
  body: TapeBody | null;
  dog: TapeMesh | null;
}

/** Heights found once per body: the chest, the waist and the hips, the armpits', the floor's. */
const landmarks = new WeakMap<MeshSlicer, { levels: Record<EaseLevel, number>; armpit: number; floor: number }>();
function landmarksOf(b: TapeBody) {
  let l = landmarks.get(b.slicer);
  if (!l) {
    const levels = easeLevels(b.slicer, b.restJoints);
    let floor = Infinity;
    for (let i = 1; i < b.rest.positions.length; i += 3) floor = Math.min(floor, b.rest.positions[i]);
    // Up from the chest, until the arms join the trunk: the cut widens at once.
    const top = (b.restJoints["upperarm01.L"][1] + b.restJoints["upperarm01.R"][1]) / 2;
    let armpit = levels.chest, before = 0;
    for (let y = levels.chest; y < top; y += 0.005) {
      let wide = 0;
      for (const loop of b.slicer.horizontal(y)) {
        const xs = loop.pts.map((p) => p[0]);
        if (Math.min(...xs) < -0.01 && Math.max(...xs) > 0.01) wide = Math.max(wide, ...xs.map(Math.abs));
      }
      if (before && wide > before * 1.15) break;
      before = wide || before;
      armpit = y;
    }
    landmarks.set(b.slicer, (l = { levels, armpit, floor }));
  }
  return l;
}

const armJoints = (j: Joints, side: Side): Vec3[] => [j[`upperarm01.${side}`], j[`lowerarm01.${side}`], j[`wrist.${side}`]];
/** Point at a share of the way down an arm. */
function onArm(j: Joints, side: Side, t: number): Vec3 {
  const [a, b, c] = armJoints(j, side), l1 = dist(a, b), l = t * (l1 + dist(b, c));
  return l <= l1 ? mix(a, b, l / l1) : mix(b, c, (l - l1) / dist(b, c));
}
const armLength = (j: Joints, side: Side) => {
  const [a, b, c] = armJoints(j, side);
  return dist(a, b) + dist(b, c);
};
/** Which way an arm goes there, eased round the elbow. */
const alongArm = (j: Joints, side: Side, t: number) => unit(sub(onArm(j, side, Math.min(1, t + 0.12)), onArm(j, side, Math.max(0, t - 0.12))));

/** Share of the way down an arm where its cut leaves the trunk's: higher, there is no going round it. Found once per body. */
const armTops = new WeakMap<object, Record<Side, number>>();
function armTop(b: TapeBody, side: Side): number {
  let tops = armTops.get(b.joints);
  if (!tops) {
    const girth = (s: Side, t: number) => {
      const o = onArm(b.joints, s, t), n = alongArm(b.joints, s, t), u = unit(cross(n, [0, 0, 1])), v = cross(n, u);
      const loops = strands(cut(b.stand, o, n, null, false)).map((l) => l.points.map((p): P2 => [dot(sub(p, o), u), dot(sub(p, o), v)]));
      const round = loops.find((l) => inside([0, 0], l));
      return round ? convexHullPerimeter(round) : Infinity;
    };
    const top = (s: Side) => {
      const limb = 1.4 * girth(s, 0.35);
      let t = 0.34;
      while (t > 0.02 && girth(s, t - 0.02) < limb) t -= 0.02;
      return t;
    };
    armTops.set(b.joints, (tops = { L: top("L"), R: top("R") }));
  }
  return tops[side];
}

/** The place on an arm whose cut goes through `p` (the arm nearest it). */
function armPlace(j: Joints, p: Vec3): { side: Side; t: number; apart: number } {
  let best = { side: "L" as Side, t: 0, apart: Infinity };
  for (const side of ["L", "R"] as const)
    for (let k = 0; k <= 100; k++) {
      const at = onArm(j, side, k / 100), apart = dist(at, p);
      if (apart < best.apart) best = { side, t: k / 100, apart };
    }
  let off = Infinity, t = best.t;
  for (let k = -15; k <= 15; k++) {
    const u = Math.min(1, Math.max(0, best.t + k / 100)), o = Math.abs(dot(sub(p, onArm(j, best.side, u)), alongArm(j, best.side, u)));
    if (o < off) [off, t] = [o, u];
  }
  return { ...best, t };
}

const isSleeve = (id: string) => /^(sleeve|arm)/i.test(id);

/** Where the tape goes when the garment is pointed at there, on this triangle. */
export function placeAt(scene: TapeScene, triangle: number, p: Vec3): TapePlace {
  const g = scene.garment!, id = g.pieceIds[g.piece[g.triangles[3 * triangle]]] ?? "";
  if (scene.dog) return { on: "dog", z: p[2] };
  if (!scene.body) return { on: "thing", y: p[1] };
  if (isSleeve(id)) {
    const { side, t } = armPlace(scene.body.joints, p);
    return { on: "arm", side, t };
  }
  return { on: "trunk", y: p[1], seed: p };
}

/** The same place with the slider moved to `at` (TapeRound.at). */
export function placeMoved(scene: TapeScene, place: TapePlace, at: number): TapePlace {
  if (place.on === "trunk") return { on: "trunk", y: at, seed: place.seed };
  if (place.on === "arm") return { ...place, t: at / armLength(scene.body!.joints, place.side) };
  return place.on === "dog" ? { on: "dog", z: at } : { on: "thing", y: at };
}

/** Where the tape first goes: the chest, else the waist, else the hips — the first the garment is worn at —, else the middle of the garment. */
export function firstPlace(scene: TapeScene): TapePlace | null {
  if (!scene.garment) return null;
  if (scene.dog) {
    const [a, b] = extent(scene.garment, 2, () => true);
    return { on: "dog", z: (a + b) / 2 };
  }
  const [lo, hi] = extent(scene.garment, 1, () => true);
  if (!scene.body) return { on: "thing", y: (lo + hi) / 2 };
  const { levels } = landmarksOf(scene.body);
  // The front of the body on its left: a leg of trousers, not between the two.
  const seed: Vec3 = [0.1, 0, 0.1];
  for (const level of ["chest", "waist", "hips"] as const) if (levels[level] > lo + 0.02 && levels[level] < hi - 0.02) return { on: "trunk", y: levels[level], level, seed };
  return { on: "trunk", y: (lo + hi) / 2, seed };
}

/** From where to where the kept vertices go, along an axis. */
function extent(g: TapeMesh, axis: 0 | 1 | 2, keep: (v: number) => boolean): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (let v = 0; v < g.positions.length / 3; v++) {
    if (!keep(v)) continue;
    const x = g.positions[3 * v + axis];
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  return [lo, hi];
}

/** Whether a point is inside a polygon. */
function inside([x, y]: P2, polygon: P2[]): boolean {
  let within = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) within = !within;
  }
  return within;
}
const middle = (pts: P2[]): P2 => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];

/** The garment, the body and the ease round a place, as a tape measures them. Null when the garment does not have that place (an arm, on a cape). */
export function measureRound(scene: TapeScene, asked: TapePlace): TapeRound | null {
  const { garment: g, body: b, dog } = scene;
  let place = asked;
  const marks = b && landmarksOf(b);
  if (place.on === "trunk" && place.level && marks) place = { ...place, y: marks.levels[place.level] };

  // The plane, the pieces and the body's mesh it cuts, how far it may go.
  let origin: Vec3, normal: Vec3 = [0, 1, 0], mesh: TapeMesh | null = null, at: number, range: [number, number] = [0, 0];
  let keepPiece: (id: string) => boolean = () => true;
  const levels: TapeRound["levels"] = {};
  if (place.on === "arm") {
    if (!b || (g && !g.pieceIds.some(isSleeve))) return null;
    const { side } = place, top = armTop(b, side), t = Math.max(top, place.t);
    place = { on: "arm", side, t };
    origin = onArm(b.joints, side, t);
    normal = alongArm(b.joints, side, t);
    mesh = b.stand;
    keepPiece = isSleeve;
    const l = armLength(b.joints, side);
    at = t * l;
    range = [top * l, l];
    if (g) {
      // As far as this arm's sleeve comes down it.
      const [s, e, w] = armJoints(b.joints, side);
      const sleeve = g.pieceIds.map(isSleeve), x = Math.sign(s[0]);
      let far = 0;
      for (let v = 0; v < g.positions.length / 3; v += 3) {
        if (!sleeve[g.piece[v]] || g.positions[3 * v] * x < 0) continue;
        const p: Vec3 = [g.positions[3 * v], g.positions[3 * v + 1], g.positions[3 * v + 2]];
        const below = dot(sub(p, e), unit(sub(w, e)));
        far = Math.max(far, below > 0 ? dist(s, e) + below : dot(sub(p, s), unit(sub(e, s))));
      }
      range[1] = Math.max(range[0], Math.min(l, far) - EDGE);
    }
  } else if (place.on === "dog") {
    if (!dog) return null;
    [origin, normal, mesh, at] = [[0, 0, place.z], [0, 0, 1], dog, place.z];
    if (g) range = extent(g, 2, () => true);
  } else {
    if ((place.on === "trunk") !== !!b || dog) return null;
    [origin, at] = [[0, place.y, 0], place.y];
    if (g) range = extent(g, 1, (v) => !b || !isSleeve(g.pieceIds[g.piece[v]]));
    if (b && marks) {
      // Under the armpits the sleeves are the arms'; over them, they go round with the shoulders.
      const under = place.y <= marks.armpit;
      mesh = under ? b.rest : b.stand;
      if (under) keepPiece = (id) => !offTrunk(id);
    }
  }

  if (g && marks) {
    // From an arm too: the way back to the trunk.
    const [lo, hi] = extent(g, 1, (v) => !isSleeve(g.pieceIds[g.piece[v]]));
    for (const [k, y] of Object.entries(marks.levels) as [EaseLevel, number][]) if (y > lo && y < hi) levels[k] = y;
  }
  if (place.on !== "arm" && range[1] - range[0] > 2 * EDGE) range = [range[0] + EDGE, range[1] - EDGE];

  // Coordinates on the plane: to the right as seen from the front; down the page, the front (a dog's: its paws).
  const right = unit(sub([1, 0, 0], normal.map((n) => n * normal[0]) as Vec3));
  let down = cross(right, normal);
  if (place.on === "dog" ? down[1] > 0 : down[2] < 0) down = down.map((x) => -x) as Vec3;
  const flat = (p: Vec3): P2 => [dot(sub(p, origin), right), dot(sub(p, origin), down)];
  const lifted = ([x, y]: P2): Vec3 => [0, 1, 2].map((c) => origin[c] + x * right[c] + y * down[c]) as Vec3;

  const kept = g?.pieceIds.map(keepPiece);
  let cloth = g && kept ? strands(cut(g, origin, normal, (v) => kept[g.piece[v]], true)).map((s) => ({ points: s.points.map(flat), closed: s.closed })) : [];
  let loops = mesh ? strands(cut(mesh, origin, normal, null, false)).map((s) => s.points.map(flat)) : [];
  const nearestTo = (p: P2) => {
    const apart = (s: { points: P2[] }) => (inside(p, s.points) ? 0 : Math.min(...s.points.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]))));
    return cloth.length ? [cloth.reduce((a, c) => (apart(c) < apart(a) ? c : a))] : [];
  };

  let part: TapeRound["part"] = place.on === "trunk" ? "trunk" : place.on;
  if (place.on === "arm") {
    cloth = nearestTo([0, 0]);
    loops = loops.filter((l) => inside([0, 0], l)).slice(0, 1);
  } else if (place.on === "trunk") {
    const across = loops.filter((l) => l.some((p) => p[0] < -0.01) && l.some((p) => p[0] > 0.01));
    if (across.length) {
      loops = [across.reduce((a, l) => (l.length > a.length ? l : a))];
      if (place.y > marks!.armpit && Math.max(...loops[0].map((p) => Math.abs(p[0]))) > Math.abs(b!.joints["upperarm01.L"][0])) part = "shoulders";
    } else {
      // Under the crotch: the leg pointed at, or both when the cloth goes round the two of them (a skirt).
      const hip = Math.abs(b!.restJoints["upperleg01.L"][0]);
      cloth = nearestTo(flat(place.seed));
      const hull = cloth.length ? convexHull(cloth[0].points) : [];
      const legs = loops.filter((l) => Math.abs(middle(l)[0]) < 2.5 * hip); // not the hands
      const within = legs.filter((l) => inside(middle(l), hull));
      loops = within.length ? within : legs.filter((l) => middle(l)[0] * place.seed[0] > 0).slice(0, 1);
      part = loops.length > 1 ? "legs" : "leg";
    }
  } else if (place.on === "dog") {
    // The trunk, over the legs it may stand on.
    const across = loops.filter((l) => l.some((p) => p[0] < -0.005) && l.some((p) => p[0] > 0.005));
    loops = across.length ? [across.reduce((a, l) => (convexHullPerimeter(l) > convexHullPerimeter(a) ? l : a))] : [];
  }

  const skin = loops.flat(), fabric = cloth.flatMap((c) => c.points);
  const body = skin.length >= 3 ? convexHullPerimeter(skin) : 0;
  const hull = convexHull(fabric), garment = fabric.length >= 3 ? convexHullPerimeter(fabric) : 0;
  return {
    place,
    at,
    range,
    levels,
    body: body ? body * 100 : null,
    garment: garment ? garment * 100 : null,
    around: !!body && garment >= body * AROUND && loops.every((l) => inside(middle(l), hull)),
    part,
    section: { body: loops, cloth },
    tape: (garment ? hull : convexHull(skin)).map(lifted),
  };
}

/** Height of the floor in the body's frame (m): heights are told from it. */
export const floorOf = (b: TapeBody) => landmarksOf(b).floor;

// --- Between two points ------------------------------------------------------

/** A point of the cloth: its triangle, and where on it (barycentric), so that it moves with it. */
export interface ClothPoint {
  triangle: number;
  weights: Vec3;
}

export interface TapeLine {
  /** Along the cloth, over its seams (cm); null: nothing joins the two points by the cloth. */
  along: number | null;
  straight: number;
  /** The tape: along the cloth, else straight. */
  path: Vec3[];
}

const corners = (g: TapeMesh, triangle: number) => [0, 1, 2].map((c) => [0, 1, 2].map((a) => g.positions[3 * g.triangles[3 * triangle + c] + a]) as Vec3);

export function clothPoint(g: TapeMesh, triangle: number, p: Vec3): ClothPoint {
  const [a, b, c] = corners(g, triangle), u = sub(b, a), v = sub(c, a), w = sub(p, a);
  const uu = dot(u, u), uv = dot(u, v), vv = dot(v, v), wu = dot(w, u), wv = dot(w, v), det = uu * vv - uv * uv || 1;
  const s = (vv * wu - uv * wv) / det, t = (uu * wv - uv * wu) / det;
  return { triangle, weights: [1 - s - t, s, t] };
}

export function pointOn(g: TapeMesh, { triangle, weights }: ClothPoint): Vec3 {
  const k = corners(g, triangle);
  return [0, 1, 2].map((a) => weights[0] * k[0][a] + weights[1] * k[1][a] + weights[2] * k[2][a]) as Vec3;
}

/** Planes tried through the two points, turned about the line between them; then as many again each side of the best. */
const TURNS = 12, FINER = 3;

/**
 * The tape between two points of the cloth: laid along it, the shortest way — over a shoulder,
 * round a side —, found among the cuts by planes through the two points.
 */
export function measureLine(g: TapeGarment, from: ClothPoint, to: ClothPoint): TapeLine {
  const A = pointOn(g, from), B = pointOn(g, to), straight = dist(A, B);
  if (from.triangle === to.triangle || straight < 1e-4) return { along: straight * 100, straight: straight * 100, path: [A, B] };
  const axis = unit(sub(B, A));
  const e1 = unit(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(axis, e1);
  let best: { length: number; path: Vec3[] } | null = null, turn = 0;
  const attempt = (angle: number) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    const way = shortest(cut(g, A, [0, 1, 2].map((k) => c * e1[k] + s * e2[k]) as Vec3, null, true), from.triangle, to.triangle, A, B);
    if (way && (!best || way.length < best.length)) [best, turn] = [way, angle];
  };
  for (let k = 0; k < TURNS; k++) attempt((k * Math.PI) / TURNS);
  const middleTurn = turn;
  if (best) for (let k = -FINER; k <= FINER; k++) if (k) attempt(middleTurn + (k * Math.PI) / TURNS / (FINER + 1));
  const found = best as { length: number; path: Vec3[] } | null;
  return { along: found && found.length * 100, straight: straight * 100, path: found?.path ?? [A, B] };
}

/** The shorter of the two ways along a cut from a point of it to another, each given with the triangle it is on. */
function shortest(c: Cut, from: number, to: number, A: Vec3, B: Vec3): { length: number; path: Vec3[] } | null {
  const start = c.byTriangle.get(from), end = c.byTriangle.get(to);
  if (!start || !end) return null;
  let best: { length: number; path: Vec3[] } | null = null;
  for (const [first, back] of [start, [start[1], start[0]]]) {
    const path = [A, c.points[first]];
    let before = back, k = first, steps = 0;
    while (!end.includes(k) && steps++ < c.points.length) {
      const next = c.links[k].find((n) => n !== before);
      if (next === undefined || k === back) break;
      [before, k] = [k, next];
      path.push(c.points[k]);
    }
    if (!end.includes(k)) continue;
    path.push(B);
    let length = 0;
    for (let i = 1; i < path.length; i++) length += dist(path[i - 1], path[i]);
    if (!best || length < best.length) best = { length, path };
  }
  return best;
}
