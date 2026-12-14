import * as THREE from "three/webgpu";
import type { Node } from "three/webgpu";
import { abs, attribute, bumpMap, dot, float, materialColor, materialNormal, materialRoughness, mix, step, texture, uniform, uv, vec2, vec4 } from "three/tsl";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Design } from "../embroidery/pes";
import { raycast, SKIN_TOLERANCE, type PickMesh } from "./ClothGrab";

/** Pixels of the embroidery's pictures (colour and relief), on its longest side. */
const SIZE = 1024;

/** Where the embroidery is on the pattern: the piece (its id), its centre (pattern coordinates, m) and its turn (degrees). */
export interface EmbroideryPlacement {
  piece: string;
  center: [number, number];
  angle: number;
}

/**
 * An embroidery design sewn on the garment: its stitches drawn into a picture laid over the
 * fabric in the pattern's own coordinates (the garment's UVs: lib/pattern/mesh.ts), so it
 * follows the cloth as it drapes and moves. The thread is a little glossier than the cloth and
 * stands out of it (a relief map drawn from the same stitches).
 *
 * It is moved by dragging it on the garment: the pointer is picked on the cloth like a hold
 * (ClothGrab) and the design's centre follows the pattern point under it. Before the cloth's
 * hold and the pattern overlay: a press on the design moves it, elsewhere the cloth is held.
 */
export class EmbroideryDecal {
  /** The design was dragged to a new place (`done` once released). */
  onPlace?: (placement: EmbroideryPlacement, done: boolean) => void;

  private readonly colorCanvas = document.createElement("canvas");
  private readonly heightCanvas = document.createElement("canvas");
  private readonly color: THREE.CanvasTexture;
  private readonly height: THREE.CanvasTexture;
  private readonly center = uniform(new THREE.Vector2());
  private readonly axisU = uniform(new THREE.Vector2(1, 0));
  private readonly axisV = uniform(new THREE.Vector2(0, 1));
  private readonly shown = uniform(0);
  /** Index of the placement's piece on the garment shown (-1: not on it). */
  private readonly piece = uniform(-1);
  private pieces: { piece: Uint8Array; ids: string[] } | null = null;
  private placement: EmbroideryPlacement | null = null;
  /** Side of the square the pictures cover (m). */
  private side = 0.1;
  private has = false;
  private drag: { pointer: number; offset: [number, number] } | null = null;
  private hovering = false;
  private moved: { clientX: number; clientY: number } | null = null;
  private readonly raycaster = new THREE.Raycaster();
  private readonly down = (e: PointerEvent) => this.onDown(e);
  private readonly move = (e: PointerEvent) => this.onMoved(e);
  private readonly up = (e: PointerEvent) => this.onUp(e);

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly dom: HTMLElement,
    private readonly figure: THREE.Object3D,
    private readonly controls: OrbitControls,
    private readonly cloth: () => PickMesh | null,
    private readonly body: () => PickMesh | null,
    /** The garment's pattern coordinates (2 per vertex, m), the UVs of its mid-surface. */
    private readonly rest: () => Float32Array | null,
  ) {
    const make = (canvas: HTMLCanvasElement, colorSpace: THREE.ColorSpace) => {
      canvas.width = canvas.height = SIZE;
      const t = new THREE.CanvasTexture(canvas);
      t.colorSpace = colorSpace;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = 8;
      return t;
    };
    this.color = make(this.colorCanvas, THREE.SRGBColorSpace);
    this.height = make(this.heightCanvas, THREE.NoColorSpace);
    dom.addEventListener("pointerdown", this.down, { capture: true });
    dom.addEventListener("pointermove", this.move);
    dom.addEventListener("pointerup", this.up);
    dom.addEventListener("pointercancel", this.up);
    dom.addEventListener("lostpointercapture", this.up);
  }

  /** Lays the embroidery over a material's own colour, roughness and normals. */
  /** Lays the embroidery over `material`'s colour — or over `base`, what is already drawn on it (the pockets: PocketDecal.ts). */
  apply(material: THREE.MeshPhysicalNodeMaterial, base: Node<"vec3"> = materialColor.rgb) {
    // The design's frame: the pattern point turned and scaled into the picture (0..1, y down).
    const d = uv().sub(this.center);
    const local = vec2(dot(d, this.axisU), dot(d, this.axisV)).add(0.5);
    // Pieces overlap in pattern coordinates: only the placement's piece is embroidered.
    const onPiece = float(1).sub(step(0.5, abs(attribute("piece", "float").sub(this.piece))));
    const inside = step(0, local.x).mul(step(local.x, 1)).mul(step(0, local.y)).mul(step(local.y, 1)).mul(onPiece);
    const at = vec2(local.x, float(1).sub(local.y));
    const thread = texture(this.color, at);
    const a = thread.a.mul(inside).mul(this.shown);
    material.colorNode = vec4(mix(base, thread.rgb, a), 1);
    material.roughnessNode = mix(materialRoughness, 0.42, a);
    const relief = bumpMap(texture(this.height, at), float(2.5)) as unknown as typeof materialNormal;
    material.normalNode = mix(materialNormal, relief, a);
    material.needsUpdate = true;
  }

  get cursor(): string | null {
    return this.drag ? "grabbing" : this.hovering ? "move" : null;
  }

  get hasDesign() {
    return this.has;
  }

  get dragging() {
    return this.drag !== null;
  }

  /**
   * The design to show (null: none), its threads' colours, and the side of the square it is
   * drawn in (mm: its longest side). The stitches are in 0.1 mm, centred on 0.
   */
  setDesign(design: Design | null, colors: string[], sideMm: number) {
    this.has = !!design && design.stitches.length > 0;
    this.shown.value = this.has && this.placement ? 1 : 0;
    if (!design) return;
    this.side = sideMm / 1000;
    this.draw(design, colors, sideMm);
    this.updateAxes();
  }

  /** The garment's pieces: each mid-surface vertex's piece (an index in `ids`). */
  setPieces(pieces: { piece: Uint8Array; ids: string[] }) {
    this.pieces = pieces;
    this.piece.value = this.placement ? pieces.ids.indexOf(this.placement.piece) : -1;
  }

  setPlacement(p: EmbroideryPlacement | null) {
    this.placement = p;
    this.shown.value = this.has && p ? 1 : 0;
    this.piece.value = p && this.pieces ? this.pieces.ids.indexOf(p.piece) : -1;
    if (p) {
      this.center.value.set(...p.center);
      this.updateAxes();
    }
  }

  /** Where the design should go at first: the pattern point under the middle of the view (null: no cloth there). */
  centerOfView(): { center: [number, number]; piece: string } | null {
    const r = this.dom.getBoundingClientRect();
    return this.uvAt({ clientX: r.left + r.width / 2, clientY: r.top + r.height * 0.38 });
  }

  /** Once per rendered frame: the hover cursor. */
  update() {
    if (!this.moved || this.drag) return;
    this.hovering = this.overDesign(this.moved);
    this.moved = null;
  }

  private updateAxes() {
    // Positive angles turn it clockwise, as seen on the garment.
    const a = (-(this.placement?.angle ?? 0) * Math.PI) / 180;
    // Pattern y grows upward on the garment; the picture's y downward.
    this.axisU.value.set(Math.cos(a) / this.side, Math.sin(a) / this.side);
    this.axisV.value.set(Math.sin(a) / this.side, -Math.cos(a) / this.side);
  }

  private draw(design: Design, colors: string[], sideMm: number) {
    const k = SIZE / sideMm / 10; // pixels a 0.1 mm
    const c = this.colorCanvas.getContext("2d")!;
    const h = this.heightCanvas.getContext("2d")!;
    c.clearRect(0, 0, SIZE, SIZE);
    h.fillStyle = "#000";
    h.fillRect(0, 0, SIZE, SIZE);
    for (const ctx of [c, h]) {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    }
    const thread = Math.max(1.2, 4 * k); // a thread is about 0.4 mm
    const stroke = (ctx: CanvasRenderingContext2D, style: string, width: number) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      let pen = false;
      ctx.beginPath();
      for (const s of design.stitches) {
        if (s.cmd !== "stitch") {
          pen = false;
          continue;
        }
        const x = SIZE / 2 + s.x * k, y = SIZE / 2 + s.y * k;
        if (pen) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        pen = true;
      }
      ctx.stroke();
    };
    // Colour: each thread, then a little light along the middle of every stitch (the twist of the thread).
    strokeColored(c, design, colors, k, thread);
    c.globalCompositeOperation = "source-atop";
    stroke(c, "rgba(255,255,255,0.18)", thread * 0.35);
    c.globalCompositeOperation = "source-over";
    // Relief: rounded threads, highest along their middle.
    h.filter = `blur(${Math.max(0.5, thread * 0.25)}px)`;
    stroke(h, "#808080", thread);
    stroke(h, "#ffffff", thread * 0.45);
    h.filter = "none";
    this.color.needsUpdate = true;
    this.height.needsUpdate = true;
  }

  // --- Dragging --------------------------------------------------------------

  private ray(e: { clientX: number; clientY: number }): THREE.Ray {
    const r = this.dom.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster.ray;
  }

  /** The pattern point under the pointer (m), unless the body hides the cloth there. */
  private uvAt(e: { clientX: number; clientY: number }): { center: [number, number]; piece: string } | null {
    const cloth = this.cloth(), rest = this.rest(), pieces = this.pieces;
    if (!cloth || !rest || !pieces) return null;
    const local = this.ray(e).clone().applyMatrix4(this.figure.matrixWorld.clone().invert());
    const hit = raycast(cloth, local.origin, local.direction);
    if (!hit) return null;
    const body = this.body();
    const skin = body && raycast(body, local.origin, local.direction);
    if (skin && skin.distance < hit.distance - SKIN_TOLERANCE) return null;
    const p = local.at(hit.distance, new THREE.Vector3());
    const T = cloth.triangles, P = cloth.positions;
    const ids = [T[3 * hit.triangle], T[3 * hit.triangle + 1], T[3 * hit.triangle + 2]];
    const [a, b, c] = ids.map((i) => new THREE.Vector3(P[3 * i], P[3 * i + 1], P[3 * i + 2]));
    const bary = THREE.Triangle.getBarycoord(p, a, b, c, new THREE.Vector3());
    if (!bary) return null;
    const w = [bary.x, bary.y, bary.z];
    let u = 0, v = 0;
    ids.forEach((i, k) => {
      u += w[k] * rest[2 * i];
      v += w[k] * rest[2 * i + 1];
    });
    return { center: [u, v], piece: pieces.ids[pieces.piece[ids[0]]] };
  }

  private overDesign(e: { clientX: number; clientY: number }): boolean {
    if (!this.has || !this.placement) return false;
    const at = this.uvAt(e);
    if (!at || at.piece !== this.placement.piece) return false;
    const dx = at.center[0] - this.placement.center[0], dy = at.center[1] - this.placement.center[1];
    const U = this.axisU.value, V = this.axisV.value;
    const x = dx * U.x + dy * U.y, y = dx * V.x + dy * V.y;
    return Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5;
  }

  private onDown(e: PointerEvent) {
    if (this.drag || e.button !== 0 || !e.isPrimary || !this.placement || !this.overDesign(e)) return;
    const at = this.uvAt(e)!.center;
    e.stopImmediatePropagation();
    e.preventDefault();
    this.drag = { pointer: e.pointerId, offset: [this.placement.center[0] - at[0], this.placement.center[1] - at[1]] };
    this.controls.enabled = false;
    this.dom.setPointerCapture(e.pointerId);
  }

  private onMoved(e: PointerEvent) {
    const d = this.drag;
    if (!d) {
      this.moved = e.buttons === 0 ? { clientX: e.clientX, clientY: e.clientY } : null;
      return;
    }
    if (e.pointerId !== d.pointer || !this.placement) return;
    const at = this.uvAt(e);
    if (!at) return;
    // Dragged onto another piece: it goes there, under the pointer.
    const offset = at.piece === this.placement.piece ? d.offset : [0, 0];
    if (at.piece !== this.placement.piece) d.offset = [0, 0];
    this.setPlacement({ ...this.placement, piece: at.piece, center: [at.center[0] + offset[0], at.center[1] + offset[1]] });
    this.onPlace?.(this.placement!, false);
  }

  private onUp(e: PointerEvent) {
    if (!this.drag || e.pointerId !== this.drag.pointer) return;
    const { pointer } = this.drag;
    this.drag = null;
    this.controls.enabled = true;
    if (this.dom.hasPointerCapture(pointer)) this.dom.releasePointerCapture(pointer);
    if (this.placement) this.onPlace?.(this.placement, true);
    this.moved = { clientX: e.clientX, clientY: e.clientY };
  }

  dispose() {
    this.dom.removeEventListener("pointerdown", this.down, { capture: true });
    this.dom.removeEventListener("pointermove", this.move);
    this.dom.removeEventListener("pointerup", this.up);
    this.dom.removeEventListener("pointercancel", this.up);
    this.dom.removeEventListener("lostpointercapture", this.up);
    this.color.dispose();
    this.height.dispose();
  }
}

/** The stitches, each colour block in its thread's colour. */
function strokeColored(ctx: CanvasRenderingContext2D, design: Design, colors: string[], k: number, width: number) {
  const SIZE_HALF = ctx.canvas.width / 2;
  ctx.lineWidth = width;
  let color = 0, pen = false;
  ctx.strokeStyle = colors[0] ?? "#000";
  ctx.beginPath();
  for (const s of design.stitches) {
    if (s.cmd === "stitch") {
      const x = SIZE_HALF + s.x * k, y = SIZE_HALF + s.y * k;
      if (pen) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      pen = true;
    } else {
      pen = false;
      if (s.cmd === "color") {
        ctx.stroke();
        ctx.strokeStyle = colors[++color] ?? "#000";
        ctx.beginPath();
      }
    }
  }
  ctx.stroke();
}
