import { Animator, standingBody } from "../avatar/motion";
import { Skeleton } from "../avatar/skeleton";
import { meshPattern, type GarmentMesh } from "../pattern/mesh";
import { BodySdf } from "../sim/bodySdf";
import { buildClothModel, type ClothModel, type ClothParams, DEFAULT_CLOTH } from "../sim/model";
import { onDog, standsAlone } from "../pattern/types";
import { orientAway, orientOutward } from "./orient";
import { placeAlone, placeBands, placeGarment, seatGarment } from "./place";
import { placeOnDog } from "./placeDog";
import type { DressRequest } from "./protocol";

/**
 * Pattern → mesh → placement → body collision field → coloured XPBD constraints.
 * Shared by the simulation worker (lib/garment/sim.worker.ts) and the headless
 * bench (tools/sim-bench), so that both run the very same garment.
 */

/** Mesh resolution (cm): the GPU affords a finer mesh, hence finer folds. */
export const SPACING = { gpu: 1.0, cpu: 1.5 };
/**
 * Substeps: stiffness only converges with small steps (stretch error ∝ h²).
 * The CPU fallback trades some accuracy (slightly stretchier cloth) for speed.
 */
export const SUBSTEPS = { gpu: 20, cpu: 10 };
/** Substeps between two self-collision passes. */
export const SELF_INTERVAL = { gpu: 2, cpu: 5 };
/**
 * The same while the cloth is held by hand (lib/sim/grab.ts). Measured on a hem lifted by
 * 27 cm (tools/sim-bench, --grab): on the fine mesh, passes every other substep leave 30 to 45
 * crossings where the lifted garment gathers under the arms, every substep none; the coarse
 * mesh leaves none either way.
 */
export const SELF_INTERVAL_HELD = { gpu: 1, cpu: 5 };
/** Self-collision candidates listed once per frame (lib/sim/selfCollision.ts): ten passes share them on the GPU; with the CPU's two, listing before each pass is cheaper. */
export const SELF_LISTS = { gpu: true, cpu: false };

/**
 * Clearance kept between the skin and the cloth (ClothParams.skinGap, m) for a mesh of that
 * spacing (cm). The solvers keep the cloth's vertices off a distance field of the body, and
 * what must not show is the skin between them. Two things eat into the clearance:
 *
 *  - the field itself: distances to the plane of the closest body vertex, interpolated on
 *    1 cm cells — up to 3 mm off where the body curves most (the base of the neck);
 *  - the mesh: laid on a part of radius R, a triangle of side L dips L² / (6R) at its
 *    centre under the surface its vertices are kept on.
 *
 * Hence a part for the field plus the dip, fitted on the cape's shoulders (tools/sim-bench,
 * "skin through" and "cross"; and in the application for the 2.2 cm mesh): with 3 mm, a
 * 2.2 cm mesh hides the skin at rest but lets a speck of it through at the neck after a walk,
 * and a 3.3 cm mesh leaves it out by up to 6 mm at rest and 12 mm walking; with 6 mm the
 * latter hides it; with 9 mm too, but cloth held that far from the skin has no room left
 * between the arm and the body and crosses itself there (460 crossings walking, against 0 to
 * 13). The finer meshes keep the default: 1.5 cm gives 3 mm.
 */
const FIELD_SLACK = 0.00225;
const BODY_RADIUS = 0.05;
export const skinGapFor = (spacing: number) => Math.max(DEFAULT_CLOTH.skinGap, FIELD_SLACK + (spacing / 100) ** 2 / (6 * BODY_RADIUS));

/**
 * Size of the cloth's largest triangles, in mesh spacings: those along the pieces' edges,
 * where the interior points stop short of the outline (lib/pattern/mesh.ts) — up to 1.75 on a
 * cape. The body's sharp parts are inflated for them (BodySdf, `chord`).
 */
const LARGEST_TRIANGLE = 1.75;

/** Hands' collision offset (m): about a finger's thickness, fills the gaps between fingers. */
const HAND_INFLATE = 0.012;
/**
 * Collision offset of the knees and the top of the shins (m): bent hard by a run, they are sharper
 * than on the standing body the field is made of, and went about 1 mm through trousers, between
 * the vertices of the cloth. Heights are counted down from the knee, in lengths of the shin: full
 * within `full` of `below`, faded out `fade` further. Not at the back, where the knee folds.
 */
const KNEE = { offset: 0.006, below: 0.13, full: 0.1, fade: 0.25 };
/**
 * Limbs that swing far from where they are in the standing pose (a runner's forearms and heels):
 * tested on their own against the cloth, see lib/sim/posedBody.ts.
 */
const LIMBS = ["lowerarm01.L", "lowerarm01.R", "wrist.L", "wrist.R", "lowerleg01.L", "lowerleg01.R", "foot.L", "foot.R"];
/** The bone of the pelvis, which the legs of trousers are tested against (lib/sim/posedBody.ts, Seated). */
const PELVIS = "spine05";
/**
 * How long the sewing of a garment with a collar takes (s), and the share of it kept for the collar,
 * sewn last. The body waits `settle` s more before it moves: until the cloth has come down and the
 * buttons are fastened (model.ts RELEASE, CLASP) — walked in before, a jersey shirt knotted its hem.
 */
const COLLAR_SEWING = { time: 1.7, last: 0.3, settle: 2 };
/** Room below the garment's starting position for it to fall into (m). */
const DEFAULT_FALL = 0.25;
/** Cell budget of the collision field: past it the grid gets coarser. */
const MAX_SDF_CELLS = 1.5e6;

/**
 * Collision field box: the garment's working volume (+ room to fall), clipped to
 * the body's own box (outside it nothing can be hit: the field reads "far"). Cell
 * size 1 cm, coarser if the volume is large (a long cape falls the body's height).
 */
function collisionBox(initial: Float32Array, body: Float32Array, fall: number) {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const bMin: [number, number, number] = [Infinity, Infinity, Infinity];
  const bMax: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < initial.length; i += 3)
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], initial[i + a] - 0.1);
      max[a] = Math.max(max[a], initial[i + a] + 0.1);
    }
  for (let i = 0; i < body.length; i += 3)
    for (let a = 0; a < 3; a++) {
      bMin[a] = Math.min(bMin[a], body[i + a] - 0.12);
      bMax[a] = Math.max(bMax[a], body[i + a] + 0.12);
    }
  min[1] -= fall;
  for (let a = 0; a < 3; a++) {
    min[a] = Math.max(min[a], bMin[a]);
    max[a] = Math.min(max[a], bMax[a]);
  }
  const volume = (max[0] - min[0]) * (max[1] - min[1]) * (max[2] - min[2]);
  const h = Math.max(0.01, Math.cbrt(volume / MAX_SDF_CELLS));
  return { min, max, h };
}

export interface PreparedGarment {
  mesh: GarmentMesh;
  /**
   * Positions before sewing, around the body as it stands (arms along the body: avatar/motion.ts
   * standingBody): where the simulation starts, in the pose the body collisions are solved in
   * (lib/sim/posedBody.ts) — the garment is sewn on the body as shown, and the collision field
   * is that very body.
   */
  initial: Float32Array;
  /** Collision field of the standing body. */
  sdf: BodySdf;
  params: ClothParams;
  model: ClothModel;
}

/**
 * Least friction on the floor of a thing that stands on it (ClothParams.floorGrip). Nothing
 * else holds it — a garment is held by the body —, and the solver's sweeps are not free of
 * torque where the cloth is taut: a cushion filled to 120 % in a slippery cloth (satin, 0.15)
 * turned on the plinth, 6° a second and for good (13° in a 40 g/m² cloth, 25 cm wide). 0.3
 * slows it, 0.5 stops it.
 */
const FLOOR_GRIP = 0.6;

/**
 * A collision field with nothing in it, for a thing that stands by itself: every point reads
 * "far" (BodySdf.sample outside its grid), and the solvers run as they are.
 */
const noBody = () => new BodySdf(new Float32Array(0), new Float32Array(0), [1e6, 1e6, 1e6], [1e6, 1e6, 1e6], 1);

/**
 * A thing that stands by itself (pattern/types.ts standsAlone), a cushion: laid over the
 * floor, with no body to collide with — the floor only —, and filled once sewn.
 */
function prepareAlone(req: Pick<DressRequest, "mode" | "pattern" | "torso" | "cloth">, spacing: number, mesh: GarmentMesh): PreparedGarment {
  const { mode, pattern, torso } = req;
  const initial = placeAlone(mesh, torso.floorY);
  orientAway(mesh, initial);
  const hints = pattern.sim ?? {};
  const params: ClothParams = {
    ...DEFAULT_CLOTH,
    substeps: SUBSTEPS[mode],
    selfInterval: SELF_INTERVAL[mode],
    selfIntervalHeld: SELF_INTERVAL_HELD[mode],
    selfLists: SELF_LISTS[mode],
    skinGap: skinGapFor(spacing),
    ...req.cloth,
    ...(hints.damping !== undefined && { damping: hints.damping }),
    ...(hints.duration !== undefined && { duration: hints.duration }),
    ...(hints.selfDelay !== undefined && { selfDelay: hints.selfDelay }),
    floorY: torso.floorY,
    stuffing: hints.stuffing ?? 0,
    floorGrip: FLOOR_GRIP,
  };
  return { mesh, initial, sdf: noBody(), params, model: buildClothModel(mesh, initial, params) };
}

/**
 * A dog's garment (pattern/types.ts onDog): put on the dog and sewn on it, the dog standing
 * still — the floor under its paws (y = 0 in its frame).
 */
function prepareOnDog(req: Pick<DressRequest, "mode" | "pattern" | "cloth" | "dog">, spacing: number, mesh: GarmentMesh): PreparedGarment {
  const { mode, pattern, dog } = req;
  if (!dog) throw new Error("Pas de chien pour ce vêtement.");
  const initial = placeOnDog(mesh, { ...dog.measures, ...pattern.dog }, dog.scales);
  placeBands(mesh, initial);
  const { min, max, h } = collisionBox(initial, dog.positions, pattern.sim?.fallRoom ?? DEFAULT_FALL);
  const sdf = new BodySdf(dog.positions, dog.normals, min, max, h, 0.05, undefined, undefined, [], dog.indices, (LARGEST_TRIANGLE * spacing) / 100);
  orientOutward(mesh, initial, sdf);
  const hints = pattern.sim ?? {};
  const params: ClothParams = {
    ...DEFAULT_CLOTH,
    substeps: SUBSTEPS[mode],
    selfInterval: SELF_INTERVAL[mode],
    selfIntervalHeld: SELF_INTERVAL_HELD[mode],
    selfLists: SELF_LISTS[mode],
    skinGap: skinGapFor(spacing),
    ...req.cloth,
    ...(hints.damping !== undefined && { damping: hints.damping }),
    ...(hints.duration !== undefined && { duration: hints.duration }),
    ...(hints.settleTime !== undefined && { settleTime: hints.settleTime }),
    floorY: 0,
  };
  return { mesh, initial, sdf, params, model: buildClothModel(mesh, initial, params) };
}

/** Inflation of each vertex of the standing body at the knees (KNEE). */
function kneeInflation(body: DressRequest["body"], stand: { positions: Float32Array; normals: Float32Array }): Float32Array {
  const { index, weight } = body.skin, out = new Float32Array(stand.positions.length / 3);
  for (const s of ["L", "R"]) {
    const knee = body.joints[`lowerleg01.${s}`], ankle = body.joints[`foot.${s}`];
    const bones = ["upperleg01", "lowerleg01"].map((l) => body.rig.labels.indexOf(`${l}.${s}`));
    if (!knee || !ankle) continue;
    const shin = Math.hypot(ankle[0] - knee[0], ankle[1] - knee[1], ankle[2] - knee[2]);
    for (let v = 0; v < out.length; v++) {
      const down = (knee[1] - stand.positions[3 * v + 1]) / shin;
      const t = Math.max(0, Math.abs(down - KNEE.below) - KNEE.full) / KNEE.fade;
      if (t >= 1) continue;
      let leg = 0;
      for (let k = 0; k < 4; k++) if (bones.includes(index[4 * v + k])) leg += weight[4 * v + k] / 255;
      out[v] += KNEE.offset * leg * (1 - t * t) ** 2 * Math.min(1, Math.max(0, 1 + 2 * stand.normals[3 * v + 2]));
    }
  }
  return out;
}

export function prepareGarment(req: Pick<DressRequest, "mode" | "pattern" | "body" | "torso" | "cloth" | "dog">): PreparedGarment {
  const { mode, pattern, body, torso } = req;
  const spacing = SPACING[mode] * (pattern.sim?.spacingScale ?? 1);
  const mesh = meshPattern(pattern, spacing);
  if (standsAlone(pattern.kind)) return prepareAlone(req, spacing, mesh);
  if (onDog(pattern.kind)) return prepareOnDog(req, spacing, mesh);
  // Everything from here on is about the body as it stands: the garment is placed around it,
  // and collides with it.
  const skeleton = new Skeleton(body.rig.labels, body.rig.parents, body.joints, body.positions, body.skin);
  const stand = standingBody(new Animator(skeleton), body, body.skin);
  const initial = placeGarment(mesh, stand, torso, pattern.kind, body.indices);
  const { min, max, h } = collisionBox(initial, stand.positions, pattern.sim?.fallRoom ?? DEFAULT_FALL);
  // Hands as mittens: fingers are thinner than a cloth triangle (see BodySdf).
  const hands = ["wrist.L", "wrist.R"].map((l) => body.rig.labels.indexOf(l)).filter((i) => i >= 0);
  const limbs = LIMBS.map((l) => body.rig.labels.indexOf(l)).filter((i) => i >= 0);
  const pelvis = body.rig.labels.indexOf(PELVIS);
  const sdf = new BodySdf(stand.positions, stand.normals, min, max, h, 0.05, body.skin, { joints: hands, offset: HAND_INFLATE, skin: kneeInflation(body, stand) }, limbs, body.indices, (LARGEST_TRIANGLE * spacing) / 100, pelvis);
  sdf.trunk = skeleton.trunk();
  seatGarment(mesh, initial, torso, sdf);
  orientOutward(mesh, initial, sdf);
  const hints = pattern.sim ?? {};
  const params: ClothParams = {
    ...DEFAULT_CLOTH,
    substeps: SUBSTEPS[mode],
    selfInterval: SELF_INTERVAL[mode],
    selfIntervalHeld: SELF_INTERVAL_HELD[mode],
    selfLists: SELF_LISTS[mode],
    skinGap: skinGapFor(spacing),
    ...req.cloth,
    ...(hints.damping !== undefined && { damping: hints.damping }),
    ...(hints.duration !== undefined && { duration: hints.duration }),
    ...(hints.crisp !== undefined && { crisp: hints.crisp }),
    ...(hints.settleTime !== undefined && { settleTime: hints.settleTime }),
    // A collar is sewn on its stand last, once the neckline has gone under it (model.ts LATE).
    ...(mesh.zones.includes("collar") && { sewTime: COLLAR_SEWING.time, sewLast: COLLAR_SEWING.last, settleTime: COLLAR_SEWING.settle }),
    floorY: torso.floorY,
    crotchY: torso.crotchY,
  };
  // Sleeves are laid beside the trunk, crossing nothing: kept so from the start, or they go into it as they are sewn.
  if (mesh.zones.some((z) => z === "armL" || z === "armR")) params.selfDelay = -params.sewTime;
  return { mesh, initial, sdf, params, model: buildClothModel(mesh, initial, params) };
}
