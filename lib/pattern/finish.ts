import { messages, tr } from "../i18n";
import { beltRing, ringLength } from "./belt";
import { polylineLength, type P2 } from "./curves";
import type { Edge, EdgeAllowance, Pattern, Piece } from "./types";

/**
 * How a free edge is finished (the edges no seam joins: a neckline, a hem, an armhole without a
 * sleeve), chosen edge by edge — all the way round, as a belt runs (belt.ts beltRing): the
 * front's and the back's neckline are one neckline.
 *  - "hem" (ourlet replié): turned up twice and stitched — the hem allowance;
 *  - "rib" (bord-côte): a band of rib knit, folded in two lengthwise and sewn on, a little
 *    shorter than the edge so it lies flat — a seam allowance, and the band to cut;
 *  - "bias" (biais): the raw edge enclosed in a bias strip folded over it — no allowance, and
 *    the strip to cut, on the bias;
 *  - "facing" (parementure): a shaped band of the same fabric sewn right sides together, then
 *    turned inside — a seam allowance, and the facing pieces, cut to the shape of the edge;
 *  - "raw" (bord franc): left as cut, or overlocked — no allowance.
 * What it changes is the cutting (markings.ts cutPieces: the allowance of the edge, and the
 * pieces it adds) and the sewing order (assembly.ts). Not the simulation: the 3D garment is the
 * net pattern, its edges as they are.
 */

export type FinishKind = "hem" | "rib" | "bias" | "facing" | "raw";
export const FINISH_KINDS: readonly FinishKind[] = ["hem", "rib", "bias", "facing", "raw"];

/** A finish put on a free edge: it holds for every edge that continues it (beltRing). */
export interface Finish {
  piece: string;
  edge: string;
  kind: FinishKind;
}

/** Finished width of a rib band (cm), at a neckline or an armhole, and on a hem. */
const RIB_WIDTH = { neck: 1.5, hem: 3 };
/** A rib band is cut this much of the edge it is sewn on: stretched on, it lies flat. */
export const RIB_RATIO = 0.85;
/** Finished width of a bias binding (cm): the strip is four times as wide (folded twice). */
const BIAS_WIDTH = 1;
/** Overlap where a bias strip's two ends meet (cm). */
const BIAS_OVERLAP = 2;
/** Width of a facing (cm): round a neckline or an armhole, and along a hem. */
const FACING_WIDTH = { neck: 5, hem: 6 };

const W = messages({
  fr: {
    kinds: { hem: "Ourlet replié", rib: "Bord-côte", bias: "Biais", facing: "Parementure", raw: "Bord franc" } as Record<FinishKind, string>,
    rings: { neck: "Encolure", hem: "Bas", sleeveHem: "Bas de manche", arm: "Emmanchure", waist: "Taille", other: "Bord" } as Record<RingName, string>,
    rib: (ring: string) => `Bord-côte · ${ring}`,
    bias: (ring: string) => `Biais · ${ring}`,
    facing: (ring: string, piece: string) => `Parementure · ${ring} · ${piece}`,
    ribNote: "Plier en deux sur la longueur · maille côtes, côtes dans la hauteur",
    biasNote: "Couper en biais (45°), en plusieurs bandes raccordées si besoin, ou biais du commerce · plier en quatre",
    facingNote: "Surfiler le bord intérieur",
  },
  en: {
    kinds: { hem: "Turned hem", rib: "Rib band", bias: "Bias binding", facing: "Facing", raw: "Raw edge" } as Record<FinishKind, string>,
    rings: { neck: "Neckline", hem: "Hem", sleeveHem: "Sleeve hem", arm: "Armhole", waist: "Waist", other: "Edge" } as Record<RingName, string>,
    rib: (ring: string) => `Rib band · ${ring}`,
    bias: (ring: string) => `Bias strip · ${ring}`,
    facing: (ring: string, piece: string) => `Facing · ${ring} · ${piece}`,
    ribNote: "Fold in half lengthwise · rib knit, ribs running across the band",
    biasNote: "Cut on the bias (45°), in joined strips if need be, or use ready-made bias tape · fold in four",
    facingNote: "Overlock the inner edge",
  },
  es: {
    kinds: { hem: "Dobladillo", rib: "Puño de canalé", bias: "Bies", facing: "Vista", raw: "Borde crudo" } as Record<FinishKind, string>,
    rings: { neck: "Escote", hem: "Bajo", sleeveHem: "Bajo de manga", arm: "Sisa", waist: "Cintura", other: "Borde" } as Record<RingName, string>,
    rib: (ring: string) => `Canalé · ${ring}`,
    bias: (ring: string) => `Bies · ${ring}`,
    facing: (ring: string, piece: string) => `Vista · ${ring} · ${piece}`,
    ribNote: "Doblar por la mitad a lo largo · punto de canalé, canales a lo ancho",
    biasNote: "Cortar al bies (45°), en varias tiras unidas si hace falta, o bies comprado · doblar en cuatro",
    facingNote: "Sobrehilar el borde interior",
  },
  de: {
    kinds: { hem: "Umgeschlagener Saum", rib: "Bündchen", bias: "Schrägband", facing: "Beleg", raw: "Offene Kante" } as Record<FinishKind, string>,
    rings: { neck: "Ausschnitt", hem: "Saum", sleeveHem: "Ärmelsaum", arm: "Armloch", waist: "Taille", other: "Kante" } as Record<RingName, string>,
    rib: (ring: string) => `Bündchen · ${ring}`,
    bias: (ring: string) => `Schrägband · ${ring}`,
    facing: (ring: string, piece: string) => `Beleg · ${ring} · ${piece}`,
    ribNote: "Längs zur Hälfte falten · Bündchenware, Rippen quer zum Streifen",
    biasNote: "Im schrägen Fadenlauf (45°) zuschneiden, bei Bedarf in angesetzten Streifen, oder fertiges Schrägband · vierfach falten",
    facingNote: "Innenkante versäubern",
  },
});

export const finishLabel = (kind: FinishKind) => tr(W).kinds[kind];

type RingName = "neck" | "hem" | "sleeveHem" | "arm" | "waist" | "other";

/** A free edge all the way round: the edges it runs along, its length, and what it is (by its first edge's name). */
export interface FreeRing {
  /** The ring's key: its first edge in sorted order, as `piece/edge`. */
  key: string;
  edges: { piece: string; edge: string }[];
  length: number;
  name: RingName;
  /** What the pattern drafted it with: a hem allowance or a seam one. */
  allowance: EdgeAllowance;
}

const sideKey = (piece: string, edge: string) => `${piece}/${edge}`;
const base = (edge: string) => edge.replace(/[+-]$/, "").replace(/·\d+$/, "");

function ringName(pattern: Pattern, edges: { piece: string; edge: string }[]): RingName {
  const names = edges.map((e) => base(e.edge));
  if (names.some((n) => n.startsWith("neck"))) return "neck";
  if (names.some((n) => n.startsWith("waist"))) return "waist";
  if (names.some((n) => n === "arm")) return "arm";
  if (names.some((n) => n === "hem")) return edges.every((e) => e.piece.startsWith("sleeve")) ? "sleeveHem" : "hem";
  return "other";
}

export const ringLabel = (ring: FreeRing) => tr(W).rings[ring.name];

/**
 * The free edges of a pattern, ring by ring, in the order of the pieces. A ring is told once
 * (the two sleeves' hems are two rings: each sleeve is a piece). A drawn pattern's edges
 * without names make rings too, joined where they go straight on.
 */
export function freeRings(pattern: Pattern): FreeRing[] {
  const sewn = new Set(pattern.seams.flatMap((s) => [sideKey(s.a.piece, s.a.edge), sideKey(s.b.piece, s.b.edge)]));
  // Under a belt (a waistband, an elastic: belt.ts), an edge is finished by it.
  for (const band of pattern.bands ?? []) for (const e of band.edges) sewn.add(sideKey(e.piece, e.edge));
  const seen = new Set<string>();
  const out: FreeRing[] = [];
  for (const piece of pattern.pieces)
    for (const edge of piece.edges) {
      const k = sideKey(piece.id, edge.id);
      if (edge.allowance === "none" || sewn.has(k) || seen.has(k)) continue;
      const ring = beltRing(pattern, { piece: piece.id, edge: edge.id }) ?? [{ piece: piece.id, edge: edge.id }];
      for (const r of ring) seen.add(sideKey(r.piece, r.edge));
      const keys = ring.map((r) => sideKey(r.piece, r.edge)).sort();
      out.push({ key: keys[0], edges: ring, length: ringLength(pattern, ring), name: ringName(pattern, ring), allowance: edge.allowance });
    }
  return out;
}

/**
 * What a ring is finished with when nothing is chosen — the allowance the pattern drafted it
 * with, so that the cutting line stays as it was: a hem where the pattern has a hem allowance;
 * a t-shirt's neckline, a rib band; any other free edge with a seam allowance (a neckline, a
 * waist without its waistband), a facing.
 */
export function defaultFinish(pattern: Pattern, ring: FreeRing): FinishKind {
  if (ring.allowance === "hem") return "hem";
  return ring.name === "neck" && pattern.kind === "tshirt" ? "rib" : "facing";
}

/** The finish of every free ring of the pattern: the last one put on one of its edges, or its default. */
export function finishesOf(pattern: Pattern, finishes: readonly Finish[] | undefined): { ring: FreeRing; kind: FinishKind; chosen: boolean }[] {
  return freeRings(pattern).map((ring) => {
    const on = new Set(ring.edges.map((e) => sideKey(e.piece, e.edge)));
    const chosen = [...(finishes ?? [])].reverse().find((f) => on.has(sideKey(f.piece, f.edge)) && FINISH_KINDS.includes(f.kind));
    return { ring, kind: chosen?.kind ?? defaultFinish(pattern, ring), chosen: !!chosen };
  });
}

/** The finishes with one more, on a ring (it replaces what was on it). */
export function withFinish(pattern: Pattern, finishes: readonly Finish[] | undefined, ring: FreeRing, kind: FinishKind): Finish[] {
  const on = new Set(ring.edges.map((e) => sideKey(e.piece, e.edge)));
  const kept = (finishes ?? []).filter((f) => !on.has(sideKey(f.piece, f.edge)));
  return kind === defaultFinish(pattern, ring) ? kept : [...kept, { piece: ring.edges[0].piece, edge: ring.edges[0].edge, kind }];
}

/** `piece/edge` → the allowance its finish asks for, for every free edge. */
export function finishAllowances(pattern: Pattern, finishes: readonly Finish[] | undefined): Map<string, EdgeAllowance> {
  const out = new Map<string, EdgeAllowance>();
  for (const { ring, kind } of finishesOf(pattern, finishes)) {
    const allowance: EdgeAllowance = kind === "hem" ? "hem" : kind === "rib" || kind === "facing" ? "seam" : "none";
    for (const e of ring.edges) out.set(sideKey(e.piece, e.edge), allowance);
  }
  return out;
}

/** A piece drawn for the cutting only (not simulated), with the notes it is cut with. */
export interface FinishPiece {
  piece: Piece;
  notes: string[];
}

const rect = (w: number, h: number, allowance: EdgeAllowance): Edge[] => [
  { id: "bottom", pts: [[-w / 2, -h], [w / 2, -h]], allowance },
  { id: "right", pts: [[w / 2, -h], [w / 2, 0]], allowance },
  { id: "top", pts: [[w / 2, 0], [-w / 2, 0]], allowance },
  { id: "left", pts: [[-w / 2, 0], [-w / 2, -h]], allowance },
];

const unit = (v: P2): P2 => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};

/** A polyline moved by d to its left (inside a counter-clockwise piece), mitred, the mitres held to 2 d. */
function inward(pts: P2[], d: number): P2[] {
  const left = (a: P2, b: P2): P2 => unit([a[1] - b[1], b[0] - a[0]]);
  return pts.map((p, i) => {
    const nPrev = i > 0 ? left(pts[i - 1], p) : null;
    const nNext = i < pts.length - 1 ? left(p, pts[i + 1]) : null;
    if (!nPrev || !nNext) {
      const n = (nPrev ?? nNext)!;
      return [p[0] + n[0] * d, p[1] + n[1] * d];
    }
    const m = unit([nPrev[0] + nNext[0], nPrev[1] + nNext[1]]);
    const c = Math.max(m[0] * nPrev[0] + m[1] * nPrev[1], 0.5);
    return [p[0] + (m[0] * d) / c, p[1] + (m[1] * d) / c];
  });
}

/** The edges of a piece on a ring, joined in loop order into one polyline (a symmetric piece's two halves of a neckline are one). */
function along(piece: Piece, on: Set<string>): P2[][] {
  const n = piece.edges.length;
  const inRing = piece.edges.map((e) => on.has(e.id));
  if (inRing.every(Boolean)) return [piece.edges.flatMap((e, i) => (i === 0 ? e.pts : e.pts.slice(1)))];
  // Start after an edge not on the ring, so that a run that wraps round the loop is one.
  const start = inRing.findIndex((x, i) => x && !inRing[(i - 1 + n) % n]);
  const runs: P2[][] = [];
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    if (!inRing[i]) continue;
    const pts = piece.edges[i].pts;
    if (inRing[(i - 1 + n) % n] && runs.length && k > 0) runs[runs.length - 1].push(...pts.slice(1));
    else runs.push(pts.slice());
  }
  return runs;
}

/**
 * The pieces the finishes add to the cutting: a rib band per ring finished with one, a bias strip
 * likewise, and a facing per piece the ring runs along (cut as many times as that piece). Drawn
 * like the pattern's pieces (cm, y up, counter-clockwise), so that the cutting adds their
 * allowances the same way: all round a rib band, none on a bias strip (its folds are in its
 * width), and on a facing, along the garment's edge and at its ends — not on its inner edge,
 * overlocked. `scale`: a miniature's (export/index.ts miniAllowances), which narrows the bands
 * and the facings with the pattern.
 */
export function finishPieces(pattern: Pattern, finishes: readonly Finish[] | undefined, scale = 1): FinishPiece[] {
  const t = tr(W);
  const out: FinishPiece[] = [];
  const seenFacing = new Set<string>();
  // The length of the ring each strip was cut for.
  const stripOf = new Map<FinishPiece, number>();
  for (const { ring, kind } of finishesOf(pattern, finishes)) {
    const name = tr(W).rings[ring.name];
    const narrow = ring.name === "neck" || ring.name === "arm";
    // A pair of rings (the two sleeves' hems): one strip cut twice.
    const twin = (kind === "rib" || kind === "bias") && out.find((f) => f.piece.id.startsWith(`${kind}:`) && f.piece.name === (kind === "rib" ? t.rib(name) : t.bias(name)) && Math.abs((stripOf.get(f) ?? -1) - ring.length) < 0.5);
    if (twin) {
      twin.piece.quantity++;
      continue;
    }
    if (kind === "rib") {
      const w = ring.length * RIB_RATIO, h = 2 * (narrow ? RIB_WIDTH.neck : RIB_WIDTH.hem) * scale;
      out.push({
        // Ribs across the band: it stretches along its length.
        piece: { id: `rib:${ring.key}`, name: t.rib(name), edges: rect(w, h, "seam"), grain: [[w / 4, -h + 0.3], [w / 4, -0.3]], notches: [], quantity: 1, symmetric: false, label: [-w / 4, -h / 2] },
        notes: [t.ribNote],
      });
      stripOf.set(out[out.length - 1], ring.length);
    } else if (kind === "bias") {
      const w = ring.length + BIAS_OVERLAP * scale, h = 4 * BIAS_WIDTH * scale;
      // Grain at 45° to the strip.
      out.push({
        piece: { id: `bias:${ring.key}`, name: t.bias(name), edges: rect(w, h, "none"), grain: [[-h / 2, -h], [h / 2, 0]], notches: [], quantity: 1, symmetric: false, label: [-w / 4, -h / 2] },
        notes: [t.biasNote],
      });
      stripOf.set(out[out.length - 1], ring.length);
    } else if (kind === "facing") {
      const width = (narrow ? FACING_WIDTH.neck : FACING_WIDTH.hem) * scale;
      const byPiece = new Map<string, Set<string>>();
      for (const e of ring.edges) {
        if (!byPiece.has(e.piece)) byPiece.set(e.piece, new Set());
        byPiece.get(e.piece)!.add(e.edge);
      }
      for (const [id, on] of byPiece) {
        const piece = pattern.pieces.find((p) => p.id === id);
        if (!piece || seenFacing.has(`${piece.name}/${[...on].sort().join(",")}`)) continue;
        seenFacing.add(`${piece.name}/${[...on].sort().join(",")}`);
        const runs = along(piece, on).filter((outer) => outer.length >= 2 && polylineLength(outer) >= 1);
        for (const [r, outer] of runs.entries()) {
          const inner = inward(outer, width).reverse();
          const first = outer[0], last = outer[outer.length - 1];
          const edges: Edge[] = [
            { id: "edge", pts: outer, allowance: "seam" },
            { id: "end", pts: [last, inner[0]], allowance: "seam" },
            { id: "inner", pts: inner, allowance: "none" },
            { id: "start", pts: [inner[inner.length - 1], first], allowance: "seam" },
          ];
          const xs = [...outer, ...inner].map((p) => p[0]), ys = [...outer, ...inner].map((p) => p[1]);
          const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
          const mid = outer[Math.floor(outer.length / 2)], midIn = inner[Math.floor(inner.length / 2)];
          const label: P2 = [(mid[0] + midIn[0]) / 2 || cx, (mid[1] + midIn[1]) / 2 || cy];
          // The garment piece's grain, through the facing: centred on its label, a third of its extent along that direction.
          const d = unit([piece.grain[1][0] - piece.grain[0][0], piece.grain[1][1] - piece.grain[0][1]]);
          const along = [...outer, ...inner].map((p) => (p[0] - label[0]) * d[0] + (p[1] - label[1]) * d[1]);
          const half = Math.max(1, (Math.max(...along) - Math.min(...along)) / 3);
          out.push({
            piece: {
              id: `facing:${ring.key}:${id}:${r}`,
              // Split by darts (a waist): numbered, left to right round the piece.
              name: runs.length > 1 ? `${t.facing(name, piece.name)} ${r + 1}/${runs.length}` : t.facing(name, piece.name),
              edges,
              grain: [[label[0] - d[0] * half, label[1] - d[1] * half], [label[0] + d[0] * half, label[1] + d[1] * half]],
              notches: [],
              quantity: piece.quantity,
              symmetric: false,
              label,
            },
            notes: [t.facingNote],
          });
        }
      }
    }
  }
  return out;
}
