import * as THREE from "three/webgpu";
import type { Node } from "three/webgpu";
import { abs, attribute, float, fract, max, min, mix, smoothstep, step, uniform, uv } from "three/tsl";
import type { Pocket } from "../pattern/types";

/** Pockets drawn at once (the rest are not shown). */
const MOST = 4;
/** Where a pocket's topstitching runs (m): in from its sewn sides, and under its opening (the hem's). */
const STITCH = { side: 0.005, hem: 0.02, width: 0.0007, dash: 0.005, on: 0.6 };
/** Its edge: the shadow it casts on the cloth round it and the light on its fold (m, and how much darker / lighter). */
const EDGE = { shadow: 0.003, dark: 0.55, light: 0.0025, lift: 1.12 };

/**
 * Patch pockets (lib/pattern/pocket.ts), drawn on the cloth where they are sewn instead of
 * being sewn on as a second layer (which went through the piece under it: pocket.ts
 * withoutPatches). Laid over the fabric in the pattern's own coordinates, the garment's UVs, as
 * the embroidery is (EmbroideryDecal.ts): a pocket follows the cloth as it drapes and moves.
 * What makes it read as a piece sewn on: its topstitching — dashed, in from its three sewn sides
 * and along its hem under the opening —, the light on its folded edges, and the shadow its
 * thickness casts on the cloth round it (but over the opening, where it is not sewn).
 */
export class PocketDecal {
  private readonly rects = Array.from({ length: MOST }, () => uniform(new THREE.Vector4(0, 0, 0, 0)));
  private readonly pieces = Array.from({ length: MOST }, () => uniform(-1));
  private ids: string[] = [];
  private pockets: readonly Pocket[] = [];

  /** The colour of the cloth with the pockets drawn on it, from its colour without them. */
  color(base: Node<"vec3">): Node<"vec3"> {
    const p = uv();
    const piece = attribute("piece", "float");
    let color = base;
    for (let k = 0; k < MOST; k++) {
      const r = this.rects[k];
      const on = float(1).sub(step(0.5, abs(piece.sub(this.pieces[k]))));
      // Distances (m) to its sides and bottom, and to its opening; positive inside.
      const left = p.x.sub(r.x), right = r.z.sub(p.x), bottom = p.y.sub(r.y), top = r.w.sub(p.y);
      const sewn = min(min(left, right), bottom);
      const inside = step(0, sewn).mul(step(0, top)).mul(on);
      // The shadow round its sewn sides, outside it (not above its opening).
      const outside = float(1).sub(step(0, sewn).mul(step(0, top)));
      const shade = outside.mul(on).mul(step(0, top.add(EDGE.shadow))).mul(float(1).sub(smoothstep(0, EDGE.shadow, max(max(left.negate(), right.negate()), bottom.negate()))));
      // The light on its edge, inside it.
      const rim = inside.mul(float(1).sub(smoothstep(0, EDGE.light, min(sewn, top))));
      // The topstitching: a dashed line in from the sewn sides, another under the hem.
      const along = fract(p.x.add(p.y).div(STITCH.dash));
      const dash = step(along, STITCH.on);
      const line = (d: Node<"float">, at: number) => float(1).sub(smoothstep(STITCH.width * 0.5, STITCH.width, abs(d.sub(at))));
      const stitched = inside.mul(dash).mul(max(line(sewn, STITCH.side).mul(step(STITCH.side, top)), line(top, STITCH.hem).mul(step(STITCH.side, sewn))));
      color = mix(color, color.mul(EDGE.dark), shade.mul(0.6));
      color = mix(color, color.mul(EDGE.lift), rim);
      color = mix(color, color.mul(0.45), stitched);
    }
    return color;
  }

  /** The garment's pieces, in the order of the mesh's piece index. */
  setPieces(ids: string[]) {
    this.ids = ids;
    this.update();
  }

  /** The pockets to draw (pattern coordinates, cm: types.ts Pocket). */
  setPockets(pockets: readonly Pocket[]) {
    this.pockets = pockets;
    this.update();
  }

  private update() {
    for (let k = 0; k < MOST; k++) {
      const pocket = this.pockets[k];
      const index = pocket ? this.ids.indexOf(pocket.piece) : -1;
      this.pieces[k].value = index;
      if (!pocket || index < 0) continue;
      const [x, y] = pocket.at, w = pocket.width / 2;
      this.rects[k].value.set((x - w) / 100, (y - pocket.height) / 100, (x + w) / 100, y / 100);
    }
  }
}
