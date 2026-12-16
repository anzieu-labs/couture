import * as THREE from "three/webgpu";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineSegments2 } from "three/examples/jsm/lines/webgpu/LineSegments2.js";
import type { P2 } from "../pattern/curves";
import { edgeOrigin, isLeg } from "../pattern/shaping";
import type { Handle, Pattern } from "../pattern/types";
import { raycast, SKIN_TOLERANCE, type PickMesh } from "./ClothGrab";

/** The garment on screen, as the overlay needs it: its pattern and how its mesh maps to it. */
export interface OverlayGarment {
  pattern: Pattern;
  /** Flat pattern coordinates of the vertices (m, 2 each, in their piece's frame). */
  rest: Float32Array;
  triangles: Uint32Array;
  /** Piece index of each vertex, and the pieces' ids. */
  piece: Uint8Array;
  pieceIds: string[];
  /** Mesh vertices along each pattern edge. */
  outline: { piece: string; edge: string; vertices: Uint32Array }[];
  /** Fabric thickness (m). */
  thickness: number;
}

/** A seam proposed between two edges no seam joins (PatternOverlay.onProposals): the second one against its direction with `reverse`. */
export interface SeamProposal {
  a: { piece: string; edge: string };
  b: { piece: string; edge: string };
  reverse: boolean;
}

/** Colour of a pattern edge (its seam's, as in the 2D editor); null: not sewn. */
export type EdgeColor = (piece: string, edge: string) => string | null;

const INK = "#1c1a17";
const ACCENT = "#c0643e";
/** Lines are drawn this far off the fabric's faces (m), on both sides: seen from outside and from inside. */
const LIFT = 0.0012;
/** Widths (px) of the seam lines and of the other outlines. */
const WIDTH = { seam: 3.5, plain: 1.5, hot: 7 };
/** How much of the other lines is left to see while some edges are pointed at. */
const DIMMED = 0.3;
const NO_EDGES: ReadonlySet<string> = new Set();
const NO_PIECES: ReadonlySet<string> = new Set();
/** The pieces pointed at are tinted with the accent colour, this opaque. */
const TINT = 0.3;
type Lines = { mesh: LineSegments2; a: Uint32Array; b: Uint32Array; buffer: Float32Array };
/** A stretch of an edge: its mesh vertices, and the shares of the way along it where the stretch starts and ends. */
type Course = { V: Uint32Array; t0: number; t1: number };
const whole = (V: Uint32Array): Course => ({ V, t0: 0, t1: 1 });
/** Free segments, as many as `capacity`, of which the first ones are drawn. */
type Threads = { mesh: LineSegments2; buffer: Float32Array; colors: Float32Array; capacity: number };
/** A tint over some pieces: the garment's vertex of each of its own (drawn twice: off either face of the fabric). */
type Tint = { mesh: THREE.Mesh; vertices: Uint32Array; buffer: Float32Array };
/** Points on screen (px), as in the 2D editor: half side of an anchor's square, radius of a curve control's disc, outline, picking radius. */
const POINT_PX = { anchor: 5.5, control: 4.5, rim: 1.5, pick: 13 };
/** How near the pointer an edge of the pattern must pass to be the one pointed at (pixels). */
const EDGE_PX = 9;
/**
 * The marks face the camera this far in front of where they sit (m), along the line of sight —
 * they do not move on screen: a fold or a seam's ridge in front of a point does not hide it,
 * an arm or another layer of the garment does.
 */
const MARK_LIFT = 0.03;
/** Cloth or skin nearer than a point by more than this hides it from the pointer too (m): as it is drawn. */
const OCCLUSION = MARK_LIFT;
/**
 * A point is dragged on the cloth's own plane where it sits — it stays under the pointer —
 * unless that plane is seen at less than this (|cos| of the angle to the line of sight): nearly
 * edge-on, a small move of the pointer would be a huge one on the cloth. It is then dragged on
 * the plane facing the camera, and follows the pointer only as far as the cloth's plane allows.
 */
const GRAZING = 0.35;
/**
 * Basting threads (faufils) between the paired points of a seam's two edges: one every
 * `spacing` (m) along the edges, drawn in dashes `dash` long (m, a dash and its gap) — as a
 * tailor's long stitches. Line width (px).
 */
const BASTING = { spacing: 0.04, dash: 0.012, width: 1.5, pull: 2.5 };
/** Colour of the threads of a seam that twists (its two edges run opposite ways on the garment). */
const TWISTED = "#d23c2a";
/**
 * Which way two edges run on the garment, one against the other: the cosine of the angle
 * between them (from first point to last), seen across the gap between them — the pieces are
 * first laid round the body, a front and a back a few centimetres apart, their edges curling
 * round it opposite ways. A seam twists below `twisted` (its crossed threads); either way of
 * sewing two edges is as good within `clear` of 0 (nearly square to each other: then the
 * nearer way, by the distances between paired points over `samples` of them, is taken).
 */
const TWIST = { twisted: -0.5, clear: 0.2, samples: 9 };
/**
 * Seams proposed for the edges no seam joins (onProposals): two edges whose lengths differ by
 * `lengths` at most (a share of the longer), lying along each other where the pieces are first
 * laid — `near`: the mean distance between their paired points, as a share of their length (a
 * side seam is 0, a sleeve's underarm 0.15, a front and back armhole 0.3); and the shoulders,
 * told by where they are drawn (both ends within `shoulder` cm of the shoulder line, on a front
 * and a back on the same side). Never an edge that crosses the middle of its piece (a hem, a
 * neckline, a waist, a sleeve head: sewn to a band or to several edges), nor one shorter than
 * `shortest` (cm).
 */
const PROPOSE = { lengths: 0.15, near: 0.2, shoulder: 10, shortest: 2 };
/**
 * The magnet: while the cloth is held, two edges no seam joins (of different pieces, or of one
 * piece not meeting at a corner), of lengths within `lengths` of each other (a share of the
 * longer), whose paired points are `near` apart on average (m) — they are shown basted, and
 * sewn when the cloth is let go.
 */
const MAGNET = { lengths: 0.2, near: 0.05 };
const pairKey = (p: SeamProposal) => `${p.a.piece}/${p.a.edge}|${p.b.piece}/${p.b.edge}`;
/** Colour of the basting threads of the seams proposed. */
const PROPOSED = "#8a8580";
/** A press of the "Couture" tool that moves less than this (px) is a click (on nothing: the first edge is let go). */
const CLICK_PX = 5;

/** Marks a line object's positions as rewritten. */
const touch = (lines: LineSegments2) => ((lines.geometry.attributes.instanceStart as THREE.InterleavedBufferAttribute).data.needsUpdate = true);

interface Point {
  key: string;
  /** Triangle the position is read from: the one under the point — under its anchor, for a curve control. */
  tri: number;
  /** Position on the pattern as currently drawn in 2D (cm), and its anchor's (curve controls). */
  pos: P2;
  anchor: P2 | null;
  /** Position on the garment (figure frame), and the cloth's tangent basis there: ∂x/∂u, ∂x/∂v. */
  at: THREE.Vector3;
  du: THREE.Vector3;
  dv: THREE.Vector3;
  root: THREE.Group;
  fill: THREE.Mesh;
  rim: THREE.Mesh;
  pick: THREE.Mesh;
}

/**
 * The pattern drawn on the garment while the 2D editor is open: every pattern edge in its
 * seam's colour, and the editor's points where they sit on the cloth, with the editor's marks (a
 * square for an anchor, a disc for a curve control). Dragging a point here
 * edits the same point of the pattern: the pointer's move, on the cloth's plane at that point
 * (GRAZING), is read in the cloth's own flat coordinates (its tangent basis there, from the
 * mesh's rest coordinates) — pulling a shoulder point 2 cm along the cloth moves it 2 cm on
 * the pattern. The points follow the pattern as it is being edited, from either side.
 *
 * The piece under the pointer is told (`onPiece`), and pieces can be tinted (`setPieces`):
 * pointing at a piece on either side shows it on the other.
 *
 * Positions come from the simulation as last seen on this side (`update`).
 *
 * Nothing is drawn while a garment is first being sewn and falling into its drape (`hold`):
 * lines and points flying about with the flat pieces say nothing, and cannot be aimed at.
 */
export class PatternOverlay {
  readonly group = new THREE.Group();
  /** A point is being dragged: its move so far on the pattern (cm); `done` when released. */
  onEdit?: (key: string, move: P2, done: boolean) => void;
  /** The edge of the pattern under the pointer changed (`piece/edge`; null: none) — what the 2D editor shows in turn. */
  onEdge?: (key: string | null) => void;
  /** The point under the pointer or being dragged changed. */
  onFocus?: (key: string | null) => void;
  /** The piece of the pattern under the pointer changed (its id; null: none). */
  onPiece?: (id: string | null) => void;
  /**
   * The "Couture" tool is on (setSeamTool) and an edge was clicked on the garment (`piece/edge`):
   * with `reverse`, how it is best sewn to the first edge (the second one against its direction,
   * as FreeSeam tells it), read on the garment — null when it is the first edge. Null key: a
   * click on nothing, which lets the first edge go.
   */
  onSeamPick?: (key: string | null, reverse: boolean | null, add: boolean, range: [number, number] | null) => void;
  /**
   * A stretch of an edge is being chosen with the "Couture" tool, by dragging along it: the
   * edge, the shares of the way along it where the stretch starts and ends (in the order
   * dragged), and the pointer (px, in the window); null once let go. `onSeamPick` then tells it
   * with its `range` (the shares, in order).
   */
  onSeamStretch?: (stretch: { key: string; range: [number, number]; x: number; y: number } | null) => void;
  /** The "Couture" tool's second edge is pointed at, the pointer there (px, in the window): where the gap between the two edges' lengths is told; null: none. */
  onSeamAim?: (at: { x: number; y: number } | null) => void;
  /** The cloth was let go with two edges near each other (MAGNET): to be sewn. */
  onMagnet?: (seam: SeamProposal) => void;
  /** Seams proposed for the edges of the garment just put on that no seam joins (PROPOSE), as they lie where its pieces were first laid; `reverse` as FreeSeam tells it. */
  onProposals?: (proposals: SeamProposal[]) => void;
  /** The seams that twist on the garment just put on (their ids), as checked where its pieces were first laid. */
  onTwisted?: (seams: ReadonlySet<string>) => void;

  private garment: OverlayGarment | null = null;
  private colorOf: EdgeColor | null = null;
  private handles: Handle[] = [];
  private positions: Float32Array | null = null;
  private focus: string | null = null;
  /** The garment is still falling into its first drape: nothing is drawn. */
  private held = false;

  private seams: Lines | null = null;
  private plain: Lines | null = null;
  /** The edges pointed at in the 2D editor (a seam of its list): drawn again, wider, over the others dimmed. */
  private hot: Lines | null = null;
  private highlight: ReadonlySet<string> = NO_EDGES;
  /** The pieces pointed at, here or in the 2D editor (their ids): tinted. */
  private tint: Tint | null = null;
  private tinted: ReadonlySet<string> = NO_PIECES;
  /** Triangles at each vertex (CSR), for the normals the lines are lifted along. */
  private vertexTris: { start: Uint32Array; list: Uint32Array } | null = null;
  private points: Point[] = [];
  /** The basting threads (faufils), and the thread pulled from the "Couture" tool's first edge to the pointer: free segments, rewritten each frame. */
  private readonly threads = new THREE.Group();
  private basting: Threads | null = null;
  private pull: Threads | null = null;
  /** Mesh vertices of each pattern edge (`piece/edge`). */
  private edgeVertices = new Map<string, Uint32Array>();
  /** The "Couture" tool of the 2D editor (null: off); `from`: its first edge, once chosen. */
  private seamTool: { from: string | null; more?: readonly string[] } | null = null;
  /** Where the thread from the first edge ends: the pointer, on the garment or the body, or in the air (figure frame); null: off the view. */
  private pointer: THREE.Vector3 | null = null;
  /** A press of the "Couture" tool on an edge: a click, or a drag along it that chooses a stretch of it (shares of the way, as dragged). */
  private stretch: { key: string; pointer: number; x: number; y: number; t0: number; t1: number; moved: boolean; add: boolean } | null = null;
  private stretchLine: Threads | null = null;
  /** A press of the "Couture" tool on no edge: a click if it does not move. */
  private press: { id: number; x: number; y: number } | null = null;
  /** The cloth is held by the hand (ClothGrab), and the two edges the magnet would sew when it is let go. */
  private grabbing = false;
  /** The piece held (its id), from the triangle taken. */
  private heldPiece: string | null = null;
  private magnet: SeamProposal | null = null;
  /** The pairs of edges that were near each other already when the cloth was taken: not what the hand brings together. */
  private nearAtFirst: ReadonlySet<string> = NO_EDGES;
  /** The seams proposed, shown in grey basting threads. */
  private proposals: readonly SeamProposal[] = [];
  /** The seams shown as twisting (their ids). */
  private twisted: ReadonlySet<string> = NO_EDGES;
  /** Marks, as in the 2D editor: a square for an anchor, a disc for a curve control (unit half size, facing +z). */
  private readonly shapes = { square: new THREE.PlaneGeometry(2, 2), disc: new THREE.CircleGeometry(1, 28), pick: new THREE.SphereGeometry(1, 12, 8) };
  private readonly materials = {
    fill: new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }),
    rim: new THREE.MeshBasicMaterial({ color: INK, toneMapped: false }),
    focus: new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false }),
    pick: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    // Just off the fabric's faces, under the lines: pulled towards the eye where the two would fight.
    tint: new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: TINT, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  };

  private drag: { point: Point; pointer: number; plane: THREE.Plane; start: THREE.Vector3; du: THREE.Vector3; dv: THREE.Vector3; last: P2 } | null = null;
  private hover: string | null = null;
  private edge: string | null = null;
  private piece: string | null = null;
  private moved: { clientX: number; clientY: number } | null = null;
  private readonly raycaster = new THREE.Raycaster();
  private readonly down = (e: PointerEvent) => this.onDown(e);
  private readonly move = (e: PointerEvent) => this.onMove(e);
  private readonly up = (e: PointerEvent) => this.onUp(e);
  private readonly leave = () => {
    this.moved = null;
    this.pointer = null;
    if (this.seamTool) this.onSeamAim?.(null);
    this.setEdge(null);
    this.setPiece(null);
  };

  /** `cloth`, `body`: the garment as it can be pointed at and the body as posed, in the figure's frame — what may hide a point from the pointer. */
  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly dom: HTMLElement,
    private readonly figure: THREE.Object3D,
    private readonly controls: OrbitControls,
    private readonly cloth: () => PickMesh | null,
    private readonly body: () => PickMesh | null,
  ) {
    this.group.visible = false;
    figure.add(this.group);
    this.threads.visible = false;
    figure.add(this.threads);
    // Capture phase, registered before the cloth's own hold: a point wins over the cloth under it.
    dom.addEventListener("pointerdown", this.down, { capture: true });
    dom.addEventListener("pointermove", this.move);
    dom.addEventListener("pointerup", this.up);
    dom.addEventListener("pointercancel", this.up);
    dom.addEventListener("lostpointercapture", this.up);
    dom.addEventListener("pointerleave", this.leave);
  }

  get visible(): boolean {
    return this.group.visible;
  }

  get dragging(): boolean {
    return this.drag !== null;
  }

  /** The overlay wants the cloth's positions: shown, even while the garment is being sewn (its basting threads are). */
  get following(): boolean {
    return this.threads.visible;
  }

  /** Cursor over a point, or over an edge with the "Couture" tool; null elsewhere. */
  get cursor(): string | null {
    if (this.seamTool) return this.edge ? "crosshair" : null;
    return this.drag ? "grabbing" : this.hover ? "move" : null;
  }

  /**
   * The garment on screen changed (null: none). `positions`: where its pieces are first laid,
   * before they are sewn — where its seams are checked for twists (onTwisted).
   */
  setGarment(garment: OverlayGarment | null, positions: Float32Array | null = null) {
    this.cancel();
    this.garment = garment;
    this.positions = positions;
    this.rebuild();
    if (garment && positions) {
      this.onTwisted?.(this.twists(garment, positions));
      this.onProposals?.(this.propose(garment, positions));
    }
  }

  /**
   * The "Couture" tool of the 2D editor, on the garment too: an edge pointed at is lit, a click
   * on it is told (onSeamPick); once the first edge is chosen (`from`), a thread goes from its
   * middle to the pointer, and to the middle of the edge pointed at — whose basting threads to
   * the first one show how they would be sewn. Null: off.
   */
  setSeamTool(tool: { from: string | null; more?: readonly string[] } | null) {
    const more = (t: typeof tool) => (t?.more ?? []).join(" ");
    if (tool?.from === this.seamTool?.from && !tool === !this.seamTool && more(tool) === more(this.seamTool)) return;
    this.seamTool = tool;
    if (!tool?.from) {
      this.pointer = null;
      this.onSeamAim?.(null);
    }
    this.press = null;
    for (const p of this.points) p.root.visible = !tool; // the points are not dragged meanwhile
    if (tool) {
      this.cancel();
      this.setHover(null);
    }
    this.rebuildHot();
    this.drawLines();
  }

  /** How edge `b` is best sewn to edge `a` (`piece/edge`) as they lie on the garment now; null if either is not on it or it is still being sewn. */
  orientation(a: string, b: string, ra?: [number, number] | null, rb?: [number, number] | null): boolean | null {
    const A = this.edgeVertices.get(a), B = this.edgeVertices.get(b);
    if (!this.garment || !this.positions || this.held || !A || !B) return null;
    return this.orientSides({ V: A, t0: ra?.[0] ?? 0, t1: ra?.[1] ?? 1 }, { V: B, t0: rb?.[0] ?? 0, t1: rb?.[1] ?? 1 });
  }

  /** The cloth was taken by the hand at this triangle: the magnet looks for an edge of its piece. */
  takenAt(triangle: number) {
    const g = this.garment;
    this.heldPiece = g ? (g.pieceIds[g.piece[g.triangles[3 * triangle]]] ?? null) : null;
  }

  /** The cloth is held by the hand, or let go: then the two edges the magnet holds are sewn (onMagnet). */
  grab(holding: boolean) {
    if (holding === this.grabbing) return;
    this.grabbing = holding;
    const magnet = this.magnet;
    this.magnet = null;
    this.nearAtFirst = holding && this.group.visible ? new Set(this.nearPairs().map(pairKey)) : NO_EDGES;
    if (!holding && magnet && this.group.visible) this.onMagnet?.(magnet);
  }

  /** The two edges no seam joins that lie nearest each other on the cloth now, within MAGNET, one of them on the piece held, that the hand brought together; null: none. */
  private nearest(): SeamProposal | null {
    return this.nearPairs().find((p) => !this.nearAtFirst.has(pairKey(p))) ?? null;
  }

  /** The pairs of edges no seam joins within MAGNET of each other on the cloth now, one of them on the piece held: the nearest first. */
  private nearPairs(): SeamProposal[] {
    const g = this.garment;
    if (!g || !this.positions) return [];
    const sewn = new Set(g.pattern.seams.flatMap((s) => [`${s.a.piece}/${s.a.edge}`, `${s.b.piece}/${s.b.edge}`]));
    const free: { piece: string; edge: string; V: Uint32Array; length: number; index: number; count: number }[] = [];
    for (const piece of g.pattern.pieces)
      piece.edges.forEach((e, index) => {
        const V = this.edgeVertices.get(`${piece.id}/${e.id}`);
        if (V && !sewn.has(`${piece.id}/${e.id}`)) free.push({ piece: piece.id, edge: e.id, V, length: this.flatLength(V), index, count: piece.edges.length });
      });
    const out: { seam: SeamProposal; d: number }[] = [];
    for (let i = 0; i < free.length; i++)
      for (let j = i + 1; j < free.length; j++) {
        const a = free[i], b = free[j];
        if (a.piece === b.piece && (Math.abs(a.index - b.index) === 1 || Math.abs(a.index - b.index) === a.count - 1)) continue;
        // One of them on the piece held: the one brought to the other.
        if (a.piece !== this.heldPiece && b.piece !== this.heldPiece) continue;
        if (Math.abs(a.length - b.length) > MAGNET.lengths * Math.max(a.length, b.length)) continue;
        // Quickly: their middles must be near before their points are paired.
        if (this.along(a.V, 0.5, new THREE.Vector3()).distanceTo(this.along(b.V, 0.5, new THREE.Vector3())) > 3 * MAGNET.near) continue;
        const reverse = this.orientSides(whole(a.V), whole(b.V));
        const d = this.apart(whole(a.V), whole(b.V), reverse) / TWIST.samples;
        if (d < MAGNET.near) out.push({ seam: { a: { piece: a.piece, edge: a.edge }, b: { piece: b.piece, edge: b.edge }, reverse }, d });
      }
    return out.sort((x, y) => x.d - y.d).map((x) => x.seam);
  }

  /** The seams proposed to show, in grey basting threads (none: an empty list). */
  setProposals(proposals: readonly SeamProposal[]) {
    this.proposals = proposals;
  }

  /** The seams to show as twisting (their ids: those told by onTwisted that can be flipped). */
  setTwisted(seams: ReadonlySet<string>) {
    this.twisted = seams.size ? seams : NO_EDGES;
  }

  /** Shows the pattern on the garment with these edge colours, or hides it (null). */
  show(colorOf: EdgeColor | null) {
    this.colorOf = colorOf;
    this.group.visible = !!colorOf && !this.held;
    this.threads.visible = !!colorOf;
    if (!colorOf) {
      this.cancel();
      this.setHover(null);
      this.setEdge(null);
      this.setPiece(null);
    }
    this.rebuild();
  }

  /** Draws nothing while `on` (the garment's first drape), whatever `show` asks; then as asked. */
  hold(on: boolean) {
    if (on === this.held) return;
    this.held = on;
    this.group.visible = !!this.colorOf && !on;
    if (on) {
      this.cancel();
      this.setHover(null);
      this.setEdge(null);
      this.setPiece(null);
    } else if (this.group.visible) {
      this.place();
      this.drawLines();
    }
  }

  /** The pattern's points as currently drawn in the 2D editor (being edited or not). */
  setHandles(handles: Handle[]) {
    this.handles = handles;
    for (const p of this.points) {
      const h = handles.find((x) => x.key === p.key);
      if (!h) continue;
      p.pos = h.pos;
      p.anchor = h.anchor;
    }
    this.place();
  }

  /** Highlights a point (the one selected or hovered in the 2D editor). */
  setFocus(key: string | null) {
    this.focus = key;
    this.paint();
  }

  /** Highlights edges of the pattern on the garment, told as `piece/edge` (those of the seam pointed at in the 2D editor's list); none: an empty set. */
  setHighlight(edges: ReadonlySet<string>) {
    this.highlight = edges.size ? edges : NO_EDGES;
    this.rebuildHot();
    this.drawLines();
  }

  /** Tints pieces of the pattern on the garment, told by their ids (the piece pointed at in the 2D editor, and its twins); none: an empty set. */
  setPieces(pieces: ReadonlySet<string>) {
    if (pieces.size === this.tinted.size && [...pieces].every((id) => this.tinted.has(id))) return;
    this.tinted = pieces.size ? pieces : NO_PIECES;
    this.rebuildTint();
    this.drawLines();
  }

  /** The cloth moved: its mid-surface positions (figure frame). */
  update(positions: Float32Array) {
    this.positions = positions;
    this.drawThreads();
    if (!this.group.visible) return;
    this.place();
    this.drawLines();
  }

  /** Once per rendered frame: marks facing the camera at a constant size on screen, hover. */
  frame() {
    if (!this.group.visible) {
      this.drawThreads();
      return;
    }
    const px = (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)) / Math.max(1, this.dom.clientHeight);
    const facing = this.group.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(this.camera.quaternion);
    const eye = this.figure.worldToLocal(this.camera.position.clone());
    const sight = new THREE.Vector3();
    for (const p of this.points) {
      const distance = sight.copy(eye).sub(p.at).length();
      const size = distance * px;
      const r = (p.anchor ? POINT_PX.control : POINT_PX.anchor) * size;
      p.root.position.copy(p.at).addScaledVector(sight, MARK_LIFT / (distance || 1));
      p.root.quaternion.copy(facing);
      p.fill.scale.setScalar(r);
      p.rim.scale.setScalar(r + POINT_PX.rim * size);
      p.pick.scale.setScalar(POINT_PX.pick * size);
    }
    if (this.moved && !this.drag) {
      const point = this.pick(this.moved);
      this.setHover(point?.key ?? null);
      // An edge is pointed at where no point is (a point is on an edge).
      this.setEdge(point ? null : this.pickEdge(this.moved));
      // The "Couture" tool aims at edges: the pieces are not tinted meanwhile (the threads would not show).
      this.setPiece(this.seamTool ? null : this.pickPiece(this.moved));
      if (this.seamTool?.from) {
        this.pointer = this.aim(this.moved);
        this.onSeamAim?.(this.edge && this.edge !== this.seamTool.from ? { x: this.moved.clientX, y: this.moved.clientY } : null);
      }
      this.moved = null;
    }
    this.drawThreads();
  }

  // --- Building ---------------------------------------------------------------

  private clear() {
    for (const l of [this.seams, this.plain, this.hot, this.basting, this.pull, this.stretchLine]) this.drop(l);
    this.basting = this.pull = this.stretchLine = null;
    this.edgeVertices.clear();
    for (const p of this.points) this.group.remove(p.root);
    this.dropTint();
    this.seams = this.plain = this.hot = null;
    this.points = [];
    this.vertexTris = null;
  }

  private drop(lines: Lines | Threads | null) {
    if (!lines) return;
    lines.mesh.removeFromParent();
    lines.mesh.geometry.dispose();
    lines.mesh.material.dispose();
  }

  /** Lines along edges of the garment, each in its colour, `width` pixels wide (their positions are written by drawLines). */
  private lines(width: number, edges: { vertices: Uint32Array; color: string }[], extra: number): Lines {
    const count = edges.reduce((s, e) => s + Math.max(0, e.vertices.length - 1), 0);
    const a = new Uint32Array(count), b = new Uint32Array(count);
    // Each segment twice (lifted off either face of the fabric), then `extra` free segments.
    const buffer = new Float32Array(6 * (2 * count + extra)), colors = new Float32Array(buffer.length);
    const c = new THREE.Color();
    let k = 0;
    for (const e of edges) {
      c.set(e.color);
      for (let i = 1; i < e.vertices.length; i++, k++) {
        a[k] = e.vertices[i - 1];
        b[k] = e.vertices[i];
        for (const o of [k, count + k]) for (let end = 0; end < 2; end++) colors.set([c.r, c.g, c.b], 6 * o + 3 * end);
      }
    }
    c.set(INK);
    for (let o = 2 * count; o < 2 * count + extra; o++) for (let end = 0; end < 2; end++) colors.set([c.r, c.g, c.b], 6 * o + 3 * end);
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(buffer);
    geometry.setColors(colors);
    const material = new THREE.Line2NodeMaterial({ vertexColors: true, linewidth: width });
    material.toneMapped = false;
    const mesh = new LineSegments2(geometry, material);
    mesh.frustumCulled = false; // positions are rewritten with the simulation
    this.group.add(mesh);
    return { mesh, a, b, buffer };
  }

  /** The highlighted edges drawn over the others, which are dimmed meanwhile. */
  private rebuildHot() {
    this.drop(this.hot);
    this.hot = null;
    const g = this.garment, colorOf = this.colorOf;
    // The "Couture" tool's edges, the first one and the one pointed at, in the accent colour.
    const tool = new Set([this.seamTool?.from, this.seamTool && this.edge, ...(this.seamTool?.more ?? [])].filter((k): k is string => !!k));
    const lit = (key: string) => this.highlight.has(key) || tool.has(key);
    const edges = g && colorOf && (this.highlight.size || tool.size) ? g.outline.filter((e) => lit(`${e.piece}/${edgeOrigin(e.edge)}`)) : [];
    if (edges.length) {
      const color = (e: (typeof edges)[number]) => (tool.has(`${e.piece}/${e.edge}`) ? ACCENT : (colorOf!(e.piece, e.edge) ?? ACCENT));
      this.hot = this.lines(WIDTH.hot, edges.map((e) => ({ vertices: e.vertices, color: color(e) })), 0);
      this.hot.mesh.renderOrder = 1;
    }
    for (const l of [this.seams, this.plain]) {
      if (!l) continue;
      l.mesh.material.transparent = !!this.hot;
      l.mesh.material.opacity = this.hot ? DIMMED : 1;
    }
  }

  private dropTint() {
    if (!this.tint) return;
    this.group.remove(this.tint.mesh);
    this.tint.mesh.geometry.dispose();
    this.tint = null;
  }

  /** The tinted pieces' triangles, drawn again just off either face of the fabric (their positions are written by drawLines). */
  private rebuildTint() {
    this.dropTint();
    const g = this.garment;
    if (!g || !this.colorOf || !this.tinted.size) return;
    const on = g.pieceIds.map((id) => this.tinted.has(id));
    const T = g.triangles, own = new Map<number, number>(), vertices: number[] = [], tris: number[] = [];
    for (let t = 0; t < T.length; t += 3) {
      if (!on[g.piece[T[t]]]) continue;
      for (let k = 0; k < 3; k++) {
        const v = T[t + k];
        let i = own.get(v);
        if (i === undefined) own.set(v, (i = vertices.push(v) - 1));
        tris.push(i);
      }
    }
    if (!tris.length) return;
    const n = vertices.length, index = new Uint32Array(2 * tris.length);
    index.set(tris);
    for (let i = 0; i < tris.length; i++) index[tris.length + i] = n + tris[i];
    const buffer = new Float32Array(6 * n);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(buffer, 3));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.Mesh(geometry, this.materials.tint);
    mesh.frustumCulled = false; // positions are rewritten with the simulation
    this.group.add(mesh);
    this.tint = { mesh, vertices: Uint32Array.from(vertices), buffer };
  }

  private rebuild() {
    this.clear();
    const g = this.garment, colorOf = this.colorOf;
    if (!g || !colorOf) return;

    // Triangles at each vertex.
    const T = g.triangles, n = g.rest.length / 2;
    const start = new Uint32Array(n + 1);
    for (const v of T) start[v + 1]++;
    for (let v = 0; v < n; v++) start[v + 1] += start[v];
    const cursor = start.slice(0, n), list = new Uint32Array(T.length);
    for (let i = 0; i < T.length; i++) list[cursor[T[i]]++] = (i / 3) | 0;
    this.vertexTris = { start, list };

    // Lines: the sewn edges in their seam's colour, the others (hems, openings) in ink.
    const sewn: { vertices: Uint32Array; color: string }[] = [], open: { vertices: Uint32Array; color: string }[] = [];
    for (const e of g.outline) {
      const color = colorOf(e.piece, e.edge);
      if (color) sewn.push({ vertices: e.vertices, color });
      else open.push({ vertices: e.vertices, color: INK });
    }
    const dressed = g.pattern.handles;
    for (const e of g.outline) this.edgeVertices.set(`${e.piece}/${e.edge}`, e.vertices);
    this.basting = this.freeLines(BASTING.width, 512);
    this.pull = this.freeLines(BASTING.pull, 1);
    this.stretchLine = this.freeLines(WIDTH.hot, 256);
    this.seams = this.lines(WIDTH.seam, sewn, 0);
    this.plain = this.lines(WIDTH.plain, open, dressed.filter((h) => h.anchor).length); // + the curve controls' tethers
    this.rebuildHot();
    this.rebuildTint();

    // Points: placed by the pattern the garment was cut from, then moved with the pattern being edited.
    for (const h of dressed) {
      const piece = g.pieceIds.indexOf(h.piece);
      const tri = piece < 0 ? -1 : this.locate(piece, h.anchor ?? h.pos);
      if (tri < 0) continue;
      const root = new THREE.Group();
      const shape = h.anchor ? this.shapes.disc : this.shapes.square;
      const fill = new THREE.Mesh(shape, this.materials.fill);
      const rim = new THREE.Mesh(shape, this.materials.rim);
      rim.position.z = -0.0005; // the outline: the same shape, larger, just behind
      const pick = new THREE.Mesh(this.shapes.pick, this.materials.pick);
      root.add(rim, fill, pick);
      root.visible = !this.seamTool;
      this.group.add(root);
      const now = this.handles.find((x) => x.key === h.key) ?? h;
      this.points.push({ key: h.key, tri, pos: now.pos, anchor: now.anchor, at: new THREE.Vector3(), du: new THREE.Vector3(), dv: new THREE.Vector3(), root, fill, rim, pick });
    }
    this.paint();
    this.place();
    this.drawLines();
  }

  /** Triangle of a piece under a pattern position (cm), or the nearest one. */
  private locate(piece: number, [x, y]: P2): number {
    const g = this.garment!, T = g.triangles, R = g.rest;
    const px = x / 100, py = y / 100;
    let best = -1, bestD = Infinity;
    for (let t = 0; t < T.length; t += 3) {
      if (g.piece[T[t]] !== piece) continue;
      const a = 2 * T[t], b = 2 * T[t + 1], c = 2 * T[t + 2];
      const e1x = R[b] - R[a], e1y = R[b + 1] - R[a + 1], e2x = R[c] - R[a], e2y = R[c + 1] - R[a + 1];
      const det = e1x * e2y - e1y * e2x;
      if (Math.abs(det) < 1e-12) continue;
      const qx = px - R[a], qy = py - R[a + 1];
      const u = (qx * e2y - qy * e2x) / det, v = (e1x * qy - e1y * qx) / det;
      // Distance to the triangle, in barycentric terms: 0 inside.
      const out = Math.max(0, -u, -v, u + v - 1);
      if (out === 0) return t / 3;
      const d = out * Math.sqrt(Math.abs(det));
      if (d < bestD) [bestD, best] = [d, t / 3];
    }
    return best;
  }

  // --- Following the simulation and the pattern ---------------------------------

  /** Places the points: the triangle's flat-to-draped map, read at the point's pattern position. */
  private place() {
    const g = this.garment, P = this.positions;
    if (!g || !P || !this.group.visible) return;
    const T = g.triangles, R = g.rest;
    const x0 = new THREE.Vector3(), X1 = new THREE.Vector3(), X2 = new THREE.Vector3();
    for (const p of this.points) {
      const i0 = T[3 * p.tri], i1 = T[3 * p.tri + 1], i2 = T[3 * p.tri + 2];
      x0.fromArray(P, 3 * i0);
      X1.fromArray(P, 3 * i1).sub(x0);
      X2.fromArray(P, 3 * i2).sub(x0);
      const e1x = R[2 * i1] - R[2 * i0], e1y = R[2 * i1 + 1] - R[2 * i0 + 1], e2x = R[2 * i2] - R[2 * i0], e2y = R[2 * i2 + 1] - R[2 * i0 + 1];
      const det = e1x * e2y - e1y * e2x;
      p.du.copy(X1).multiplyScalar(e2y / det).addScaledVector(X2, -e1y / det);
      p.dv.copy(X1).multiplyScalar(-e2x / det).addScaledVector(X2, e1x / det);
      p.at.copy(x0).addScaledVector(p.du, p.pos[0] / 100 - R[2 * i0]).addScaledVector(p.dv, p.pos[1] / 100 - R[2 * i0 + 1]);
    }
    // Tethers of the curve controls, after the open edges.
    const l = this.plain;
    if (!l) return;
    let o = 6 * 2 * l.a.length;
    const anchor = new THREE.Vector3();
    for (const p of this.points) {
      if (!p.anchor) continue;
      anchor.copy(p.at).addScaledVector(p.du, (p.anchor[0] - p.pos[0]) / 100).addScaledVector(p.dv, (p.anchor[1] - p.pos[1]) / 100);
      anchor.toArray(l.buffer, o);
      p.at.toArray(l.buffer, o + 3);
      o += 6;
    }
    touch(l.mesh);
  }

  private drawLines() {
    const g = this.garment, P = this.positions, adj = this.vertexTris;
    if (!g || !P || !adj || !this.group.visible) return;
    const T = g.triangles, lift = g.thickness / 2 + LIFT;
    // The tint's distance to the fabric's mid-surface, as a share of the lines'.
    const tintLift = (g.thickness / 2 + LIFT / 2) / lift;
    const normal = [0, 0, 0];
    const normalAt = (v: number) => {
      let nx = 0, ny = 0, nz = 0;
      for (let k = adj.start[v]; k < adj.start[v + 1]; k++) {
        const t = 3 * adj.list[k], a = 3 * T[t], b = 3 * T[t + 1], c = 3 * T[t + 2];
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
        const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        nx += uy * vz - uz * vy; ny += uz * vx - ux * vz; nz += ux * vy - uy * vx;
      }
      const len = Math.hypot(nx, ny, nz) || 1;
      normal[0] = (nx / len) * lift; normal[1] = (ny / len) * lift; normal[2] = (nz / len) * lift;
    };
    for (const l of [this.seams, this.plain, this.hot]) {
      if (!l) continue;
      const count = l.a.length, out = l.buffer;
      for (let k = 0; k < count; k++)
        for (let end = 0; end < 2; end++) {
          const v = end ? l.b[k] : l.a[k];
          normalAt(v);
          for (let axis = 0; axis < 3; axis++) {
            out[6 * k + 3 * end + axis] = P[3 * v + axis] + normal[axis];
            out[6 * (count + k) + 3 * end + axis] = P[3 * v + axis] - normal[axis];
          }
        }
      touch(l.mesh);
    }
    // The tint: under the lines, half as far off the fabric.
    const tint = this.tint;
    if (!tint) return;
    const n = tint.vertices.length, out = tint.buffer;
    for (let i = 0; i < n; i++) {
      const v = tint.vertices[i];
      normalAt(v);
      for (let axis = 0; axis < 3; axis++) {
        out[3 * i + axis] = P[3 * v + axis] + normal[axis] * tintLift;
        out[3 * (n + i) + axis] = P[3 * v + axis] - normal[axis] * tintLift;
      }
    }
    tint.mesh.geometry.attributes.position.needsUpdate = true;
  }

  /** The point under the pointer, dragged, or pointed at in the 2D editor: outline and inside in the accent colour. */
  private paint() {
    for (const p of this.points) {
      const hot = p.key === this.focus || p.key === this.hover || p === this.drag?.point;
      p.rim.material = hot ? this.materials.focus : this.materials.rim;
      p.fill.material = hot ? this.materials.focus : this.materials.fill;
    }
  }

  // --- Basting threads and the "Couture" tool ----------------------------------------

  /** Free segments in the threads' group, `width` pixels wide (written by drawThreads). */
  private freeLines(width: number, capacity: number): Threads {
    const buffer = new Float32Array(6 * capacity), colors = new Float32Array(6 * capacity);
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(buffer);
    geometry.setColors(colors);
    geometry.instanceCount = 0;
    const material = new THREE.Line2NodeMaterial({ vertexColors: true, linewidth: width });
    material.toneMapped = false;
    const mesh = new LineSegments2(geometry, material);
    mesh.frustumCulled = false; // positions are rewritten with the simulation
    mesh.renderOrder = 2;
    this.threads.add(mesh);
    return { mesh, buffer, colors, capacity };
  }

  /** Where along an edge's vertices a share `t` of the way lies (by vertex: as the simulation pairs them), on the cloth now. */
  private along(V: Uint32Array, t: number, out: THREE.Vector3): THREE.Vector3 {
    const P = this.positions!, u = Math.min(1, Math.max(0, t)) * (V.length - 1), i = Math.min(V.length - 2, Math.floor(u)), f = u - i;
    if (V.length < 2) return out.fromArray(P, 3 * V[0]);
    const a = 3 * V[i], b = 3 * V[i + 1];
    return out.set(P[a] + (P[b] - P[a]) * f, P[a + 1] + (P[b + 1] - P[a + 1]) * f, P[a + 2] + (P[b + 2] - P[a + 2]) * f);
  }

  /** Length of an edge on the flat pattern (m). */
  private flatLength(V: Uint32Array): number {
    const R = this.garment!.rest;
    let l = 0;
    for (let i = 1; i < V.length; i++) l += Math.hypot(R[2 * V[i]] - R[2 * V[i - 1]], R[2 * V[i] + 1] - R[2 * V[i - 1] + 1]);
    return l;
  }

  /** A point a share `t` of the way along a stretch of an edge, on the cloth now. */
  private on(c: Course, t: number, out: THREE.Vector3): THREE.Vector3 {
    return this.along(c.V, c.t0 + t * (c.t1 - c.t0), out);
  }

  /** How far apart two stretches of edges are on the cloth, their points paired from their first ones (or from opposite ends: `flipped`): sum of the distances (m). */
  private apart(A: Course, B: Course, flipped: boolean): number {
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    let sum = 0;
    for (let k = 0; k < TWIST.samples; k++) {
      const t = k / (TWIST.samples - 1);
      sum += this.on(A, t, a).distanceTo(this.on(B, flipped ? 1 - t : t, b));
    }
    return sum;
  }

  /**
   * Which way B runs against A on the cloth now (TWIST): the cosine of the angle between their
   * chords, with what lies along the line between their middles taken out; null when either is
   * too short across that line to tell.
   */
  private alignment(A: Course, B: Course): number | null {
    const a0 = this.on(A, 0, new THREE.Vector3()), a1 = this.on(A, 1, new THREE.Vector3());
    const b0 = this.on(B, 0, new THREE.Vector3()), b1 = this.on(B, 1, new THREE.Vector3());
    const gap = this.on(B, 0.5, new THREE.Vector3()).sub(this.on(A, 0.5, new THREE.Vector3()));
    const da = a1.sub(a0), db = b1.sub(b0);
    const la = da.length(), lb = db.length();
    if (gap.lengthSq() > 1e-8) {
      gap.normalize();
      da.addScaledVector(gap, -da.dot(gap));
      db.addScaledVector(gap, -db.dot(gap));
    }
    // Mostly along the gap (an edge seen end on): no way to tell.
    if (da.length() < 0.3 * la || db.length() < 0.3 * lb || !la || !lb) return null;
    return da.dot(db) / (da.length() * db.length());
  }

  /** How B is best sewn to A, as they lie on the garment: against its direction (true) or along it. */
  private orientSides(A: Course, B: Course): boolean {
    const cos = this.alignment(A, B);
    if (cos !== null && Math.abs(cos) >= TWIST.clear) return cos < 0;
    return this.apart(A, B, true) < this.apart(A, B, false);
  }

  /** How edge `b` is best sewn to edge `a` (`piece/edge`), as they lie on the garment: against its direction (true) or along it. */
  private orient(a: string, b: string): boolean {
    const A = this.edgeVertices.get(a), B = this.edgeVertices.get(b);
    if (!A || !B || !this.positions) return false;
    return this.orientSides(whole(A), whole(B));
  }

  /**
   * One edge sewn to several (1:N: a sleeve head to the front and back armholes): the order
   * in which they lie along it on the garment, and how each is best sewn to its part of it —
   * the parts as long as the edges they are sewn to, in proportion. Null if the garment cannot
   * tell (an edge not on it, or still being sewn).
   */
  seamPlan(a: string, bs: string[]): { b: string; reverse: boolean }[] | null {
    const A = this.edgeVertices.get(a), Bs = bs.map((b) => this.edgeVertices.get(b));
    if (!this.garment || !this.positions || this.held || !A || Bs.some((B) => !B)) return null;
    // Where each edge's middle is nearest along the first one.
    const p = new THREE.Vector3(), mid = new THREE.Vector3();
    const near = (B: Uint32Array) => {
      this.along(B, 0.5, mid);
      let best = 0, bestD = Infinity;
      for (let k = 0; k <= 64; k++) {
        const d = this.along(A, k / 64, p).distanceToSquared(mid);
        if (d < bestD) [bestD, best] = [d, k / 64];
      }
      return best;
    };
    const order = bs.map((b, k) => ({ b, B: Bs[k]!, t: near(Bs[k]!) })).sort((x, y) => x.t - y.t);
    const lengths = order.map((o) => this.flatLength(o.B)), total = lengths.reduce((s, l) => s + l, 0) || 1;
    let t0 = 0;
    return order.map((o, k) => {
      const t1 = t0 + lengths[k] / total;
      const part = { b: o.b, reverse: this.orientSides({ V: A, t0, t1 }, whole(o.B)) };
      t0 = t1;
      return part;
    });
  }

  /** A seam's two edges, their vertices in the order they are paired. */
  private seamSides(seam: Pattern["seams"][number]): [Uint32Array, Uint32Array] | null {
    const sides = [seam.a, seam.b].map((side) => {
      const V = this.edgeVertices.get(`${side.piece}/${side.edge}`);
      return V && side.reverse ? V.slice().reverse() : V;
    });
    return sides[0] && sides[1] && sides[0].length === sides[1].length ? [sides[0], sides[1]] : null;
  }

  /**
   * The seams that twist, where the garment's pieces are first laid (`positions`): their edges,
   * as they are paired, run opposite ways (TWIST) — sewn so, they cross.
   */
  private propose(g: OverlayGarment, positions: Float32Array): SeamProposal[] {
    const kept = this.positions;
    this.positions = positions;
    const sewn = new Set(g.pattern.seams.flatMap((s) => [`${s.a.piece}/${s.a.edge}`, `${s.b.piece}/${s.b.edge}`]));
    const shaped = new Set(["front", "back", "armL", "armR", "legFrontL", "legFrontR", "legBackL", "legBackR"]);
    type Free = { key: string; piece: string; edge: string; zone: string; length: number; pts: P2[]; V: Uint32Array; index: number; count: number };
    const free: Free[] = [];
    for (const piece of g.pattern.pieces) {
      const zone = piece.zone ?? "front";
      piece.edges.forEach((e, index) => {
        const key = `${piece.id}/${e.id}`, V = this.edgeVertices.get(key);
        let length = 0;
        for (let i = 1; i < e.pts.length; i++) length += Math.hypot(e.pts[i][0] - e.pts[i - 1][0], e.pts[i][1] - e.pts[i - 1][1]);
        const xs = e.pts.map((q) => q[0]);
        const crosses = shaped.has(zone) && Math.min(...xs) < -0.5 && Math.max(...xs) > 0.5;
        if (!V || sewn.has(key) || crosses || length < PROPOSE.shortest) return;
        free.push({ key, piece: piece.id, edge: e.id, zone, length, pts: e.pts, V, index, count: piece.edges.length });
      });
    }
    const shoulder = (e: Free) => (e.zone === "front" || e.zone === "back") && e.pts.every((q) => q[1] >= -PROPOSE.shoulder);
    const side = (e: Free) => Math.sign(e.pts.reduce((sum, q) => sum + q[0], 0));
    const candidates: { a: Free; b: Free; score: number }[] = [];
    for (let i = 0; i < free.length; i++)
      for (let j = i + 1; j < free.length; j++) {
        const a = free[i], b = free[j];
        // Two edges of a piece that meet (at a corner) are not sewn together.
        if (a.piece === b.piece && (Math.abs(a.index - b.index) === 1 || Math.abs(a.index - b.index) === a.count - 1)) continue;
        if (Math.abs(a.length - b.length) > PROPOSE.lengths * Math.max(a.length, b.length)) continue;
        if (shoulder(a) && shoulder(b)) {
          if (a.zone !== b.zone && side(a) === side(b)) candidates.push({ a, b, score: 0 });
          continue;
        }
        const reverse = this.orientSides(whole(a.V), whole(b.V));
        const mean = this.apart(whole(a.V), whole(b.V), reverse) / TWIST.samples;
        const near = mean / (((a.length + b.length) / 2) / 100);
        if (near <= PROPOSE.near) candidates.push({ a, b, score: near });
      }
    candidates.sort((x, y) => x.score - y.score);
    const used = new Set<string>(), out: SeamProposal[] = [];
    for (const { a, b } of candidates) {
      if (used.has(a.key) || used.has(b.key)) continue;
      used.add(a.key);
      used.add(b.key);
      out.push({ a: { piece: a.piece, edge: a.edge }, b: { piece: b.piece, edge: b.edge }, reverse: this.orientSides(whole(a.V), whole(b.V)) });
    }
    this.positions = kept;
    return out;
  }

  private twists(g: OverlayGarment, positions: Float32Array): ReadonlySet<string> {
    const out = new Set<string>();
    const kept = this.positions;
    this.positions = positions;
    for (const seam of g.pattern.seams) {
      const sides = this.seamSides(seam);
      if (!sides) continue;
      const cos = this.alignment(whole(sides[0]), whole(sides[1]));
      if (cos !== null && cos < TWIST.twisted) out.add(seam.id);
    }
    this.positions = kept;
    return out.size ? out : NO_EDGES;
  }

  /**
   * The basting threads: those of every seam while the garment is being sewn; afterwards, those
   * of the seam pointed at, of the seams that twist (in red), and of the seam the "Couture" tool
   * would make — with the thread pulled from its first edge.
   */
  private drawThreads() {
    const g = this.garment, P = this.positions, colorOf = this.colorOf, basting = this.basting, pull = this.pull;
    if (!g || !P || !colorOf || !basting || !pull || !this.threads.visible) return;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Color();
    let n = 0;
    const out = basting.buffer, colors = basting.colors;
    // A thread from a to b, in dashes.
    const thread = (color: string) => {
      const length = a.distanceTo(b);
      if (length < 0.002) return;
      const m = Math.max(1, Math.min(40, Math.round(length / BASTING.dash)));
      c.set(color);
      for (let j = 0; j < m; j++, n++) {
        if (n >= basting.capacity) continue; // counted: the buffer grows for the next frame
        const t0 = j / m, t1 = (j + 0.5) / m;
        for (let axis = 0; axis < 3; axis++) {
          const from = a.getComponent(axis), to = b.getComponent(axis);
          out[6 * n + axis] = from + (to - from) * t0;
          out[6 * n + 3 + axis] = from + (to - from) * t1;
        }
        colors.set([c.r, c.g, c.b, c.r, c.g, c.b], 6 * n);
      }
    };
    // Threads between two edges, one every BASTING.spacing along the shorter.
    const baste = (A: Uint32Array, B: Uint32Array, flipped: boolean, color: string) => {
      const count = Math.max(2, Math.round(Math.min(this.flatLength(A), this.flatLength(B)) / BASTING.spacing) + 1);
      for (let k = 0; k < count; k++) {
        const t = k / (count - 1);
        this.along(A, t, a);
        this.along(B, flipped ? 1 - t : t, b);
        thread(color);
      }
    };
    const sewing = !this.group.visible;
    for (const seam of g.pattern.seams) {
      const shown = sewing || this.twisted.has(seam.id) || (this.highlight.has(`${seam.a.piece}/${seam.a.edge}`) && this.highlight.has(`${seam.b.piece}/${seam.b.edge}`));
      const sides = shown && this.seamSides(seam);
      if (sides) baste(sides[0], sides[1], false, this.twisted.has(seam.id) ? TWISTED : (colorOf(seam.a.piece, seam.a.edge) ?? ACCENT));
    }
    // The magnet, while the cloth is held: the two edges it would sew.
    this.magnet = this.grabbing && !sewing && !this.seamTool ? this.nearest() : null;
    if (this.magnet) {
      const A = this.edgeVertices.get(`${this.magnet.a.piece}/${this.magnet.a.edge}`), B = this.edgeVertices.get(`${this.magnet.b.piece}/${this.magnet.b.edge}`);
      if (A && B) baste(A, B, this.magnet.reverse, ACCENT);
    }
    // The seams proposed, in grey.
    if (!sewing)
      for (const p of this.proposals) {
        const A = this.edgeVertices.get(`${p.a.piece}/${p.a.edge}`), B = this.edgeVertices.get(`${p.b.piece}/${p.b.edge}`);
        if (A && B) baste(A, B, p.reverse, PROPOSED);
      }
    // The "Couture" tool: its first edge, and the edge pointed at.
    let pulled = false;
    const from = !sewing && this.seamTool?.from ? this.edgeVertices.get(this.seamTool.from) : undefined;
    if (from) {
      const to = this.edge && this.edge !== this.seamTool!.from ? this.edgeVertices.get(this.edge) : undefined;
      if (to) baste(from, to, this.orient(this.seamTool!.from!, this.edge!), ACCENT);
      const end = to ? this.along(to, 0.5, new THREE.Vector3()) : this.pointer;
      if (end) {
        this.along(from, 0.5, a).toArray(pull.buffer, 0);
        end.toArray(pull.buffer, 3);
        c.set(ACCENT);
        pull.colors.set([c.r, c.g, c.b, c.r, c.g, c.b]);
        pulled = true;
      }
    }
    this.reveal(pull, pulled ? 1 : 0);
    // The stretch being chosen by dragging along an edge, drawn over it.
    const line = this.stretchLine, st = this.stretch;
    let stretched = 0;
    const stretchV = st && this.edgeVertices.get(st.key);
    if (line && st?.moved && stretchV && !sewing) {
      const V = stretchV, lo = Math.min(st.t0, st.t1), hi = Math.max(st.t0, st.t1);
      const steps = Math.min(line.capacity, Math.max(1, Math.ceil((hi - lo) * (V.length - 1) * 2)));
      c.set(ACCENT);
      for (let k = 0; k < steps; k++) {
        this.along(V, lo + ((hi - lo) * k) / steps, a).toArray(line.buffer, 6 * k);
        this.along(V, lo + ((hi - lo) * (k + 1)) / steps, b).toArray(line.buffer, 6 * k + 3);
        line.colors.set([c.r, c.g, c.b, c.r, c.g, c.b], 6 * k);
      }
      stretched = steps;
    }
    if (line) this.reveal(line, stretched);
    if (n > basting.capacity) {
      // More threads than room: a larger buffer, drawn from the next frame.
      this.drop(basting);
      this.basting = this.freeLines(BASTING.width, 2 ** Math.ceil(Math.log2(n)));
      return;
    }
    this.reveal(basting, n);
  }

  /** Draws the first `count` segments of free lines. */
  private reveal(t: Threads, count: number) {
    const geometry = t.mesh.geometry as LineSegmentsGeometry;
    geometry.instanceCount = count;
    t.mesh.visible = count > 0;
    if (!count) return;
    touch(t.mesh);
    (geometry.attributes.instanceColorStart as THREE.InterleavedBufferAttribute).data.needsUpdate = true;
  }

  /** Where the thread pulled from the first edge ends under the pointer: on the garment or the body, else in the air as far as that edge (figure frame). */
  private aim(e: { clientX: number; clientY: number }): THREE.Vector3 | null {
    const local = this.ray(e).clone().applyMatrix4(this.figure.matrixWorld.clone().invert());
    const hit = Math.min(...[this.cloth(), this.body()].map((m) => (m && raycast(m, local.origin, local.direction)?.distance) ?? Infinity));
    if (Number.isFinite(hit)) return local.at(hit, new THREE.Vector3());
    const from = this.seamTool?.from && this.edgeVertices.get(this.seamTool.from);
    if (!from || !this.positions) return null;
    const middle = this.along(from, 0.5, new THREE.Vector3());
    return local.at(Math.max(0, middle.sub(local.origin).dot(local.direction)), new THREE.Vector3());
  }

  /** The share of the way along an edge (by its vertices) nearest to the pointer, on screen. */
  private shareAt(key: string, e: { clientX: number; clientY: number }): number {
    const V = this.edgeVertices.get(key), P = this.positions;
    if (!V || !P || V.length < 2) return 0;
    const local = this.ray(e).clone().applyMatrix4(this.figure.matrixWorld.clone().invert());
    const a = new THREE.Vector3(), b = new THREE.Vector3(), on = new THREE.Vector3(), onRay = new THREE.Vector3();
    let best = 0, bestD = Infinity;
    for (let i = 1; i < V.length; i++) {
      a.fromArray(P, 3 * V[i - 1]);
      b.fromArray(P, 3 * V[i]);
      const d = local.distanceSqToSegment(a, b, onRay, on);
      if (d >= bestD) continue;
      bestD = d;
      const len = a.distanceTo(b);
      best = (i - 1 + (len ? on.distanceTo(a) / len : 0)) / (V.length - 1);
    }
    return best;
  }

  /** A press with the "Couture" tool: on an edge, a click chooses it and a drag along it a stretch of it (onSeamPick, once let go); elsewhere the view turns, and a click lets the first edge go. */
  private seamDown(e: PointerEvent) {
    if (e.button !== 0 || !e.isPrimary || !this.group.visible) return;
    const key = this.pickEdge(e);
    if (!key) {
      this.press = { id: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }
    e.stopImmediatePropagation();
    e.preventDefault();
    if (key === this.seamTool!.from) return; // the same edge: wait for another
    // A click chooses the edge, a drag along it a stretch of it (on release).
    const t = this.shareAt(key, e);
    this.stretch = { key, pointer: e.pointerId, x: e.clientX, y: e.clientY, t0: t, t1: t, moved: false, add: e.shiftKey };
    this.controls.enabled = false;
    this.dom.setPointerCapture(e.pointerId);
  }

  // --- Pointer ------------------------------------------------------------------

  /** The pointer's ray, in the world. */
  private ray(e: { clientX: number; clientY: number }): THREE.Ray {
    const r = this.dom.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster.ray;
  }

  /**
   * The point under the pointer, unless cloth or skin hides it. Of several (a curve control
   * next to its anchor), the one whose centre is nearest to the pointer.
   */
  private pick(e: { clientX: number; clientY: number }): Point | null {
    if (!this.group.visible || !this.points.length || this.seamTool) return null;
    const ray = this.ray(e);
    this.group.updateMatrixWorld(true); // points just built or resized have not been rendered yet
    const hits = this.raycaster.intersectObjects(this.points.map((p) => p.pick), false);
    if (!hits.length) return null;
    const local = ray.clone().applyMatrix4(this.figure.matrixWorld.clone().invert());
    const under = hits.map((hit) => this.points.find((p) => p.pick === hit.object)!).sort((a, b) => local.distanceSqToPoint(a.at) - local.distanceSqToPoint(b.at));
    // What lies in front along the pointer's ray (the points under it are within a few cm of it).
    const nearest = [this.cloth(), this.body()].map((m) => (m && raycast(m, local.origin, local.direction)?.distance) ?? Infinity);
    return under.find((p) => nearest.every((d) => d >= p.at.distanceTo(local.origin) - OCCLUSION)) ?? null;
  }

  /**
   * The edge of the pattern the pointer is on, on the garment: the one that passes nearest to
   * the pointer's ray on screen, within EDGE_PX — unless cloth or skin lies in front of it
   * (the back's seams are not pointed at through the front).
   */
  private pickEdge(e: { clientX: number; clientY: number }): string | null {
    const g = this.garment, P = this.positions;
    if (!this.group.visible || !g || !P) return null;
    const local = this.ray(e).clone().applyMatrix4(this.figure.matrixWorld.clone().invert());
    const px = (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)) / Math.max(1, this.dom.clientHeight);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), on = new THREE.Vector3();
    let best: { key: string; pixels: number; distance: number } | null = null;
    for (const edge of g.outline) {
      const V = edge.vertices;
      for (let i = 1; i < V.length; i++) {
        a.fromArray(P, 3 * V[i - 1]);
        b.fromArray(P, 3 * V[i]);
        const apart = Math.sqrt(local.distanceSqToSegment(a, b, undefined, on));
        const distance = on.distanceTo(local.origin);
        const pixels = apart / (distance * px || 1);
        // Told as the edge of the pattern it is part of (a stretch of an edge cut by a dart); a dart's leg is none of them.
        if (pixels <= EDGE_PX && (!best || pixels < best.pixels)) best = { key: isLeg(edge.edge) ? "" : `${edge.piece}/${edgeOrigin(edge.edge)}`, pixels, distance };
      }
    }
    if (!best) return null;
    const nearest = [this.cloth(), this.body()].map((m) => (m && raycast(m, local.origin, local.direction)?.distance) ?? Infinity);
    return nearest.every((d) => d >= best.distance - OCCLUSION) ? best.key || null : null;
  }

  /** The piece of the pattern under the pointer, on the garment: that of the cloth it meets first, unless the body is in front. */
  private pickPiece(e: { clientX: number; clientY: number }): string | null {
    const g = this.garment, cloth = this.cloth();
    if (!this.group.visible || !g || !cloth) return null;
    const local = this.ray(e).clone().applyMatrix4(this.figure.matrixWorld.clone().invert());
    const hit = raycast(cloth, local.origin, local.direction);
    if (!hit) return null;
    const body = this.body();
    const skin = body && raycast(body, local.origin, local.direction);
    if (skin && skin.distance < hit.distance - SKIN_TOLERANCE) return null;
    return g.pieceIds[g.piece[g.triangles[3 * hit.triangle]]] ?? null;
  }

  private setPiece(id: string | null) {
    if (id === this.piece) return;
    this.piece = id;
    this.onPiece?.(id);
  }

  private setEdge(key: string | null) {
    if (key === this.edge) return;
    this.edge = key;
    this.onEdge?.(key);
    if (this.seamTool) {
      this.rebuildHot();
      this.drawLines();
    }
  }

  private onDown(e: PointerEvent) {
    if (this.seamTool) return this.seamDown(e);
    if (this.drag || e.button !== 0 || !e.isPrimary) return;
    const point = this.pick(e);
    if (!point) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    const world = this.figure.localToWorld(point.at.clone());
    const cloth = point.du.clone().cross(point.dv).transformDirection(this.figure.matrixWorld);
    const facing = Math.abs(cloth.dot(this.ray(e).direction)) >= GRAZING;
    this.drag = {
      point,
      pointer: e.pointerId,
      plane: new THREE.Plane().setFromNormalAndCoplanarPoint(facing ? cloth : this.camera.getWorldDirection(new THREE.Vector3()), world),
      start: point.at.clone(),
      du: point.du.clone(),
      dv: point.dv.clone(),
      last: [0, 0],
    };
    this.moved = null;
    this.controls.enabled = false;
    this.dom.setPointerCapture(e.pointerId);
    this.paint();
    this.onFocus?.(point.key);
  }

  /** The pointer's move since the point was taken, on the pattern (cm): least squares on the tangent basis. */
  private patternMove(e: PointerEvent): P2 | null {
    const d = this.drag!;
    const hit = this.ray(e).intersectPlane(d.plane, new THREE.Vector3());
    if (!hit) return null;
    const m = this.figure.worldToLocal(hit).sub(d.start);
    const aa = d.du.dot(d.du), ab = d.du.dot(d.dv), bb = d.dv.dot(d.dv), am = d.du.dot(m), bm = d.dv.dot(m);
    const det = aa * bb - ab * ab;
    if (Math.abs(det) < 1e-9) return null;
    return [(100 * (bb * am - ab * bm)) / det, (100 * (aa * bm - ab * am)) / det];
  }

  private onMove(e: PointerEvent) {
    const st = this.stretch;
    if (st && e.pointerId === st.pointer) {
      st.moved ||= Math.hypot(e.clientX - st.x, e.clientY - st.y) >= CLICK_PX;
      if (!st.moved) return;
      st.t1 = this.shareAt(st.key, e);
      this.onSeamStretch?.({ key: st.key, range: [st.t0, st.t1], x: e.clientX, y: e.clientY });
      return;
    }
    const d = this.drag;
    if (!d) {
      this.moved = e.buttons === 0 ? { clientX: e.clientX, clientY: e.clientY } : null;
      return;
    }
    if (e.pointerId !== d.pointer) return;
    const move = this.patternMove(e);
    if (!move) return;
    d.last = move;
    this.onEdit?.(d.point.key, move, false);
  }

  private onUp(e: PointerEvent) {
    const st = this.stretch;
    if (st && e.pointerId === st.pointer) {
      this.stretch = null;
      this.controls.enabled = true;
      if (this.dom.hasPointerCapture(st.pointer)) this.dom.releasePointerCapture(st.pointer);
      this.onSeamStretch?.(null);
      if (e.type !== "pointerup" || !this.seamTool) return;
      const from = this.seamTool.from;
      // Maj: one edge more sewn to the first (1:N), the seam made once they are all chosen.
      if (!st.moved) this.onSeamPick?.(st.key, from ? this.orient(from, st.key) : null, st.add, null);
      else if (Math.abs(st.t1 - st.t0) > 0.01) this.onSeamPick?.(st.key, null, st.add, [Math.min(st.t0, st.t1), Math.max(st.t0, st.t1)]);
      return;
    }
    const press = this.press;
    if (press && e.pointerId === press.id) {
      this.press = null;
      // A click on no edge lets the first edge go (a drag turned the view).
      if (e.type === "pointerup" && Math.hypot(e.clientX - press.x, e.clientY - press.y) < CLICK_PX && this.seamTool?.from) this.onSeamPick?.(null, null, false, null);
    }
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    // Cancelled (the pointer was taken away): nothing is edited.
    const move: P2 = e.type === "pointerup" ? (this.patternMove(e) ?? d.last) : [0, 0];
    this.release();
    this.onEdit?.(d.point.key, move, true);
    this.moved = { clientX: e.clientX, clientY: e.clientY };
  }

  private release() {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    this.controls.enabled = true;
    if (this.dom.hasPointerCapture(d.pointer)) this.dom.releasePointerCapture(d.pointer);
    this.paint();
    this.onFocus?.(this.hover);
  }

  /** Drops a drag under way without editing (the garment is replaced, the overlay hidden). */
  private cancel() {
    const d = this.drag;
    if (!d) return;
    this.release();
    this.onEdit?.(d.point.key, [0, 0], true);
  }

  private setHover(key: string | null) {
    if (key === this.hover) return;
    this.hover = key;
    this.paint();
    if (!this.drag) this.onFocus?.(key);
  }

  dispose() {
    this.dom.removeEventListener("pointerleave", this.leave);
    this.cancel();
    this.clear();
    this.figure.remove(this.threads);
    for (const g of Object.values(this.shapes)) g.dispose();
    for (const m of Object.values(this.materials)) m.dispose();
    this.dom.removeEventListener("pointerdown", this.down, { capture: true });
    this.dom.removeEventListener("pointermove", this.move);
    this.dom.removeEventListener("pointerup", this.up);
    this.dom.removeEventListener("pointercancel", this.up);
    this.dom.removeEventListener("lostpointercapture", this.up);
    this.figure.remove(this.group);
  }
}
