import * as THREE from "three/webgpu";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineSegments2 } from "three/examples/jsm/lines/webgpu/LineSegments2.js";
import type { Vec3 } from "../avatar/skeleton";
import { clothPoint, firstPlace, floorOf, measureLine, measureRound, placeAt, placeMoved, pointOn, type ClothPoint, type TapeGarment, type TapeLine, type TapePlace, type TapeRound, type TapeScene } from "../garment/tape";
import { raycast, SKIN_TOLERANCE, type PickMesh } from "./ClothGrab";

/** What the tape measures: round the garment, or from one point of it to another. */
export type TapeMode = "round" | "line";

/** What is read on the tape (lib/garment/tape.ts). */
export type TapeReading =
  /** `from`: what TapeRound.at is told from (m): the floor, a dog's tail; 0 on an arm (the shoulder). */
  | ({ mode: "round"; from: number } & TapeRound)
  /** The body is not standing still: its girths are not taken. */
  | { mode: "round"; posed: true }
  /** `points`: how many are put (the second one follows the pointer until then). */
  | ({ mode: "line"; points: 1 | 2 } & TapeLine)
  | { mode: "line"; points: 0 };

const COLOR = "#c0643e";
const WIDTH = 4;
/** The tape is drawn this far off the cloth (m), beyond half its thickness. */
const LIFT = 0.003;
/** The tape is drawn this near its way (m), in as few pieces as that takes. */
const SMOOTH = 0.001;
/** Radius of a point's mark, and how near the pointer takes it (px). */
const MARK_PX = 6, TAKE_PX = 14;
/** A press that moves less than this is a click (px). */
const CLICK_PX = 5;
/** While the cloth or the pointer moves, it is measured again this often at most (ms). */
const EVERY = 60;

/**
 * The tape measure on the garment, as CLO 3D's: pointing at the cloth puts the tape round it at
 * that height, dragging slides it; or two clicks (or one drag) measure from one point to another, each of
 * which can be dragged after. What is read is told (`onRead`) and followed as the cloth moves.
 * A press off the cloth orbits the camera as usual.
 */
export class TapeMeasure {
  /** What the tape reads changed; null: no garment to measure yet. */
  onRead?: (reading: TapeReading | null) => void;
  private mode: TapeMode | null = null;
  private place: TapePlace | null = null;
  private points: ClothPoint[] = [];
  /** Where the tape would end: the cloth under the pointer, once the first point is put. */
  private aim: ClothPoint | null = null;
  private drag: { pointer: number; x: number; y: number; moved: boolean; point: number } | null = null;
  private moved: { clientX: number; clientY: number } | null = null;
  private hovering = false;
  private stale = true;
  private measuredAt = -Infinity;
  private seen: { positions: ArrayLike<number> | null; body: object | null; posed: boolean } = { positions: null, body: null, posed: false };

  private readonly group = new THREE.Group();
  private readonly line: LineSegments2;
  private buffer = new Float32Array(0);
  private readonly marks: THREE.Mesh[];
  private readonly raycaster = new THREE.Raycaster();
  private readonly down = (e: PointerEvent) => this.onDown(e);
  private readonly move = (e: PointerEvent) => this.onMove(e);
  private readonly up = (e: PointerEvent) => this.onUp(e);
  private readonly leave = () => {
    this.moved = null;
    this.hovering = false;
    if (this.aim) [this.aim, this.stale] = [null, true];
  };

  /** `scene`: the garment that can be measured and the body in it, null until it is sewn; `skin`: the body as posed, which hides the cloth behind it. */
  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly dom: HTMLElement,
    private readonly figure: THREE.Object3D,
    private readonly controls: OrbitControls,
    private readonly scene: () => TapeScene | null,
    private readonly skin: () => PickMesh | null,
    private readonly thickness: () => number,
  ) {
    const material = new THREE.Line2NodeMaterial({ color: COLOR, linewidth: WIDTH });
    material.toneMapped = false;
    this.line = new LineSegments2(new LineSegmentsGeometry(), material);
    this.line.frustumCulled = false; // rewritten as the cloth moves
    this.line.visible = false;
    this.marks = [0, 1].map(() => {
      const mark = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: COLOR, toneMapped: false, depthTest: false, transparent: true }));
      mark.renderOrder = 4;
      mark.visible = false;
      return mark;
    });
    this.group.add(this.line, ...this.marks);
    this.group.visible = false;
    figure.add(this.group);
    // Capture phase, registered before the cloth's other tools: the tape in hand, a press on the cloth measures it.
    dom.addEventListener("pointerdown", this.down, { capture: true });
    dom.addEventListener("pointermove", this.move);
    dom.addEventListener("pointerup", this.up);
    dom.addEventListener("pointercancel", this.up);
    dom.addEventListener("lostpointercapture", this.up);
    dom.addEventListener("pointerleave", this.leave);
  }

  get on(): boolean {
    return this.mode !== null;
  }

  /** Cursor over the cloth with the tape in hand; "" elsewhere with it, null without it. */
  get cursor(): string | null {
    return this.mode ? (this.drag || this.hovering ? "crosshair" : "") : null;
  }

  /** Takes the tape in hand (null: puts it away). */
  set(mode: TapeMode | null) {
    if (mode === this.mode) return;
    this.release();
    this.mode = mode;
    this.points = [];
    this.aim = null;
    this.hovering = false;
    if (!mode) this.place = null;
    this.group.visible = !!mode;
    this.draw([], []);
    this.measure(true);
  }

  /** Slides the tape along the body (TapeRound.at, m). */
  slide(at: number) {
    const scene = this.scene();
    if (!this.place || !scene) return;
    this.place = placeMoved(scene, this.place, at);
    this.measure(true);
  }

  /** Puts the tape at the chest, the waist or the hips: it stays there when the body changes. */
  goTo(level: "chest" | "waist" | "hips") {
    this.place = { on: "trunk", y: 0, level, seed: this.place?.on === "trunk" ? this.place.seed : [0.1, 0, 0.1] };
    this.measure(true);
  }

  /** The garment is another one: its points are not this one's. The tape stays round it. */
  garmentChanged() {
    this.release();
    this.points = [];
    this.aim = null;
    this.stale = true;
  }

  /** Once per rendered frame: the reading follows the cloth. `posed`: the body is not standing still. */
  frame(posed: boolean) {
    if (!this.mode) return;
    if (this.moved && !this.drag) {
      const at = this.pick(this.moved);
      this.moved = null;
      this.hovering = !!at;
      if (this.mode === "line" && this.points.length === 1) {
        this.aim = at && at.point;
        this.stale = true;
      }
    }
    const scene = this.scene(), positions = scene?.garment?.positions ?? null, body = scene?.body?.slicer ?? scene?.dog ?? null;
    if (positions !== this.seen.positions || body !== this.seen.body || posed !== this.seen.posed) this.stale = true;
    this.seen = { positions, body, posed };
    if (this.stale) this.measure();
    // Marks of the same size on screen, wherever they are.
    const perPixel = (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / (this.dom.clientHeight || 1);
    for (const m of this.marks) if (m.visible) m.scale.setScalar(MARK_PX * perPixel * this.camera.position.distanceTo(this.figure.localToWorld(m.position.clone())));
  }

  private measure(now = false) {
    const time = performance.now();
    if (!now && time - this.measuredAt < EVERY) return;
    this.measuredAt = time;
    this.stale = false;
    if (!this.mode) return;
    const scene = this.scene();
    if (!scene?.garment) {
      this.draw([], []);
      return this.onRead?.(null);
    }
    if (this.mode === "line") return this.measurePoints(scene.garment);
    if (this.seen.posed && scene.body) {
      this.draw([], []);
      return this.onRead?.({ mode: "round", posed: true });
    }
    let round = this.place && measureRound(scene, this.place);
    // Another garment, which has no such place (or does not come there): the first one it has.
    if (!round || (round.garment === null && (round.at < round.range[0] || round.at > round.range[1]))) {
      const first = firstPlace(scene);
      round = first && measureRound(scene, first);
    }
    if (!round) {
      this.draw([], []);
      return this.onRead?.(null);
    }
    this.place = round.place;
    this.draw(this.lifted(round.tape), []);
    const from = round.place.on === "arm" ? 0 : scene.body ? floorOf(scene.body) : round.place.on === "dog" ? extentMin(scene.garment.positions, 2) : extentMin(scene.garment.positions, 1);
    this.onRead?.({ mode: "round", from, ...round });
  }

  private measurePoints(garment: TapeGarment) {
    const [a, b = this.aim] = this.points;
    if (!a) {
      this.draw([], []);
      return this.onRead?.({ mode: "line", points: 0 });
    }
    const line = b ? measureLine(garment, a, b) : { along: 0, straight: 0, path: [] };
    // Off either face of the cloth: seen from outside and from inside.
    const off = this.thickness() / 2 + LIFT / 2;
    const segments: Vec3[] = [];
    const towards = this.figure.worldToLocal(this.camera.position.clone());
    const path = smoothed(line.path);
    for (let i = 1; i < path.length; i++)
      for (const p of [path[i - 1], path[i]]) {
        // Towards the eye: what is on this side of the cloth is seen, what is behind the body is not.
        const d = towards.clone().sub(new THREE.Vector3(...p)).normalize().multiplyScalar(2 * off);
        segments.push([p[0] + d.x, p[1] + d.y, p[2] + d.z]);
      }
    this.draw(segments, [a, ...(b ? [b] : [])].map((p) => pointOn(garment, p)));
    this.onRead?.({ mode: "line", points: this.points.length as 1 | 2, ...line });
  }

  /** A closed tape a little out from what it goes round, as segments. */
  private lifted(round: Vec3[]): Vec3[] {
    const tape = smoothed(round);
    if (tape.length < 3) return [];
    const c = [0, 1, 2].map((k) => tape.reduce((s, p) => s + p[k], 0) / tape.length);
    const off = this.thickness() / 2 + LIFT;
    const out = tape.map((p): Vec3 => {
      const l = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) || 1;
      return [0, 1, 2].map((k) => p[k] + ((p[k] - c[k]) * off) / l) as Vec3;
    });
    return out.flatMap((p, i) => [p, out[(i + 1) % out.length]]);
  }

  /** Draws the tape (pairs of points) and the marks. */
  private draw(segments: Vec3[], marks: Vec3[]) {
    this.marks.forEach((m, i) => {
      m.visible = i < marks.length;
      if (m.visible) m.position.set(...marks[i]);
    });
    const size = 3 * segments.length;
    this.line.visible = size > 0;
    if (!size) return;
    if (size > this.buffer.length) {
      // Room for a longer one, so that the geometry is not made again at each move.
      this.buffer = new Float32Array(6 * Math.ceil(size / 4));
      this.line.geometry.dispose();
      const geometry = new LineSegmentsGeometry();
      geometry.setPositions(this.buffer);
      this.line.geometry = geometry;
    }
    segments.forEach((p, i) => this.buffer.set(p, 3 * i));
    const geometry = this.line.geometry as LineSegmentsGeometry;
    const data = (geometry.attributes.instanceStart as THREE.InterleavedBufferAttribute).data;
    (data.array as Float32Array).set(this.buffer);
    data.needsUpdate = true;
    geometry.instanceCount = segments.length / 2;
  }

  // --- Pointer ---------------------------------------------------------------

  private pick(e: { clientX: number; clientY: number }): { triangle: number; at: Vec3; point: ClothPoint } | null {
    const cloth = this.scene()?.garment;
    if (!cloth) return null;
    const r = this.dom.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    const ray = this.raycaster.ray.clone().applyMatrix4(this.figure.matrixWorld.clone().invert());
    const hit = raycast(cloth, ray.origin, ray.direction);
    if (!hit) return null;
    const skin = this.skin(), body = skin && raycast(skin, ray.origin, ray.direction);
    if (body && body.distance < hit.distance - SKIN_TOLERANCE) return null;
    const p = ray.at(hit.distance, new THREE.Vector3()), at: Vec3 = [p.x, p.y, p.z];
    return { triangle: hit.triangle, at, point: clothPoint(cloth, hit.triangle, at) };
  }

  /** The point put that is under the pointer (its index), or -1. */
  private markAt(e: PointerEvent): number {
    const r = this.dom.getBoundingClientRect();
    return this.points.length < 2 ? -1 : this.marks.findIndex((m) => {
      const p = this.figure.localToWorld(m.position.clone()).project(this.camera);
      return m.visible && Math.hypot(r.left + ((p.x + 1) / 2) * r.width - e.clientX, r.top + ((1 - p.y) / 2) * r.height - e.clientY) < TAKE_PX;
    });
  }

  private onDown(e: PointerEvent) {
    if (!this.mode || this.drag || e.button !== 0 || !e.isPrimary) return;
    const taken = this.mode === "line" ? this.markAt(e) : -1;
    const at = this.pick(e);
    if (!at && taken < 0) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    let point = taken;
    if (this.mode === "round") this.place = placeAt(this.scene()!, at!.triangle, at!.at);
    else if (taken < 0) {
      // The second point, or a new measure's first.
      if (this.points.length === 1) this.points.push(at!.point);
      else this.points = [at!.point];
      point = this.points.length - 1;
      this.aim = null;
    }
    this.moved = null;
    this.drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY, moved: false, point };
    this.controls.enabled = false;
    this.dom.setPointerCapture(e.pointerId);
    this.measure(true);
  }

  private onMove(e: PointerEvent) {
    if (!this.mode) return;
    const d = this.drag;
    if (!d) {
      this.moved = e.buttons === 0 ? { clientX: e.clientX, clientY: e.clientY } : null;
      return;
    }
    if (e.pointerId !== d.pointer) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < CLICK_PX) return;
    d.moved = true;
    const at = this.pick(e);
    if (!at) return;
    if (this.mode === "round") this.place = placeAt(this.scene()!, at.triangle, at.at);
    else if (this.points.length === 1) this.aim = at.point; // dragged from the first point: the second is where it is let go
    else this.points[d.point] = at.point;
    this.stale = true;
  }

  private onUp(e: PointerEvent) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    if (this.mode === "line" && d.moved && this.points.length === 1 && this.aim) this.points.push(this.aim);
    this.aim = null;
    this.release();
    this.measure(true);
  }

  private release() {
    if (!this.drag) return;
    const { pointer } = this.drag;
    this.drag = null;
    this.controls.enabled = true;
    if (this.dom.hasPointerCapture(pointer)) this.dom.releasePointerCapture(pointer);
  }

  dispose() {
    this.release();
    this.dom.removeEventListener("pointerdown", this.down, { capture: true });
    this.dom.removeEventListener("pointermove", this.move);
    this.dom.removeEventListener("pointerup", this.up);
    this.dom.removeEventListener("pointercancel", this.up);
    this.dom.removeEventListener("lostpointercapture", this.up);
    this.dom.removeEventListener("pointerleave", this.leave);
    this.group.removeFromParent();
    for (const m of [this.line, ...this.marks]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}

/** The corners of a tape that draw it within SMOOTH of its way (Douglas–Peucker): many short pieces show their round ends as beads. */
function smoothed(path: Vec3[]): Vec3[] {
  if (path.length < 3) return path;
  const a = new THREE.Vector3(...path[0]), b = new THREE.Vector3(...path[path.length - 1]);
  const line = new THREE.Line3(a, b), p = new THREE.Vector3(), q = new THREE.Vector3();
  let far = 0, at = 0;
  for (let i = 1; i < path.length - 1; i++) {
    p.set(...path[i]);
    const d = p.distanceTo(line.closestPointToPoint(p, true, q));
    if (d > far) [far, at] = [d, i];
  }
  return far <= SMOOTH ? [path[0], path[path.length - 1]] : [...smoothed(path.slice(0, at + 1)).slice(0, -1), ...smoothed(path.slice(at))];
}

const extentMin = (positions: ArrayLike<number>, axis: number) => {
  let lo = Infinity;
  for (let i = axis; i < positions.length; i += 3) lo = Math.min(lo, positions[i]);
  return lo;
};
