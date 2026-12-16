import * as THREE from "three/webgpu";
import type { Node } from "three/webgpu";
import { abs, attribute, clamp, dot, float, fract, length, max, min, mix, smoothstep, step, uniform, uv, vec2, vec3 } from "three/tsl";
import type { FastenerDecals } from "../pattern/fastener";

/** Buttons, straight pieces of zip teeth, and zip sliders drawn at once (the rest are not shown). */
const MOST = { buttons: 24, segments: 32, pulls: 4 };
/** A zip (m): the half-width of its teeth from the edge, of its tape, the length of a tooth, the slider's size. */
const ZIP = { teeth: 0.0028, tape: 0.0045, tooth: 0.0025, pull: 0.0045 };
/** A button's look (fractions of its radius; m for the shadow round it). */
const BUTTON = { rim: 0.2, hole: 0.1, holeAt: 0.24, shadow: 0.0012 };
/** A button's colour on light cloth and on dark cloth; the metal of a zip. */
const HORN = vec3(0.2, 0.15, 0.11);
const BONE = vec3(0.86, 0.83, 0.76);
const METAL = vec3(0.66, 0.64, 0.6);

/**
 * The closures (lib/pattern/fastener.ts) drawn on the cloth where they are sewn, in the
 * pattern's own coordinates — the garment's UVs —, as the pockets are (PocketDecal.ts): they
 * follow the cloth as it drapes and moves. A button is a disc with its rim, its four holes and
 * the shadow it casts; a zip, its teeth along each edge with its tape, and its slider where it
 * is open down to. Snaps are hidden under the side that laps over: not drawn.
 */
export class FastenerDecal {
  private readonly buttons = Array.from({ length: MOST.buttons }, () => uniform(new THREE.Vector4(0, 0, 0, -1)));
  private readonly segments = Array.from({ length: MOST.segments }, () => uniform(new THREE.Vector4(0, 0, 0, 0)));
  /** Each straight piece of teeth: its piece (−1: none) and how far along its zip it starts (m). */
  private readonly segmentInfo = Array.from({ length: MOST.segments }, () => uniform(new THREE.Vector2(-1, 0)));
  private readonly pulls = Array.from({ length: MOST.pulls }, () => uniform(new THREE.Vector3(0, 0, -1)));
  private ids: string[] = [];
  private decals: FastenerDecals = { buttons: [], zips: [], pulls: [] };

  /** The colour of the cloth with the closures drawn on it, from its colour without them. */
  color(base: Node<"vec3">): Node<"vec3"> {
    const p = uv();
    const piece = attribute("piece", "float");
    const on = (k: Node<"float">) => float(1).sub(step(0.5, abs(piece.sub(k))));
    let color = base;
    // A dark button on light cloth, a light one on dark cloth.
    const button = mix(HORN, BONE, step(dot(base, vec3(0.299, 0.587, 0.114)), float(0.22)));

    // Zips first: a button never sits on one.
    for (let k = 0; k < MOST.segments; k++) {
      const s = this.segments[k], info = this.segmentInfo[k];
      const a = vec2(s.x, s.y), ab = vec2(s.z, s.w).sub(a);
      const t = clamp(dot(p.sub(a), ab).div(max(dot(ab, ab), float(1e-10))), 0, 1);
      const d = length(p.sub(a.add(ab.mul(t))));
      const along = info.y.add(t.mul(length(ab)));
      const here = on(info.x);
      const tape = here.mul(float(1).sub(step(ZIP.tape, d)));
      const tooth = here.mul(float(1).sub(step(ZIP.teeth, d))).mul(step(fract(along.div(ZIP.tooth)), float(0.55)));
      color = mix(color, color.mul(0.55), tape);
      color = mix(color, METAL.mul(float(0.8).add(float(0.4).mul(float(1).sub(d.div(ZIP.teeth))))), tooth);
    }
    for (let k = 0; k < MOST.pulls; k++) {
      const s = this.pulls[k];
      const d = length(p.sub(vec2(s.x, s.y)));
      color = mix(color, METAL.mul(0.7), on(s.z).mul(float(1).sub(smoothstep(ZIP.pull * 0.8, ZIP.pull, d))));
    }

    for (let k = 0; k < MOST.buttons; k++) {
      const b = this.buttons[k];
      const c = vec2(b.x, b.y), r = b.z;
      const offset = p.sub(c), d = length(offset);
      const here = on(b.w);
      // The shadow it casts round it, the disc, its raised rim, its four holes.
      const shadow = here.mul(step(r, d)).mul(float(1).sub(smoothstep(r, r.add(BUTTON.shadow), d)));
      const disc = here.mul(float(1).sub(smoothstep(r.mul(0.97), r, d)));
      const rim = disc.mul(smoothstep(r.mul(1 - BUTTON.rim), r.mul(1 - BUTTON.rim * 0.4), d));
      const hx = abs(abs(offset.x).sub(r.mul(BUTTON.holeAt))), hy = abs(abs(offset.y).sub(r.mul(BUTTON.holeAt)));
      const hole = disc.mul(float(1).sub(step(r.mul(BUTTON.hole), length(vec2(hx, hy)))));
      color = mix(color, color.mul(0.5), shadow.mul(0.7));
      color = mix(color, button, disc);
      color = mix(color, button.mul(1.35), rim.mul(0.6));
      color = mix(color, button.mul(0.35), hole);
    }
    return min(color, vec3(1, 1, 1));
  }

  /** The garment's pieces, in the order of the mesh's piece index. */
  setPieces(ids: string[]) {
    this.ids = ids;
    this.update();
  }

  /** The closures to draw (pattern coordinates, cm). */
  setFasteners(decals: FastenerDecals) {
    this.decals = decals;
    this.update();
  }

  private update() {
    const index = (piece: string) => this.ids.indexOf(piece);
    this.buttons.forEach((u, k) => {
      const b = this.decals.buttons[k];
      if (b) u.value.set(b.at[0] / 100, b.at[1] / 100, b.size / 200, index(b.piece));
      else u.value.set(0, 0, 0, -1);
    });
    let k = 0;
    for (const zip of this.decals.zips) {
      let along = 0;
      for (let i = 1; i < zip.pts.length && k < MOST.segments; i++, k++) {
        const [a, b] = [zip.pts[i - 1], zip.pts[i]];
        this.segments[k].value.set(a[0] / 100, a[1] / 100, b[0] / 100, b[1] / 100);
        this.segmentInfo[k].value.set(index(zip.piece), along);
        along += Math.hypot(b[0] - a[0], b[1] - a[1]) / 100;
      }
    }
    for (; k < MOST.segments; k++) this.segmentInfo[k].value.set(-1, 0);
    this.pulls.forEach((u, i) => {
      const pull = this.decals.pulls[i];
      if (pull) u.value.set(pull.at[0] / 100, pull.at[1] / 100, index(pull.piece));
      else u.value.set(0, 0, -1);
    });
  }
}
