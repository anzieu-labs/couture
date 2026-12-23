import * as THREE from "three/webgpu";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { AnnyModel, type BodyShape, type LocalChanges, type Phenotype } from "../avatar/anny";
import { measureForPattern, type TorsoFrame } from "../avatar/bodyMeasures";
import { loadAnnyModel } from "../avatar/loadAnny";
import type { DogBody } from "../avatar/dog/body";
import type { DogRequest, DogResponse } from "../avatar/dog/dog.worker";
import type { DogMeasures } from "../avatar/dog/sizes";
import { measureBody, type BodyMeasurement } from "../avatar/measure";
import { garmentEase, type Ease, type EaseLevel } from "../garment/ease";
import { Animator, CADENCE, MOTION_DELAY, NORMAL_GAIT, standingBody, type Gait, type Posture, type Side } from "../avatar/motion";
import { BONE_STRIDE, Skeleton, skinVertices, type Vec3 } from "../avatar/skeleton";
import { GarmentSimulator } from "../garment/GarmentSimulator";
import { MeshSlicer } from "../geometry/slice";
import type { P2 } from "../pattern/curves";
import { onDog, standsAlone, type BodyMeasures, type Handle, type Pattern, type Pocket } from "../pattern/types";
import { PLINTH, REST, restDeadline, selfFrom, type ClothParams } from "../sim/model";
import { bindFrom } from "../sim/tether";
import { UNTANGLE_INTERVAL } from "../sim/selfCollision";
import type { Textile } from "../textiles/catalog";
import type { TextileColors } from "../textiles/generate";
import { GpuClothSolver } from "../sim/gpu/GpuClothSolver";
import type { GarmentGeometry } from "../garment/protocol";
import type { SdfGrid } from "../sim/bodySdf";
import { selectGrab } from "../sim/grab";
import type { ClothModel } from "../sim/model";
import { ClothGrab, type PickMesh } from "./ClothGrab";
import { ClothShell } from "./ClothShell";
import { shellPieces, shellValues } from "./shellTopology";
import { finishLines, type Finish } from "../pattern/finish";
import { FinishDecal, finishValues } from "./FinishDecal";
import { materialColor } from "three/tsl";
import { EmbroideryDecal, type EmbroideryPlacement } from "./EmbroideryDecal";
import { PocketDecal } from "./PocketDecal";
import { FastenerDecal } from "./FastenerDecal";
import type { FastenerDecals } from "../pattern/fastener";
import { GpuPocketShell, pocketBuffers, pocketGeometry, updatePockets } from "./PocketShell";
import type { Design } from "../embroidery/pes";
import type { FitMode } from "./fitMap";
import { GpuClothShell } from "./GpuClothShell";
import { HandHandles } from "./HandHandles";
import { FabricMaterial } from "./FabricMaterial";
import type { TapeScene } from "../garment/tape";
import { TapeMeasure, type TapeMode, type TapeReading } from "./TapeMeasure";
import { PatternOverlay, type EdgeColor, type SeamProposal } from "./PatternOverlay";

export type ViewPreset = "face" | "profil" | "dos" | "buste" | "objet";

const PLINTH_H = PLINTH.height;
/** Stature down to which the views fit a body (m): a smaller one — a child — is framed by views scaled down with it. */
const FRAMED_STATURE = 1.45;
const VIEWS: Record<ViewPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  face: { pos: [0, 1.2, 4.5], target: [0, 0.94, 0] },
  profil: { pos: [4.5, 1.2, 0.2], target: [0, 0.94, 0] },
  dos: { pos: [0, 1.2, -4.5], target: [0, 0.94, 0] },
  buste: { pos: [0.55, 1.42, 1.85], target: [0, 1.2, 0] },
  // A thing lying on the plinth (showFigure): from closer, and from above.
  objet: { pos: [0, 1.55, 1.45], target: [0, 0.12, 0] },
};

/**
 * GPU mode pacing: real time, always — a garment is sewn and falls at the speed it would, as
 * it does when the hand or the body moves it afterwards. It used to be put on in fast forward,
 * as many simulated frames per rendered frame as kept the display above ~45 fps (2 to 24,
 * adjusted from the measured frame interval): the adjustment lagged behind the cost of the
 * frames, and what was seen was a garment jumping into place at a few images a second.
 */
/** Real-time pacing while the body moves: simulated time the solver may lag behind (s). */
const MAX_LAG = 0.1;
const SIM_DT = 1 / 60;
/**
 * Simulated frames queued on the GPU and not finished yet: past this, a rendered
 * frame simulates nothing. Catching up at most this many frames per rendered frame.
 * Without these limits, a garment slightly over the frame budget (cape: ~14 ms of
 * simulation + the render) lags, catches up with 6 frames at once, lags more… and
 * the page freezes (1 fps). With them, the walk slows down instead, smoothly.
 */
const MAX_IN_FLIGHT = 2;
const MAX_CATCH_UP = 2;
/** GPU mode: the cloth's positions are read back for picking this often while it moves (ms). */
const PICK_REFRESH = 120;

interface Garment {
  mesh: THREE.Mesh;
  /** Mid-surface triangles and the latest positions known on this side (CPU mode: streamed; GPU mode: read back), for picking. */
  triangles: Uint32Array;
  positions: Float32Array | null;
  /** Simulated time (CPU mode; GPU mode: the solver's), and from when the cloth may be held by hand. */
  time: number;
  grabFrom: number;
  /** CPU mode: shell rebuilt from streamed positions. */
  cpu?: ClothShell;
  /** GPU mode: simulated and rebuilt on the GPU every frame. */
  gpu?: {
    solver: GpuClothSolver;
    shell: GpuClothShell;
    model: ClothModel;
    duration: number;
    sewTime: number;
    /** From when the garment is all put together (ClothModel.fastenedAt): it may come to rest only after. */
    fastenedAt: number;
    done: boolean;
    still: number;
    lastMotion: number;
    /** Simulated time the motion was last asked for (REST.window apart). */
    measuredAt: number;
    /** Simulated time the body last moved at. */
    movedAt: number;
    /** Simulated time of the last intersection analysis request. */
    untangledAt: number;
    /** The garment was sent to be fastened to the skeleton for the first time (tether.ts bindFrom). */
    bindSent: boolean;
    /** Picking: simulated time of `positions`, and when they were last asked for (ms). */
    readTime: number;
    readAt: number;
  };
  /** Switches the fit-map quantity and refreshes the colours. */
  setFitMode: (mode: FitMode) => void;
  dispose: () => void;
}

interface Tween {
  t0: number;
  from: THREE.Spherical;
  to: THREE.Spherical;
  targetFrom: THREE.Vector3;
  targetTo: THREE.Vector3;
}

/** How long the container must keep its size for the picture to be fitted to it again (ms): longer than a frame, shorter than a glance. */
const RESIZE_REST = 140;
/** How much wider than its container the picture is drawn when the container grows while it moves (resize). */
const GROW_AHEAD = 1.6;

/**
 * Three.js scene: WebGPU renderer (automatic WebGL 2 fallback), studio lighting,
 * parametric Anny mannequin (morphology computed on the CPU) and a garment
 * sewn from its flat pattern and draped by an XPBD cloth solver — on the
 * renderer's GPU with WebGPU (simulation + thick shell, no read-back), else on
 * the CPU in a worker.
 *
 * The cloth can be held with the pointer and pulled (ClothGrab, lib/sim/grab.ts):
 * the simulation then runs in real time, as when the body moves. While the 2D
 * pattern editor is open, the pattern is drawn on the garment and its points can
 * be dragged there too (PatternOverlay).
 *
 * The mannequin can walk in place or turn (Animator, skinned on the CPU). The
 * animation clock follows the simulated time while a GPU garment is simulated
 * (real time while the body moves, fast forward otherwise), the wall clock
 * otherwise; in CPU mode the worker owns the timeline and sends the pose with
 * each frame.
 */
export class GarmentViewer {
  readonly backend: "WebGPU" | "WebGL 2";
  /** Called with the sewing/draping progress (0..1). */
  onSimProgress?: (progress: number) => void;
  /** Called when a garment starts simulating, with where it runs. */
  onSimBackend?: (backend: "gpu" | "cpu") => void;
  /** Called when an arm is placed by hand or released (sides whose wrist has a target). */
  onHandsChange?: (placed: Record<Side, boolean>) => void;
  /** A pattern point is dragged on the garment: its move so far on the pattern (cm); `done` when released. */
  onPatternEdit?: (key: string, move: P2, done: boolean) => void;
  /** The pattern point under the pointer or being dragged on the garment changed. */
  onPatternFocus?: (key: string | null) => void;
  /** The edge of the pattern under the pointer on the garment changed (`piece/edge`; null: none). */
  onPatternEdge?: (key: string | null) => void;
  /** The piece of the pattern under the pointer on the garment changed (its id; null: none). */
  onPatternPiece?: (id: string | null) => void;
  /** The "Couture" tool is on and an edge was clicked on the garment (PatternOverlay.onSeamPick). */
  onSeamPick?: (key: string | null, reverse: boolean | null, add: boolean, range: [number, number] | null) => void;
  /** A stretch of an edge is being chosen on the garment with the "Couture" tool (PatternOverlay.onSeamStretch). */
  onSeamStretch?: (stretch: { key: string; range: [number, number]; x: number; y: number } | null) => void;
  /** The "Couture" tool's second edge is pointed at on the garment (PatternOverlay.onSeamAim). */
  onSeamAim?: (at: { x: number; y: number } | null) => void;
  /** The cloth was let go with two free edges near each other: to be sewn (PatternOverlay.onMagnet). */
  onSeamMagnet?: (seam: SeamProposal) => void;
  /** Seams proposed for the garment just put on (PatternOverlay.onProposals). */
  onSeamProposals?: (proposals: SeamProposal[]) => void;
  /** The seams that twist on the garment just put on (PatternOverlay.onTwisted). */
  onSeamsTwisted?: (seams: ReadonlySet<string>) => void;
  /** The embroidery was dragged on the garment (`done` once released). */
  onEmbroideryPlace?: (placement: EmbroideryPlacement, done: boolean) => void;

  /** What the tape measure reads on the garment changed (setTape); null: nothing to measure yet. */
  onTape?: (reading: TapeReading | null) => void;

  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly resizeObserver: ResizeObserver;
  /** The size the picture is drawn at, when the container last changed size, and the fit waiting for it to rest (resize). */
  private readonly resized: { w: number; h: number; at: number; timer: ReturnType<typeof setTimeout> | null } = { w: 0, h: 0, at: -Infinity, timer: null };
  private readonly figure = new THREE.Group();
  private readonly handles: HandHandles;
  private readonly grabber: ClothGrab;
  private readonly overlay: PatternOverlay;
  private readonly tape: TapeMeasure;
  private readonly embroidery: EmbroideryDecal;
  /** Patch pockets, drawn on the cloth (PocketDecal.ts). */
  private readonly pockets = new PocketDecal();
  /** The free edges' finishes drawn on the cloth (FinishDecal.ts): as chosen, and the garment's geometry they are told to. */
  private readonly finishDecal = new FinishDecal();
  private finishChoice: { finishes: readonly Finish[]; hem: number } = { finishes: [], hem: 2.5 };
  private finished: { attributes: { at: THREE.BufferAttribute; kind: THREE.BufferAttribute }; g: GarmentGeometry; pattern: Pattern | null } | null = null;
  /** Buttons and zips, drawn on the cloth (FastenerDecal.ts). */
  private readonly fasteners = new FastenerDecal();
  /** Pattern coordinates of the garment on screen (its UVs), for placing the embroidery. */
  private garmentRest: Float32Array | null = null;
  /** An embroidery is shown and waits for cloth under the middle of the view to be placed on. */
  private embroideryUnplaced = false;
  /** Pattern of the latest garment asked for: the one on screen once its mesh arrives. */
  private dressing: Pattern | null = null;
  /** The pattern whose free edges are finished: the whole garment, also while it is sewn step by step. */
  private finishing: Pattern | null = null;
  private cursor = "";
  private readonly bodyGeo = new THREE.BufferGeometry();
  private readonly body: THREE.Mesh;
  /** The dog a dog's garment is sewn on (pattern/types.ts onDog), shown instead of the mannequin. */
  private readonly dogMesh: THREE.Mesh;
  private dog: DogBody | null = null;
  /** The dogs built (lib/avatar/dog/body.ts, about a second each), by their measures: the last few. */
  private readonly dogs = new Map<string, DogBody>();
  /** Builds the dogs off the main thread (lib/avatar/dog/dog.worker.ts), made on the first dog. */
  private dogWorker: Worker | null = null;
  /** The latest build asked for: the worker skips the ones asked for before it (dog.worker.ts). */
  private dogWaiting: { id: number; resolve: (dog: DogBody) => void; reject: (e: unknown) => void } | null = null;
  private dogRequests = 0;
  /** Height of the figure's frame that stands the mannequin on the plinth (setBody); a dog stands on it at 0. */
  private humanLift = 0;
  private readonly fabric: FabricMaterial;
  private readonly simulator: GarmentSimulator;
  private garment: Garment | null = null;
  /** null: fabric rendering; otherwise the fit map is shown. */
  private fitMode: FitMode | null = null;
  private readonly fitMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  private shape: BodyShape | null = null;
  /** Rest pose of the current morphology (an A-pose): measured, and sent to be dressed. */
  private restPositions: Float32Array;
  private restNormals: Float32Array;
  /**
   * The same body as it stands (avatar/motion.ts standingBody): what is shown when it stands
   * still, and what the animator's bone transforms apply to (the geometry holds the posed body).
   */
  private stand!: ReturnType<typeof standingBody>;
  private skeleton!: Skeleton;
  private animator!: Animator;
  /** Animation clock (s). */
  private clock = 0;
  private lag = 0;
  /** Simulated frames submitted to the GPU and not completed. */
  private gpuInFlight = 0;
  private walkWanted = false;
  private cadence = CADENCE.default;
  private posture: Posture = "standing";
  private posed = false;
  private readonly bones: Float32Array;
  /** CPU mode: pose of the latest simulated frame. */
  private cpuBones: Float32Array | null = null;
  private slicer: MeshSlicer | null = null;
  private tween: Tween | null = null;
  /** Scale of the views for the body shown (setBody): 1 for an adult. */
  private viewScale = 1;
  /** What the morphology shown changes in the walk (setBody). */
  private gait: Gait = NORMAL_GAIT;
  private lastFrameTime = 0;

  static async create(container: HTMLElement): Promise<GarmentViewer> {
    const renderer = new THREE.WebGPURenderer({ antialias: true });
    const [anny] = await Promise.all([loadAnnyModel(), renderer.init()]);
    return new GarmentViewer(container, renderer, anny);
  }

  private constructor(
    private readonly container: HTMLElement,
    private readonly renderer: THREE.WebGPURenderer,
    private readonly anny: AnnyModel,
  ) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.backend = (renderer.backend as any).isWebGPUBackend ? "WebGPU" : "WebGL 2";
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    Object.assign(renderer.domElement.style, { display: "block", width: "100%", height: "100%", touchAction: "none" });
    container.appendChild(renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(28, 1, 0.05, 50);
    this.camera.position.set(...VIEWS.face.pos);
    this.controls = new OrbitControls(this.camera, renderer.domElement);
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.08,
      minDistance: 0.8,
      maxDistance: 7,
      maxPolarAngle: Math.PI * 0.53,
      autoRotateSpeed: 1.2,
    });
    this.controls.target.set(...VIEWS.face.target);
    this.controls.addEventListener("start", () => (this.tween = null));

    this.setupStudio();

    // Mannequin: positions are rewritten on every morphology change and every posed frame.
    this.restPositions = Float32Array.from(anny.base);
    this.restNormals = new Float32Array(anny.base.length);
    this.bones = new Float32Array(anny.meta.bones.labels.length * BONE_STRIDE);
    this.bodyGeo.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(anny.base), 3));
    this.bodyGeo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(anny.base.length), 3));
    this.bodyGeo.setIndex(new THREE.BufferAttribute(anny.indices, 1));
    this.body = new THREE.Mesh(
      this.bodyGeo,
      new THREE.MeshPhysicalMaterial({ color: "#efe9e0", roughness: 0.55, clearcoat: 0.1, clearcoatRoughness: 0.6 }),
    );
    this.body.castShadow = this.body.receiveShadow = true;
    this.body.frustumCulled = false; // posed on the CPU, bounds of the standing pose
    this.figure.add(this.body);
    this.dogMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshPhysicalMaterial({ color: "#d9c8b0", roughness: 0.7, clearcoat: 0.05, clearcoatRoughness: 0.7 }));
    this.dogMesh.castShadow = this.dogMesh.receiveShadow = true;
    this.dogMesh.visible = false;
    this.figure.add(this.dogMesh);
    this.scene.add(this.figure);
    this.setBody(anny.defaults());
    this.handles = new HandHandles(this.camera, renderer.domElement, this.figure, this.controls);
    this.handles.onDrag = (side, target) => this.setHandTarget(side, target);
    // Hidden (showFigure), the body hides nothing from the pointer.
    const skin = () =>
      this.body.visible ? { positions: this.bodyGeo.getAttribute("position").array, triangles: anny.indices }
      : this.dogMesh.visible && this.dog ? { positions: this.dog.positions, triangles: this.dog.indices }
      : null;
    // Before every other tool: in hand, the tape measure takes the presses on the cloth.
    this.tape = new TapeMeasure(this.camera, renderer.domElement, this.figure, this.controls, () => this.tapeScene(), skin, () => this.garmentGeometry?.thickness ?? 0);
    this.tape.onRead = (reading) => this.onTape?.(reading);
    // Before the pattern overlay and the cloth's hold: a press on the embroidery moves it.
    this.embroidery = new EmbroideryDecal(this.camera, renderer.domElement, this.figure, this.controls, () => this.pickable(), skin, () => this.garmentRest);
    this.embroidery.onPlace = (shown, done) => {
      const p = this.scalePlacement(shown, 1 / this.patternScale);
      if (done) this.embroideryPlacement = p;
      this.onEmbroideryPlace?.(p, done);
    };
    // Before the cloth's hold: a pattern point wins over the cloth under it.
    this.overlay = new PatternOverlay(this.camera, renderer.domElement, this.figure, this.controls, () => this.pickable(), skin);
    this.overlay.onEdit = (key, move, done) => this.onPatternEdit?.(key, move, done);
    this.overlay.onFocus = (key) => this.onPatternFocus?.(key);
    this.overlay.onEdge = (key) => this.onPatternEdge?.(key);
    this.overlay.onPiece = (id) => this.onPatternPiece?.(id);
    this.overlay.onSeamPick = (key, reverse, add, range) => this.onSeamPick?.(key, reverse, add, range);
    this.overlay.onSeamStretch = (stretch) => this.onSeamStretch?.(stretch);
    this.overlay.onProposals = (proposals) => this.onSeamProposals?.(proposals);
    this.overlay.onMagnet = (seam) => this.onSeamMagnet?.(seam);
    this.overlay.onTwisted = (seams) => this.onSeamsTwisted?.(seams);
    this.overlay.onSeamAim = (at) => this.onSeamAim?.(at);
    this.grabber = new ClothGrab(this.camera, renderer.domElement, this.figure, this.controls, () => this.pickable(), skin);
    this.grabber.onStart = (triangle, point) => this.startGrab(triangle, point);
    this.grabber.onMove = (target) => {
      const g = this.garment;
      if (g?.gpu) g.gpu.solver.moveGrab(target);
      else if (g) this.simulator.grab({ target });
    };
    this.grabber.onEnd = () => {
      const g = this.garment;
      if (g?.gpu) {
        g.gpu.solver.setGrab(null);
      } else if (g) this.simulator.grab({ release: true });
    };

    this.fabric = new FabricMaterial(renderer.getMaxAnisotropy());
    this.embroidery.apply(this.fabric.material, this.fasteners.color(this.pockets.color(this.finishDecal.color(materialColor.rgb))));
    this.simulator = new GarmentSimulator({
      onMesh: (m) => this.showCpuGarment(m),
      onModel: (m) => this.startGpuGarment(m, m.model, m.sdf),
      onFrame: (positions, time, progress, bones) => this.updateGarment(positions, time, progress, bones),
      onTangles: (tangle) => this.garment?.gpu?.solver.setTangles(tangle),
      onTethers: (tethers) => this.garment?.gpu?.solver.setTethers(tethers),
    });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    renderer.setAnimationLoop((time) => this.frame(time));
  }

  get model(): AnnyModel {
    return this.anny;
  }

  // --- Body -----------------------------------------------------------------

  /** Recomputes the mannequin for a morphology and stands it on the plinth. */
  setBody(phenotype: Phenotype, localChanges: LocalChanges = {}, gait: Gait = NORMAL_GAIT) {
    this.gait = gait;
    const attr = this.bodyGeo.getAttribute("position") as THREE.BufferAttribute;
    const normals = this.bodyGeo.getAttribute("normal") as THREE.BufferAttribute;
    const shape = this.anny.compute(phenotype, localChanges, this.restPositions);
    let minY = Infinity;
    for (let i = 1; i < shape.positions.length; i += 3) minY = Math.min(minY, shape.positions[i]);
    this.humanLift = PLINTH_H - minY;
    if (!this.dogMesh?.visible) this.figure.position.y = this.humanLift;
    (attr.array as Float32Array).set(shape.positions);
    this.bodyGeo.computeVertexNormals();
    this.restNormals.set(normals.array as Float32Array);
    this.shape = shape;
    this.slicer = null;
    // A child is framed as an adult is: the views shrink with the body, and the camera follows when it changes size.
    const scale = Math.min(1, Math.max(0.3, AnnyModel.stature(shape.positions) / FRAMED_STATURE));
    if (Math.abs(scale - this.viewScale) > 0.04) {
      const old = this.viewScale, target = this.controls.target, offset = this.camera.position.clone().sub(target);
      this.viewScale = scale;
      const y = PLINTH_H + ((target.y - PLINTH_H) * scale) / old;
      this.moveTo(offset.multiplyScalar(scale / old).add(new THREE.Vector3(target.x, y, target.z)).toArray(), [target.x, y, target.z]);
    }

    const { labels, parents } = this.anny.meta.bones;
    this.skeleton = new Skeleton(labels, parents, shape.joints, shape.positions, this.anny.skin);
    if (this.animator) {
      this.animator.skeleton = this.skeleton;
      this.animator.restore(this.clock);
    } else this.animator = new Animator(this.skeleton);
    // The steps and the cadence follow the legs and the morphology (motion.ts).
    this.animator.setGait(gait, this.clock);
    // Shown standing (arms along the body), never in the rest pose.
    this.stand = standingBody(this.animator, { positions: shape.positions, normals: this.restNormals, joints: shape.joints }, this.anny.skin);
    (attr.array as Float32Array).set(this.stand.positions);
    (normals.array as Float32Array).set(this.stand.normals);
    attr.needsUpdate = normals.needsUpdate = true;
    this.bodyGeo.computeBoundingSphere();
    this.posed = false;
  }


  /** Poses the rendered body by bone transforms from the standing pose (null: standing still). */
  private poseBody(bones: Float32Array | null) {
    if (!bones && !this.posed) return;
    const attr = this.bodyGeo.getAttribute("position") as THREE.BufferAttribute;
    const normals = this.bodyGeo.getAttribute("normal") as THREE.BufferAttribute;
    if (bones) {
      skinVertices(this.stand.positions, this.stand.normals, this.anny.skin, bones, attr.array as Float32Array, normals.array as Float32Array);
    } else {
      (attr.array as Float32Array).set(this.stand.positions);
      (normals.array as Float32Array).set(this.stand.normals);
    }
    attr.needsUpdate = normals.needsUpdate = true;
    this.posed = !!bones;
  }

  // --- Motion -----------------------------------------------------------------

  /** Walks in place (looped) or stops; with a garment, starts once it is sewn. */
  setWalking(on: boolean) {
    this.walkWanted = on;
    if (on) this.posture = "standing"; // the mannequin stands up to walk
    this.animator.setWalking(on, this.clock);
    if (this.garment?.cpu) this.simulator.motion({ walk: on });
  }

  /** Standing, seated or squatting (eased); sitting or squatting stops the walk. With a garment, applied once it is sewn. */
  setPosture(posture: Posture) {
    this.posture = posture;
    if (posture !== "standing") this.walkWanted = false;
    this.animator.setPosture(posture, this.clock);
    if (this.garment?.cpu) this.simulator.motion({ posture });
  }

  /** What the cadence set (an adult's) is multiplied by for the body shown (motion.ts: its legs, its gait). */
  get cadenceScale(): number {
    return this.animator.cadenceScale;
  }

  /** Walking cadence (steps per minute). */
  setCadence(stepsPerMinute: number) {
    this.cadence = stepsPerMinute;
    this.animator.setCadence(stepsPerMinute, this.clock);
    if (this.garment?.cpu) this.simulator.motion({ cadence: stepsPerMinute });
  }

  /**
   * Places an arm by its wrist (body frame, m), by inverse kinematics; null gives it
   * back to the arm spread. With a garment, applied once it is sewn.
   */
  setHandTarget(side: Side, target: Vec3 | null) {
    this.animator.setHandTarget(side, target, this.clock);
    if (this.garment?.cpu) this.simulator.motion({ hand: { side, target } });
    const t = this.animator.handTargets;
    this.onHandsChange?.({ L: !!t.L, R: !!t.R });
  }

  /** Both arms back to the arm spread. */
  releaseHands() {
    for (const side of ["L", "R"] as const) if (this.animator.handTargets[side]) this.setHandTarget(side, null);
  }

  /** Shows the wrist handles. */
  setHandlesVisible(on: boolean) {
    this.handles.setVisible(on);
  }

  /** Wrist positions (body frame) for the given bone transforms (null: standing still). */
  private wrists(bones: Float32Array | null): Record<Side, Vec3> {
    const out = {} as Record<Side, Vec3>;
    for (const side of ["L", "R"] as const) {
      const [x, y, z] = this.stand.joints[`wrist.${side}`] ?? [0, 0, 0];
      const k = this.skeleton.index[`wrist.${side}`];
      if (!bones || k === undefined) {
        out[side] = [x, y, z];
        continue;
      }
      const o = k * BONE_STRIDE;
      out[side] = [0, 1, 2].map((r) => bones[o + 4 * r] * x + bones[o + 4 * r + 1] * y + bones[o + 4 * r + 2] * z + bones[o + 4 * r + 3]) as Vec3;
    }
    return out;
  }

  /** One full turn on the plinth (stops walking first). */
  turn() {
    this.walkWanted = false;
    this.animator.startTurn(this.clock);
    if (this.garment?.cpu) this.simulator.motion({ turn: true });
  }

  /** Starts a new garment's timeline: standing still while it is sewn, then the requested walk. */
  private restartMotion(params: Pick<ClothParams, "sewTime" | "settleTime">) {
    this.animator.reset();
    this.animator.holdUntil(this.clock + params.sewTime + params.settleTime + MOTION_DELAY);
    this.animator.restore(this.clock);
    if (this.walkWanted) this.animator.setWalking(true, this.clock);
    this.cpuBones = null;
  }

  /** Current body shape with its (lazily built, shared) cross-section index. */
  private current(): { shape: BodyShape; slicer: MeshSlicer } | null {
    if (!this.shape) return null;
    if (!this.slicer) this.slicer = new MeshSlicer(this.shape.positions, this.anny.indices);
    return { shape: this.shape, slicer: this.slicer };
  }

  /** Tape measurements of the current mannequin. */
  measure(): BodyMeasurement | null {
    const c = this.current();
    return c && measureBody(c.shape, this.anny.indices, c.slicer);
  }

  /** Inputs for drafting a top garment on the current mannequin. */
  patternInputs(body: BodyMeasurement): { measures: BodyMeasures; torso: TorsoFrame } | null {
    const c = this.current();
    return c && measureForPattern(c.shape, this.anny.indices, body, c.slicer);
  }

  /**
   * The garment's ease at the chest, the waist and the hips (lib/garment/ease.ts), on the
   * garment as it is now (GPU mode: its positions read back first). null while the body moves
   * or holds a posture — ease is taken standing —, before the garment is there, or for a thing
   * that is not worn.
   */
  async ease(): Promise<Ease[] | null> {
    const c = this.current(), g = this.garment, pieces = this.garmentPieces;
    // Posed: CPU mode, the worker says so with the frame (cpuBones); GPU mode, the animator.
    const posed = g?.cpu ? !!this.cpuBones : this.animator.sample(this.clock, this.bones);
    if (!c || !g || !pieces || !this.body.visible || posed) return null;
    const positions = g.gpu ? await (g.gpu.solver.readPositions() ?? Promise.resolve(g.positions)) : g.positions;
    if (!positions || this.garment !== g) return null;
    return garmentEase(c.slicer, c.shape.joints, { positions, triangles: g.triangles, piece: pieces.piece, pieceIds: pieces.ids });
  }

  /** Takes the tape measure in hand (TapeMeasure.ts), round the garment or between two points of it; null puts it away. */
  setTape(mode: TapeMode | null) {
    this.tape.set(mode);
  }

  /** Slides the tape that goes round the garment (TapeRound.at, m), or puts it at the chest, the waist or the hips. */
  moveTape(to: number | EaseLevel) {
    if (typeof to === "number") this.tape.slide(to);
    else this.tape.goTo(to);
  }

  /** What the tape measures: the garment, once sewn, and the body or the dog in it. */
  private tapeScene(): TapeScene | null {
    const cloth = this.pickable(), pieces = this.garmentPieces;
    if (!cloth || !pieces) return null;
    const c = this.body.visible ? this.current() : null;
    return {
      garment: { ...cloth, piece: pieces.piece, pieceIds: pieces.ids },
      body: c && { rest: { positions: c.shape.positions, triangles: this.anny.indices }, slicer: c.slicer, restJoints: c.shape.joints, stand: { positions: this.stand.positions, triangles: this.anny.indices }, joints: this.stand.joints },
      dog: this.dogMesh.visible && this.dog ? { positions: this.dog.positions, triangles: this.dog.indices } : null,
    };
  }

  // --- Garment --------------------------------------------------------------

  /** Sews and drapes a pattern on the current mannequin (in a worker). */
  dress(pattern: Pattern, torso: TorsoFrame, cloth: Partial<ClothParams> = {}, finishing: Pattern = pattern) {
    if (!this.shape) return;
    this.dressing = pattern;
    this.finishing = finishing;
    // The new garment is placed on the body standing still: ease back to that meanwhile.
    this.animator.fadeToRest(this.clock);
    this.onSimProgress?.(0);
    if (!onDog(pattern.kind) || !pattern.dog) return this.sew(pattern, torso, cloth, null);
    const key = dogKey(pattern.dog);
    const built = this.dogs.get(key);
    if (built) return this.sew(pattern, torso, cloth, built);
    // The garment asked for before must not arrive while the dog is being built.
    this.simulator.cancel();
    void this.buildDog(pattern.dog).then((dog) => {
      this.dogs.set(key, dog);
      if (this.dogs.size > 6) this.dogs.delete(this.dogs.keys().next().value!);
      // Another garment asked for meanwhile: that one is sewn, not this one.
      if (this.dressing === pattern && this.shape) this.sew(pattern, torso, cloth, dog);
    }, (e: unknown) => {
      // Nothing is sewn: the sewing ends where it stands (the garment before stays), as a failed simulation's does.
      console.error("Dog build failed:", e);
      if (this.dressing === pattern) this.onSimProgress?.(1);
    });
  }

  /** dress, once its dog (if any) is built: shows the dog and sends the garment to the simulator. */
  private sew(pattern: Pattern, torso: TorsoFrame, cloth: Partial<ClothParams>, dog: DogBody | null) {
    if (!this.shape) return;
    if (dog) this.putDog(dog);
    const { labels, parents } = this.anny.meta.bones;
    this.simulator.dress({
      mode: this.gpuDevice ? "gpu" : "cpu",
      pattern,
      torso,
      cloth,
      ...(dog && { dog: { measures: dog.measures, scales: dog.scales, positions: dog.positions, normals: dog.normals, indices: dog.indices } }),
      body: {
        positions: Float32Array.from(this.shape.positions),
        normals: Float32Array.from(this.restNormals),
        indices: this.anny.indices,
        joints: this.shape.joints,
        skin: this.anny.skin,
        rig: { labels, parents },
      },
      motion: { walking: this.walkWanted, cadence: this.cadence, hands: this.animator.handTargets, posture: this.posture, gait: this.gait },
    });
  }

  /** Builds the dog of these measures in the dog worker; a build asked for before and not done yet is dropped. */
  private buildDog(measures: DogMeasures): Promise<DogBody> {
    if (!this.dogWorker) {
      const worker = new Worker(new URL("../avatar/dog/dog.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent<DogResponse>) => {
        const w = this.dogWaiting;
        if (w?.id !== e.data.id) return;
        this.dogWaiting = null;
        if ("dog" in e.data) w.resolve(e.data.dog);
        else w.reject(new Error(e.data.error));
      };
      // The worker could not load: the next dog gets a new one.
      worker.onerror = (e) => {
        this.dogWaiting?.reject(e.message);
        this.dogWaiting = null;
        worker.terminate();
        if (this.dogWorker === worker) this.dogWorker = null;
      };
      this.dogWorker = worker;
    }
    const id = ++this.dogRequests;
    this.dogWorker.postMessage({ id, measures } satisfies DogRequest);
    return new Promise((resolve, reject) => (this.dogWaiting = { id, resolve, reject }));
  }

  /** Puts this dog in the dog's mesh, in a geometry of its own (the last one freed). */
  private putDog(dog: DogBody) {
    if (dog === this.dog) return;
    this.dog = dog;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(dog.positions, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(dog.normals, 3));
    geo.setIndex(new THREE.BufferAttribute(dog.indices, 1));
    geo.computeBoundingSphere();
    this.dogMesh.geometry.dispose();
    this.dogMesh.geometry = geo;
  }

  setFabric(textile: Textile, colors: TextileColors, scale = 1) {
    this.fabric.set(textile, colors, scale);
  }

  // --- The pattern on the garment ----------------------------------------------

  /**
   * Draws the pattern on the garment (2D editor open): its edges in the colours `colorOf`
   * gives them, its points where they sit on the cloth, draggable (onPatternEdit). Null hides it.
   */
  setPatternOverlay(colorOf: EdgeColor | null) {
    this.overlay.show(colorOf);
    if (colorOf && this.garment?.positions) this.overlay.update(this.garment.positions);
  }

  /** The pattern's points as the 2D editor currently draws them (being edited or not). */
  setPatternHandles(handles: Handle[]) {
    this.overlay.setHandles(handles);
  }

  /** Highlights the point selected or hovered in the 2D editor. */
  setPatternFocus(key: string | null) {
    this.overlay.setFocus(key);
  }

  /** Highlights edges of the pattern on the garment (`piece/edge`: those of the seam pointed at in the 2D editor's list). */
  setPatternHighlight(edges: ReadonlySet<string>) {
    this.overlay.setHighlight(edges);
  }

  /** Tints pieces of the pattern on the garment (their ids: the piece pointed at in the 2D editor, or here). */
  setPatternPieces(pieces: ReadonlySet<string>) {
    this.overlay.setPieces(pieces);
  }

  /** The 2D editor's "Couture" tool, on the garment too (null: off); `from`: its first edge (`piece/edge`), once chosen. */
  setSeamTool(tool: { from: string | null; more?: readonly string[] } | null) {
    this.overlay.setSeamTool(tool);
  }

  /** How edge `b` is best sewn to edge `a` (`piece/edge`) as they lie on the garment now: against its direction or along it; null if they are not on it. */
  /** One edge sewn to several, as they lie on the garment (PatternOverlay.seamPlan). */
  seamPlan(a: string, bs: string[]): { b: string; reverse: boolean }[] | null {
    return this.overlay.seamPlan(a, bs);
  }

  orientSeam(a: string, b: string, ra?: [number, number] | null, rb?: [number, number] | null): boolean | null {
    return this.overlay.orientation(a, b, ra, rb);
  }

  /** The seams proposed shown on the garment, in grey basting threads. */
  setSeamProposals(proposals: readonly SeamProposal[]) {
    this.overlay.setProposals(proposals);
  }

  /** The seams shown as twisting on the garment (their ids), their basting threads in red. */
  setTwistedSeams(seams: ReadonlySet<string>) {
    this.overlay.setTwisted(seams);
  }

  /** The new garment on screen, for the overlay: drawn on it once it has fallen into its drape. */
  private overlayGarment(g: GarmentGeometry) {
    this.overlay.hold(true);
    if (this.dressing) this.overlay.setGarment({ pattern: this.dressing, rest: g.rest, triangles: g.triangles, piece: g.piece, pieceIds: g.pieceIds, outline: g.outline, thickness: g.thickness }, g.initial);
  }

  // --- Holding the cloth ------------------------------------------------------

  /** The cloth as it can be picked: once sewn, where it was last seen from this side. */
  private pickable(): PickMesh | null {
    const g = this.garment;
    if (!g?.positions || (g.gpu ? g.gpu.solver.time : g.time) < g.grabFrom) return null;
    return { positions: g.positions, triangles: g.triangles };
  }

  /** The pointer takes hold of the cloth at `point`, on `triangle`; false if it cannot. */
  private startGrab(triangle: number, point: Vec3): boolean {
    const g = this.garment;
    if (!g?.positions) return false;
    if (g.gpu) {
      const patch = selectGrab(g.gpu.model, g.positions, triangle, point);
      if (!patch) return false;
      g.gpu.solver.setGrab(patch, point);
      g.gpu.done = false; // wakes the simulation up
    } else this.simulator.grab({ start: { triangle, point } });
    this.overlay.takenAt(triangle); // the magnet sews an edge of the piece held
    return true;
  }

  /**
   * GPU mode: keeps the positions known on this side up to date (read back: a few frames late
   * while the cloth moves) — for picking, and every frame for the pattern drawn on the garment
   * (its basting threads even while it is being sewn).
   */
  private refreshPick(g: Garment, now: number) {
    const gpu = g.gpu;
    const drawn = this.overlay.following;
    if (!gpu || (this.grabber.holding && !drawn)) return;
    const time = gpu.solver.time;
    if (time === gpu.readTime || (!drawn && (time < g.grabFrom || now - gpu.readAt < PICK_REFRESH))) return;
    const read = gpu.solver.readPositions();
    if (!read) return;
    gpu.readAt = now;
    read
      .then((p) => {
        g.positions = p;
        gpu.readTime = time;
        if (this.garment === g) this.overlay.update(p);
      })
      .catch(() => {});
  }

  /** The renderer's WebGPU device (null with the WebGL 2 fallback). */
  private get gpuDevice(): GPUDevice | null {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this.backend === "WebGPU" ? ((this.renderer.backend as any).device ?? null) : null;
  }

  /**
   * What stands on the plinth: the mannequin; the dog, for a dog's garment (pattern/types.ts
   * onDog); or nothing, for a thing that stands by itself (pattern/types.ts standsAlone), sewn
   * with no body in it and shown alone, looked at from above and from as close as its size asks
   * (a wipe is 10 cm, a cushion 60). Changed when the new garment comes on screen, `initial`
   * being where it is laid; the camera goes to its view then, and again only when another thing
   * (or another dog) comes — not each time the same one is sewn again.
   */
  private showFigure(which: "human" | "dog" | "none", initial: Float32Array) {
    const dog = which === "dog" ? this.dog : null;
    const name = which === "human" ? null : dog ? `dog:${dog.measures.back}:${dog.measures.chest}:${dog.measures.height}` : (this.dressing?.name ?? "");
    if (this.body.visible === (which === "human") && this.dogMesh.visible === !!dog && this.framed === name) return;
    this.body.visible = which === "human";
    this.dogMesh.visible = !!dog;
    // The dog's frame has its paws at 0 (lib/avatar/dog/body.ts), the mannequin's its own.
    this.figure.position.y = dog ? PLINTH_H : this.humanLift;
    this.framed = name;
    if (which === "human") return this.goTo("face");
    if (dog) {
      // From the front left and a little above, the whole dog in view: its length is about one and a half backs, its middle a little ahead of the origin (lib/avatar/dog/body.ts).
      const { back, height } = dog.measures;
      const length = (1.5 * back) / 100, target: [number, number, number] = [0, PLINTH_H + (0.6 * height) / 100, (0.05 * back) / 100];
      const dist = Math.max(this.controls.minDistance, 3.6 * Math.max(length, (1.4 * height) / 100));
      const dir = new THREE.Vector3(0.8, 0.35, 0.6).normalize().multiplyScalar(dist);
      return this.moveTo([target[0] + dir.x, target[1] + dir.y, target[2] + dir.z], target);
    }
    let reach = 0;
    for (let i = 0; i < initial.length; i += 3) reach = Math.max(reach, Math.hypot(initial[i], initial[i + 2]));
    const { pos, target } = VIEWS.objet;
    const from = new THREE.Vector3(...pos).sub(new THREE.Vector3(...target));
    // The preset's distance is a 45 cm cushion's (0.32 m from its middle to its corners).
    from.multiplyScalar(Math.min(1.15, Math.max(this.controls.minDistance / from.length(), reach / 0.32)));
    this.moveTo([from.x + target[0], from.y + target[1], from.z + target[2]], target);
  }
  /** The thing the camera was last brought to (its pattern's name); null: the mannequin. */
  private framed: string | null = null;

  private addGarment(garment: Garment, initial: Float32Array) {
    this.removeGarment();
    const kind = this.dressing?.kind;
    this.showFigure(!kind ? "human" : standsAlone(kind) ? "none" : onDog(kind) ? "dog" : "human", initial);
    garment.mesh.castShadow = garment.mesh.receiveShadow = true;
    this.figure.add(garment.mesh);
    this.garment = garment;
    this.tape.garmentChanged();
    this.setFitMap(this.fitMode);
  }

  // --- Embroidery ------------------------------------------------------------

  /**
   * The embroidery sewn on the garment (null: none): its stitches (0.1 mm, centred), its
   * threads' colours and the side of the square it is drawn in (mm).
   */
  setEmbroidery(design: Design | null, colors: string[], sideMm: number) {
    this.embroidery.setDesign(design, colors, sideMm);
    this.embroideryUnplaced = !!design && !this.embroideryPlacement;
  }

  /**
   * Where the embroidery is on the pattern. With none it goes where the middle of the view
   * falls on the cloth, and `onEmbroideryPlace` tells where.
   */
  setEmbroideryPlacement(placement: EmbroideryPlacement | null) {
    this.embroideryPlacement = placement;
    if (!this.embroidery.dragging) this.embroidery.setPlacement(placement && this.scalePlacement(placement, this.patternScale));
    this.embroideryUnplaced = this.embroidery.hasDesign && !placement;
  }
  private embroideryPlacement: EmbroideryPlacement | null = null;

  /**
   * The pattern piece of each vertex, on the garment's geometry and for picking: pieces lie over
   * one another in pattern coordinates (a sleeve over the front), so the embroidery is kept to
   * the piece it was placed on.
   */
  private markPieces(geometry: THREE.BufferGeometry, g: GarmentGeometry) {
    geometry.setAttribute("piece", new THREE.BufferAttribute(shellPieces(g.rest, g.triangles, g.piece), 1));
    this.garmentPieces = { piece: g.piece, ids: g.pieceIds };
    this.embroidery.setPieces(this.garmentPieces);
    this.pockets.setPieces(g.pieceIds);
    this.fasteners.setPieces(g.pieceIds);
    // The pattern being dressed is this mesh's: the simulator drops the meshes of the requests before the latest (GarmentSimulator.ts).
    const pattern = this.finishing;
    const values = this.finishArrays(g, pattern);
    const attributes = { at: new THREE.BufferAttribute(values.at, 4), kind: new THREE.BufferAttribute(values.kind, 4) };
    geometry.setAttribute("finish", attributes.at);
    geometry.setAttribute("finishKind", attributes.kind);
    // Kept for the garment shown last (the one it replaces is taken off after: its finishes are not drawn again).
    this.finished = { attributes, g, pattern };
  }

  /** The finish attributes of the garment's solid (FinishDecal.ts finishValues), for the finishes chosen. */
  private finishArrays(g: GarmentGeometry, pattern: Pattern | null): { at: Float32Array; kind: Float32Array } {
    const lines = pattern ? finishLines(pattern, this.finishChoice.finishes, this.finishChoice.hem) : [];
    const v = finishValues(g.rest, g.piece, g.pieceIds, lines);
    return { at: shellValues(g.rest, g.triangles, v.at, 4), kind: shellValues(g.rest, g.triangles, v.kind, 4) };
  }

  /**
   * How the free edges are finished (lib/pattern/finish.ts: the finishes chosen, the others each
   * edge's default) and the hem allowance (cm) a turned hem is stitched at: drawn on the cloth.
   */
  setFinishes(finishes: readonly Finish[], hem: number) {
    const was = this.finishChoice;
    if (was.hem === hem && was.finishes.length === finishes.length && was.finishes.every((f, i) => f.piece === finishes[i].piece && f.edge === finishes[i].edge && f.kind === finishes[i].kind)) return;
    this.finishChoice = { finishes, hem };
    const f = this.finished;
    if (!f) return;
    const values = this.finishArrays(f.g, f.pattern);
    (f.attributes.at.array as Float32Array).set(values.at);
    (f.attributes.kind.array as Float32Array).set(values.kind);
    f.attributes.at.needsUpdate = f.attributes.kind.needsUpdate = true;
  }
  private garmentPieces: { piece: Uint8Array; ids: string[] } | null = null;

  private placeEmbroideryInView() {
    const at = this.embroidery.centerOfView();
    if (!at) return;
    this.embroideryUnplaced = false;
    const shown = { center: at.center, piece: at.piece, angle: 0 };
    const placement = this.scalePlacement(shown, 1 / this.patternScale);
    this.embroideryPlacement = placement;
    this.embroidery.setPlacement(shown);
    this.onEmbroideryPlace?.(placement, true);
  }

  /**
   * The pattern's grading (lib/pattern/grade.ts: 1 for an adult, less on a child): the
   * embroidery's place is kept as on the adult's pattern, and shown where it falls on the
   * child's — the design itself keeps its size, the stitches being what the machine sews.
   */
  setPatternScale(scale: number) {
    if (!(scale > 0) || scale === this.patternScale) return;
    this.patternScale = scale;
    if (this.embroideryPlacement && !this.embroidery.dragging) this.embroidery.setPlacement(this.scalePlacement(this.embroideryPlacement, scale));
  }
  private patternScale = 1;
  private scalePlacement(p: EmbroideryPlacement, k: number): EmbroideryPlacement {
    return k === 1 ? p : { ...p, center: [p.center[0] * k, p.center[1] * k] };
  }

  /** The buttons and zips to draw on the garment (pattern coordinates, cm; lib/pattern/fastener.ts fastenerDecals). */
  setFasteners(decals: FastenerDecals) {
    this.fasteners.setFasteners(decals);
  }

  /** The patch pockets to draw on the garment (pattern coordinates, cm; lib/pattern/pocket.ts): in relief over the cloth, their topstitching drawn on them. */
  setPockets(pockets: readonly Pocket[]) {
    this.pockets.setPockets(pockets);
    this.shownPockets = pockets;
    this.buildPockets();
  }
  private shownPockets: readonly Pocket[] = [];
  /** The garment's mesh as the simulation gave it, what the pockets are built on. */
  private garmentGeometry: GarmentGeometry | null = null;
  /** The pockets in relief (PocketShell.ts), on the garment shown. */
  private pocketSolid: { mesh: THREE.Mesh; update?: () => void; gpu?: GpuPocketShell; dispose: () => void } | null = null;

  /** The pockets' solid, built again on the garment shown (a pocket put on, moved, taken off; another garment). */
  private buildPockets() {
    this.pocketSolid?.mesh.removeFromParent();
    this.pocketSolid?.dispose();
    this.pocketSolid = null;
    const g = this.garment, geo = this.garmentGeometry;
    if (!g || !geo) return;
    const pg = pocketGeometry(geo.rest, geo.triangles, geo.piece, geo.pieceIds, this.shownPockets, geo.thickness);
    if (!pg) return;
    if (g.cpu) {
      const cpu = g.cpu;
      const { geometry, position, normal } = pocketBuffers(pg);
      const update = () => g.positions && updatePockets(pg, g.positions, cpu.vertexNormals, position, normal);
      update();
      this.pocketSolid = { mesh: new THREE.Mesh(geometry, this.fabric.material), update, dispose: () => geometry.dispose() };
    } else if (g.gpu && this.gpuDevice) {
      const shell = new GpuPocketShell(this.renderer, pg, g.gpu.solver.positions, g.gpu.shell.normalBuffer);
      const encoder = this.gpuDevice.createCommandEncoder();
      shell.encode(encoder);
      this.gpuDevice.queue.submit([encoder.finish()]);
      this.pocketSolid = { mesh: new THREE.Mesh(shell.geometry, this.fabric.material), gpu: shell, dispose: () => shell.dispose() };
    }
    const mesh = this.pocketSolid?.mesh;
    if (!mesh) return;
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.visible = !this.fitMode;
    this.figure.add(mesh);
  }

  /** Shows the fit map (tension or stretch) instead of the fabric, or back (null). */
  setFitMap(mode: FitMode | null) {
    this.fitMode = mode;
    const g = this.garment;
    if (!g) return;
    g.mesh.material = mode ? this.fitMaterial : this.fabric.material;
    if (this.pocketSolid) this.pocketSolid.mesh.visible = !mode;
    if (mode) g.setFitMode(mode);
  }

  /** CPU mode: the worker simulates and streams positions; the shell is built here. */
  private showCpuGarment(g: GarmentGeometry) {
    this.garmentRest = g.rest;
    const shell = new ClothShell(g.rest, g.triangles, g.thickness, g.tensile);
    this.markPieces(shell.geometry, g);
    shell.update(g.initial);
    this.animator.reset(); // the worker owns the timeline now
    this.cpuBones = null;
    this.addGarment({
      mesh: new THREE.Mesh(shell.geometry, this.fabric.material),
      triangles: g.triangles,
      positions: g.initial,
      time: 0,
      grabFrom: g.grabFrom,
      cpu: shell,
      setFitMode: (mode) => shell.setFitMode(mode),
      dispose: () => shell.dispose(),
    }, g.initial);
    this.garmentGeometry = g;
    this.buildPockets();
    this.overlayGarment(g);
    this.onSimBackend?.("cpu");
  }

  private updateGarment(positions: Float32Array, time: number, progress: number, bones: Float32Array | null) {
    if (!this.garment?.cpu) return;
    this.garment.cpu.update(positions);
    this.garment.positions = positions;
    this.pocketSolid?.update?.();
    this.garment.time = time;
    this.overlay.update(positions);
    if (progress >= 1) this.overlay.hold(false);
    this.cpuBones = bones;
    this.onSimProgress?.(progress);
  }

  /** GPU mode: simulation and shell run on the renderer's device, every frame. */
  private startGpuGarment(g: GarmentGeometry, model: ClothModel, sdf: SdfGrid) {
    const device = this.gpuDevice;
    if (!device) return;
    this.garmentRest = g.rest;
    const solver = new GpuClothSolver(device, model, g.initial, sdf, this.skeleton.count);
    this.restartMotion(model.params);
    const shell = new GpuClothShell(this.renderer, g.rest, g.triangles, g.thickness, g.tensile, solver.positions);
    this.markPieces(shell.geometry, g);
    const rebuildShell = () => {
      const encoder = device.createCommandEncoder();
      shell.encode(encoder);
      this.pocketSolid?.gpu?.encode(encoder);
      device.queue.submit([encoder.finish()]);
    };
    rebuildShell();
    const mesh = new THREE.Mesh(shell.geometry, this.fabric.material);
    mesh.frustumCulled = false;
    this.addGarment({
      mesh,
      triangles: g.triangles,
      positions: null,
      time: 0,
      grabFrom: g.grabFrom,
      gpu: {
        solver,
        shell,
        model,
        duration: model.params.duration,
        sewTime: model.params.sewTime,
        fastenedAt: model.fastenedAt,
        done: false,
        still: 0,
        lastMotion: -1,
        measuredAt: -Infinity,
        movedAt: -Infinity,
        untangledAt: -Infinity,
        bindSent: false,
        readTime: -1,
        readAt: -Infinity,
      },
      setFitMode: (mode) => {
        shell.setFitMode(mode);
        rebuildShell(); // the simulation may be over: refresh the colours now
      },
      dispose: () => {
        solver.dispose();
        shell.dispose();
      },
    }, g.initial);
    this.garmentGeometry = g;
    this.buildPockets();
    this.overlayGarment(g);
    this.onSimBackend?.("gpu");
  }

  /**
   * One rendered frame of GPU simulation, in real time; rest detection.
   * Advances the clock.
   */
  private stepGpuGarment(gpu: NonNullable<Garment["gpu"]>, interval: number) {
    const { solver, shell } = gpu;
    const holding = this.grabber.holding;
    let frames = 0;
    if (this.gpuInFlight >= MAX_IN_FLIGHT) {
      // The GPU is behind: render only. The body's clock follows the simulation, so
      // the motion slows down rather than piling up work.
      this.lag = 0;
    } else {
      this.lag = Math.min(MAX_LAG, this.lag + Math.max(0, interval) / 1000);
      frames = Math.min(MAX_CATCH_UP, Math.floor(this.lag / SIM_DT));
      this.lag = Math.min(this.lag - frames * SIM_DT, SIM_DT);
    }
    // Motion mode (sim/tether.ts): while the body runs, the garment is held by its tethers.
    solver.tethered = this.animator.running(this.clock);
    if (frames > 0) {
      const t0 = this.clock;
      solver.simulate(frames, SIM_DT, (encoder) => {
        shell.encode(encoder);
        this.pocketSolid?.gpu?.encode(encoder);
      }, (t, out) => this.animator.sample(t0 + t, out));
      this.gpuInFlight++;
      this.gpuDevice?.queue.onSubmittedWorkDone().then(() => this.gpuInFlight--);
      this.clock += frames * SIM_DT;
    }
    if (this.animator.moving(this.clock) || holding) {
      gpu.movedAt = solver.time;
      gpu.still = 0;
    }
    // Fastened to the skeleton before the body first moves (it may go straight into a run), whether
    // or not the garment has come to rest by then.
    if (!gpu.bindSent && !holding && solver.time >= Math.max(bindFrom(gpu.model.params), gpu.movedAt + 0.5) && (this.animator.waiting(this.clock) || !this.animator.sample(this.clock, this.bones))) {
      const read = solver.readPositions();
      if (read) {
        gpu.bindSent = true;
        read.then((p) => this.garment?.gpu === gpu && this.simulator.bind(p)).catch(() => {});
      }
    }
    // Tangled regions: analysed in the worker from read-back positions.
    if (!solver.unlayered && solver.time > selfFrom(gpu.model.params) && solver.time - gpu.untangledAt >= UNTANGLE_INTERVAL) {
      const read = solver.readPositions();
      if (read) {
        const time = (gpu.untangledAt = solver.time);
        read.then((p) => this.garment?.gpu === gpu && this.simulator.untangle(p, time)).catch(() => {});
      }
    }
    // At rest (sim/model.ts REST): no point went anywhere over the last stretches of time, each
    // of them whole after the garment was put together and after the body or the hand last moved.
    if (solver.time - gpu.measuredAt >= REST.window) {
      gpu.measuredAt = solver.time;
      solver.measureMotion();
    }
    const m = solver.motion;
    if (m && m.time !== gpu.lastMotion) {
      gpu.lastMotion = m.time;
      const whole = m.since >= Math.max(gpu.fastenedAt, gpu.movedAt) && m.time - m.since < 2 * REST.window;
      gpu.still = whole && m.max < REST.speed ? gpu.still + 1 : 0;
    }
    gpu.done = !this.animator.pending(this.clock) && !holding && (gpu.still >= REST.windows || solver.time >= restDeadline(gpu.duration, gpu.movedAt));
    if (gpu.done) {
      this.overlay.hold(false);
      // At rest with the body standing: the garment is fastened to the skeleton as it hangs (for
      // the next run) — worked out in the worker, from the positions read back.
      if (!this.animator.sample(this.clock, this.bones)) {
        const read = solver.readPositions();
        if (read) {
          gpu.bindSent = true;
          read.then((p) => this.garment?.gpu === gpu && this.simulator.bind(p)).catch(() => {});
        } else gpu.done = false; // another read-back is in flight: at the next frame
      }
    }
    this.onSimProgress?.(gpu.done ? 1 : Math.min(1, solver.time / gpu.duration));
  }

  private removeGarment() {
    if (!this.garment) return;
    this.grabber.cancel();
    this.overlay.setGarment(null);
    this.figure.remove(this.garment.mesh);
    this.garment.dispose();
    this.garment = null;
    this.garmentGeometry = null;
    this.buildPockets();
  }

  // --- Camera ---------------------------------------------------------------

  setAutoRotate(on: boolean) {
    this.controls.autoRotate = on;
  }

  /** Smoothly orbits the camera to a preset view. */
  goTo(view: ViewPreset) {
    const { pos, target } = VIEWS[view];
    if (view === "objet" || this.viewScale === 1) return this.moveTo(pos, target);
    // Scaled about the top of the plinth, the body standing on it (setBody).
    const k = this.viewScale, at = (p: readonly [number, number, number]) => [p[0] * k, PLINTH_H + (p[1] - PLINTH_H) * k, p[2] * k] as const;
    this.moveTo(at(pos), at(target));
  }

  /** Smoothly orbits the camera to `pos`, looking at `target`. */
  private moveTo(pos: readonly [number, number, number], target: readonly [number, number, number]) {
    const targetTo = new THREE.Vector3(...target);
    const from = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
    const to = new THREE.Spherical().setFromVector3(new THREE.Vector3(...pos).sub(targetTo));
    to.theta = from.theta + Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta)); // shortest way
    this.tween = { t0: performance.now(), from, to, targetFrom: this.controls.target.clone(), targetTo };
  }

  private frame(time: number) {
    const interval = time - this.lastFrameTime;
    this.lastFrameTime = time;
    const garment = this.garment;
    const gpu = garment?.gpu;
    if (gpu && (!gpu.done || this.animator.pending(this.clock))) this.stepGpuGarment(gpu, interval);
    else if (interval > 0) this.clock += Math.min(interval, 100) / 1000;
    if (garment) this.refreshPick(garment, time);
    this.grabber.update();
    this.overlay.grab(this.grabber.holding);
    this.overlay.frame();
    // A pattern point wins over the cloth under it.
    this.embroidery.update();
    if (this.embroideryUnplaced) this.placeEmbroideryInView();
    const cursor = this.tape.cursor ?? this.overlay.cursor ?? this.embroidery.cursor ?? this.grabber.cursor ?? "";
    if (cursor !== this.cursor) this.renderer.domElement.style.cursor = this.cursor = cursor;
    const bones = garment?.cpu ? this.cpuBones : this.animator.sample(this.clock, this.bones) ? this.bones : null;
    this.poseBody(bones);
    this.tape.frame(!!bones);
    this.handles.update(this.wrists(bones));
    if (this.tween) {
      const { t0, from, to, targetFrom, targetTo } = this.tween;
      const k = Math.min(1, (time - t0) / 900);
      const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
      const s = new THREE.Spherical(
        from.radius + (to.radius - from.radius) * e,
        from.phi + (to.phi - from.phi) * e,
        from.theta + (to.theta - from.theta) * e,
      );
      this.controls.target.lerpVectors(targetFrom, targetTo, e);
      this.camera.position.setFromSpherical(s).add(this.controls.target);
      if (k >= 1) this.tween = null;
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    if (this.brightnessWanted) this.readBrightness();
  }

  /** Asked for by `brightness`: answered right after the next frame is drawn (while the canvas still holds it). */
  private brightnessWanted: { then: (at: (x: number, y: number) => number) => void; region?: DOMRect } | null = null;
  private brightnessCanvas: HTMLCanvasElement | null = null;
  /**
   * How light the picture is under the page, after the next frame: `then` is handed a reader that gives,
   * for a point of the page (client coordinates), the relative luminance of the picture there (0 black – 1 white),
   * or -1 off the picture. Text over the view is set dark or light from it.
   */
  brightness(then: (at: (x: number, y: number) => number) => void, region?: DOMRect) {
    this.brightnessWanted = { then, region };
  }
  private readBrightness() {
    const { then, region } = this.brightnessWanted!;
    this.brightnessWanted = null;
    const canvas = this.renderer.domElement;
    const view = canvas.getBoundingClientRect();
    if (!view.width || !view.height) return;
    // Only the part asked for (the page's region over the view), and a small copy of it (one pixel for four on the page).
    const left = Math.max(view.left, region?.left ?? view.left), top = Math.max(view.top, region?.top ?? view.top);
    const right = Math.min(view.right, region?.right ?? view.right), bottom = Math.min(view.bottom, region?.bottom ?? view.bottom);
    if (right <= left || bottom <= top) return then(() => -1);
    const scale = 1 / 4;
    const w = Math.max(1, Math.round((right - left) * scale)), h = Math.max(1, Math.round((bottom - top) * scale));
    const copy = (this.brightnessCanvas ??= document.createElement("canvas"));
    copy.width = w;
    copy.height = h;
    const ctx = copy.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const kx = canvas.width / view.width, ky = canvas.height / view.height;
    ctx.drawImage(canvas, (left - view.left) * kx, (top - view.top) * ky, (right - left) * kx, (bottom - top) * ky, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    then((cx, cy) => {
      const x = Math.floor((cx - left) * scale), y = Math.floor((cy - top) * scale);
      if (x < 0 || y < 0 || x >= w || y >= h) return -1;
      const i = (y * w + x) * 4;
      // Relative luminance (WCAG): the channels back to linear light, then weighted.
      const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      return 0.2126 * lin(data[i]) + 0.7152 * lin(data[i + 1]) + 0.0722 * lin(data[i + 2]);
    });
  }

  /**
   * The container changed size. A size that keeps changing (the side panel sliding open, a
   * window being dragged) is not followed step by step: reconfiguring the canvas at every frame
   * is what made the slide stutter. The first change is fitted at once; while more keep coming
   * the picture stays as it is, centred in its container (cropped, or with the background at
   * its sides — the figure is in the middle and keeps its size, the field of view being
   * vertical), and is fitted again once the container rests.
   */
  private resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    const now = performance.now(), moving = now - this.resized.at < RESIZE_REST && this.resized.w > 0;
    this.resized.at = now;
    if (this.resized.timer) clearTimeout(this.resized.timer);
    if (!moving) return this.fit(w, h);
    // Grown wider than the picture (the 2D editor opening widens the view by half): drawn again
    // once, wider still, so that the page's background, lighter than the scene's, does not show
    // at its sides while it slides. Only wider: the field of view being vertical, the figure
    // keeps its size.
    if (w > this.resized.w) this.fit(Math.ceil(w * GROW_AHEAD), h, w / h);
    Object.assign(this.renderer.domElement.style, { position: "absolute", left: "50%", top: "50%", width: `${this.resized.w}px`, height: `${this.resized.h}px`, transform: "translate(-50%, -50%)" });
    this.resized.timer = setTimeout(() => {
      this.resized.timer = null;
      const { clientWidth, clientHeight } = this.container;
      if (clientWidth && clientHeight) this.fit(clientWidth, clientHeight);
    }, RESIZE_REST);
  }

  /**
   * A picture of the scene as it is now, around the figure (the middle of the view), as a small
   * JPEG data URL — what a project's card shows (hooks/useMyProjects.ts). Drawn again and copied in
   * the same task, before the frame is handed to the screen. null when nothing is drawn.
   */
  snapshot(width = 240, height = 300): string | null {
    const canvas = this.renderer.domElement;
    const { width: cw, height: ch } = canvas;
    if (!cw || !ch) return null;
    this.renderer.render(this.scene, this.camera);
    // The figure stands in the middle: as much of the height as there is, as wide as the card wants.
    const sh = Math.min(ch, (cw * height) / width), sw = (sh * width) / height;
    const out = document.createElement("canvas");
    out.width = width;
    out.height = height;
    const ctx = out.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(canvas, (cw - sw) / 2, (ch - sh) / 2, sw, sh, 0, 0, width, height);
    try {
      return out.toDataURL("image/jpeg", 0.8);
    } catch {
      return null;
    }
  }

  /** The picture drawn at the container's size (or wider, `shape`: the container's own proportions, while it moves). */
  private fit(w: number, h: number, shape = w / h) {
    this.resized.w = w;
    this.resized.h = h;
    Object.assign(this.renderer.domElement.style, { position: "", left: "", top: "", width: "100%", height: "100%", transform: "" });
    this.camera.aspect = w / h;
    // keep the whole figure in frame on narrow (portrait) screens
    this.camera.fov = shape < 0.8 ? 38 : 28;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    // Drawn again at once: a canvas given another size is blank until it is, and the next frame
    // may be a while (the page busy): the view flashed empty.
    this.renderer.render(this.scene, this.camera);
  }

  private setupStudio() {
    this.scene.background = new THREE.Color("#ebe7e0");
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.5;
    pmrem.dispose();

    const key = new THREE.DirectionalLight("#fff6ec", 2.4);
    key.position.set(2.2, 4.2, 3.2);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 2.2, bottom: -0.4, near: 1, far: 10 });
    Object.assign(key.shadow, { bias: -0.0004, normalBias: 0.015, radius: 4 });
    key.target.position.set(0, 1, 0);
    const rim = new THREE.DirectionalLight("#e6eeff", 1.4); // grazing light for the fabric sheen
    rim.position.set(-2.5, 2.8, -3.5);
    const fill = new THREE.DirectionalLight("#ffffff", 0.5);
    fill.position.set(-3, 1.5, 2);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(6, 64).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({ color: "#3b3026", opacity: 0.16 }),
    );
    floor.receiveShadow = true;
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(PLINTH.radius, PLINTH.radius + 0.02, PLINTH_H, 96),
      new THREE.MeshStandardMaterial({ color: "#d9d3c9", roughness: 0.7 }),
    );
    plinth.position.y = PLINTH_H / 2;
    plinth.castShadow = plinth.receiveShadow = true;
    this.scene.add(key, key.target, rim, fill, floor, plinth);
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    if (this.resized.timer) clearTimeout(this.resized.timer);
    this.controls.dispose();
    this.simulator.dispose();
    this.dogWorker?.terminate();
    this.removeGarment();
    this.handles.dispose();
    this.grabber.dispose();
    this.overlay.dispose();
    this.tape.dispose();

    this.embroidery.dispose();
    this.fitMaterial.dispose();
    this.fabric.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/** A dog's measures as a key of the dogs built. */
const dogKey = (m: DogMeasures) => JSON.stringify([m.back, m.chest, m.neck, m.waist, m.height, m.chestAspect, m.muzzle]);
