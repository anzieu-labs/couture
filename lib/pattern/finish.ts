import { messages, tr } from "../i18n";
import { term } from "../i18n/terms";
import { beltRing, ringLength } from "./belt";
import { polylineLength, type P2 } from "./curves";
import { defaultZone } from "./free";
import { edgeOrigin } from "./shaping";
import { isDoubled, type Edge, type EdgeAllowance, type Pattern, type Piece, type Seam, type SeamCheck } from "./types";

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
 * net pattern, its edges as they are; the finishes are drawn on its cloth (finishLines, and
 * lib/viewer/FinishDecal.ts).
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
export const RIB_WIDTH = { neck: 1.5, hem: 3 };
/** A rib band is cut this much of the edge it is sewn on: stretched on, it lies flat. */
export const RIB_RATIO = 0.85;
/** Finished width of a bias binding (cm): the strip is four times as wide (folded twice). */
export const BIAS_WIDTH = 1;
/** Overlap where a bias strip's two ends meet (cm). */
const BIAS_OVERLAP = 2;
/** Width of a facing (cm): round a neckline or an armhole, and along a hem. */
const FACING_WIDTH = { neck: 5, hem: 6 };

const W = messages({
  fr: {
    kinds: { hem: "Ourlet replié", rib: "Bord-côte", bias: "Biais", facing: "Parementure", raw: "Bord franc" } as Record<FinishKind, string>,
    rings: { neck: "Encolure", hem: "Bas", sleeveHem: "Bas de manche", arm: "Emmanchure", waist: "Taille", front: "Bord devant", slit: "Fente de manche", other: "Bord" } as Record<RingName, string>,
    rib: (ring: string) => `Bord-côte · ${ring}`,
    bias: (ring: string) => `Biais · ${ring}`,
    facing: (ring: string, piece: string) => `Parementure · ${ring} · ${piece}`,
    ribNote: "Plier en deux sur la longueur · maille côtes, côtes dans la hauteur",
    biasNote: "Couper en biais (45°), en plusieurs bandes raccordées si besoin, ou biais du commerce · plier en quatre",
    facingNote: "Surfiler le bord intérieur",
    frontNote: "Entoiler · surfiler le bord intérieur",
  },
  en: {
    kinds: { hem: "Turned hem", rib: "Rib band", bias: "Bias binding", facing: "Facing", raw: "Raw edge" } as Record<FinishKind, string>,
    rings: { neck: "Neckline", hem: "Hem", sleeveHem: "Sleeve hem", arm: "Armhole", waist: "Waist", front: "Front edge", slit: "Sleeve slit", other: "Edge" } as Record<RingName, string>,
    rib: (ring: string) => `Rib band · ${ring}`,
    bias: (ring: string) => `Bias strip · ${ring}`,
    facing: (ring: string, piece: string) => `Facing · ${ring} · ${piece}`,
    ribNote: "Fold in half lengthwise · rib knit, ribs running across the band",
    biasNote: "Cut on the bias (45°), in joined strips if need be, or use ready-made bias tape · fold in four",
    facingNote: "Overlock the inner edge",
    frontNote: "Interface it · overlock the inner edge",
  },
  es: {
    kinds: { hem: "Dobladillo", rib: "Puño de canalé", bias: "Bies", facing: "Vista", raw: "Borde crudo" } as Record<FinishKind, string>,
    rings: { neck: "Escote", hem: "Bajo", sleeveHem: "Bajo de manga", arm: "Sisa", waist: "Cintura", front: "Borde delantero", slit: "Abertura de manga", other: "Borde" } as Record<RingName, string>,
    rib: (ring: string) => `Canalé · ${ring}`,
    bias: (ring: string) => `Bies · ${ring}`,
    facing: (ring: string, piece: string) => `Vista · ${ring} · ${piece}`,
    ribNote: "Doblar por la mitad a lo largo · punto de canalé, canales a lo ancho",
    biasNote: "Cortar al bies (45°), en varias tiras unidas si hace falta, o bies comprado · doblar en cuatro",
    facingNote: "Sobrehilar el borde interior",
    frontNote: "Entretelar · sobrehilar el borde interior",
  },
  de: {
    kinds: { hem: "Umgeschlagener Saum", rib: "Bündchen", bias: "Schrägband", facing: "Beleg", raw: "Offene Kante" } as Record<FinishKind, string>,
    rings: { neck: "Ausschnitt", hem: "Saum", sleeveHem: "Ärmelsaum", arm: "Armloch", waist: "Taille", front: "Vordere Kante", slit: "Ärmelschlitz", other: "Kante" } as Record<RingName, string>,
    rib: (ring: string) => `Bündchen · ${ring}`,
    bias: (ring: string) => `Schrägband · ${ring}`,
    facing: (ring: string, piece: string) => `Beleg · ${ring} · ${piece}`,
    ribNote: "Längs zur Hälfte falten · Bündchenware, Rippen quer zum Streifen",
    biasNote: "Im schrägen Fadenlauf (45°) zuschneiden, bei Bedarf in angesetzten Streifen, oder fertiges Schrägband · vierfach falten",
    facingNote: "Innenkante versäubern",
    frontNote: "Mit Einlage verstärken · Innenkante versäubern",
  },
});

export const finishLabel = (kind: FinishKind) => tr(W).kinds[kind];

type RingName = "neck" | "hem" | "sleeveHem" | "arm" | "waist" | "front" | "slit" | "other";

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
// An edge of the opened pattern (shaping.ts: split by a dart or a pleat) is named for the edge it comes from.
const base = (edge: string) => edgeOrigin(edge).replace(/[+-]$/, "").replace(/·\d+$/, "");

function ringName(pattern: Pattern, edges: { piece: string; edge: string }[]): RingName {
  const names = edges.map((e) => base(e.edge));
  if (names.some((n) => n.startsWith("neck"))) return "neck";
  if (names.some((n) => n.startsWith("waist"))) return "waist";
  if (names.some((n) => n === "arm")) return "arm";
  if (names.some((n) => n.startsWith("slit"))) return "slit";
  if (names.some((n) => n === "cf")) return "front";
  if (names.some((n) => n === "hem")) return edges.every((e) => e.piece.startsWith("sleeve")) ? "sleeveHem" : "hem";
  return "other";
}

export const ringLabel = (ring: FreeRing) => tr(W).rings[ring.name];
/** What the edges of a ring are called, in the language of the page: "Taille", "Bas de manche". */
export const ringLabelOf = (pattern: Pattern, edges: { piece: string; edge: string }[]) => tr(W).rings[ringName(pattern, edges)];

/**
 * The free edges of a pattern, ring by ring, in the order of the pieces. A ring is told once
 * (the two sleeves' hems are two rings: each sleeve is a piece). A drawn pattern's edges
 * without names make rings too, joined where they go straight on.
 */
export function freeRings(withBands: Pattern): FreeRing[] {
  // The bands a finish adds (withRibBands) are sewn on free edges, which stay free for the finishes' choice.
  const pattern = withoutFinishBands(withBands);
  const sewn = new Set(pattern.seams.flatMap((s) => [sideKey(s.a.piece, s.a.edge), sideKey(s.b.piece, s.b.edge)]));
  // Under a belt (a waistband, an elastic: belt.ts), an edge is finished by it.
  for (const band of pattern.bands ?? []) for (const e of band.edges) sewn.add(sideKey(e.piece, e.edge));
  const seen = new Set<string>();
  const doubled = new Set(pattern.pieces.filter((p) => isDoubled(p.zone)).map((p) => p.id));
  const out: FreeRing[] = [];
  // A patch pocket's edges are not free: turned under and stitched on its piece (pocket.ts); nor
  // are those of a collar, its stand or a cuff: their two layers are sewn together and turned.
  for (const piece of pattern.pieces.filter((p) => !p.patch && !doubled.has(p.id)))
    for (const edge of piece.edges) {
      const k = sideKey(piece.id, edge.id);
      if (edge.allowance === "none" || sewn.has(k) || seen.has(k)) continue;
      // The front edges go on round the collar, whose own are sewn to its other layer.
      const ring = (beltRing(pattern, { piece: piece.id, edge: edge.id }) ?? [{ piece: piece.id, edge: edge.id }]).filter((r) => !doubled.has(r.piece));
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
 * waist without its waistband), a facing — but the slit of a sleeve, bound in a bias strip.
 */
export function defaultFinish(pattern: Pattern, ring: FreeRing): FinishKind {
  if (ring.allowance === "hem") return "hem";
  if (ring.name === "slit") return "bias";
  return ring.name === "neck" && pattern.kind === "tshirt" ? "rib" : "facing";
}

/** The finish of every free ring of the pattern: the last one put on one of its edges, or its default. */
export function finishesOf(pattern: Pattern, finishes: readonly Finish[] | undefined): { ring: FreeRing; kind: FinishKind; chosen: boolean }[] {
  return freeRings(pattern).map((ring) => {
    // The finishes name the edges of the unopened pattern (shaping.ts openPattern splits them at darts and pleats).
    const on = new Set(ring.edges.flatMap((e) => [sideKey(e.piece, e.edge), sideKey(e.piece, edgeOrigin(e.edge))]));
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

/** Whether a finish's piece is the facing of a front's edge, which its buttons ask to be interfaced. */
export const isFrontFacing = (id: string) => /^facing:[^:]*\/cf[+-]?:/.test(id);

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
 * The runs of a piece's edges on a ring (`along`), those a dart parts put end to end as they lie
 * once it is sewn: the cloth on one side of the dart turns about its point until its two legs
 * meet. A waist facing is then one piece, not one per stretch between two darts. `darts`: where
 * the darts close along each run (cm).
 */
function closed(pattern: Pattern, piece: Piece, on: Set<string>): { pts: P2[]; darts: number[] }[] {
  const n = piece.edges.length;
  const sewn = (a: string, b: string) => pattern.seams.some((s) => s.a.piece === piece.id && s.b.piece === piece.id && ((s.a.edge === a && s.b.edge === b) || (s.a.edge === b && s.b.edge === a)));
  // Where a run ends and the next one starts, either side of a dart: its point, by the place it opens at.
  const key = ([x, y]: P2) => `${x.toFixed(4)},${y.toFixed(4)}`;
  const dart = new Map<string, { apex: P2; to: P2 }>();
  piece.edges.forEach((a, i) => {
    const b = piece.edges[(i + 1) % n];
    if (sewn(a.id, b.id)) dart.set(key(a.pts[0]), { apex: b.pts[0], to: b.pts[b.pts.length - 1] });
  });
  const groups: { runs: P2[][]; apexes: P2[] }[] = [];
  for (const run of along(piece, on)) {
    const last = groups[groups.length - 1], before = last?.runs[last.runs.length - 1];
    const gap = before && dart.get(key(before[before.length - 1]));
    if (gap && key(gap.to) === key(run[0])) {
      last.runs.push(run);
      last.apexes.push(gap.apex);
    } else groups.push({ runs: [run], apexes: [] });
  }
  return groups.map(({ runs, apexes }) => {
    // From the run in the middle, which stays where it is (a symmetric piece's stays symmetric), out to both ends.
    const middle = Math.floor(runs.length / 2);
    /** The run beyond a dart, and all that lies past it, turned so that its leg's end `from` meets `to`. */
    const turn = (pts: P2[][], apex: P2, from: P2, to: P2): P2[][] => {
      const a = Math.atan2(to[1] - apex[1], to[0] - apex[0]) - Math.atan2(from[1] - apex[1], from[0] - apex[0]);
      const c = Math.cos(a), s = Math.sin(a);
      const at = ([x, y]: P2): P2 => [apex[0] + (x - apex[0]) * c - (y - apex[1]) * s, apex[1] + (x - apex[0]) * s + (y - apex[1]) * c];
      // Two legs not quite as long as one another: slid along until they meet.
      const [fx, fy] = at(from);
      return pts.map((run) => run.map((p) => { const [x, y] = at(p); return [x + to[0] - fx, y + to[1] - fy] as P2; }));
    };
    // The farthest dart first: closing one carries along what the ones beyond it have closed.
    let after = runs.slice(middle + 1), before = runs.slice(0, middle);
    for (let i = runs.length - 1; i > middle; i--) {
      const run = runs[i - 1], k = i - middle - 1;
      after = [...after.slice(0, k), ...turn(after.slice(k), apexes[i - 1], after[k][0], run[run.length - 1])];
    }
    for (let i = 0; i < middle; i++) {
      const run = before[i];
      before = [...turn(before.slice(0, i + 1), apexes[i], run[run.length - 1], runs[i + 1][0]), ...before.slice(i + 1)];
    }
    const pts: P2[] = [], darts: number[] = [];
    for (const run of [...before, runs[middle], ...after]) {
      if (pts.length) darts.push(polylineLength(pts));
      pts.push(...(pts.length ? run.slice(1) : run));
    }
    return { pts, darts };
  });
}

/**
 * The pieces the finishes add to the cutting: a rib band per ring finished with one, a bias strip
 * likewise, and a facing per piece the ring runs along (cut as many times as that piece, its darts closed). Drawn
 * like the pattern's pieces (cm, y up, counter-clockwise), so that the cutting adds their
 * allowances the same way: all round a rib band, none on a bias strip (its folds are in its
 * width), and on a facing, along the garment's edge and at its ends — not on its inner edge,
 * overlocked. `scale`: a miniature's (export/index.ts miniAllowances), which narrows the bands
 * and the facings with the pattern.
 */
export function finishPieces(withBands: Pattern, finishes: readonly Finish[] | undefined, scale = 1): FinishPiece[] {
  const pattern = withoutFinishBands(withBands);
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
        if (!piece) continue;
        // A piece cut twice is told once, whichever of the pair's sides its edges are named for ("waist+" and "waist-").
        const told = `${piece.name}/${[...on].map((e) => (piece.quantity > 1 ? e.replace(/[+-]$/, "") : e)).sort().join(",")}`;
        if (seenFacing.has(told)) continue;
        seenFacing.add(told);
        const runs = closed(pattern, piece, on).filter(({ pts }) => pts.length >= 2 && polylineLength(pts) >= 1);
        for (const [r, { pts: outer, darts }] of runs.entries()) {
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
              // Along the piece in several places: numbered, left to right round it.
              name: runs.length > 1 ? `${t.facing(name, term(piece.name))} ${r + 1}/${runs.length}` : t.facing(name, term(piece.name)),
              edges,
              grain: [[label[0] - d[0] * half, label[1] - d[1] * half], [label[0] + d[0] * half, label[1] + d[1] * half]],
              // A notch where each dart closes, to meet its seam.
              notches: darts.map((at) => ({ edge: "edge", t: at / polylineLength(outer), count: 1 as const })),
              quantity: piece.quantity,
              symmetric: false,
              label,
            },
            notes: [ring.name === "front" ? t.frontNote : t.facingNote],
          });
        }
      }
    }
  }
  return out;
}

/** Where a facing's understitching or topstitching runs, in from the edge (cm). */
const FACING_STITCH = 0.6;
/** A turned hem's topstitching runs this far short of the hem's depth (cm), and never nearer the edge than the least. */
const HEM_STITCH = { short: 0.6, least: 0.7 };

/**
 * A finished free edge as the 3D view draws it on the cloth: the edges of one piece that a
 * finish runs along, joined end to end into polylines (cm, the piece's frame), and what is drawn
 * along them — `width`: a rib band's or a bias binding's width, or how far in a hem's or a
 * facing's stitching runs. A raw edge is not told: nothing is drawn on it.
 */
export interface FinishLine {
  piece: string;
  kind: Exclude<FinishKind, "raw">;
  width: number;
  pts: P2[];
}

/** The finished edges of the pattern as the 3D view draws them, `hem`: the hem allowance (cm) a turned hem is stitched at. */
export function finishLines(pattern: Pattern, finishes: readonly Finish[] | undefined, hem: number): FinishLine[] {
  const out: FinishLine[] = [];
  for (const { ring, kind } of finishesOf(pattern, finishes)) {
    if (kind === "raw") continue;
    // A rib band sewn on as a piece of its own (withRibBands) is the cloth itself, not drawn on it.
    if (kind === "rib" && pattern.pieces.some((p) => p.finish === ring.key)) continue;
    const narrow = ring.name === "neck" || ring.name === "arm";
    const width =
      kind === "rib" ? (narrow ? RIB_WIDTH.neck : RIB_WIDTH.hem)
      : kind === "bias" ? BIAS_WIDTH
      : kind === "facing" ? FACING_STITCH
      : Math.max(HEM_STITCH.least, hem - HEM_STITCH.short);
    const byPiece = new Map<string, Set<string>>();
    for (const e of ring.edges) {
      if (!byPiece.has(e.piece)) byPiece.set(e.piece, new Set());
      byPiece.get(e.piece)!.add(e.edge);
    }
    for (const [id, on] of byPiece) {
      const piece = pattern.pieces.find((p) => p.id === id);
      if (!piece) continue;
      for (const pts of along(piece, on)) if (pts.length >= 2) out.push({ piece: id, kind, width, pts });
    }
  }
  return out;
}

/** The pattern without the bands its finishes add (withRibBands): its pieces and seams as drafted. */
export function withoutFinishBands(pattern: Pattern): Pattern {
  if (!pattern.pieces.some((p) => p.finish)) return pattern;
  const bands = new Set(pattern.pieces.filter((p) => p.finish).map((p) => p.id));
  return {
    ...pattern,
    pieces: pattern.pieces.filter((p) => !bands.has(p.id)),
    seams: pattern.seams.filter((s) => !bands.has(s.a.piece) && !bands.has(s.b.piece)),
    checks: pattern.checks.filter((c) => !c.seam.startsWith(RIB_SEAM)),
  };
}

/** The seams of a rib band: to each edge of its ring ("rib·1"…), and its two ends together ("ribEnd·1"). */
const RIB_SEAM = "rib";

const BAND_WORDS = messages({
  fr: { on: (ring: string, piece: string) => `Bord-côte · ${ring} ${piece.toLowerCase()}` },
  en: { on: (ring: string, piece: string) => `Rib band · ${ring.toLowerCase()} of the ${piece.toLowerCase()}` },
  es: { on: (ring: string, piece: string) => `Canalé · ${ring.toLowerCase()} ${piece.toLowerCase()}` },
  de: { on: (ring: string, piece: string) => `Bündchen · ${ring} ${piece}` },
});

/**
 * The edges of a ring in the order they follow one another round it, each with the way it is
 * gone along (`ahead`: its loop order) — across each seam it meets, as belt.ts beltRing goes
 * round; `closed`: it comes back to where it started (a neckline), or stops at a free edge of
 * another kind (a cardigan's neckline, at its front edges).
 */
function ringPath(pattern: Pattern, ring: FreeRing): { path: { piece: string; edge: string; ahead: boolean }[]; closed: boolean } {
  const on = new Set(ring.edges.map((e) => sideKey(e.piece, e.edge)));
  const sewn = new Map<string, { self: Seam["a"]; other: Seam["a"] }>();
  for (const s of pattern.seams) {
    sewn.set(sideKey(s.a.piece, s.a.edge), { self: s.a, other: s.b });
    sewn.set(sideKey(s.b.piece, s.b.edge), { self: s.b, other: s.a });
  }
  const pieces = new Map(pattern.pieces.map((p) => [p.id, p]));
  const first = ring.edges[0];
  const path = [{ piece: first.piece, edge: first.edge, ahead: true }];
  let piece = first.piece, index = pieces.get(piece)!.edges.findIndex((e) => e.id === first.edge), ahead = true;
  for (let guard = 0; guard < 64; guard++) {
    const edges = pieces.get(piece)!.edges;
    index = (index + (ahead ? 1 : edges.length - 1)) % edges.length;
    const key = sideKey(piece, edges[index].id);
    const seam = sewn.get(key);
    if (seam) {
      // Across the seam, from the same end of it on the other piece (belt.ts beltRing).
      const first: boolean = ahead !== seam.self.reverse;
      const atStart: boolean = first !== seam.other.reverse;
      const there = pieces.get(seam.other.piece);
      const at = there?.edges.findIndex((e) => e.id === seam.other.edge) ?? -1;
      if (!there || at < 0) break;
      piece = seam.other.piece;
      index = at;
      ahead = !atStart; // away from that end
      continue;
    }
    if (!on.has(key)) return { path, closed: false };
    if (key === sideKey(first.piece, first.edge)) return { path, closed: true };
    path.push({ piece, edge: edges[index].id, ahead });
  }
  return { path, closed: false };
}

/**
 * The pattern with its rib bands as pieces of their own, sewn on (CLO 3D's way): a band per
 * ring finished with one (finishesOf), as long as the ring times RIB_RATIO and as wide as it is
 * once folded (RIB_WIDTH), its lower edge cut in as many parts as the ring has edges — each sewn
 * to one, stretched on it — and, round a ring that closes, its two ends sewn together. Drawn in
 * the editor, simulated in 3D; cut as the finish cuts it (twice as wide, folded: finishPieces),
 * the pattern's own cutting leaving it out (markings.ts cutPieces).
 */
export function withRibBands(pattern: Pattern, finishes: readonly Finish[] | undefined): Pattern {
  const rings = finishesOf(pattern, finishes).filter((r) => r.kind === "rib");
  if (!rings.length) return pattern;
  const t = tr(W), words = tr(BAND_WORDS);
  const pieces: Piece[] = [], seams: Seam[] = [], checks: SeamCheck[] = [];
  let n = 0;
  for (const { ring } of rings) {
    const { path, closed } = ringPath(pattern, ring);
    if (path.length !== ring.edges.length) continue; // not gone round whole: left to the cutting
    const narrow = ring.name === "neck" || ring.name === "arm";
    const h = narrow ? RIB_WIDTH.neck : RIB_WIDTH.hem;
    const lengths = path.map((e) => polylineLength(pattern.pieces.find((p) => p.id === e.piece)!.edges.find((x) => x.id === e.edge)!.pts) * RIB_RATIO);
    const w = lengths.reduce((a, b) => a + b, 0);
    const id = `rib:${ring.key}`;
    // Along its lower edge, the ring gone round the other way: sewn edge to edge, the band
    // stands on from the garment instead of lying back over it.
    const parts = path.map((e, i) => ({ ...e, length: lengths[i] })).reverse();
    const edges: Edge[] = [];
    let x = -w / 2;
    parts.forEach((part, i) => {
      const to = i === parts.length - 1 ? w / 2 : x + part.length;
      edges.push({ id: `sewn${i + 1}`, pts: [[x, 0], [to, 0]], allowance: "seam" });
      x = to;
    });
    edges.push(
      { id: "end", pts: [[w / 2, 0], [w / 2, h]], allowance: "seam" },
      { id: "fold", pts: [[w / 2, h], [-w / 2, h]], allowance: "none" },
      { id: "start", pts: [[-w / 2, h], [-w / 2, 0]], allowance: "seam" },
    );
    const name = t.rib(t.rings[ring.name]);
    pieces.push({ id, name, edges, grain: [[w / 4, 0.2], [w / 4, h - 0.2]], notches: [], quantity: 1, symmetric: false, label: [-w / 4, h / 2], zone: pattern.pieces.find((p) => p.id === path[0].piece)?.zone ?? defaultZone(pattern.kind, path[0].piece), finish: ring.key });
    parts.forEach((part, i) => {
      n++;
      const seam = `${RIB_SEAM}·${n}`;
      seams.push({ id: seam, a: { piece: id, edge: `sewn${i + 1}`, reverse: false }, b: { piece: part.piece, edge: part.edge, reverse: part.ahead } });
      const on = pattern.pieces.find((p) => p.id === part.piece)?.name ?? part.piece;
      checks.push({ seam, label: words.on(t.rings[ring.name], on), kind: "stretch" });
    });
    if (closed) seams.push({ id: `${RIB_SEAM}End·${n}`, a: { piece: id, edge: "start", reverse: false }, b: { piece: id, edge: "end", reverse: true } });
  }
  if (!pieces.length) return pattern;
  return { ...pattern, pieces: [...pattern.pieces, ...pieces], seams: [...pattern.seams, ...seams], checks: [...pattern.checks, ...checks] };
}
