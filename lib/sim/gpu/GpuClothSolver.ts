import { BONE_STRIDE } from "../../avatar/skeleton";
import type { SdfGrid } from "../bodySdf";
import type { PoseAt } from "../cloth";
import { GRAB, selfInterval, type GrabPatch } from "../grab";
import { labelLayers } from "../untangle";
import { assembling, bandLimit, isWorn, stuffingLimit, stuffingMax, substepState, sweepPlan, type ClothModel } from "../model";
import { backSpring, recalls, TETHER, TETHER_STRIDE } from "../tether";
import { SELF_CELLS_PER_AXIS, SELF_EE_LIST, SELF_VT_LIST } from "../selfCollision";
import {
  bandsWGSL,
  tetherWGSL,
  bendingWGSL,
  contactsWGSL,
  grabWGSL,
  integrateWGSL,
  motionWGSL,
  resetWGSL,
  seamsWGSL,
  selfApplyWGSL,
  selfClearWGSL,
  selfCountEdgeWGSL,
  selfCountTriWGSL,
  selfEdgeEdgeWGSL,
  selfFillEdgeWGSL,
  selfFillTriWGSL,
  selfListEdgeWGSL,
  selfLayersWGSL,
  selfListTriWGSL,
  selfScanWGSL,
  selfVertexTriangleWGSL,
  stretchWGSL,
  stuffApplyWGSL,
  stuffVolumeWGSL,
  velocityWGSL,
  WORKGROUP,
} from "./shaders";

const UNIFORM_SLOT = 256; // minUniformBufferOffsetAlignment
const SUBSTEP_SIZE = 64;
const GRAB_SIZE = 32;
const STUFF_SIZE = 48;

/**
 * WebGPU implementation of the XPBD cloth solver (compute shaders, graph-
 * coloured constraints). One command buffer per frame: every substep and every
 * colour is a dispatch inside a single compute pass; WebGPU orders dispatches
 * that touch the same storage buffers, so colours run one after another while
 * the constraints of a colour run in parallel. Bands (waistbands, model.ts BandModel) are
 * solved after the sweeps, one invocation each. The filling of a thing sewn shut (model.ts
 * STUFFING) pushes before the integration: the volume summed over the triangles, then the
 * pressure gathered at each vertex.
 *
 * Runs on the renderer's device: positions never leave the GPU (GpuClothShell
 * turns them into the rendered vertex buffers; readPositions copies them back, for the
 * intersection analyses and for picking). The cloth may be held by hand (setGrab,
 * lib/sim/grab.ts). An animated body is collided
 * with in rest space (lib/sim/posedBody.ts): the bone transforms of every
 * substep are uploaded with each frame. Self-collisions (lib/sim/selfCollision.ts):
 * once per frame, for triangles then edges, hash (count, prefix sum, fill) and
 * candidate lists; every `self.interval` substeps, vertex ↔ triangle and
 * edge ↔ edge over the lists, then apply. Where layers cross
 * (lib/sim/untangle.ts) is analysed on the CPU from read-back positions
 * (readPositions) and uploaded with setTangles.
 */
export class GpuClothSolver {
  time = 0;

  private readonly buffers: GPUBuffer[] = [];
  /** Simulated mid-surface positions (3 floats per vertex). */
  readonly positions: GPUBuffer;
  private readonly frameUniform: GPUBuffer;
  private readonly substepUniform: GPUBuffer;
  /**
   * `early`: the garment is still being assembled at the start of the frame (model.ts sweepPlan);
   * `held`: the cloth is held by hand or still falling back (grab.ts selfInterval).
   */
  private readonly encodeFrame: (encoder: GPUCommandEncoder, early: boolean, held: boolean) => void;
  private readonly encodeMotion: (encoder: GPUCommandEncoder) => void;
  private readonly motionReadback: GPUBuffer;
  /** The bands' longest lengths (model.ts BandModel.rest), rewritten while belts are drawn in. */
  private readonly bandRest: GPUBuffer | null;
  /** The filling (model.ts STUFFING): its volume and substep cell for each substep, and the cells the enclosed volume is summed in. */
  private readonly stuffUniform: GPUBuffer | null = null;
  /** Motion mode's tethers (tether.ts): none until setTethers. */
  private readonly tethers: GPUBuffer;
  bound = false;
  /** Whether they call the garment back to its drape (tether.ts). */
  private recalled = false;
  /** Motion mode: the cloth held by its tethers, no self-collision (once it has been bound). */
  tethered = false;
  /** Simulated time at which the cloth was last held by its tethers: it goes back to its drape from there (tether.ts). */
  private ranUntil = -Infinity;
  /** Whether the cloth is free to pass through itself: in motion mode, and on the way back from it. */
  get unlayered(): boolean {
    return this.bound && (this.tethered || (this.recalled && backSpring(this.time - this.ranUntil + 1e-5) > 0));
  }
  private readonly tangle: GPUBuffer | null = null;
  /**
   * For the bench (tools/sim-bench/gpu-probe.js): the self-collision kernels in the order they
   * run — once per frame, then at each pass — and how many of each list are run (the cost of a
   * kernel is what running one more adds).
   */
  selfKernels: { frame: string[]; pass: string[] } = { frame: [], pass: [] };
  selfLimit = { frame: Infinity, pass: Infinity };
  private readonly positionsReadback: GPUBuffer;
  private positionsPending = false;
  private readonly bones: GPUBuffer;
  private readonly boneCount: number;
  private readonly boneScratch: Float32Array;
  private motionPending = false;
  /**
   * Latest measured motion: how fast the vertices went, on average and the fastest of them
   * (m/s), from one measurement (`since`, simulated time) to the next (`time`) — where they
   * got to, not how they trembled on the way (shaders.ts motionWGSL).
   */
  motion: { mean: number; max: number; since: number; time: number } | null = null;
  /** Simulated time of the positions the next measurement compares with. */
  private seenAt = 0;
  private readonly held: GPUBuffer;
  private readonly grabUniform: GPUBuffer;
  /** The cloth held by hand: vertex count, inverse mass of the held point, and where the hand goes during the next frames. */
  private grab: { count: number; mobility: number; from: [number, number, number]; to: [number, number, number] } | null = null;
  /** Simulated time until which the cloth let go is still falling back. */
  private heldUntil = -Infinity;

  /** `initial`: where the cloth starts, around the body the collision field `sdf` was built from. */
  constructor(
    private readonly device: GPUDevice,
    private readonly m: ClothModel,
    initial: Float32Array,
    sdf: SdfGrid,
    boneCount = 0,
  ) {
    const p = m.params;
    const n = m.vertexCount;
    const S = GPUBufferUsage.STORAGE, D = GPUBufferUsage.COPY_DST;

    const storage = (data: Float32Array | Uint32Array, extra = 0) => {
      const buf = device.createBuffer({ size: Math.max(16, data.byteLength), usage: S | D | extra });
      device.queue.writeBuffer(buf, 0, data as Float32Array<ArrayBuffer>);
      this.buffers.push(buf);
      return buf;
    };
    const uniform = (size: number) => {
      const buf = device.createBuffer({ size, usage: GPUBufferUsage.UNIFORM | D });
      this.buffers.push(buf);
      return buf;
    };

    // --- Buffers ---------------------------------------------------------------
    this.positions = storage(initial, GPUBufferUsage.COPY_SRC); // read back for the intersection analyses
    const prev = storage(initial);
    const vel = storage(new Float32Array(3 * n));
    const invMass = storage(m.invMass);
    const edges = storage(m.edges), edgeRest = storage(m.edgeRest), edgeComp = storage(m.edgeCompliance);
    const edgeLambda = storage(new Float32Array(m.edgeRest.length));
    const bendIdx = storage(m.bendIdx), bendK = storage(m.bendK), bendComp = storage(m.bendCompliance);
    const bendLambda = storage(new Float32Array(3 * m.bendCompliance.length));
    const seams = storage(m.seams), seamStart = storage(m.seamStart);
    const onSeam = storage(m.onSeam);
    const sdfData = storage(sdf.data);
    const restPos = storage(initial);
    const skin = storage(sdf.skin ?? new Uint32Array(4));
    // Animated body: posing needs the skin grid.
    this.boneCount = sdf.skin ? boneCount : 0;
    this.boneScratch = new Float32Array(Math.max(4, this.boneCount * BONE_STRIDE * p.substeps));
    this.bones = storage(this.boneScratch);

    this.frameUniform = uniform(32);
    this.substepUniform = uniform(UNIFORM_SLOT * p.substeps);
    const grid = uniform(48);
    const g = new ArrayBuffer(48);
    new Float32Array(g, 0, 4).set([sdf.min[0], sdf.min[1], sdf.min[2], sdf.h]);
    new Uint32Array(g, 16, 3).set([sdf.nx, sdf.ny, sdf.nz]);
    new Float32Array(g, 28, 2).set([Math.max(p.floorY, -1e9), Math.max(p.crotchY, -1e9)]); // the floor and the crotch (−∞: none)
    device.queue.writeBuffer(grid, 0, g);

    const colorRanges = [...m.edgeColors, ...m.bendColors, ...m.seamColors];
    const ranges = uniform(UNIFORM_SLOT * colorRanges.length);
    const rangeData = new Uint32Array((UNIFORM_SLOT / 4) * colorRanges.length);
    colorRanges.forEach(([start, count], i) => rangeData.set([start, count], (UNIFORM_SLOT / 4) * i));
    device.queue.writeBuffer(ranges, 0, rangeData);
    const rangeSlot = (i: number): GPUBufferBinding => ({ buffer: ranges, offset: UNIFORM_SLOT * i, size: 16 });
    const substepSlot = (s: number): GPUBufferBinding => ({ buffer: this.substepUniform, offset: UNIFORM_SLOT * s, size: SUBSTEP_SIZE });
    const frame: GPUBufferBinding = { buffer: this.frameUniform };

    // --- Pipelines & bind groups ------------------------------------------------
    // Motion statistics (rest detection).
    const motionBuf = device.createBuffer({ size: 16, usage: S | GPUBufferUsage.COPY_SRC | D });
    this.motionReadback = device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | D });
    this.buffers.push(motionBuf, this.motionReadback);

    const pipeline = (code: string) =>
      device.createComputePipeline({ layout: "auto", compute: { module: device.createShaderModule({ code }), entryPoint: "main" } });
    const group = (pipe: GPUComputePipeline, index: number, resources: (GPUBuffer | GPUBufferBinding)[]) =>
      device.createBindGroup({
        layout: pipe.getBindGroupLayout(index),
        entries: resources.map((r, binding) => ({ binding, resource: "buffer" in r ? r : { buffer: r } })),
      });

    const integrate = pipeline(integrateWGSL);
    const reset = pipeline(resetWGSL);
    const stretch = pipeline(stretchWGSL);
    const bending = pipeline(bendingWGSL);
    const sew = pipeline(seamsWGSL);
    const contacts = pipeline(contactsWGSL);
    // Motion mode: the tethers, every vertex free until they are bound.
    const tether = pipeline(tetherWGSL);
    this.tethers = storage(new Float32Array(TETHER_STRIDE * n).fill(-1));
    const velocity = pipeline(velocityWGSL);
    // The hand: one invocation, while the cloth is held.
    const grab = pipeline(grabWGSL);
    this.held = storage(new Float32Array(4 * GRAB.capacity));
    this.grabUniform = uniform(UNIFORM_SLOT * p.substeps);
    const grab0 = group(grab, 0, [this.positions, this.held]);
    const grab1 = Array.from({ length: p.substeps }, (_, s) => group(grab, 1, [frame, { buffer: this.grabUniform, offset: UNIFORM_SLOT * s, size: GRAB_SIZE }]));
    // The filling: the enclosed volume (one cell per substep), then its pressure on each vertex.
    const stuffing = m.stuffing;
    const triangleCount = m.triangles.length / 3;
    let stuff: { volume: GPUComputePipeline; apply: GPUComputePipeline; cells: GPUBuffer; volume0: GPUBindGroup; volume1: GPUBindGroup[]; apply0: GPUBindGroup; apply1: GPUBindGroup[] } | null = null;
    if (stuffing) {
      const volume = pipeline(stuffVolumeWGSL), apply = pipeline(stuffApplyWGSL);
      const cells = storage(new Int32Array(p.substeps) as unknown as Uint32Array);
      const tris = storage(m.triangles);
      this.stuffUniform = uniform(UNIFORM_SLOT * p.substeps);
      const slot = (s: number): GPUBufferBinding => ({ buffer: this.stuffUniform!, offset: UNIFORM_SLOT * s, size: STUFF_SIZE });
      stuff = {
        volume,
        apply,
        cells,
        volume0: group(volume, 0, [this.positions, tris, cells]),
        volume1: Array.from({ length: p.substeps }, (_, s) => group(volume, 1, [slot(s)])),
        apply0: group(apply, 0, [this.positions, vel, invMass, tris, storage(stuffing.cornerStart), storage(stuffing.corners), cells]),
        apply1: Array.from({ length: p.substeps }, (_, s) => group(apply, 1, [frame, slot(s)])),
      };
    }
    // Bands (waistbands): one invocation each.
    const bandCount = m.bands.rest.length;
    const bands = bandCount ? pipeline(bandsWGSL) : null;
    this.bandRest = bandCount ? storage(m.bands.rest) : null;
    const bands0 = bands && group(bands, 0, [this.positions, invMass, storage(m.bands.ranges), this.bandRest!, storage(m.bands.segments), storage(m.bands.vertices)]);

    // Self-collisions.
    const self = m.self;
    const triCount = m.triangles.length / 3;
    type SelfKernel = { name: string; pipe: GPUComputePipeline; g0: GPUBindGroup; g1: GPUBindGroup; count: number };
    /** Once per frame: the hash tables and the candidate lists; at the pass of substep s: the contacts. */
    let sides: GPUBuffer | null = null;
    let selfGroups: { frame: SelfKernel[]; pass: (s: number) => SelfKernel[] } | null = null;
    if (self) {
      const edgeCount = self.edges.length / 2;
      const pipes = {
        clear: pipeline(selfClearWGSL),
        scan: pipeline(selfScanWGSL),
        countTri: pipeline(selfCountTriWGSL),
        fillTri: pipeline(selfFillTriWGSL),
        listTri: pipeline(selfListTriWGSL),
        countEdge: pipeline(selfCountEdgeWGSL),
        fillEdge: pipeline(selfFillEdgeWGSL),
        listEdge: pipeline(selfListEdgeWGSL),
        vt: pipeline(selfVertexTriangleWGSL),
        ee: pipeline(selfEdgeEdgeWGSL),
        apply: pipeline(selfApplyWGSL),
      };
      const tris = storage(m.triangles), canon = storage(self.canon);
      // Edges with their seam-merged ids: a, b, canon a, canon b.
      const edgeData = new Uint32Array(2 * self.edges.length);
      for (let e = 0; e < edgeCount; e++) {
        const a = self.edges[2 * e], b = self.edges[2 * e + 1];
        edgeData.set([a, b, self.canon[a], self.canon[b]], 4 * e);
      }
      const edges = storage(edgeData);
      const triTable = storage(new Uint32Array(2 * self.buckets)), edgeTable = storage(new Uint32Array(2 * self.buckets));
      const triEntries = storage(new Uint32Array(triCount * SELF_CELLS_PER_AXIS ** 3));
      const edgeEntries = storage(new Uint32Array(edgeCount * SELF_CELLS_PER_AXIS ** 3));
      const vtList = storage(new Uint32Array(n * SELF_VT_LIST)), vtCount = storage(new Uint32Array(n));
      const eeList = storage(new Uint32Array(edgeCount * SELF_EE_LIST)), eeCount = storage(new Uint32Array(edgeCount));
      const snapshot = (sides = storage(initial));
      const vtOut = storage(new Float32Array(4 * n)), eeOut = storage(new Float32Array(8 * edgeCount));
      const vertexEdgeStart = storage(self.vertexEdgeStart), vertexEdges = storage(self.vertexEdges);
      // The layers are known from the start (layers.ts); the rest, from the first analysis.
      const known = new Float32Array(4 * n);
      if (self.layers) labelLayers(initial, self.layers, false, known, self.layers.ranked.length);
      const tangle = (this.tangle = storage(known));
      const L = self.layers?.lasting ? self.layers : undefined;
      const layers = L && pipeline(selfLayersWGSL);
      const ranked = L && new Int32Array(4 * L.lasting);
      L?.ranked.subarray(0, L.lasting).forEach((v, k) => ranked!.set([v, L.fanStart[k], L.fanStart[k + 1], L.outward[v] * L.rank[v]], 4 * k));
      const layers0 = L && group(layers!, 0, [this.positions, tangle, storage(ranked as unknown as Uint32Array), storage(L.fans), storage(L.neck)]);
      const params = uniform(32);
      const pd = new ArrayBuffer(32);
      new Float32Array(pd, 0, 5).set([self.listTriCell, self.listEdgeCell, self.distance, self.reach, self.listEdgeGrow]);
      new Uint32Array(pd, 20, 1)[0] = self.buckets - 1;
      new Float32Array(pd, 24, 2).set([self.listReach, self.listEdgeReach]);
      device.queue.writeBuffer(params, 0, pd);
      // The lists are made if the self-collisions are on by the end of the frame: its last substep says.
      const last: GPUBufferBinding[] = [substepSlot(p.substeps - 1), { buffer: params }];
      const frameKernel = (name: string, pipe: GPUComputePipeline, resources: GPUBuffer[], count: number, withParams = true): SelfKernel =>
        ({ name, pipe, g0: group(pipe, 0, resources), g1: group(pipe, 1, withParams ? last : [last[0]]), count });
      const g0 = {
        vt: group(pipes.vt, 0, [this.positions, snapshot, tris, vtList, vtCount, vtOut, tangle]),
        ee: group(pipes.ee, 0, [this.positions, snapshot, edges, eeList, eeCount, eeOut, tangle, vtOut]),
        apply: group(pipes.apply, 0, [this.positions, snapshot, vtOut, eeOut, vertexEdgeStart, vertexEdges, invMass, tangle]),
      };
      const g1 = Array.from({ length: p.substeps }, (_, s) => ({
        layers: layers && group(layers, 1, [substepSlot(s)]),
        vt: group(pipes.vt, 1, [substepSlot(s), params]),
        ee: group(pipes.ee, 1, [substepSlot(s), params]),
        apply: group(pipes.apply, 1, [substepSlot(s)]),
      }));
      selfGroups = {
        frame: [
          frameKernel("clear", pipes.clear, [triTable], 2 * self.buckets, false),
          frameKernel("countTri", pipes.countTri, [this.positions, tris, triTable, triEntries], triCount),
          frameKernel("scan", pipes.scan, [triTable], 1, false),
          frameKernel("fillTri", pipes.fillTri, [this.positions, tris, triTable, triEntries], triCount),
          frameKernel("listTri", pipes.listTri, [this.positions, tris, canon, triTable, triEntries, vtList, vtCount, tangle], n),
          // Edges of the vertices that have candidate triangles only.
          frameKernel("clear", pipes.clear, [edgeTable], 2 * self.buckets, false),
          frameKernel("countEdge", pipes.countEdge, [this.positions, edges, edgeTable, edgeEntries, vtCount], edgeCount),
          frameKernel("scan", pipes.scan, [edgeTable], 1, false),
          frameKernel("fillEdge", pipes.fillEdge, [this.positions, edges, edgeTable, edgeEntries, vtCount], edgeCount),
          frameKernel("listEdge", pipes.listEdge, [this.positions, edges, edgeTable, edgeEntries, vtCount, eeList, eeCount, tangle], edgeCount),
        ],
        pass: (s) => [
          ...(L ? [{ name: "layers", pipe: layers!, g0: layers0!, g1: g1[s].layers!, count: L.lasting }] : []),
          { name: "vertexTriangle", pipe: pipes.vt, g0: g0.vt, g1: g1[s].vt, count: n },
          { name: "edgeEdge", pipe: pipes.ee, g0: g0.ee, g1: g1[s].ee, count: edgeCount },
          { name: "apply", pipe: pipes.apply, g0: g0.apply, g1: g1[s].apply, count: n },
        ],
      };
    }
    if (selfGroups) this.selfKernels = { frame: selfGroups.frame.map((k) => k.name), pass: selfGroups.pass(0).map((k) => k.name) };
    this.positionsReadback = device.createBuffer({ size: 12 * n, usage: GPUBufferUsage.MAP_READ | D });
    this.buffers.push(this.positionsReadback);

    const substeps = Array.from({ length: p.substeps }, (_, s) => s);
    const bg = {
      integrate0: group(integrate, 0, [this.positions, prev, vel, invMass]),
      integrate1: substeps.map((s) => group(integrate, 1, [frame, substepSlot(s)])),
      reset0: group(reset, 0, [edgeLambda, bendLambda]),
      stretch0: group(stretch, 0, [this.positions, invMass, edges, edgeRest, edgeComp, edgeLambda]),
      stretch1: m.edgeColors.map((_, c) => group(stretch, 1, [frame, rangeSlot(c)])),
      bending0: group(bending, 0, [this.positions, invMass, bendIdx, bendK, bendComp, bendLambda]),
      bending1: m.bendColors.map((_, c) => group(bending, 1, [frame, rangeSlot(m.edgeColors.length + c)])),
      sew0: group(sew, 0, [this.positions, invMass, seams, seamStart]),
      sew1: substeps.map((s) =>
        m.seamColors.map((_, c) => group(sew, 1, [substepSlot(s), rangeSlot(m.edgeColors.length + m.bendColors.length + c)])),
      ),
      contacts0: group(contacts, 0, [this.positions, onSeam, sdfData, restPos, skin, this.bones, prev, storage(sdf.limbs)]),
      contacts1: substeps.map((s) => group(contacts, 1, [frame, substepSlot(s), grid])),
      tether0: group(tether, 0, [this.positions, this.tethers, skin, this.bones]),
      tether1: substeps.map((s) => group(tether, 1, [substepSlot(s), grid])),
      velocity0: group(velocity, 0, [this.positions, prev, vel]),
      velocity1: substeps.map((s) => group(velocity, 1, [frame, substepSlot(s)])),
    };

    const groups = (count: number) => Math.max(1, Math.ceil(count / WORKGROUP));
    const motion = pipeline(motionWGSL);
    const motion0 = group(motion, 0, [this.positions, storage(initial), motionBuf]);
    this.encodeMotion = (encoder) => {
      encoder.clearBuffer(motionBuf);
      const pass = encoder.beginComputePass();
      pass.setPipeline(motion);
      pass.setBindGroup(0, motion0);
      pass.dispatchWorkgroups(groups(n));
      pass.end();
      encoder.copyBufferToBuffer(motionBuf, 0, this.motionReadback, 0, 16);
    };
    const lambdaCount = Math.max(m.edgeRest.length, 3 * m.bendCompliance.length);
    const order = (colors: number) => {
      const fwd = Array.from({ length: colors }, (_, c) => c);
      return [fwd, fwd.slice().reverse()];
    };
    const sweeps = { edges: order(m.edgeColors.length), bend: order(m.bendColors.length), seams: order(m.seamColors.length) };
    const plans = {
      assembling: [sweepPlan(p, 0, true), sweepPlan(p, 1, true)],
      draping: [sweepPlan(p, 0, false), sweepPlan(p, 1, false)],
    };

    this.encodeFrame = (encoder, early, held) => {
      const selfEvery = selfInterval(p, held);
      if (stuff) encoder.clearBuffer(stuff.cells);
      const pass = encoder.beginComputePass();
      let current: GPUComputePipeline | null = null;
      const run = (pipe: GPUComputePipeline, g0: GPUBindGroup, g1: GPUBindGroup | null, count: number) => {
        if (!count) return;
        if (pipe !== current) {
          pass.setPipeline(pipe);
          pass.setBindGroup(0, g0);
          current = pipe;
        }
        if (g1) pass.setBindGroup(1, g1);
        pass.dispatchWorkgroups(groups(count));
      };
      // The candidates of the frame's self-collision passes, from where the cloth is as it starts.
      const unlayered = this.unlayered;
      const selfPasses = !unlayered && !!selfGroups && selfEvery > 0 && selfEvery <= p.substeps;
      if (selfPasses)
        for (const k of selfGroups!.frame.slice(0, this.selfLimit.frame)) {
          current = null; // the same pipeline runs on the triangle and the edge tables
          run(k.pipe, k.g0, k.g1, k.count);
        }
      for (const s of substeps) {
        run(reset, bg.reset0, null, lambdaCount);
        if (stuff) {
          run(stuff.volume, stuff.volume0, stuff.volume1[s], triangleCount);
          run(stuff.apply, stuff.apply0, stuff.apply1[s], n);
        }
        run(integrate, bg.integrate0, bg.integrate1[s], n);
        if (this.grab) {
          // An external force: on the predicted positions, before the sweeps.
          pass.setPipeline(grab);
          pass.setBindGroup(0, grab0);
          pass.setBindGroup(1, grab1[s]);
          pass.dispatchWorkgroups(1);
          current = null;
        }
        // Symmetric Gauss-Seidel over colours: sweeps alternately forward and backward (model.ts sweepPlan).
        for (const { reverse, bending: bend } of (early ? plans.assembling : plans.draping)[s & 1]) {
          const dir = reverse ? 1 : 0;
          for (const c of sweeps.edges[dir]) run(stretch, bg.stretch0, bg.stretch1[c], m.edgeColors[c][1]);
          if (bend) for (const c of sweeps.bend[dir]) run(bending, bg.bending0, bg.bending1[c], m.bendColors[c][1]);
          for (const c of sweeps.seams[dir]) run(sew, bg.sew0, bg.sew1[s][c], m.seamColors[c][1]);
        }
        if (bands && bands0) {
          pass.setPipeline(bands);
          pass.setBindGroup(0, bands0);
          pass.dispatchWorkgroups(bandCount);
          current = null;
        }
        // Motion mode (tether.ts): the cloth held by its tethers to the skeleton, then on its way back to its drape, no self-collision.
        if (unlayered) run(tether, bg.tether0, bg.tether1[s], n);
        else if (selfPasses && (s + 1) % selfEvery === 0)
          for (const k of selfGroups!.pass(s).slice(0, this.selfLimit.pass)) run(k.pipe, k.g0, k.g1, k.count);
        run(contacts, bg.contacts0, bg.contacts1[s], n);
        run(velocity, bg.velocity0, bg.velocity1[s], n);
      }
      pass.end();
      // Left behind, the sides the self-collisions keep would be those of the cloth as the run began.
      if (unlayered && sides) encoder.copyBufferToBuffer(this.positions, 0, sides, 0, sides.size);
    };
  }

  /**
   * Queues `frames` frames of `dt` seconds. `after` may append commands to the
   * last frame (e.g. building the rendered shell from `positions`). `poseAt`
   * animates the body; its time is relative to this call.
   */
  simulate(frames: number, dt: number, after?: (encoder: GPUCommandEncoder) => void, poseAt?: PoseAt) {
    const p = this.m.params;
    const h = dt / p.substeps;
    const offset = p.skinGap + p.thickness / 2;
    this.device.queue.writeBuffer(this.frameUniform, 0, new Float32Array([h, 0, p.friction, offset, p.thickness / 2, Math.max(p.friction, p.floorGrip), 0, 0]));
    const slot = new ArrayBuffer(UNIFORM_SLOT * p.substeps);
    const stride = this.boneCount * BONE_STRIDE;
    const grab = this.grab;
    const hand = grab && new ArrayBuffer(UNIFORM_SLOT * p.substeps);
    const stuffing = this.m.stuffing, filling = this.stuffUniform && new ArrayBuffer(UNIFORM_SLOT * p.substeps);
    for (let f = 0; f < frames; f++) {
      let anyPosed = false;
      if (grab && hand) {
        // The hand moves evenly over the frames queued by this call.
        for (let s = 0; s < p.substeps; s++) {
          const k = (f * p.substeps + s + 1) / (frames * p.substeps);
          new Float32Array(hand, UNIFORM_SLOT * s, 3).set(grab.from.map((x, a) => x + (grab.to[a] - x) * k));
          new Uint32Array(hand, UNIFORM_SLOT * s + 12, 1)[0] = grab.count;
          new Float32Array(hand, UNIFORM_SLOT * s + 16, 4).set([GRAB.stiffness, GRAB.force, grab.mobility, GRAB.acceleration]);
        }
        this.device.queue.writeBuffer(this.grabUniform, 0, hand);
      }
      for (let s = 0; s < p.substeps; s++) {
        const st = substepState(p, this.time + s * h);
        const home = this.recalled && !this.tethered ? backSpring(this.time + (s + 0.5) * h - this.ranUntil) : 0;
        // Same convention as the CPU solver: the pose at the end of the substep.
        const posed =
          !!poseAt && stride > 0 && poseAt(f * dt + (s + 1) * h, this.boneScratch.subarray(s * stride, (s + 1) * stride));
        anyPosed ||= posed;
        new Float32Array(slot, UNIFORM_SLOT * s, 2).set([st.gravity, st.sewK]);
        new Uint32Array(slot, UNIFORM_SLOT * s + 8, 4).set([st.seamsFree ? 1 : 0, posed ? 1 : 0, (s * stride) / 4, st.selfActive ? 1 : 0]);
        new Float32Array(slot, UNIFORM_SLOT * s + 24, 1)[0] = Math.min(st.claspGoal, 1e9);
        new Float32Array(slot, UNIFORM_SLOT * s + 28, 3).set([st.lastK, Math.exp(-Math.max(st.damping, 2 * home) * h), Math.min(st.speedCap * h, 1e9)]);
        new Uint32Array(slot, UNIFORM_SLOT * s + 40, 1)[0] = isWorn(p, this.time + s * h) ? 1 : 0;
        new Float32Array(slot, UNIFORM_SLOT * s + 44, 1)[0] = !this.bound || !this.recalled ? 0 : this.tethered ? -((TETHER.spring * h) ** 2) : (home * h) ** 2;
        new Uint32Array(slot, UNIFORM_SLOT * s + 48, 1)[0] = this.bound && this.recalled && !this.tethered ? 1 : 0;
        if (stuffing && filling) {
          new Float32Array(filling, UNIFORM_SLOT * s, 4).set([...stuffing.origin, st.filled * stuffing.volume]);
          new Uint32Array(filling, UNIFORM_SLOT * s + 16, 1)[0] = s;
          new Float32Array(filling, UNIFORM_SLOT * s + 20, 5).set([stuffingLimit(stuffing, p.density, h), p.stuffingStiffness, p.stuffingWeight, Number.isFinite(p.floorY) ? p.floorY : 0, stuffingMax(p)]);
        }
      }
      this.device.queue.writeBuffer(this.substepUniform, 0, slot);
      if (filling) this.device.queue.writeBuffer(this.stuffUniform!, 0, filling);
      if (anyPosed) this.device.queue.writeBuffer(this.bones, 0, this.boneScratch as Float32Array<ArrayBuffer>);
      // Belts being drawn in (model.ts bandLimit): the bands' lengths for this frame.
      if (this.bandRest && this.time <= this.m.fastenedAt + dt)
        this.device.queue.writeBuffer(this.bandRest, 0, Float32Array.from(this.m.bands.rest, (_, b) => Math.min(bandLimit(this.m.bands, b, p, this.time), 1e9)));
      const encoder = this.device.createCommandEncoder();
      this.encodeFrame(encoder, assembling(p, this.time), !!grab || this.time < this.heldUntil);
      if (f === frames - 1) after?.(encoder);
      this.device.queue.submit([encoder.finish()]);
      this.time += dt;
      if (this.tethered && this.bound) {
        // What was tangled as the run began is no more.
        if (this.tangle && this.time > this.ranUntil + 1.5 * dt) this.device.queue.writeBuffer(this.tangle, 0, new Float32Array(this.tangle.size / 4));
        this.ranUntil = this.time;
      }
    }
    if (grab && frames > 0) grab.from = grab.to;
  }

  /** Takes hold of the cloth by `patch` (lib/sim/grab.ts), the hand at `target`; null lets go. */
  setGrab(patch: GrabPatch | null, target: readonly [number, number, number] = [0, 0, 0]) {
    if (!patch) {
      if (this.grab) this.heldUntil = this.time + GRAB.settle;
      this.grab = null;
      return;
    }
    const count = patch.indices.length;
    const data = new ArrayBuffer(16 * count);
    const index = new Uint32Array(data), value = new Float32Array(data);
    for (let k = 0; k < count; k++) {
      index[4 * k] = patch.indices[k];
      value[4 * k + 1] = patch.shares[k];
      value[4 * k + 2] = patch.gains[k];
    }
    this.device.queue.writeBuffer(this.held, 0, data);
    this.grab = { count, mobility: patch.mobility, from: [...target], to: [...target] };
  }

  /** Moves the hand: it gets there over the frames queued by the next `simulate`. */
  moveGrab(target: readonly [number, number, number]) {
    if (this.grab) this.grab.to = [...target];
  }

  /**
   * Measures the motion since the last call asynchronously (a few bytes read back); the
   * result lands in `motion`. No-op while a measurement is in flight, or before any time
   * has gone by.
   */
  measureMotion() {
    const time = this.time, since = this.seenAt;
    if (this.motionPending || time <= since) return;
    this.motionPending = true;
    this.seenAt = time;
    const encoder = this.device.createCommandEncoder();
    this.encodeMotion(encoder);
    this.device.queue.submit([encoder.finish()]);
    this.motionReadback
      .mapAsync(GPUMapMode.READ)
      .then(() => {
        const [sum, max] = new Uint32Array(this.motionReadback.getMappedRange());
        this.motionReadback.unmap();
        this.motion = { mean: sum / this.m.vertexCount / 1e5 / (time - since), max: max / 1e5 / (time - since), since, time };
      })
      .catch(() => {}) // device lost / destroyed buffer
      .finally(() => (this.motionPending = false));
  }

  /** Copy of the current positions (asynchronous read-back); null while one is in flight. */
  readPositions(): Promise<Float32Array> | null {
    if (this.positionsPending) return null;
    this.positionsPending = true;
    const encoder = this.device.createCommandEncoder();
    encoder.copyBufferToBuffer(this.positions, 0, this.positionsReadback, 0, this.positionsReadback.size);
    this.device.queue.submit([encoder.finish()]);
    return this.positionsReadback
      .mapAsync(GPUMapMode.READ)
      .then(() => {
        const out = new Float32Array(this.positionsReadback.getMappedRange().slice(0));
        this.positionsReadback.unmap();
        return out;
      })
      .finally(() => (this.positionsPending = false));
  }

  /** The garment fastened to the skeleton as it hangs (tether.ts bindTethers, worked out from read-back positions while the body stood). */
  setTethers(tethers: Float32Array) {
    if (tethers.byteLength !== this.tethers.size) return; // of another mesh
    this.device.queue.writeBuffer(this.tethers, 0, tethers as Float32Array<ArrayBuffer>);
    this.bound = true;
    this.recalled = recalls(tethers);
  }

  /** Where layers cross (untangle.ts output) for the self-collision passes. */
  setTangles(tangle: Float32Array) {
    // Size check: a reply computed for another mesh must never reach this buffer.
    if (this.tangle && !this.unlayered && tangle.byteLength === this.tangle.size)
      this.device.queue.writeBuffer(this.tangle, 0, tangle as Float32Array<ArrayBuffer>);
  }

  dispose() {
    for (const b of this.buffers) b.destroy();
  }
}
