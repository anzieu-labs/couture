import type { GarmentMesh } from "../pattern/mesh";
import { isDoubled, isRoundLimb } from "../pattern/types";
import { buildLayers, lapStrips } from "./layers";
import { buildSelfCollision, type SelfCollisionModel } from "./selfCollision";

/**
 * Cloth constraint model shared by the CPU and GPU XPBD solvers.
 *
 *  - stretch: distance constraints on every mesh edge; stiffness from the 2D
 *    tensile modulus of the fabric, interpolated between warp (pattern y) and
 *    weft (pattern x) for each edge direction;
 *  - bending: isometric quadratic bending (Bergou et al. 2006) — for a flat rest
 *    state the bending energy of the two triangles around an edge is
 *    (B / 2(A0 + A1)) · |Σ Kᵢ xᵢ|², with constant cotangent weights Kᵢ: a
 *    linear, singularity-free constraint driven by the bending rigidity B (N·m).
 *    A third of the article's: summed over the three directions of edges, its energy
 *    is three times B κ² / 2 per area on cloth that folds one way (`bench:physics`);
 *  - sewing: seam vertex pairs pulled together, rest length ramping to 0;
 *  - clasps: vertex pairs fastened once the garment is on (see CLASP);
 *  - stuffing: the pressure of the filling of a thing sewn shut (see STUFFING);
 *  - self-collisions: see selfCollision.ts.
 *
 * Each constraint family is graph-coloured (no two constraints of a colour share
 * a vertex) and stored sorted by colour, so a colour can be solved in parallel.
 */

export interface ClothParams {
  /** Surface density (kg/m²). */
  density: number;
  /** Bending rigidity (N·m). */
  bending: number;
  /** How many times as stiff in bending as its fabric a garment is made (lib/pattern/types.ts sim.crisp), but where it is doubled. */
  crisp: number;
  /** Elongation under a light load (%), along the warp (pattern y) and weft (pattern x). */
  stretchWarp: number;
  stretchWeft: number;
  /** Fabric thickness (m). */
  thickness: number;
  friction: number;
  /** Clearance kept between the skin and the fabric mid-surface, on top of half the thickness (m). */
  skinGap: number;
  substeps: number;
  /** Seconds to close the seams; gravity starts afterwards. */
  sewTime: number;
  /**
   * Share of the sewing, at its end, kept for the seams sewn last (LATE): the others are closed
   * before. 0: none are.
   */
  sewLast: number;
  /** Seconds after that before self-collisions start (SELF_DELAY). */
  selfDelay: number;
  /**
   * Seconds left to the garment to fall into its drape before the body may move.
   * A cape falls 1.2 m: if the arms start swinging mid-fall, it lands inside them
   * and gets crushed between arm and torso.
   */
  settleTime: number;
  /** Maximum simulated time (s). */
  duration: number;
  /** Velocity damping (1/s). */
  damping: number;
  /** Substeps between two self-collision passes (0: off). */
  selfInterval: number;
  /**
   * The same while the cloth is held by hand and just after (lib/sim/grab.ts): the hand
   * accelerates the cloth more than passes that far apart can catch.
   */
  selfIntervalHeld: number;
  /**
   * Self-collision candidates listed once per frame (selfCollision.ts): worth it with many
   * passes per frame, and what the GPU solver does whatever this says — a model for it must
   * have it set. False: listed again before each pass.
   */
  selfLists: boolean;
  /**
   * Gauss-Seidel sweeps per substep over the stretch constraints and the seams (alternately
   * forward and backward), and how many of them also sweep the bending constraints.
   */
  stretchSweeps: number;
  bendSweeps: number;
  /** Height of the floor under the feet (m, body frame): the top of the plinth. −Infinity: no floor. */
  floorY: number;
  /** Height the legs part at (m), below which a leg of trousers stays on its own leg (posedBody.ts onOwnLeg); −∞: no legs. */
  crotchY: number;
  /** Volume of the filling of a thing sewn shut, a cushion (m³; see STUFFING). 0: none. */
  stuffing: number;
  /** How hard the filling pushes back when squeezed (Pa per unit of compression), and its weight as it bears on the cloth (Pa per metre of depth): STUFFING. */
  stuffingStiffness: number;
  stuffingWeight: number;
  /**
   * Least friction of the cloth on the floor: its own (`friction`, measured against the skin)
   * when that is more. 0 for a garment; see garment/prepare.ts FLOOR_GRIP for a thing that
   * stands on the floor.
   */
  floorGrip: number;
}

/**
 * The plinth the mannequin stands on (a cylinder centred on the body's vertical axis): its top
 * is the floor under the feet; around it the ground lies `height` lower. A garment that falls
 * lands on them instead of going through (contacts of both solvers).
 */
export const PLINTH = { radius: 0.42, height: 0.04 };

/** Height of the ground under the point (x, z) for a floor at `floorY` under the feet. */
export const floorAt = (floorY: number, x: number, z: number) => (x * x + z * z > PLINTH.radius * PLINTH.radius ? floorY - PLINTH.height : floorY);

export const DEFAULT_CLOTH: ClothParams = {
  density: 0.16,
  bending: 5e-6,
  crisp: 1,
  stretchWarp: 8,
  stretchWeft: 25,
  thickness: 0.0006,
  friction: 0.4,
  skinGap: 0.003,
  substeps: 20,
  sewTime: 1.2,
  sewLast: 0,
  selfDelay: 0.4,
  settleTime: 0,
  duration: 5,
  damping: 1.5,
  selfInterval: 2,
  selfIntervalHeld: 1,
  selfLists: true,
  stretchSweeps: 4,
  bendSweeps: 1,
  floorY: -Infinity,
  crotchY: -Infinity,
  stuffing: 0,
  stuffingStiffness: 600,
  stuffingWeight: 0,
  floorGrip: 0,
};

/**
 * The filling of a thing sewn shut (a cushion: pattern/types.ts Pattern.sim.stuffing). It has a
 * volume of its own and pushes on the cloth around it by how much it is squeezed: a pressure
 * of its stiffness (ClothParams.stuffingStiffness, Pa) per unit of compression — the
 * filling's volume over the volume the cloth encloses, less one —, none once it has the room
 * it takes, and `max` (Pa) at most. Put in over `time` seconds once the seams are closed.
 *
 * And it weighs: unlike air, it bears on what is under it. Its pressure is the greatest at the
 * floor and less by its weight (ClothParams.stuffingWeight, Pa per metre: its density × g ×
 * the share of its weight it passes on sideways, as a liquid passes all of it and a block of
 * foam none) for every metre above — down to none: a filling does not pull the cloth in. The
 * thing settles on its base and its top lies on the filling instead of being held taut. Over
 * a closed thing that gradient sums to the filling's weight, borne by the floor.
 *
 * A pressure and not a volume to hold: filled past what its sides hold without stretching, the
 * cloth is in tension and stretches (the fit map shows it), as an overfilled cushion's does;
 * filled short of it, it lies slack. The pressure is light — a cloth of 160 g/m² weighs 1.6 Pa
 * — and the cap keeps a flat thing (no volume yet: the first substeps) from being blown apart.
 *
 * An outside force, like the weight: applied to the velocities at the start of each substep,
 * from the positions then — a third of its area's pressure to each corner of a triangle, along
 * its normal (the triangles face outwards: garment/orient.ts orientAway).
 *
 * Applied that way, a pressure that follows the volume is a spring integrated explicitly: it
 * is stable while stiffness × area × h² / (volume × surface density) stays under 4 (the weight's
 * gradient is far below: weight × h² / surface density), and that
 * grows as the volume gets small — a 25 cm cushion of a 40 g/m² cloth, nearly flat when the
 * filling starts, was at 13 on the CPU's substep: thrown 17 cm up and left crumpled. So the
 * stiffness is the filling's or, when that is less, what keeps that number at `stable`
 * (stuffingLimit): a light or flat thing is filled more gently, and gets as full.
 */
export const STUFFING = { max: 150, time: 1, stable: 0.5, column: 0.3 };

/** The stiffness a filling may have per unit of enclosed volume (Pa/m³), for a substep of `h` s (STUFFING.stable). */
export const stuffingLimit = (stuffing: StuffingModel, density: number, h: number) => (STUFFING.stable * density) / (stuffing.area * h * h);

/** The most the filling pushes with at the floor (Pa): STUFFING.max, and its own weight over a column of STUFFING.column m. */
export const stuffingMax = (p: ClothParams) => STUFFING.max + p.stuffingWeight * STUFFING.column;

/** Pressure at the floor (Pa) of a filling of volume `fill` in cloth that encloses `volume` (m³); `limit`: stuffingLimit. */
export function stuffingPressure(p: ClothParams, fill: number, volume: number, limit: number): number {
  if (fill <= 0) return 0;
  const enclosed = Math.max(volume, 1e-6);
  return Math.min(stuffingMax(p), Math.max(0, Math.min(p.stuffingStiffness, limit * enclosed) * (fill / enclosed - 1)));
}

/** Light load used to turn "elongation under light load" into a tensile modulus (N/m). */
export const REFERENCE_LOAD = 20;

/**
 * A band of two layers, one of them interfaced (pattern/types.ts isDoubled: a collar, its stand,
 * a cuff) — or the edge of a front, faced where it buttons —, against the single cloth of the
 * rest: its weight, its tensile stiffness, its bending rigidity. Two layers fused to an interfacing
 * bend as one thick one, far stiffer than twice one, and never less than the interfacing itself
 * (`interfacing`, N·m), whatever the cloth: the collar of a satin shirt, as soft as so many satins,
 * turned over as soon as the body walked. Orders of magnitude, not measured.
 */
export const DOUBLED = { mass: 2.4, tensile: 2.5, bending: 36, interfacing: 3e-4 };
const MAX_TENSILE = 2e4;

/** Tensile moduli (N/m) along the warp (pattern y) and the weft (pattern x). */
export function tensileModuli(p: ClothParams): { warp: number; weft: number } {
  return {
    warp: Math.min(MAX_TENSILE, REFERENCE_LOAD / (p.stretchWarp / 100)),
    weft: Math.min(MAX_TENSILE, REFERENCE_LOAD / (p.stretchWeft / 100)),
  };
}

/**
 * Clasps (pattern/types.ts Clasp) are fastened as one does: the garment is put on first — sewn,
 * left to fall for `delay` s — then the two points are brought together and held: they may
 * not be further apart than a distance that comes down from `reach` (m) to 0 at `speed` (m/s),
 * so that wherever they are, they are met without a jolt. Closed with the seams instead, a
 * cape's neckline was already a ring when it came down from where it is laid, at the height
 * of the chin: one time in two it closed over the chin and stayed hooked on it, the whole
 * cape hanging from the head.
 *
 * Until then the two points are neither free nor held together: they may part by `slack` (m),
 * or by what they were put on with when that is more (ClothModel.seamStart). Free, a slippery
 * cape (satin) with no hood to hold it slid off the shoulders and was on the floor before its
 * clasp closed — a hand's breadth is less than a neck, it cannot pass. Held together from the
 * start (the corners of a cape's fronts are laid a centimetre apart), the neckline was a ring
 * again while the hood's seams drew it up to the chin, and the clasp ended in the mouth: a
 * hand's breadth lets the chin through.
 */
export const CLASP = { delay: 1.5, reach: 0.6, speed: 0.5, slack: 0.1, lapped: 10, gap: 0.003 };

/**
 * Added to the start (ClothModel.seamStart) of the pairs sewn last, once the others are: a collar
 * on its stand. The neckline has to go under the collar to reach the stand; the collar waits above
 * it all, and is brought down over the neckline once that is sewn — as one sews it.
 */
export const LATE = 100;

/**
 * How far apart the two points of a stitched pair may be (m), from its `start` (ClothModel.seamStart):
 * a seam's comes down to 0 as it is sewn; a clasp's, to 0 once it is fastened, and until then no
 * further than they were put on. A button through two layers that lap (`start` past -CLASP.lapped)
 * leaves room for the cloth: the layers stay one over the other, told apart by self-collisions.
 */
export function pairGoal(start: number, sewK: number, claspGoal: number, lastK = sewK): number {
  if (start >= LATE) return (start - LATE) * lastK;
  if (start >= 0) return start * sewK;
  if (start <= -CLASP.lapped) return Math.max(CLASP.gap, Math.min(claspGoal, -start - CLASP.lapped));
  return Math.min(claspGoal, -start);
}

/** [start, count] of each colour in a colour-sorted constraint array. */
export type ColorRanges = [number, number][];

export interface ClothModel {
  params: ClothParams;
  vertexCount: number;
  invMass: Float32Array;
  edges: Uint32Array;
  edgeRest: Float32Array;
  edgeCompliance: Float32Array;
  edgeColors: ColorRanges;
  /** 4 vertices + 4 weights per inner edge. */
  bendIdx: Uint32Array;
  bendK: Float32Array;
  bendCompliance: Float32Array;
  bendColors: ColorRanges;
  /** Stitched pairs: the seams' and the clasps'. */
  seams: Uint32Array;
  /** Distance of each pair before sewing (m); negative: a clasp — as far apart as it may ever be, fastened later (CLASP). */
  seamStart: Float32Array;
  seamColors: ColorRanges;
  /** Simulated time from which the garment is all put together: its seams closed, its clasps fastened (s). */
  fastenedAt: number;
  /** Bit 1: a vertex on a seam (it may cross the body while sewing); bit 2: on a piece worn round a limb (no impact); bit 3: round the left leg (x > 0), bit 4: the right one (posedBody.ts). */
  onSeam: Uint32Array;
  triangles: Uint32Array;
  /** Self-collisions (null: off). */
  self: SelfCollisionModel | null;
  /** Bands: see BandModel. */
  bands: BandModel;
  /** The filling (STUFFING); null: none. */
  stuffing: StuffingModel | null;
}

export interface StuffingModel {
  /** Volume of the filling (m³). */
  volume: number;
  /** Area of the cloth, flat (m²). */
  area: number;
  /** A point near the cloth, from which the volume it encloses is summed (triangle by triangle: small numbers). */
  origin: [number, number, number];
  /**
   * The triangles round each vertex, for the pressure to be gathered vertex by vertex (GPU):
   * `corners` holds, for vertex v, the entries cornerStart[v] … cornerStart[v + 1] — each
   * 3 × triangle + the corner of it that v is.
   */
  cornerStart: Uint32Array;
  corners: Uint32Array;
}

function buildStuffing(tri: Uint32Array, initial: Float32Array, volume: number, area: number): StuffingModel {
  const n = initial.length / 3;
  const origin: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < initial.length; i++) origin[i % 3] += initial[i] / n;
  const cornerStart = new Uint32Array(n + 1);
  for (let k = 0; k < tri.length; k++) cornerStart[tri[k] + 1]++;
  for (let v = 0; v < n; v++) cornerStart[v + 1] += cornerStart[v];
  const cursor = cornerStart.slice(0, n), corners = new Uint32Array(tri.length);
  for (let k = 0; k < tri.length; k++) corners[cursor[tri[k]]++] = k;
  return { volume, area, origin, cornerStart, corners };
}

/**
 * Bands (pattern/types.ts Band): the summed length of a band's segments stays below its
 * length on the pattern (plus its elasticity). A waistband resting on the hips is held by hoop tension, which edge by edge
 * Gauss-Seidel builds up far too slowly (a ring of N edges passes on a fraction ~1/N² of a
 * radial load per sweep): without the band a skirt's waist opens by 20 % and slides down.
 *
 * A band longer than its rest length is scaled down about its centre of mass: every
 * segment shortens by the same ratio whatever the band's shape, and neither linear nor
 * angular momentum changes. (Moving the vertices along the gradient of the length
 * instead concentrates the correction on the kinks of the polyline, and tears it.)
 */
export interface BandModel {
  /**
   * Per band: first segment, segment count, first vertex, vertex count. A band shorter than its
   * edges has no segment: what is held is the way round its vertices, not the length of cloth
   * between them (BELT).
   */
  ranges: Uint32Array;
  /** Longest each band may get (m): its length on the pattern, plus its elasticity (less, when it gathers the cloth). */
  rest: Float32Array;
  /** Length each band has on the pattern (m): where one that gathers starts from as it is drawn in (bandLimit); `rest` for the others. */
  from: Float32Array;
  /** Segments, as pairs of vertices. */
  segments: Uint32Array;
  /** Vertices of each band. */
  vertices: Uint32Array;
}

function buildBands(mesh: GarmentMesh): BandModel {
  const ranges: number[] = [], rest: number[] = [], from: number[] = [], segments: number[] = [], vertices: number[] = [];
  for (const { segments: pairs, stretch } of mesh.bands ?? []) {
    const own = [...new Set(pairs)];
    const gathers = stretch < 0;
    ranges.push(segments.length / 2, gathers ? 0 : pairs.length / 2, vertices.length, own.length);
    let length = 0;
    for (let i = 0; i < pairs.length; i += 2)
      length += Math.hypot(mesh.rest[2 * pairs[i]] - mesh.rest[2 * pairs[i + 1]], mesh.rest[2 * pairs[i] + 1] - mesh.rest[2 * pairs[i + 1] + 1]);
    if (!gathers) segments.push(...pairs);
    vertices.push(...own);
    rest.push(length * (1 + stretch));
    from.push(gathers ? length : rest[rest.length - 1]);
  }
  return { ranges: Uint32Array.from(ranges), rest: Float32Array.from(rest), from: Float32Array.from(from), segments: Uint32Array.from(segments), vertices: Uint32Array.from(vertices) };
}

/**
 * A band shorter than the edges it is sewn along — an elastic that gathers them (a belt with a
 * negative elasticity, pattern/types.ts Belt) — is drawn in as a clasp is fastened (CLASP), once
 * the garment is on: sewn, left to fall for `delay` s, then from the length of its edges to its
 * own at `speed` (m of band per second). Drawn in at once, one 25 cm shorter than a t-shirt is
 * wide moves its cloth by 4 cm in the first substep.
 *
 * It holds the way round the cloth, not the cloth: on it the cloth gathers, and the length of
 * cloth along the edge stays what it was (held to the band's length as a waistband's is, the
 * edge was crushed against the stretch constraints — 150 % of strain, and no shorter round).
 * The way round is measured on the outermost vertex of each of `sectors` directions about the
 * centre of the band's vertices, seen from above (the body stands, and a waist or a hem lies
 * level: a sleeve's hem, on a hanging arm, nearly so); longer than the band, they are drawn
 * towards their centre, level, by the ratio.
 */
export const BELT = { delay: 1.5, speed: 0.25, sectors: 32 };

/**
 * Longest a band may be at a time (m): its rest length; for one that gathers, the length of
 * its edges until it is drawn in (it holds from the start: a skirt whose waist held nothing
 * for a second and a half was on the knees by then), then on its way to its own (BELT).
 */
export function bandLimit(bands: BandModel, b: number, p: ClothParams, time: number): number {
  return Math.max(bands.rest[b], bands.from[b] - BELT.speed * Math.max(0, time - p.sewTime - BELT.delay));
}

/**
 * Greedy graph colouring of constraints given as fixed-size vertex tuples.
 * Returns the permutation sorting constraints by colour and the colour ranges.
 */
function colorConstraints(verts: Uint32Array, arity: number, vertexCount: number): { order: Uint32Array; ranges: ColorRanges } {
  const count = verts.length / arity;
  const used = new Uint32Array(vertexCount * 2); // up to 64 colours per vertex
  const color = new Uint8Array(count);
  let maxColor = 0;
  for (let c = 0; c < count; c++) {
    let lo = 0, hi = 0;
    for (let k = 0; k < arity; k++) {
      const v = verts[c * arity + k];
      lo |= used[2 * v];
      hi |= used[2 * v + 1];
    }
    let col = 0;
    while (col < 64 && (col < 32 ? (lo >>> col) & 1 : (hi >>> (col - 32)) & 1)) col++;
    if (col >= 64) throw new Error("graph colouring: more than 64 colours");
    color[c] = col;
    maxColor = Math.max(maxColor, col);
    for (let k = 0; k < arity; k++) {
      const v = verts[c * arity + k];
      if (col < 32) used[2 * v] |= 1 << col;
      else used[2 * v + 1] |= 1 << (col - 32);
    }
  }
  const sizes = new Uint32Array(maxColor + 1);
  for (let c = 0; c < count; c++) sizes[color[c]]++;
  const ranges: ColorRanges = [];
  let start = 0;
  for (const s of sizes) {
    ranges.push([start, s]);
    start += s;
  }
  const cursor = ranges.map(([s]) => s);
  const order = new Uint32Array(count);
  for (let c = 0; c < count; c++) order[cursor[color[c]]++] = c;
  return { order, ranges };
}

function permute<T extends Float32Array | Uint32Array>(src: T, order: Uint32Array, stride: number): T {
  const out = new (src.constructor as { new (n: number): T })(src.length);
  for (let i = 0; i < order.length; i++)
    for (let k = 0; k < stride; k++) out[i * stride + k] = src[order[i] * stride + k];
  return out;
}

export function buildClothModel(mesh: GarmentMesh, initial: Float32Array, p: ClothParams): ClothModel {
  const n = initial.length / 3;
  const r = mesh.rest;
  const tri = mesh.triangles;
  const X = (i: number) => r[2 * i], Y = (i: number) => r[2 * i + 1];
  const area = (a: number, b: number, c: number) =>
    Math.abs((X(b) - X(a)) * (Y(c) - Y(a)) - (X(c) - X(a)) * (Y(b) - Y(a))) / 2;

  // Masses.
  // Doubled and interfaced: the bands, and the strips a garment buttons by (their facing).
  const strips = lapStrips(mesh);
  const doubled = (v: number) => !!mesh.doubled?.[mesh.piece[v]] || strips[v] !== 0;
  const mass = new Float32Array(n);
  for (let t = 0; t < tri.length; t += 3) {
    const m = (area(tri[t], tri[t + 1], tri[t + 2]) * p.density * (doubled(tri[t]) ? DOUBLED.mass : 1)) / 3;
    for (let k = 0; k < 3; k++) mass[tri[t + k]] += m;
  }
  const invMass = mass.map((m) => (m > 0 ? 1 / m : 0));

  // Edge → opposite vertices and adjacent area.
  const adj = new Map<number, { opp: number[]; area: number }>();
  for (let t = 0; t < tri.length; t += 3) {
    const A = area(tri[t], tri[t + 1], tri[t + 2]);
    for (let e = 0; e < 3; e++) {
      const a = tri[t + e], b = tri[t + ((e + 1) % 3)], c = tri[t + ((e + 2) % 3)];
      const k = a < b ? a * n + b : b * n + a;
      let entry = adj.get(k);
      if (!entry) {
        entry = { opp: [], area: 0 };
        adj.set(k, entry);
      }
      entry.opp.push(c);
      entry.area += A;
    }
  }

  const { warp: yWarp, weft: yWeft } = tensileModuli(p);
  const edges: number[] = [], rest: number[] = [], comp: number[] = [];
  const bIdx: number[] = [], bK: number[] = [], bComp: number[] = [];
  // cotangent of the angle at o between oa and ob
  const cot = (o: number, a: number, b: number) => {
    const ux = X(a) - X(o), uy = Y(a) - Y(o), vx = X(b) - X(o), vy = Y(b) - Y(o);
    return (ux * vx + uy * vy) / Math.max(1e-12, Math.abs(ux * vy - uy * vx));
  };
  for (const [k, { opp, area: A }] of adj) {
    const a = Math.floor(k / n), b = k % n;
    const dx = X(b) - X(a), dy = Y(b) - Y(a);
    const l2 = dx * dx + dy * dy;
    // Anisotropic tensile modulus; edge spring ≈ Y · (area attributed to the edge) / l².
    const warpShare = (dy * dy) / l2;
    const band = doubled(a);
    const tensile = (yWarp * warpShare + yWeft * (1 - warpShare)) * (band ? DOUBLED.tensile : 1);
    edges.push(a, b);
    rest.push(Math.sqrt(l2));
    comp.push((3 * l2) / (2 * tensile * A));

    if (opp.length !== 2) continue;
    // Bergou: edge x0 = a, x1 = b, opposite vertices x2 = c, x3 = d.
    const [c, d] = opp;
    const c01 = cot(a, b, c), c02 = cot(a, b, d), c03 = cot(b, a, c), c04 = cot(b, a, d);
    bIdx.push(a, b, c, d);
    bK.push(c03 + c04, c01 + c02, -c01 - c03, -c02 - c04);
    bComp.push(A / (band ? Math.max(DOUBLED.bending * p.bending, DOUBLED.interfacing) : p.crisp * p.bending));
  }

  const seamStart = new Float32Array(mesh.seams.length / 2);
  // The clasps are the last pairs (pattern/mesh.ts).
  const sewn = seamStart.length - (mesh.clasps?.length ?? 0) / 2;
  const onSeam = new Uint32Array(n);
  for (let s = 0; s < seamStart.length; s++) {
    const a = mesh.seams[2 * s], b = mesh.seams[2 * s + 1];
    const apart = Math.hypot(initial[3 * a] - initial[3 * b], initial[3 * a + 1] - initial[3 * b + 1], initial[3 * a + 2] - initial[3 * b + 2]);
    if (s >= sewn) {
      // A clasp: told by the sign, with how far apart its points may be until it is fastened (CLASP).
      // Where the garment laps over itself, one layer goes on lying over the other.
      const zone = mesh.zones[mesh.piece[a]];
      seamStart[s] = strips[a] && strips[b] ? -(CLASP.lapped + apart) : -Math.max(apart, zone === "front" || isDoubled(zone) ? 0 : CLASP.slack);
      continue;
    }
    const zones = [mesh.zones[mesh.piece[a]], mesh.zones[mesh.piece[b]]];
    seamStart[s] = p.sewLast > 0 && zones.includes("collar") ? LATE + apart : apart;
    onSeam[a] = onSeam[b] = 1;
  }
  for (let i = 0; i < n; i++) {
    const zone = mesh.zones[mesh.piece[i]];
    if (isRoundLimb(zone)) onSeam[i] |= 2;
    if (zone === "legFrontL" || zone === "legBackL") onSeam[i] |= 4;
    if (zone === "legFrontR" || zone === "legBackR") onSeam[i] |= 8;
  }

  const E = Uint32Array.from(edges), B = Uint32Array.from(bIdx);
  const maxEdge = rest.reduce((m, l) => Math.max(m, l), 0);
  const self = p.selfInterval > 0 ? buildSelfCollision(tri, E, mesh.seams.filter((_, k) => !(seamStart[k >> 1] <= -CLASP.lapped)), n, maxEdge, p.thickness, p.selfInterval, p.selfLists) : null;
  if (self) self.layers = buildLayers(mesh, initial, strips);

  const ec = colorConstraints(E, 2, n);
  const bc = colorConstraints(B, 4, n);
  const sc = colorConstraints(mesh.seams, 2, n);
  const bands = buildBands(mesh);
  return {
    params: p,
    vertexCount: n,
    invMass,
    edges: permute(E, ec.order, 2),
    edgeRest: permute(Float32Array.from(rest), ec.order, 1),
    edgeCompliance: permute(Float32Array.from(comp), ec.order, 1),
    edgeColors: ec.ranges,
    bendIdx: permute(B, bc.order, 4),
    bendK: permute(Float32Array.from(bK), bc.order, 4),
    bendCompliance: permute(Float32Array.from(bComp), bc.order, 1),
    bendColors: bc.ranges,
    seams: permute(Uint32Array.from(mesh.seams), sc.order, 2),
    seamStart: permute(seamStart, sc.order, 1),
    seamColors: sc.ranges,
    fastenedAt: p.sewTime + Math.max(p.stuffing > 0 ? STUFFING.time : 0, sewn < seamStart.length ? CLASP.delay + CLASP.reach / CLASP.speed : 0, ...Array.from(bands.rest, (r, b) => (bands.from[b] > r ? BELT.delay + (bands.from[b] - r) / BELT.speed : 0))),
    onSeam,
    triangles: tri,
    self,
    bands,
    stuffing: p.stuffing > 0 ? buildStuffing(tri, initial, p.stuffing, mass.reduce((sum, m) => sum + m, 0) / p.density) : null,
  };
}

/**
 * Self-collisions start this long after the seams are closed (s): pieces may
 * cross while being sewn, and the passes keep each vertex on the side it was
 * on — the garment first untangles under gravity. Before the body moves
 * (avatar/motion.ts MOTION_DELAY). A thing laid already sewn, whose pieces start apart (a tote:
 * Pattern.sim.selfDelay), has them from the start of its fall: in a few tenths of a second, its
 * sides would fall through each other.
 */
export const SELF_DELAY = DEFAULT_CLOTH.selfDelay;

/**
 * Fastest a point of the cloth moves while the garment is sewn (m/s): what is laid a little
 * stretched, or a seam that starts inside the body, comes back at once — further in a substep than
 * self-collisions can catch, the cloth went through what lay beside it (227 crossings in the first
 * frame of a shirt laid without any).
 */
export const SEW_SPEED = 0.6;
/**
 * Share of the sewing during which the seams may cross the body. The rest of it is for them to come
 * out: let out all at once as the weight came on, an armpit's seam went through the sleeve.
 */
const SEAMS_FREE = 0.6;
/** Time the weight takes to come on once the garment is sewn (s). */
export const WEIGHT_TIME = 0.3;
/**
 * How a garment with seams sewn last (LATE: a collar) is let go. Its weight and its freedom coming
 * at once as those seams close, the neckline fell 5 to 8 cm, bounced, and turned the collar over
 * (664 crossings on a jersey shirt). So the weight waits for `hold` s, SEW_SPEED holds until `cap` s
 * after it comes, rising by `grow` times itself per second, and a damping of `calm` (1/s) from the
 * end of the sewing dies out over `calmTime` s, most of it at the end: the front of a shirt, laid
 * away from the body, takes that long to come back to it. Let go in 1.2 s, a satin one swung in at
 * once, buckled and pulled its collar over (four draws out of six on a graphics card).
 */
const RELEASE = { hold: 0.2, cap: 0.5, grow: 6, calm: 40, calmTime: 2.5 };

/** When the garment's weight starts to come on (s). */
export const weightFrom = (p: Pick<ClothParams, "sewTime" | "sewLast">) => p.sewTime + (p.sewLast > 0 ? RELEASE.hold : 0);

/** When the garment is put together, seams closed and the worst of its folds undone (s): it may be taken hold of. */
export const assembledAt = (p: Pick<ClothParams, "sewTime" | "selfDelay">) => p.sewTime + (p.selfDelay < 0 ? SELF_DELAY : p.selfDelay);

/** Whether the garment is on at `time`, come to rest on the body: from then on it may be pulled about (layers.ts). */
export const isWorn = (p: ClothParams, time: number) => time > (p.sewLast > 0 ? p.sewTime + RELEASE.calmTime : assembledAt(p));

/** When self-collisions start (s). */
export const selfFrom = (p: Pick<ClothParams, "sewTime" | "selfDelay">) => p.sewTime + p.selfDelay;

/** Whether the garment is still being put together at `time`: seams closing, then untangling (sweepPlan). */
export const assembling = (p: ClothParams, time: number) => time <= assembledAt(p);

/** Per-substep scalars (same formulas on CPU and GPU). */
export function substepState(p: ClothParams, time: number) {
  const weighed = time - weightFrom(p), sewn = time - p.sewTime, late = p.sewLast > 0;
  return {
    selfActive: time > selfFrom(p),
    gravity: weighed > 0 ? -9.81 * Math.min(1, weighed / WEIGHT_TIME) : 0,
    /** Seam rest length factor: 1 → 0 while sewing. */
    sewK: Math.max(0, 1 - time / (p.sewTime * (1 - p.sewLast))),
    /** The same for the seams sewn last (LATE). */
    lastK: p.sewLast > 0 ? Math.min(1, Math.max(0, (1 - time / p.sewTime) / p.sewLast)) : 0,
    /** Fastest a point may move (m/s; SEW_SPEED, RELEASE): Infinity once the garment is let go. */
    speedCap: sewn < 0 || (late && weighed < RELEASE.cap) ? SEW_SPEED * (1 + RELEASE.grow * Math.max(0, weighed)) : Infinity,
    /** Velocity damping (1/s). */
    damping: p.damping + (late && sewn > 0 && sewn < RELEASE.calmTime ? RELEASE.calm * (1 - (sewn / RELEASE.calmTime) ** 3) : 0),
    seamsFree: time < SEAMS_FREE * p.sewTime,
    /** Share of the filling put in so far (STUFFING): from none when the seams close to all of it. */
    filled: Math.min(1, Math.max(0, (time - p.sewTime) / STUFFING.time)),
    /** Largest distance left between the two points of a clasp (m; CLASP): Infinity until they are fastened, then down to 0. */
    claspGoal: time >= p.sewTime + CLASP.delay ? Math.max(0, CLASP.reach - CLASP.speed * (time - p.sewTime - CLASP.delay)) : Infinity,
  };
}

/** One Gauss-Seidel sweep of a substep: its direction, and whether it includes the bending constraints. */
export interface Sweep {
  reverse: boolean;
  bending: boolean;
}

/**
 * Sweeps of a substep (same on CPU and GPU). Stretch and seams are swept `stretchSweeps`
 * times, alternately forward and backward; the first `bendSweeps` sweeps also solve the
 * bending constraints. Odd substeps run the mirrored sequence, so that a single bending
 * sweep per substep still alternates its direction.
 *
 * Stretch is what converges slowly (a load carried along N edges is corrected by ~1/N² per
 * sweep) while bending, a soft constraint, is solved in one sweep: 4 + 1 sweeps cost what
 * 2 + 2 did and halve the spurious elongation (hanging denim strip: 1.49 % → 0.75 %; the
 * tip of a 12 cm cantilever comes down 1.5 % more).
 *
 * Until self-collisions start (`assembling`, see assembling(): decided once per frame),
 * 2 + 2 sweeps: the pieces cross each other as they are sewn together, and the softer cloth
 * of fewer stretch sweeps lets them slip apart again in time; with 4 sweeps some crossings
 * were still there when self-collisions started, and stayed locked in for good.
 */
export function sweepPlan(p: ClothParams, substep: number, assembling: boolean): Sweep[] {
  const stretch = assembling ? 2 : p.stretchSweeps, bend = assembling ? 2 : p.bendSweeps;
  return Array.from({ length: stretch }, (_, i) => ({ reverse: (i + (bend % 2 ? substep : 0)) % 2 === 1, bending: i < bend }));
}

/**
 * When the cloth is at rest, and the simulation stops: when none of its points goes anywhere
 * any more — the fastest one under `speed` (m/s; 4 mm/s is a pixel in several seconds on the
 * screen) over `windows` stretches of `window` s in a row on the GPU, or over as many frames
 * on the CPU (RestDetector). Counted from where the points get to, not from the solver's
 * velocities, which never go to zero. A fold that keeps creeping never passes: `patience` s
 * after the body or the hand last moved, or half as long again as the garment's own duration
 * while it is put on, the simulation stops anyway.
 */
export const REST = { speed: 0.004, window: 0.25, windows: 2, patience: 8, overtime: 1.5 };

/** Simulated time at which a garment stops whether at rest or not (REST). */
export const restDeadline = (duration: number, movedAt: number) => Math.max(REST.overtime * duration, movedAt + REST.patience);

/** Stops the simulation once the cloth has come to rest after sewing. */
export class RestDetector {
  private still = 0;
  private last: Float32Array | null = null;

  constructor(private readonly speed = REST.speed, private readonly frames = Math.round(REST.windows * REST.window * 60)) {}

  /** Feed positions sampled `dt` seconds apart; returns true once at rest. */
  update(pos: Float32Array, dt: number, armed: boolean): boolean {
    if (this.last && armed) {
      let max = 0;
      for (let i = 0; i < pos.length; i += 3) {
        const dx = pos[i] - this.last[i], dy = pos[i + 1] - this.last[i + 1], dz = pos[i + 2] - this.last[i + 2];
        max = Math.max(max, dx * dx + dy * dy + dz * dz);
      }
      this.still = Math.sqrt(max) / dt < this.speed ? this.still + 1 : 0;
    }
    if (this.last) this.last.set(pos);
    else this.last = Float32Array.from(pos);
    return this.still >= this.frames;
  }

  /** Starts counting again (the body moved). */
  reset() {
    this.still = 0;
  }
}
