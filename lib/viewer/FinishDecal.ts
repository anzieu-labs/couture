import type { Node } from "three/webgpu";
import { abs, attribute, float, fract, fwidth, max, min, mix, smoothstep, step } from "three/tsl";
import type { FinishLine } from "../pattern/finish";

/** The finishes drawn, each a component of the `finishKind` attribute (one of them 1 near its edge, all 0 elsewhere): interpolated between two vertices of different finishes, a blend of the two — never a third. A raw edge is none. */
const KIND = { hem: 0, rib: 1, bias: 2, facing: 3 } as const;
/** How far from a finished edge its finish is told to the cloth's vertices (m): past the widest band by a mesh cell or two, so that no triangle the band crosses has a vertex without it. */
const REACH = 0.06;
/** Drawn over a rib band: its ribs across it (period, m), how dark between two, and the band a little darker than the cloth. */
const RIB = { period: 0.0032, groove: 0.72, shade: 0.92 };
/** A bias binding: a little lighter than the cloth (a fold over the edge catches the light). */
const BIAS = { lift: 1.12 };
/** Stitching: its line's width, its dashes (m), how much of each dash is thread, and how dark the thread. */
const STITCH = { width: 0.0007, dash: 0.005, on: 0.6, dark: 0.45 };
/** The joining seam of a band to the cloth (a rib band, a binding): a soft shadow this wide (m), this dark. */
const JOIN = { width: 0.0012, dark: 0.6 };
/** A turned hem: the cloth over the turn a shade darker (its doubled thickness), and the fold at the edge catching the light. */
const HEM = { shade: 0.95, fold: 0.002, lift: 1.08 };
/** What a shade adds on a dark cloth, at full strength (linear colour). */
const LIFT = 0.09;
/** A facing's stitching, fainter than a topstitch: understitched, barely seen. */
const FACING = { strength: 0.45 };

/**
 * For each vertex of the cloth's mid-surface, the finished edge nearest to it on its piece
 * (finish.ts finishLines): `at`, its distance to that edge and how far along it, both in the
 * pattern's flat coordinates (m, as the UVs), and the finish's width (4 numbers, the last
 * unused); `kind`, which finish it is (KIND: 4 numbers, one of them 1; all 0 when none is near). Worked out once per garment and per change of the finishes: the cloth's vertices
 * carry it as they drape and move, in either mode (CPU or GPU), with nothing read back.
 */
export function finishValues(rest: Float32Array, piece: ArrayLike<number>, pieceIds: readonly string[], lines: readonly FinishLine[]): { at: Float32Array; kind: Float32Array } {
  const n = rest.length / 2;
  const at = new Float32Array(4 * n);
  const kinds = new Float32Array(4 * n);
  const best = new Float32Array(n).fill(Infinity);
  const byPiece = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const list = byPiece.get(piece[i]);
    if (list) list.push(i);
    else byPiece.set(piece[i], [i]);
  }
  for (const line of lines) {
    const p = pieceIds.indexOf(line.piece);
    const vertices = byPiece.get(p);
    if (p < 0 || !vertices) continue;
    const pts = line.pts.map(([x, y]) => [x / 100, y / 100]);
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    const box = [Math.min(...xs) - REACH, Math.min(...ys) - REACH, Math.max(...xs) + REACH, Math.max(...ys) + REACH];
    const from = [0];
    for (let k = 1; k < pts.length; k++) from.push(from[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    const kind = KIND[line.kind], width = line.width / 100;
    for (const v of vertices) {
      const x = rest[2 * v], y = rest[2 * v + 1];
      if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) continue;
      let d = Infinity, s = 0;
      for (let k = 1; k < pts.length; k++) {
        const ax = pts[k - 1][0], ay = pts[k - 1][1], dx = pts[k][0] - ax, dy = pts[k][1] - ay;
        const len2 = dx * dx + dy * dy;
        const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
        const e = Math.hypot(x - ax - t * dx, y - ay - t * dy);
        if (e < d) {
          d = e;
          s = from[k - 1] + t * Math.sqrt(len2);
        }
      }
      if (d > REACH || d >= best[v]) continue;
      best[v] = d;
      at.set([d, s, width, 0], 4 * v);
      kinds.fill(0, 4 * v, 4 * v + 4);
      kinds[4 * v + kind] = 1;
    }
  }
  return { at, kind: kinds };
}

/**
 * The free edges' finishes (lib/pattern/finish.ts) drawn on the cloth, from the vertices'
 * `finish` attribute (finishValues): a rib band with its ribs across it and the seam that joins
 * it, a bias binding along the edge with its stitching, a turned hem's topstitching at its depth
 * over the cloth doubled by the turn, a facing's faint understitching. Drawn on the net garment
 * as it is simulated — the cloth's physics is not changed — the way the pockets are
 * (PocketDecal.ts).
 */
export class FinishDecal {
  /** The colour of the cloth with the finishes drawn on it, from its colour without them. */
  color(base: Node<"vec3">): Node<"vec3"> {
    const f = attribute("finish", "vec4");
    const d = f.x, s = f.y, w = f.z;
    const kind = attribute("finishKind", "vec4");
    const is = (k: number) => [kind.x, kind.y, kind.z, kind.w][k];
    // Where the length along the edge jumps (the two ends of a line that runs all the way round, two lines meeting)
    // or is too fine for the screen, the ribs and the dashes give way to their mean: no burst of them in one triangle.
    const plain = (period: number) => smoothstep(0.25 * period, 0.5 * period, fwidth(s));
    // 1 inside a band of width w (softened over its last half millimetre), 0 outside.
    const band = float(1).sub(smoothstep(w.sub(0.0005), w, d));
    const line = (at: Node<"float">, width: number) => float(1).sub(smoothstep(width * 0.5, width, abs(d.sub(at))));
    const dashed = mix(step(fract(s.div(STITCH.dash)), STITCH.on), float(STITCH.on), plain(STITCH.dash));
    // Darker by k on a light cloth; on a dark one, where darker shows nothing, a little lighter instead (a thread, a groove catching light).
    const ink = (c: Node<"vec3">, k: Node<"float"> | number) => c.mul(k).add(float(1).sub(k).mul(LIFT));
    let color = base;
    // Rib band: its ribs across, the band a shade darker, and the seam joining it to the cloth.
    const rib = is(KIND.rib);
    const groove = mix(abs(fract(s.div(RIB.period)).sub(0.5)).mul(2), float(0.5), plain(RIB.period));
    color = mix(color, ink(color, mix(float(RIB.groove), float(1), groove).mul(RIB.shade)), rib.mul(band));
    // Bias binding: a lighter band over the edge, stitched near its inner side.
    const bias = is(KIND.bias);
    color = mix(color, min(color.mul(BIAS.lift).add(0.03), 1), bias.mul(band));
    color = mix(color, ink(color, STITCH.dark), bias.mul(dashed).mul(line(w.sub(0.0025), STITCH.width)));
    // Where a band is joined to the cloth: a soft shadow.
    color = mix(color, ink(color, JOIN.dark), max(rib, bias).mul(line(w, JOIN.width * 2)));
    // Turned hem: the cloth doubled up to the stitching a shade darker, the light on its fold, and the topstitching.
    const hem = is(KIND.hem);
    color = mix(color, ink(color, HEM.shade), hem.mul(band));
    color = mix(color, min(color.mul(HEM.lift).add(0.02), 1), hem.mul(float(1).sub(smoothstep(0, HEM.fold, d))));
    color = mix(color, ink(color, STITCH.dark), hem.mul(dashed).mul(line(w, STITCH.width)));
    // Facing: understitching only, faint.
    const facing = is(KIND.facing);
    color = mix(color, ink(color, STITCH.dark), facing.mul(dashed).mul(line(w, STITCH.width)).mul(FACING.strength));
    return color;
  }
}
