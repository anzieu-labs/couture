/**
 * WGSL kernels of the XPBD cloth solver. Same formulas as CpuClothSolver.
 * Positions are flat f32 arrays (3 per vertex) to avoid vec3 padding.
 * Each constraint kernel solves one colour: no two threads touch the same vertex.
 */

import { BELT, CLASP, LATE, PLINTH } from "../model";
import { COLLAR, TRUNK } from "../layers";
import { BEND, IMPACT_MARGIN, IMPACT_SPEED, OWN_LEG, PELVIS, POSE_TOLERANCE, FOOT_HEIGHT, SAME_PLACE } from "../posedBody";
import { LAYER, LAYER_FACING, LAYER_OVER, TRUNK_FACING, UNTANGLE_STEP, NEAR_MARGIN, SELF_CELLS_PER_AXIS, SELF_EE_LIST, SELF_LIST_BARY, SELF_LIST_EDGE_BARY, SELF_LIST_SCAN, SELF_VT_LIST } from "../selfCollision";
import { TETHER } from "../tether";

export const WORKGROUP = 64;

const common = /* wgsl */ `
// floorFriction: the cloth's friction on the floor (model.ts ClothParams.floorGrip).
struct Frame { h: f32, pad0: f32, friction: f32, offset: f32, halfThickness: f32, floorFriction: f32, pad1: f32, pad2: f32 }
// seamsFree: the seams may cross the body (model.ts SEAMS_FREE); damp: velocity kept over the substep;
// maxStep: the furthest a point goes in it (m; substepState's speedCap);
// worn: the garment is on (model.ts isWorn); back: share of the way to its drape it is taken, after a run (tether.ts backSpring); negative: in motion mode;
// slides: the cloth does not stick to what hits it (posedBody.ts);
// lastK: sewK for the seams sewn last (model.ts LATE); posed: the body is animated; bones: first vec4 of this substep's bone transforms.
struct Substep { gravity: f32, sewK: f32, seamsFree: u32, posed: u32, bones: u32, selfActive: u32, claspGoal: f32, lastK: f32, damp: f32, maxStep: f32, worn: u32, back: f32, slides: u32 }
struct Range { start: u32, count: u32, pad0: u32, pad1: u32 }

fn getP(i: u32) -> vec3f { return vec3f(pos[3u * i], pos[3u * i + 1u], pos[3u * i + 2u]); }
fn addP(i: u32, d: vec3f) {
  pos[3u * i] += d.x;
  pos[3u * i + 1u] += d.y;
  pos[3u * i + 2u] += d.z;
}
`;

export const integrateWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> pos: array<f32>;
@group(0) @binding(1) var<storage, read_write> prev: array<f32>;
@group(0) @binding(2) var<storage, read_write> vel: array<f32>;
@group(0) @binding(3) var<storage, read> invMass: array<f32>;
@group(1) @binding(0) var<uniform> frame: Frame;
@group(1) @binding(1) var<uniform> substep: Substep;
${common}
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= arrayLength(&invMass) || invMass[i] == 0.0) { return; }
  let o = 3u * i;
  vel[o + 1u] += substep.gravity * frame.h;
  for (var a = 0u; a < 3u; a++) {
    prev[o + a] = pos[o + a];
    pos[o + a] += vel[o + a] * substep.damp * frame.h;
  }
}`;

/**
 * The filling of a thing sewn shut (model.ts STUFFING; cloth.ts stuff, same formulas), in two
 * kernels before the integration. The first sums the volume the cloth encloses, triangle by
 * triangle, in billionths of a cubic metre (atomics are integers) — into this substep's own
 * cell, all of them cleared once a frame. The second turns it into a pressure and gathers,
 * vertex by vertex, what its triangles get of it: added to the velocity, as the weight is.
 */
const VOLUME_UNIT = "1e9";
// limit: the stiffness the filling may have per unit of enclosed volume (model.ts stuffingLimit);
// stiffness, weight, most: the filling's own (ClothParams.stuffingStiffness, stuffingWeight; stuffingMax).
const stuffStruct = "struct Stuff { origin: vec3f, fill: f32, cell: u32, limit: f32, stiffness: f32, weight: f32, floor: f32, most: f32, pad0: u32, pad1: u32 }";

export const stuffVolumeWGSL = /* wgsl */ `
${stuffStruct}
@group(0) @binding(0) var<storage, read> pos: array<f32>;
@group(0) @binding(1) var<storage, read> tris: array<u32>;
@group(0) @binding(2) var<storage, read_write> volume: array<atomic<i32>>;
@group(1) @binding(0) var<uniform> stuff: Stuff;
fn at(i: u32) -> vec3f { return vec3f(pos[3u * i], pos[3u * i + 1u], pos[3u * i + 2u]) - stuff.origin; }
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let t = 3u * id.x;
  if (t >= arrayLength(&tris) || stuff.fill <= 0.0) { return; }
  let six = dot(at(tris[t]), cross(at(tris[t + 1u]), at(tris[t + 2u])));
  atomicAdd(&volume[stuff.cell], i32(round(clamp(six / 6.0, -1.0, 1.0) * ${VOLUME_UNIT})));
}`;

export const stuffApplyWGSL = /* wgsl */ `
${stuffStruct}
struct Frame { h: f32, pad3: f32, friction: f32, offset: f32, halfThickness: f32, pad0: f32, pad1: f32, pad2: f32 }
@group(0) @binding(0) var<storage, read> pos: array<f32>;
@group(0) @binding(1) var<storage, read_write> vel: array<f32>;
@group(0) @binding(2) var<storage, read> invMass: array<f32>;
@group(0) @binding(3) var<storage, read> tris: array<u32>;
// The triangles round each vertex (model.ts StuffingModel): 3 × triangle + corner.
@group(0) @binding(4) var<storage, read> cornerStart: array<u32>;
@group(0) @binding(5) var<storage, read> corners: array<u32>;
@group(0) @binding(6) var<storage, read> volume: array<i32>;
@group(1) @binding(0) var<uniform> frame: Frame;
@group(1) @binding(1) var<uniform> stuff: Stuff;
fn at(i: u32) -> vec3f { return vec3f(pos[3u * i], pos[3u * i + 1u], pos[3u * i + 2u]); }
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= arrayLength(&invMass) || invMass[i] == 0.0 || stuff.fill <= 0.0) { return; }
  let enclosed = max(f32(volume[stuff.cell]) / ${VOLUME_UNIT}, 1e-6);
  // At the floor, and less by the filling's weight for every metre above.
  let a = at(i);
  let atFloor = clamp(min(stuff.stiffness, stuff.limit * enclosed) * (stuff.fill / enclosed - 1.0), 0.0, stuff.most);
  let pressure = atFloor - stuff.weight * (a.y - stuff.floor);
  if (pressure <= 0.0) { return; }
  // A third of each triangle's area times the pressure at the vertex: (b − a) × (c − a) is twice the area, along the normal.
  var n = vec3f(0.0);
  for (var k = cornerStart[i]; k < cornerStart[i + 1u]; k++) {
    let t = corners[k] / 3u;
    let c = corners[k] % 3u;
    n += cross(at(tris[3u * t + (c + 1u) % 3u]) - a, at(tris[3u * t + (c + 2u) % 3u]) - a);
  }
  let dv = n * (pressure / 6.0 * frame.h * invMass[i]);
  vel[3u * i] += dv.x;
  vel[3u * i + 1u] += dv.y;
  vel[3u * i + 2u] += dv.z;
}`;

/**
 * The cloth held by hand (lib/sim/grab.ts solveGrab, same formulas): one invocation gathers
 * the held point and pulls the patch towards the hand.
 */
export const grabWGSL = /* wgsl */ `
struct Held { index: u32, share: f32, gain: f32, pad: f32 }
struct Grab { goal: vec3f, count: u32, stiffness: f32, force: f32, mobility: f32, acceleration: f32 }
@group(0) @binding(0) var<storage, read_write> pos: array<f32>;
@group(0) @binding(1) var<storage, read> held: array<Held>;
@group(1) @binding(0) var<uniform> frame: Frame;
@group(1) @binding(1) var<uniform> grab: Grab;
${common}
@compute @workgroup_size(1)
fn main() {
  var c = vec3f(0.0);
  for (var k = 0u; k < grab.count; k++) { c += held[k].share * getP(held[k].index); }
  let d = grab.goal - c;
  let len = length(d);
  if (len < 1e-9) { return; }
  let h2 = frame.h * frame.h;
  // Implicit spring on the held point, capped.
  let force = min(min(grab.stiffness * len / (1.0 + grab.stiffness * h2 * grab.mobility), grab.force), grab.acceleration / grab.mobility);
  let s = force * h2 / len;
  for (var k = 0u; k < grab.count; k++) { addP(held[k].index, d * (s * held[k].gain)); }
}`;

export const resetWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> edgeLambda: array<f32>;
@group(0) @binding(1) var<storage, read_write> bendLambda: array<f32>;
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x < arrayLength(&edgeLambda)) { edgeLambda[id.x] = 0.0; }
  if (id.x < arrayLength(&bendLambda)) { bendLambda[id.x] = 0.0; }
}`;

export const stretchWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> pos: array<f32>;
@group(0) @binding(1) var<storage, read> invMass: array<f32>;
@group(0) @binding(2) var<storage, read> edges: array<u32>;
@group(0) @binding(3) var<storage, read> rest: array<f32>;
@group(0) @binding(4) var<storage, read> compliance: array<f32>;
@group(0) @binding(5) var<storage, read_write> lambda: array<f32>;
@group(1) @binding(0) var<uniform> frame: Frame;
@group(1) @binding(1) var<uniform> range: Range;
${common}
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= range.count) { return; }
  let c = range.start + id.x;
  let a = edges[2u * c];
  let b = edges[2u * c + 1u];
  let wa = invMass[a];
  let wb = invMass[b];
  let w = wa + wb;
  if (w == 0.0) { return; }
  let d = getP(a) - getP(b);
  let len = length(d);
  if (len < 1e-9) { return; }
  let alpha = compliance[c] / (frame.h * frame.h);
  let dl = (-(len - rest[c]) - alpha * lambda[c]) / (w + alpha);
  lambda[c] += dl;
  let s = d / len * dl;
  addP(a, s * wa);
  addP(b, -s * wb);
}`;

export const bendingWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> pos: array<f32>;
@group(0) @binding(1) var<storage, read> invMass: array<f32>;
@group(0) @binding(2) var<storage, read> idx: array<u32>;
@group(0) @binding(3) var<storage, read> K: array<f32>;
@group(0) @binding(4) var<storage, read> compliance: array<f32>;
@group(0) @binding(5) var<storage, read_write> lambda: array<f32>;
@group(1) @binding(0) var<uniform> frame: Frame;
@group(1) @binding(1) var<uniform> range: Range;
${common}
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= range.count) { return; }
  let c = range.start + id.x;
  let o = 4u * c;
  let v = vec4u(idx[o], idx[o + 1u], idx[o + 2u], idx[o + 3u]);
  let k = vec4f(K[o], K[o + 1u], K[o + 2u], K[o + 3u]);
  let w = vec4f(invMass[v.x], invMass[v.y], invMass[v.z], invMass[v.w]);
  let alpha = compliance[c] / (frame.h * frame.h);
  let denom = dot(w * k, k) + alpha;
  // Linear and separable per axis: C = Σ K_i x_i.
  let C = k.x * getP(v.x) + k.y * getP(v.y) + k.z * getP(v.z) + k.w * getP(v.w);
  let l = vec3f(lambda[3u * c], lambda[3u * c + 1u], lambda[3u * c + 2u]);
  let dl = (-C - alpha * l) / denom;
  lambda[3u * c] = l.x + dl.x;
  lambda[3u * c + 1u] = l.y + dl.y;
  lambda[3u * c + 2u] = l.z + dl.z;
  addP(v.x, dl * (w.x * k.x));
  addP(v.y, dl * (w.y * k.y));
  addP(v.z, dl * (w.z * k.z));
  addP(v.w, dl * (w.w * k.w));
}`;

export const seamsWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> pos: array<f32>;
@group(0) @binding(1) var<storage, read> invMass: array<f32>;
@group(0) @binding(2) var<storage, read> seams: array<u32>;
@group(0) @binding(3) var<storage, read> seamStart: array<f32>;
@group(1) @binding(0) var<uniform> substep: Substep;
@group(1) @binding(1) var<uniform> range: Range;
${common}
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= range.count) { return; }
  let s = range.start + id.x;
  let a = seams[2u * s];
  let b = seams[2u * s + 1u];
  if (a == b) { return; }
  let wa = invMass[a];
  let wb = invMass[b];
  let w = wa + wb;
  let d = getP(a) - getP(b);
  let len = length(d);
  // How far apart the two may be (model.ts pairGoal): a seam closes with sewK; a clasp (negative
  // start) once the garment is on, claspGoal being huge until then; a button through two layers
  // that lap leaves them CLASP.gap.
  let start = seamStart[s];
  let lapped = start <= -${CLASP.lapped}.0;
  let apart = -start - select(0.0, ${CLASP.lapped}.0, lapped);
  let seam = select(start * substep.sewK, (start - ${LATE}.0) * substep.lastK, start >= ${LATE}.0);
  let goal = select(seam, max(select(0.0, ${CLASP.gap}, lapped), min(substep.claspGoal, apart)), start < 0.0);
  if (len <= goal || len < 1e-9 || w == 0.0) { return; }
  let f = (len - goal) / (len * w);
  addP(a, -d * (f * wa));
  addP(b, d * (f * wb));
}`;

/**
 * Bands (model.ts BandModel): one invocation per band — a few hundred vertices at most. A
 * band longer than its rest length is scaled down about its centre of mass.
 */
export const bandsWGSL = /* wgsl */ `
struct Band { segment: u32, segments: u32, vertex: u32, vertices: u32 }
@group(0) @binding(0) var<storage, read_write> pos: array<f32>;
@group(0) @binding(1) var<storage, read> invMass: array<f32>;
@group(0) @binding(2) var<storage, read> bands: array<Band>;
@group(0) @binding(3) var<storage, read> rest: array<f32>;
@group(0) @binding(4) var<storage, read> segments: array<u32>;
@group(0) @binding(5) var<storage, read> vertices: array<u32>;
${common}
@compute @workgroup_size(1)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let b = id.x;
  if (b >= arrayLength(&rest)) { return; }
  let band = bands[b];
  if (band.segments == 0u) {
    // A belt (model.ts BELT): the way round its vertices, seen from above — the outermost one of
    // each direction about their centre; longer than the belt, they are drawn level towards it.
    var c = vec2f(0.0);
    var m = 0.0;
    for (var k = 0u; k < band.vertices; k++) {
      let v = vertices[band.vertex + k];
      let w = invMass[v];
      if (w == 0.0) { continue; }
      c += getP(v).xz / w;
      m += 1.0 / w;
    }
    if (m == 0.0) { return; }
    c /= m;
    var far: array<f32, ${BELT.sectors}>;
    var at: array<u32, ${BELT.sectors}>;
    for (var s = 0u; s < ${BELT.sectors}u; s++) { far[s] = -1.0; }
    for (var k = 0u; k < band.vertices; k++) {
      let v = vertices[band.vertex + k];
      let d = getP(v).xz - c;
      let s = min(${BELT.sectors - 1}u, u32((atan2(d.y, d.x) + ${Math.PI}) / ${2 * Math.PI} * ${BELT.sectors}.0));
      let r = dot(d, d);
      if (r > far[s]) {
        far[s] = r;
        at[s] = v;
      }
    }
    var round = 0.0;
    var first = vec2f(0.0);
    var last = vec2f(0.0);
    var any = false;
    for (var s = 0u; s < ${BELT.sectors}u; s++) {
      if (far[s] < 0.0) { continue; }
      let p = getP(at[s]).xz;
      if (any) { round += distance(p, last); } else { first = p; }
      last = p;
      any = true;
    }
    round += distance(first, last);
    if (!any || round <= rest[b]) { return; }
    let k = rest[b] / round;
    for (var i = 0u; i < band.vertices; i++) {
      let v = vertices[band.vertex + i];
      if (invMass[v] == 0.0) { continue; }
      let p = c + (getP(v).xz - c) * k;
      pos[3u * v] = p.x;
      pos[3u * v + 2u] = p.y;
    }
    return;
  }
  var total = 0.0;
  for (var k = 0u; k < band.segments; k++) {
    let o = 2u * (band.segment + k);
    total += distance(getP(segments[o]), getP(segments[o + 1u]));
  }
  // A band does not push: the fabric may gather along it.
  if (total <= rest[b]) { return; }
  var centre = vec3f(0.0);
  var mass = 0.0;
  for (var k = 0u; k < band.vertices; k++) {
    let v = vertices[band.vertex + k];
    let w = invMass[v];
    if (w == 0.0) { continue; }
    centre += getP(v) / w;
    mass += 1.0 / w;
  }
  if (mass == 0.0) { return; }
  centre /= mass;
  let scale = rest[b] / total;
  for (var k = 0u; k < band.vertices; k++) {
    let v = vertices[band.vertex + k];
    if (invMass[v] == 0.0) { continue; }
    let p = centre + (getP(v) - centre) * scale;
    pos[3u * v] = p.x;
    pos[3u * v + 1u] = p.y;
    pos[3u * v + 2u] = p.z;
  }
}`;

/**
 * Skin field: the bone transform of the body at a rest-space point (expects the bindings skin,
 * bones and the uniforms grid, substep).
 */
const skinFieldWGSL = /* wgsl */ `
// floor: height of the floor under the feet, the top of the plinth (model.ts PLINTH); very low: none.
struct Grid { min: vec3f, h: f32, dims: vec3u, floor: f32, crotch: f32 }
/** 3×4 affine transform, one row per vector. */
struct Affine { r0: vec4f, r1: vec4f, r2: vec4f }

// Blended bone transform at a rest-space point: skin influences of the grid,
// trilinearly interpolated (see lib/sim/posedBody.ts).
fn blendAt(q: vec3f) -> Affine {
  let f = clamp((q - grid.min) / grid.h, vec3f(0.0), vec3f(grid.dims - vec3u(1u)) - vec3f(0.001));
  let c = vec3u(floor(f));
  let t = f - floor(f);
  var a = Affine(vec4f(0.0), vec4f(0.0), vec4f(0.0));
  for (var corner = 0u; corner < 8u; corner++) {
    let o = vec3u(corner & 1u, (corner >> 1u) & 1u, corner >> 2u);
    let s = select(1.0 - t, t, o == vec3u(1u));
    let cw = s.x * s.y * s.z;
    if (cw == 0.0) { continue; }
    let cc = c + o;
    let idx = cc.x + grid.dims.x * (cc.y + grid.dims.y * cc.z);
    let ids = skin[2u * idx];
    let ws = unpack4x8unorm(skin[2u * idx + 1u]) * cw;
    for (var n = 0u; n < 4u; n++) {
      let w = ws[n];
      if (w == 0.0) { continue; }
      let b = substep.bones + 3u * ((ids >> (8u * n)) & 0xffu);
      a.r0 += w * bones[b];
      a.r1 += w * bones[b + 1u];
      a.r2 += w * bones[b + 2u];
    }
  }
  return a;
}

fn applyAffine(a: Affine, q: vec3f) -> vec3f {
  let h = vec4f(q, 1.0);
  return vec3f(dot(a.r0, h), dot(a.r1, h), dot(a.r2, h));
}

fn applyInverse(a: Affine, p: vec3f) -> vec3f {
  let d = p - vec3f(a.r0.w, a.r1.w, a.r2.w);
  let c0 = cross(a.r1.xyz, a.r2.xyz);
  let c1 = cross(a.r2.xyz, a.r0.xyz);
  let c2 = cross(a.r0.xyz, a.r1.xyz);
  let det = dot(a.r0.xyz, c0);
  return select(vec3f(0.0), (c0 * d.x + c1 * d.y + c2 * d.z) / det, det != 0.0);
}
`;

/**
 * Motion mode (lib/sim/tether.ts): each vertex kept within its reach of its support, where
 * the bones take it; or, once the run is over (substep.back), taken back to where it hung when
 * bound. tether: per vertex, TETHER_STRIDE.
 */
export const tetherWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> pos: array<f32>;
@group(0) @binding(1) var<storage, read> tether: array<vec4u>;
@group(0) @binding(2) var<storage, read> skin: array<u32>;
@group(0) @binding(3) var<storage, read> bones: array<vec4f>;
@group(1) @binding(0) var<uniform> substep: Substep;
@group(1) @binding(1) var<uniform> grid: Grid;
${common}
${skinFieldWGSL}
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (3u * i + 2u >= arrayLength(&tether)) { return; }
  let bound = bitcast<vec4f>(tether[3u * i]);
  if (bound.w < 0.0) { return; }
  if (substep.back != 0.0) {
    var place = bitcast<vec4f>(tether[3u * i + 1u]).xyz;
    if (substep.posed != 0u) {
      let carriers = tether[3u * i + 2u];
      let w = unpack4x8unorm(carriers.y);
      var a = Affine(vec4f(0.0), vec4f(0.0), vec4f(0.0));
      for (var n = 0u; n < 4u; n++) {
        let b = substep.bones + 3u * ((carriers.x >> (8u * n)) & 0xffu);
        a.r0 += w[n] * bones[b];
        a.r1 += w[n] * bones[b + 1u];
        a.r2 += w[n] * bones[b + 2u];
      }
      place = applyAffine(a, place);
    }
    let way = place - getP(i);
    // A spring that pulls no harder than TETHER.give away while running, TETHER.haul afterwards.
    addP(i, way * abs(substep.back) * min(1.0, select(${TETHER.haul}, ${TETHER.give}, substep.back < 0.0) / max(length(way), 1e-6)));
    if (substep.back > 0.0) { return; }
  }
  var anchor = bound.xyz;
  if (substep.posed != 0u) { anchor = applyAffine(blendAt(bound.xyz), bound.xyz); }
  let off = getP(i) - anchor;
  let d = length(off);
  if (d <= bound.w) { return; }
  let p = anchor + off * (bound.w / d);
  pos[3u * i] = p.x;
  pos[3u * i + 1u] = p.y;
  pos[3u * i + 2u] = p.z;
}`;

/**
 * Body field shared by the contact kernels: distance grid, skin influences, bone transforms
 * (expects the bindings sdf, skin, bones and the uniforms grid, substep).
 */
const bodyFieldWGSL = /* wgsl */ `
${skinFieldWGSL}
fn cell(i: u32, j: u32, k: u32) -> f32 { return sdf[i + grid.dims.x * (j + grid.dims.y * k)]; }

fn sampleSdf(p: vec3f) -> f32 {
  let f = (p - grid.min) / grid.h;
  let c = floor(f);
  if (any(c < vec3f(0.0)) || any(c >= vec3f(grid.dims - vec3u(1u)))) { return 1.0; }
  let t = f - c;
  let i = u32(c.x);
  let j = u32(c.y);
  let k = u32(c.z);
  let c00 = mix(cell(i, j, k), cell(i + 1u, j, k), t.x);
  let c10 = mix(cell(i, j + 1u, k), cell(i + 1u, j + 1u, k), t.x);
  let c01 = mix(cell(i, j, k + 1u), cell(i + 1u, j, k + 1u), t.x);
  let c11 = mix(cell(i, j + 1u, k + 1u), cell(i + 1u, j + 1u, k + 1u), t.x);
  return mix(mix(c00, c10, t.y), mix(c01, c11, t.y), t.z);
}

// Unit outward direction (normalized gradient of the distance).
fn sdfGradient(q: vec3f) -> vec3f {
  let e = grid.h * 0.5;
  let g = vec3f(
    sampleSdf(q + vec3f(e, 0.0, 0.0)) - sampleSdf(q - vec3f(e, 0.0, 0.0)),
    sampleSdf(q + vec3f(0.0, e, 0.0)) - sampleSdf(q - vec3f(0.0, e, 0.0)),
    sampleSdf(q + vec3f(0.0, 0.0, e)) - sampleSdf(q - vec3f(0.0, 0.0, e)),
  );
  let gl = length(g);
  return select(vec3f(0.0, 1.0, 0.0), g / gl, gl > 0.0);
}

fn getR(i: u32) -> vec3f { return vec3f(restPos[3u * i], restPos[3u * i + 1u], restPos[3u * i + 2u]); }
`;

export const contactsWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> pos: array<f32>;
@group(0) @binding(1) var<storage, read> onSeam: array<u32>;
@group(0) @binding(2) var<storage, read> sdf: array<f32>;
@group(0) @binding(3) var<storage, read_write> restPos: array<f32>;
@group(0) @binding(4) var<storage, read> skin: array<u32>;
@group(0) @binding(5) var<storage, read> bones: array<vec4f>;
@group(0) @binding(6) var<storage, read> prev: array<f32>;
// Limbs tested on their own (SdfGrid.limbs): a capsule — one end of its axis and its radius,
// then the other end and the bone index.
@group(0) @binding(7) var<storage, read> limbs: array<vec4f>;
@group(1) @binding(0) var<uniform> frame: Frame;
@group(1) @binding(1) var<uniform> substep: Substep;
@group(1) @binding(2) var<uniform> grid: Grid;
${common}
${bodyFieldWGSL}


// Squared distance from p to the segment a → b.
fn toSegment2(p: vec3f, a: vec3f, b: vec3f) -> f32 {
  let e = b - a;
  let t = clamp(dot(p - a, e) / max(dot(e, e), 1e-12), 0.0, 1.0);
  let d = p - a - t * e;
  return dot(d, d);
}

// Below the crotch, a rest-space point kept on its own side of the mid-plane (posedBody.ts onOwnLeg).
fn onOwnLeg(q: vec3f, side: f32, least: f32) -> vec3f {
  if (side == 0.0 || q.y > grid.crotch) { return q; }
  return vec3f(side * max(side * q.x, least), q.y, q.z);
}

// Taken back to its drape, the cloth goes through the feet (posedBody.ts FOOT_HEIGHT).
fn letsBy(l: u32) -> bool {
  return substep.back > 0.0 && max(limbs[2u * l].y, limbs[2u * l + 1u].y) < grid.floor + ${FOOT_HEIGHT};
}

// Body contacts, in rest space when the body is animated: restPos holds the
// rest-space position of the previous substep, so friction acts on the motion
// relative to the skin.
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= arrayLength(&onSeam)) { return; }
  let r = getR(i);
  let p0 = getP(i);
  var p = p0;
  var q = p0;
  var a: Affine;
  var consistent = true;
  var held = false;
  // The leg a leg of trousers goes round (posedBody.ts).
  let side = select(select(0.0, -1.0, (onSeam[i] & 8u) != 0u), 1.0, (onSeam[i] & 4u) != 0u);
  let posed = substep.posed != 0u;
  if (posed) {
    // Fixed point: weights at the previous rest position, then at the first estimate.
    let q0 = applyInverse(blendAt(onOwnLeg(r, side, ${OWN_LEG})), p0);
    a = blendAt(onOwnLeg(q0, side, ${OWN_LEG}));
    q = applyInverse(a, p0);
    // a·q0 should land back on p (see posedBody.ts): else free space, no contact.
    let e = applyAffine(a, q0) - p0;
    consistent = dot(e, e) < ${POSE_TOLERANCE * POSE_TOLERANCE};
    if (!consistent && side != 0.0) {
      // A sharp bend (posedBody.ts): the iteration again, eased.
      var start = r;
      for (var n = 0; n <= ${BEND.steps} && !consistent; n++) {
        a = blendAt(onOwnLeg(start, side, ${OWN_LEG}));
        q = applyInverse(a, p0);
        let off = applyAffine(a, start) - p0;
        consistent = dot(off, off) < ${POSE_TOLERANCE * POSE_TOLERANCE};
        start += (q - start) * ${BEND.share};
      }
      if (!consistent) {
        held = true;
        q = r;
        a = blendAt(onOwnLeg(r, side, ${OWN_LEG}));
        p = mix(p0, applyAffine(a, r), ${BEND.hold} * clamp(2.0 - sampleSdf(r) / ${BEND.near}, 0.0, 1.0));
      }
    }
  }
  // Seam vertices may cross the body while the seams are being closed.
  let free = substep.seamsFree != 0u && (onSeam[i] & 1u) != 0u;
  var through = false;
  if (posed && substep.back > 0.0) {
    for (var l = 0u; l < arrayLength(&limbs) / 2u; l++) {
      let capsule = limbs[2u * l];
      if (letsBy(l) && toSegment2(q, capsule.xyz, limbs[2u * l + 1u].xyz) <= capsule.w * capsule.w) { through = true; }
    }
  }
  let own = onOwnLeg(q, side, 0.0);
  let d = select(sampleSdf(own) + abs(own.x - q.x), 1e9, !consistent || free || through);
  // Impact: cloth moving fast relative to the skin of a limb (posedBody.ts) — 0: none, 1: full.
  // The skin offset then grows with that speed.
  let rel = distance(q, r);
  var impact = 0.0;
  if (posed && (onSeam[i] & 2u) == 0u && rel > ${IMPACT_SPEED.from.toFixed(2)} * frame.h) {
    for (var l = 0u; l < arrayLength(&limbs) / 2u; l++) {
      let capsule = limbs[2u * l];
      if (capsule.w > 0.0 && toSegment2(q, capsule.xyz, limbs[2u * l + 1u].xyz) <= capsule.w * capsule.w) {
        impact = smoothstep(${IMPACT_SPEED.from.toFixed(2)}, ${IMPACT_SPEED.to.toFixed(2)}, rel / frame.h);
        break;
      }
    }
  }
  let margin = frame.offset + impact * min(${IMPACT_MARGIN.max}, ${IMPACT_MARGIN.time} / frame.h * rel);
  // The margin stops the cloth where it comes in. Cloth already nearer is pushed back out to it
  // by skin that moves fast itself — a runner's forearm —, else only kept from coming nearer
  // still (posedBody.ts IMPACT_MARGIN).
  var before = 1e9;
  var offset = frame.offset;
  if (impact > 0.0) {
    before = sampleSdf(r);
    // The skin's own motion over the substep: the cloth's, less its motion relative to the skin.
    let start = vec3f(prev[3u * i], prev[3u * i + 1u], prev[3u * i + 2u]);
    let skin = length(p0 - start - (applyAffine(a, q) - applyAffine(a, r))) / frame.h;
    let held = max(frame.offset, min(margin, before));
    offset = mix(held, margin, smoothstep(${IMPACT_SPEED.from.toFixed(2)}, ${IMPACT_SPEED.to.toFixed(2)}, skin));
  }
  if (posed && !free && d >= offset) {
    // No contact where the vertex comes from: a limb swung far from its rest place may still be
    // going through it (posedBody.ts). The deepest one pushes it out, and the vertex is followed
    // on that limb from now on.
    var deepest = offset;
    var hit = vec3f(0.0);
    var hitA: Affine;
    var other = false;
    for (var l = 0u; l < arrayLength(&limbs) / 2u; l++) {
      if (letsBy(l)) { continue; }
      let capsule = limbs[2u * l];
      let tip = limbs[2u * l + 1u];
      // The pelvis: for the legs of trousers only (posedBody.ts, Seated).
      let pelvis = capsule.w < 0.0;
      if (select(held, side == 0.0, pelvis)) { continue; }
      let bi = substep.bones + 3u * u32(tip.w);
      let bone = Affine(bones[bi], bones[bi + 1u], bones[bi + 2u]);
      // The capsule as posed (the limb's bone is rigid): a cheap first test.
      if (toSegment2(p0, applyAffine(bone, capsule.xyz), applyAffine(bone, tip.xyz)) > capsule.w * capsule.w) { continue; }
      var ql = applyInverse(bone, p0);
      // Its skin is blended with the thighs': the iteration, from the bone's own preimage.
      if (pelvis) {
        for (var n = 0; n < ${PELVIS.steps}; n++) { ql = applyInverse(blendAt(ql), p0); }
      }
      // Where the vertex already lies: its own preimage knows better (posedBody.ts SAME_PLACE).
      if (consistent && distance(ql, q) < ${SAME_PLACE}) { continue; }
      let dl = sampleSdf(ql);
      if (dl >= deepest) { continue; }
      let al = blendAt(ql);
      let el = applyAffine(al, ql) - p0;
      if (dot(el, el) >= select(${POSE_TOLERANCE * POSE_TOLERANCE}, ${PELVIS.tolerance * PELVIS.tolerance}, pelvis)) { continue; }
      deepest = dl;
      hit = ql;
      hitA = al;
      other = !pelvis && side * capsule.x < 0.0;
    }
    if (deepest < offset) {
      q = hit + sdfGradient(hit) * (offset - deepest);
      p = applyAffine(hitA, q);
      // Pushed out by the other leg, the cloth is still followed on its own.
      if (other) { q = applyInverse(a, p); }
    }
  }
  if (d < offset) {
    // Where the vertex entered the body, on its way from where it was against the skin.
    let path = q - r;
    var stick = 0.0;
    var entry = q;
    if (impact > 0.0 && before >= offset) {
      var lo = 0.0;
      var hi = 1.0;
      for (var it = 0; it < 5; it++) {
        let mid = 0.5 * (lo + hi);
        if (sampleSdf(r + path * mid) >= offset) { lo = mid; } else { hi = mid; }
      }
      entry = r + path * lo;
      stick = select(impact, 0.0, substep.slides != 0u);
    }
    let g = sdfGradient(own);
    let push = offset - d;
    q += g * push;
    // Coulomb friction (Macklin et al. 2014), proportional to the contact push:
    // static below μ·push of tangential motion, kinetic above.
    let m = q - r;
    let t = m - dot(m, g) * g;
    let lt = length(t);
    let limit = frame.friction * push;
    q -= t * select(limit / lt, 1.0, lt <= limit);
    // Hit at speed: the vertex stays where it was hit instead of sliding round the limb (posedBody.ts).
    q = mix(q, entry, stick);
    p = select(q, applyAffine(a, q), posed);
  }
  restPos[3u * i] = q.x;
  restPos[3u * i + 1u] = q.y;
  restPos[3u * i + 2u] = q.z;
  // The floor (world space: it does not move with the body): the plinth, a cylinder standing on
  // the ground. A vertex inside it leaves by the nearest face, its top or its side (cloth.ts
  // solveContacts); same Coulomb friction, against the motion since the start of the substep.
  let half = frame.halfThickness;
  let up = grid.floor + half - p.y;
  let rad = length(p.xz);
  let out = ${PLINTH.radius} + half - rad;
  var n = vec3f(0.0);
  var depth = 0.0;
  if (up > 0.0 && out > 0.0) {
    if (up <= out || rad < 1e-6) {
      n = vec3f(0.0, 1.0, 0.0);
      depth = up;
    } else {
      n = vec3f(p.x / rad, 0.0, p.z / rad);
      depth = out;
    }
  } else {
    let ground = grid.floor - ${PLINTH.height} + half - p.y;
    if (ground > 0.0) {
      n = vec3f(0.0, 1.0, 0.0);
      depth = ground;
    }
  }
  if (depth > 0.0) {
    p += n * depth;
    let m = p - vec3f(prev[3u * i], prev[3u * i + 1u], prev[3u * i + 2u]);
    let t = m - dot(m, n) * n;
    let lt = length(t);
    let limit = frame.floorFriction * depth;
    p -= t * select(limit / lt, 1.0, lt <= limit);
  }
  pos[3u * i] = p.x;
  pos[3u * i + 1u] = p.y;
  pos[3u * i + 2u] = p.z;
}`;

export const velocityWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> pos: array<f32>;
@group(0) @binding(1) var<storage, read> prev: array<f32>;
@group(0) @binding(2) var<storage, read_write> vel: array<f32>;
@group(1) @binding(0) var<uniform> frame: Frame;
@group(1) @binding(1) var<uniform> substep: Substep;
${common}
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let o = 3u * id.x;
  if (o >= arrayLength(&vel)) { return; }
  let before = vec3f(prev[o], prev[o + 1u], prev[o + 2u]);
  var d = getP(id.x) - before;
  // No faster than the substep's cap (model.ts SEW_SPEED, RELEASE).
  let l = length(d);
  if (l > substep.maxStep) {
    d *= substep.maxStep / l;
    pos[o] = before.x + d.x;
    pos[o + 1u] = before.y + d.y;
    pos[o + 2u] = before.z + d.z;
  }
  vel[o] = d.x / frame.h;
  vel[o + 1u] = d.y / frame.h;
  vel[o + 2u] = d.z / frame.h;
}`;

/**
 * How far each vertex has gone since the last measurement — sum and max, in hundredths of a
 * millimetre — and where it is now, for the next one: to detect when the cloth is at rest.
 * Not the solver's velocities: a cloth lying still on the body trembles by a few hundredths of
 * a millimetre a substep, 70 mm/s on average, and goes nowhere.
 */
export const motionWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> pos: array<f32>;
@group(0) @binding(1) var<storage, read_write> seen: array<f32>;
@group(0) @binding(2) var<storage, read_write> motion: array<atomic<u32>>;
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = 3u * id.x;
  if (i >= arrayLength(&pos)) { return; }
  let p = vec3f(pos[i], pos[i + 1u], pos[i + 2u]);
  let gone = u32(min(distance(p, vec3f(seen[i], seen[i + 1u], seen[i + 2u])) * 1e5 + 0.5, 1e5));
  seen[i] = p.x; seen[i + 1u] = p.y; seen[i + 2u] = p.z;
  atomicAdd(&motion[0], gone);
  atomicMax(&motion[1], gone);
}`;

// --- Self-collisions (see lib/sim/selfCollision.ts) ---------------------------------
// Once per frame: the hash tables (2 words per bucket, [count, start]; entries: primitive ids
// sorted by bucket), then the candidate lists — vtList: SELF_VT_LIST triangles per vertex,
// eeList: SELF_EE_LIST edges per edge, vtCount / eeCount: how many (vtCount: in its low 16
// bits; bit 16: the vertex is about to be near another layer, its edges get a list). At each
// pass: the lists only.
// tangle (untangle.ts, layers.ts): per vertex a direction (xyz) and a label (w; < 0: released, 0: none).

const substepStruct = "struct Substep { gravity: f32, sewK: f32, seamsFree: u32, posed: u32, bones: u32, selfActive: u32, claspGoal: f32, lastK: f32, damp: f32, maxStep: f32, worn: u32, pad1: f32 }";

const selfCommon = /* wgsl */ `
// The margins of the lists are the per-frame ones (a model with SelfCollisionModel.perFrame).
// triCell, edgeCell, edgeGrow: the grids the lists are made from (selfCollision.ts listTriCell, listEdgeCell, listEdgeGrow).
struct SelfParams { triCell: f32, edgeCell: f32, distance: f32, reach: f32, edgeGrow: f32, mask: u32, listReach: f32, listEdgeReach: f32 }
fn bucketOf(p: vec3f, cell: f32) -> u32 {
  let u = bitcast<vec3u>(vec3i(floor(p / cell)));
  return ((u.x * 73856093u) ^ (u.y * 19349663u) ^ (u.z * 83492791u)) & params.mask;
}
fn bucketOfCell(c: vec3i) -> u32 {
  let u = bitcast<vec3u>(c);
  return ((u.x * 73856093u) ^ (u.y * 19349663u) ^ (u.z * 83492791u)) & params.mask;
}
fn getP(i: u32) -> vec3f { return vec3f(pos[3u * i], pos[3u * i + 1u], pos[3u * i + 2u]); }
`;

/** Side to keep along n (selfCollision.ts pairSide). */
const pairSideWGSL = /* wgsl */ `
fn pairSide(ta: vec4f, tb: vec4f, n: vec3f, snap: f32) -> f32 {
  if (ta.w == tb.w) { return snap; }
  let o = select(-dot(tb.xyz, n), dot(ta.xyz, n), ta.w > tb.w);
  let facing = select(${LAYER_FACING}, ${TRUNK_FACING}, max(ta.w, tb.w) == ${LAYER + TRUNK}.0);
  return select(select(snap, -1.0, o < -facing), 1.0, o > facing);
}
/** Share of a correction that goes to the first of two elements (selfCollision.ts pairShare). */
fn pairShare(a: f32, b: f32) -> f32 {
  if (a == b || max(a, b) < ${LAYER_OVER}.0) { return 0.5; }
  return select(0.0, 1.0, a > b);
}
fn getS(i: u32) -> vec3f { return vec3f(snapshot[3u * i], snapshot[3u * i + 1u], snapshot[3u * i + 2u]); }
`;

export const selfClearWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> table: array<u32>;
@group(1) @binding(0) var<uniform> substep: Substep;
${substepStruct}
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (substep.selfActive == 0u || id.x >= arrayLength(&table)) { return; }
  table[id.x] = 0u;
}`;

/**
 * Counts (fill = false) or stores (fill = true) the (primitive, cell) pairs per
 * bucket; primitives are triangles (arity 3, box grown by listReach) or edges
 * (arity 2, grown by edgeGrow; stored as 4 words: a, b, canon a, canon b).
 */
/** Edges are hashed only where a vertex is about to be near another layer. */
const nearEdgeGuard = "if ((vtCount[prims[4u * p]] | vtCount[prims[4u * p + 1u]]) < 65536u) { return; }";

const selfBinWGSL = (fill: boolean, arity: 2 | 3) => {
  const stride = arity === 3 ? 3 : 4;
  return /* wgsl */ `
@group(0) @binding(0) var<storage, read> pos: array<f32>;
@group(0) @binding(1) var<storage, read> prims: array<u32>;
@group(0) @binding(2) var<storage, read_write> table: array<atomic<u32>>;
@group(0) @binding(3) var<storage, read_write> entries: array<u32>;
${arity === 2 ? "@group(0) @binding(4) var<storage, read> vtCount: array<u32>;" : ""}
@group(1) @binding(0) var<uniform> substep: Substep;
@group(1) @binding(1) var<uniform> params: SelfParams;
${substepStruct}
${selfCommon}
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = id.x;
  if (substep.selfActive == 0u || p >= arrayLength(&prims) / ${stride}u) { return; }
  ${arity === 2 ? nearEdgeGuard : ""}
  ${fill ? "" : "_ = &entries; // same bind group layout as the fill"}
  var lo = getP(prims[${stride}u * p]);
  var hi = lo;
  for (var k = 1u; k < ${arity}u; k++) {
    let q = getP(prims[${stride}u * p + k]);
    lo = min(lo, q);
    hi = max(hi, q);
  }
  let cell = ${arity === 3 ? "params.triCell" : "params.edgeCell"};
  let grow = ${arity === 3 ? "params.listReach" : "params.edgeGrow"};
  let c0 = vec3i(floor((lo - grow) / cell));
  let c1 = min(c0 + vec3i(${SELF_CELLS_PER_AXIS - 1}), vec3i(floor((hi + grow) / cell)));
  for (var x = c0.x; x <= c1.x; x++) {
    for (var y = c0.y; y <= c1.y; y++) {
      for (var z = c0.z; z <= c1.z; z++) {
        let b = bucketOfCell(vec3i(x, y, z));
        let slot = atomicAdd(&table[2u * b], 1u);
        ${fill ? "entries[atomicLoad(&table[2u * b + 1u]) + slot] = p;" : ""}
      }
    }
  }
}`;
};
export const selfCountTriWGSL = selfBinWGSL(false, 3);
export const selfFillTriWGSL = selfBinWGSL(true, 3);
export const selfCountEdgeWGSL = selfBinWGSL(false, 2);
export const selfFillEdgeWGSL = selfBinWGSL(true, 2);

/** Exclusive prefix sum of the bucket counts (one workgroup), counts reset for the fill. */
export const selfScanWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> table: array<u32>;
@group(1) @binding(0) var<uniform> substep: Substep;
${substepStruct}
var<workgroup> partial: array<u32, 256>;
@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) t: u32) {
  if (substep.selfActive == 0u) { return; }
  let n = arrayLength(&table) / 2u;
  let per = (n + 255u) / 256u;
  let b0 = t * per;
  let b1 = min(b0 + per, n);
  var sum = 0u;
  for (var b = b0; b < b1; b++) { sum += table[2u * b]; }
  partial[t] = sum;
  workgroupBarrier();
  for (var o = 1u; o < 256u; o = o * 2u) {
    var v = 0u;
    if (t >= o) { v = partial[t - o]; }
    workgroupBarrier();
    partial[t] += v;
    workgroupBarrier();
  }
  var run = 0u;
  if (t > 0u) { run = partial[t - 1u]; }
  for (var b = b0; b < b1; b++) {
    table[2u * b + 1u] = run;
    run += table[2u * b];
    table[2u * b] = 0u;
  }
}`;

const closestSegmentsWGSL = /* wgsl */ `
// Closest points of segments p1 + s d1 and p2 + t d2 (Ericson 5.1.9): (s, t).
fn closestSegments(p1: vec3f, d1: vec3f, p2: vec3f, d2: vec3f) -> vec2f {
  let r = p1 - p2;
  let a = dot(d1, d1);
  let e = dot(d2, d2);
  let f = dot(d2, r);
  let c = dot(d1, r);
  let b = dot(d1, d2);
  let den = a * e - b * b;
  var s = select(0.0, clamp((b * f - c * e) / den, 0.0, 1.0), den > 1e-14);
  var t = (b * s + f) / e;
  if (t < 0.0) {
    t = 0.0;
    s = clamp(-c / a, 0.0, 1.0);
  } else if (t > 1.0) {
    t = 1.0;
    s = clamp((b - c) / a, 0.0, 1.0);
  }
  return vec2f(s, t);
}
`;

/** The triangles each vertex may come to face during the frame (selfCollision.ts listTriangles). */
export const selfListTriWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> pos: array<f32>;
@group(0) @binding(1) var<storage, read> tris: array<u32>;
@group(0) @binding(2) var<storage, read> canon: array<u32>;
@group(0) @binding(3) var<storage, read> table: array<u32>;
@group(0) @binding(4) var<storage, read> entries: array<u32>;
@group(0) @binding(5) var<storage, read_write> vtList: array<u32>;
@group(0) @binding(6) var<storage, read_write> vtCount: array<u32>;
@group(0) @binding(7) var<storage, read> tangle: array<vec4f>;
@group(1) @binding(0) var<uniform> substep: Substep;
@group(1) @binding(1) var<uniform> params: SelfParams;
${substepStruct}
${selfCommon}
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let v = id.x;
  if (substep.selfActive == 0u || v >= arrayLength(&canon)) { return; }
  let p = getP(v);
  let b = bucketOf(p, params.triCell);
  let cv = canon[v];
  var count = 0u;
  var soon = false;
  let start = table[2u * b + 1u];
  // Nothing listed for what is released around an open crossing contour: no contact there.
  let end = start + select(min(table[2u * b], ${SELF_LIST_SCAN}u), 0u, tangle[v].w < 0.0);
  for (var k = start; k < end && count < ${SELF_VT_LIST}u; k++) {
    let t = entries[k];
    let i0 = tris[3u * t];
    let i1 = tris[3u * t + 1u];
    let i2 = tris[3u * t + 2u];
    if (canon[i0] == cv || canon[i1] == cv || canon[i2] == cv) { continue; }
    if (tangle[i0].w < 0.0 || tangle[i1].w < 0.0 || tangle[i2].w < 0.0) { continue; }
    let a = getP(i0);
    let e1 = getP(i1) - a;
    let e2 = getP(i2) - a;
    let nc = cross(e1, e2);
    let nl = length(nc);
    if (nl < 1e-12) { continue; }
    let w = p - a;
    let x = abs(dot(w, nc));
    if (x >= params.listReach * nl) { continue; }
    let d00 = dot(e1, e1);
    let d01 = dot(e1, e2);
    let d11 = dot(e2, e2);
    let d20 = dot(w, e1);
    let d21 = dot(w, e2);
    let den = d00 * d11 - d01 * d01;
    let bv = (d11 * d20 - d01 * d21) / den;
    let bw = (d00 * d21 - d01 * d20) / den;
    if (!(bv > -${NEAR_MARGIN + SELF_LIST_BARY} && bw > -${NEAR_MARGIN + SELF_LIST_BARY} && bv + bw < ${1 + NEAR_MARGIN + SELF_LIST_BARY})) { continue; }
    vtList[${SELF_VT_LIST}u * v + count] = t;
    count++;
    soon = soon || (x < params.listEdgeReach * nl && bv > -${NEAR_MARGIN + SELF_LIST_EDGE_BARY} && bw > -${NEAR_MARGIN + SELF_LIST_EDGE_BARY} && bv + bw < ${1 + NEAR_MARGIN + SELF_LIST_EDGE_BARY});
  }
  vtCount[v] = count | select(0u, 65536u, soon);
}`;

/** The edges each edge may come to touch during the frame (selfCollision.ts listEdges). */
export const selfListEdgeWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> pos: array<f32>;
@group(0) @binding(1) var<storage, read> edges: array<u32>;
@group(0) @binding(2) var<storage, read> table: array<u32>;
@group(0) @binding(3) var<storage, read> entries: array<u32>;
@group(0) @binding(4) var<storage, read> vtCount: array<u32>;
@group(0) @binding(5) var<storage, read_write> eeList: array<u32>;
@group(0) @binding(6) var<storage, read_write> eeCount: array<u32>;
@group(0) @binding(7) var<storage, read> tangle: array<vec4f>;
@group(1) @binding(0) var<uniform> substep: Substep;
@group(1) @binding(1) var<uniform> params: SelfParams;
${substepStruct}
${selfCommon}
${closestSegmentsWGSL}
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let e = id.x;
  if (substep.selfActive == 0u || e >= arrayLength(&eeCount)) { return; }
  let ia = edges[4u * e];
  let ib = edges[4u * e + 1u];
  var count = 0u;
  if ((vtCount[ia] | vtCount[ib]) >= 65536u && tangle[ia].w >= 0.0 && tangle[ib].w >= 0.0) {
    let pa = getP(ia);
    let da = getP(ib) - pa;
    let le = length(da);
    let b = bucketOf(pa + 0.5 * da, params.edgeCell);
    let ca = edges[4u * e + 2u];
    let cb = edges[4u * e + 3u];
    let start = table[2u * b + 1u];
    let end = start + min(table[2u * b], ${SELF_LIST_SCAN}u);
    for (var k = start; k < end && count < ${SELF_EE_LIST}u; k++) {
      let f = entries[k];
      if (f == e) { continue; }
      let cc = edges[4u * f + 2u];
      let cd = edges[4u * f + 3u];
      if (cc == ca || cc == cb || cd == ca || cd == cb) { continue; }
      let ic = edges[4u * f];
      let id_ = edges[4u * f + 1u];
      if (tangle[ic].w < 0.0 || tangle[id_].w < 0.0) { continue; }
      let pc = getP(ic);
      let dc = getP(id_) - pc;
      if (length(pa + 0.5 * da - pc - 0.5 * dc) > params.listEdgeReach + 0.5 * (le + length(dc))) { continue; }
      let st = closestSegments(pa, da, pc, dc);
      if (length(pa + st.x * da - pc - st.y * dc) >= params.listEdgeReach) { continue; }
      eeList[${SELF_EE_LIST}u * e + count] = f;
      count++;
    }
  }
  eeCount[e] = count;
}`;

/**
 * Vertex ↔ triangle: per vertex, correction sum (xyz) and count (integer part
 * of w); fractional part ½: another layer is near (enables edge ↔ edge).
 */
/**
 * What goes over another layer for good, labelled with the way it faces now (untangle.ts labelLayers), before
 * the contacts of each pass. `ranked`: vertex, first triangle and last of its fan, then its rank,
 * negative when it goes over against the normal; `corners`: the two other corners of each.
 */
export const selfLayersWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> pos: array<f32>;
@group(0) @binding(1) var<storage, read_write> tangle: array<vec4f>;
@group(0) @binding(2) var<storage, read> ranked: array<vec4i>;
@group(0) @binding(3) var<storage, read> corners: array<vec2u>;
@group(0) @binding(4) var<storage, read> neck: array<u32>;
@group(1) @binding(0) var<uniform> substep: Substep;
${substepStruct}
fn getP(i: u32) -> vec3f { return vec3f(pos[3u * i], pos[3u * i + 1u], pos[3u * i + 2u]); }
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (substep.selfActive == 0u || id.x >= arrayLength(&ranked)) { return; }
  let r = ranked[id.x];
  let v = u32(r.x);
  let rank = abs(r.w);
  let p = getP(v);
  var n = vec3f(0.0);
  for (var k = r.y; k < r.z; k++) { n += cross(getP(corners[k].x) - p, getP(corners[k].y) - p); }
  n *= f32(sign(r.w)) / max(length(n), 1e-20);
  if (rank == ${COLLAR} && substep.worn != 0u) {
    var middle = vec3f(0.0);
    for (var k = 0u; k < arrayLength(&neck); k++) { middle += getP(neck[k]); }
    let out = p - middle / f32(arrayLength(&neck));
    if (n.x * out.x + n.z * out.z < 0.0) { tangle[v] = vec4f(0.0); return; }
  }
  tangle[v] = vec4f(n, ${LAYER}.0 + f32(rank));
}`;

export const selfVertexTriangleWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> pos: array<f32>;
@group(0) @binding(1) var<storage, read> snapshot: array<f32>;
@group(0) @binding(2) var<storage, read> tris: array<u32>;
@group(0) @binding(3) var<storage, read> vtList: array<u32>;
@group(0) @binding(4) var<storage, read> vtCount: array<u32>;
@group(0) @binding(5) var<storage, read_write> vtOut: array<vec4f>;
@group(0) @binding(6) var<storage, read> tangle: array<vec4f>;
@group(1) @binding(0) var<uniform> substep: Substep;
@group(1) @binding(1) var<uniform> params: SelfParams;
${substepStruct}
${selfCommon}
${pairSideWGSL}
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let v = id.x;
  if (substep.selfActive == 0u || v >= arrayLength(&vtCount)) { return; }
  let tv = tangle[v];
  var acc = vec4f(0.0);
  var near = false;
  let start = ${SELF_VT_LIST}u * v;
  // Released around an open crossing contour: no contact at all.
  let end = start + select(vtCount[v] & 65535u, 0u, tv.w < 0.0);
  if (end > start) {
    let p = getP(v);
    for (var k = start; k < end; k++) {
      let t = vtList[k];
      let i0 = tris[3u * t];
      let i1 = tris[3u * t + 1u];
      let i2 = tris[3u * t + 2u];
      if (tangle[i0].w < 0.0 || tangle[i1].w < 0.0 || tangle[i2].w < 0.0) { continue; }
      let a = getP(i0);
      let e1 = getP(i1) - a;
      let e2 = getP(i2) - a;
      let nc = cross(e1, e2);
      let nl = length(nc);
      if (nl < 1e-12) { continue; }
      let n = nc / nl;
      let w = p - a;
      let x = dot(w, n);
      if (abs(x) >= params.reach) { continue; }
      let d00 = dot(e1, e1);
      let d01 = dot(e1, e2);
      let d11 = dot(e2, e2);
      let d20 = dot(w, e1);
      let d21 = dot(w, e2);
      let den = d00 * d11 - d01 * d01;
      let bv = (d11 * d20 - d01 * d21) / den;
      let bw = (d00 * d21 - d01 * d20) / den;
      near = near || (bv > -${NEAR_MARGIN} && bw > -${NEAR_MARGIN} && bv + bw < ${1 + NEAR_MARGIN});
      if (bv < 0.0 || bw < 0.0 || bv + bw > 1.0) { continue; }
      let s0 = getS(i0);
      let side0 = dot(getS(v) - s0, cross(getS(i1) - s0, getS(i2) - s0));
      let snap = select(-1.0, 1.0, side0 > 0.0 || (side0 == 0.0 && x >= 0.0));
      let side = pairSide(tv, tangle[i0], n, snap);
      let gap = side * x;
      if (gap >= params.distance) { continue; }
      let share = pairShare(tv.w, tangle[i0].w);
      if (share == 0.0) { continue; }
      acc += vec4f((share * (params.distance - gap) * side) * n, 1.0);
    }
  }
  vtOut[v] = acc + vec4f(0.0, 0.0, 0.0, select(0.0, 0.5, near));
}`;

/**
 * Edge ↔ edge: per edge, correction sum and count of each end point
 * (eeOut[2e + end]). edges: 4 words per edge (a, b, canon a, canon b).
 */
export const selfEdgeEdgeWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> pos: array<f32>;
@group(0) @binding(1) var<storage, read> snapshot: array<f32>;
@group(0) @binding(2) var<storage, read> edges: array<u32>;
@group(0) @binding(3) var<storage, read> eeList: array<u32>;
@group(0) @binding(4) var<storage, read> eeCount: array<u32>;
@group(0) @binding(5) var<storage, read_write> eeOut: array<vec4f>;
@group(0) @binding(6) var<storage, read> tangle: array<vec4f>;
@group(0) @binding(7) var<storage, read> vtOut: array<vec4f>;
@group(1) @binding(0) var<uniform> substep: Substep;
@group(1) @binding(1) var<uniform> params: SelfParams;
${substepStruct}
${selfCommon}
${pairSideWGSL}
${closestSegmentsWGSL}
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let e = id.x;
  if (substep.selfActive == 0u || e >= arrayLength(&eeCount)) { return; }
  var outA = vec4f(0.0);
  var outB = vec4f(0.0);
  let count = eeCount[e];
  let ia = edges[4u * e];
  let ib = edges[4u * e + 1u];
  let ta = tangle[ia];
  let tb = tangle[ib];
  // Only near another layer (marked by the vertex ↔ triangle pass), and not released.
  if (count != 0u && (fract(vtOut[ia].w) != 0.0 || fract(vtOut[ib].w) != 0.0) && ta.w >= 0.0 && tb.w >= 0.0) {
    let pa = getP(ia);
    let da = getP(ib) - pa;
    let le = length(da);
    let start = ${SELF_EE_LIST}u * e;
    for (var k = start; k < start + count; k++) {
      let f = eeList[k];
      let ic = edges[4u * f];
      let id_ = edges[4u * f + 1u];
      // Both edges near another layer.
      if (fract(vtOut[ic].w) == 0.0 && fract(vtOut[id_].w) == 0.0) { continue; }
      let tc = tangle[ic];
      if (tc.w < 0.0 || tangle[id_].w < 0.0) { continue; }
      let pc = getP(ic);
      let dc = getP(id_) - pc;
      // Quick reject: midpoints too far apart.
      if (length(pa + 0.5 * da - pc - 0.5 * dc) > params.reach + 0.5 * (le + length(dc))) { continue; }
      let st = closestSegments(pa, da, pc, dc);
      let sep = pa + st.x * da - pc - st.y * dc;
      let dist = length(sep);
      if (dist >= params.reach || dist < 1e-9) { continue; }
      let n = sep / dist;
      let s0a = getS(ia);
      let s0c = getS(ic);
      let sep0 = s0a + st.x * (getS(ib) - s0a) - s0c - st.y * (getS(id_) - s0c);
      let snap = select(-1.0, 1.0, dot(sep0, n) >= 0.0);
      let side = pairSide(ta, tc, n, snap);
      let C = side * dist - params.distance;
      if (C >= 0.0) { continue; }
      let u = st.x;
      let w = st.y;
      let share = 2.0 * pairShare(ta.w, tc.w);
      if (share == 0.0) { continue; }
      let k0 = (-C * side * share) / ((1.0 - u) * (1.0 - u) + u * u + (1.0 - w) * (1.0 - w) + w * w);
      outA += vec4f((k0 * (1.0 - u)) * n, 1.0);
      outB += vec4f((k0 * u) * n, 1.0);
    }
  }
  eeOut[2u * e] = outA;
  eeOut[2u * e + 1u] = outB;
}`;

/** Per vertex: averages its corrections (vertex ↔ triangle + its edges'), applies them, moves what is released where layers cross (untangle.ts); snapshot for the next pass. */
export const selfApplyWGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> pos: array<f32>;
@group(0) @binding(1) var<storage, read_write> snapshot: array<f32>;
@group(0) @binding(2) var<storage, read> vtOut: array<vec4f>;
@group(0) @binding(3) var<storage, read> eeOut: array<vec4f>;
@group(0) @binding(4) var<storage, read> vertexEdgeStart: array<u32>;
@group(0) @binding(5) var<storage, read> vertexEdges: array<u32>;
@group(0) @binding(6) var<storage, read> invMass: array<f32>;
@group(0) @binding(7) var<storage, read> tangle: array<vec4f>;
@group(1) @binding(0) var<uniform> substep: Substep;
${common}
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let v = id.x;
  if (v >= arrayLength(&invMass)) { return; }
  if (substep.selfActive != 0u && invMass[v] > 0.0) {
    if (tangle[v].w < 0.0) { addP(v, ${UNTANGLE_STEP} * tangle[v].xyz); }
    var acc = vtOut[v];
    for (var k = vertexEdgeStart[v]; k < vertexEdgeStart[v + 1u]; k++) { acc += eeOut[vertexEdges[k]]; }
    let hits = floor(acc.w); // fractional parts: "near" marks
    if (hits > 0.0) { addP(v, acc.xyz / hits); }
  }
  for (var a = 0u; a < 3u; a++) { snapshot[3u * v + a] = pos[3u * v + a]; }
}`;
