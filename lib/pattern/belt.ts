import { polylineLength, type P2 } from "./curves";
import type { Band, Belt, Pattern, Piece, SeamSide } from "./types";
import { messages, tr } from "../i18n";
import { noteLength, type Units } from "../units";

/**
 * Belts (types.ts Belt): an elastic along a free edge of the garment, all the way round. The
 * user points at one edge — the front half of a skirt's waist; the belt runs along every edge
 * that continues it: the other half, and across each seam it meets, the edge of the same name
 * on the piece sewn there (the back's waist), until it comes back to where it started — a
 * skirt's waist, a t-shirt's hem, the hem of one sleeve. Only free edges: a seam is sewn, not
 * belted.
 */

/** Elasticity of a belt: its range, the step of the editor's buttons, and what a new one starts with (rigid). */
export const BELT_STRETCH = { min: -0.4, max: 0.4, step: 0.05, initial: 0 };

const sideKey = (piece: string, edge: string) => `${piece}/${edge}`;
/** An edge's name without its side: "waist+" and "waist-" are the two halves of the waist. */
const base = (edge: string) => edge.replace(/[+-]$/, "");

/** The edges a belt runs along, in no particular order; null when its edge is not on the pattern (any more) or is sewn. */
export function beltRing(pattern: Pattern, belt: Pick<Belt, "piece" | "edge">): { piece: string; edge: string }[] | null {
  const sewn = new Map<string, { self: SeamSide; other: SeamSide }>();
  for (const s of pattern.seams) {
    sewn.set(sideKey(s.a.piece, s.a.edge), { self: s.a, other: s.b });
    sewn.set(sideKey(s.b.piece, s.b.edge), { self: s.b, other: s.a });
  }
  const pieces = new Map(pattern.pieces.map((p) => [p.id, p]));
  const start = pieces.get(belt.piece)?.edges.findIndex((e) => e.id === belt.edge) ?? -1;
  if (start < 0 || sewn.has(sideKey(belt.piece, belt.edge))) return null;
  const name = base(belt.edge);
  const ring = new Map<string, { piece: string; edge: string }>([[sideKey(belt.piece, belt.edge), { piece: belt.piece, edge: belt.edge }]]);
  // From each end of the first edge: the next edge round the piece; across a seam, the edge next
  // to the same end of the seam on the other piece.
  for (const forward of [true, false]) {
    let piece = belt.piece, index = start, ahead = forward, crossed = false;
    for (let guard = 0; guard < 64; guard++) {
      const edges = pieces.get(piece)!.edges;
      const previous = index;
      index = (index + (ahead ? 1 : edges.length - 1)) % edges.length;
      const seam = sewn.get(sideKey(piece, edges[index].id));
      if (seam) {
        // Reached at its start when going forward; the same point of the seam on the other side.
        const first = ahead !== seam.self.reverse;
        const there = pieces.get(seam.other.piece);
        const at = there?.edges.findIndex((e) => e.id === seam.other.edge) ?? -1;
        if (!there || at < 0) break;
        const atStart = first !== seam.other.reverse;
        piece = seam.other.piece;
        index = at;
        ahead = !atStart; // away from the seam: back from its start, on from its end
        crossed = true;
        continue;
      }
      const key = sideKey(piece, edges[index].id);
      if (ring.has(key)) break;
      // Round a piece: the edge of the same name, or one that goes straight on (a drawn pattern's
      // edges have no names: its waist is whatever continues the edge pointed at). Across a seam:
      // whatever free edge is there.
      if (!crossed && base(edges[index].id) !== name && !straightOn(edges[previous].pts, edges[index].pts, ahead)) break;
      ring.set(key, { piece, edge: edges[index].id });
      crossed = false;
    }
  }
  return [...ring.values()];
}

/** Whether an edge goes straight on into the next one round the piece (within 35°), at the corner they share. */
function straightOn(from: P2[], to: P2[], ahead: boolean): boolean {
  const end = (pts: P2[], last: boolean): P2 => {
    const a = pts[last ? pts.length - 2 : 0], b = pts[last ? pts.length - 1 : 1];
    return [b[0] - a[0], b[1] - a[1]];
  };
  // Going forward: out of the end of `from`, into the start of `to`; backward, the other ends.
  const u = end(from, ahead), v = end(to, !ahead);
  return (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]) || 1) > Math.cos((35 * Math.PI) / 180);
}

/** Length of the edges a belt runs along (cm). */
export function ringLength(pattern: Pattern, ring: { piece: string; edge: string }[]): number {
  let length = 0;
  for (const { piece, edge } of ring) length += polylineLength(pattern.pieces.find((p) => p.id === piece)!.edges.find((e) => e.id === edge)!.pts);
  return length;
}

/** The belts that hold on a pattern as it is now, one per ring (the last one put on it). */
export function validBelts(pattern: Pattern, belts: readonly Belt[]): { belt: Belt; ring: { piece: string; edge: string }[] }[] {
  const out: { belt: Belt; ring: { piece: string; edge: string }[] }[] = [];
  const taken = new Map<string, number>();
  for (const belt of belts) {
    const ring = beltRing(pattern, belt);
    if (!ring) continue;
    const id = ring.map((r) => sideKey(r.piece, r.edge)).sort()[0];
    if (taken.has(id)) out[taken.get(id)!] = { belt, ring };
    else taken.set(id, out.push({ belt, ring }) - 1);
  }
  return out;
}

/** A pattern with its belts as bands (what the simulation holds: lib/sim/model.ts BandModel). */
export function withBelts(pattern: Pattern, belts: readonly Belt[]): Pattern {
  const bands: Band[] = validBelts(pattern, belts).map(({ belt, ring }) => ({ edges: ring, stretch: belt.stretch }));
  return bands.length ? { ...pattern, bands: [...(pattern.bands ?? []), ...bands] } : pattern;
}

/** Finished width of a belt's band (cm): a waistband, the casing of an elastic. */
export const BELT_WIDTH = 3;
/** Width of the elastic threaded through a casing (cm). */
export const ELASTIC_WIDTH = 2.5;
/** Overlap of a rigid waistband's ends, where it buttons (cm). */
const BELT_OVERLAP = 3;

const BW = messages({
  fr: {
    name: (ring: string) => `Ceinture · ${ring}`,
    rigid: "Entoiler · plier en deux sur la longueur · boutonner les bouts croisés",
    elastic: (len: string, width: string, pct: string) => `Coulisse : plier en deux, y passer un élastique de ${len} × ${width} (s'allonge de ${pct})`,
    gathered: (len: string, width: string, edge: string) => `Coulisse : plier en deux, y passer un élastique de ${len} × ${width}, plus court que le bord (${edge}) : il fronce`,
    mark: (what: string) => `CEINTURE · ${what}`,
    rigidMark: "rigide",
    elasticMark: (pct: string) => `élastique +${pct}`,
    gatheredMark: (pct: string) => `froncée -${pct}`,
  },
  en: {
    name: (ring: string) => `Waistband · ${ring}`,
    rigid: "Interface · fold in half lengthwise · button the overlapping ends",
    elastic: (len: string, width: string, pct: string) => `Casing: fold in half, thread an elastic ${len} × ${width} through it (stretches by ${pct})`,
    gathered: (len: string, width: string, edge: string) => `Casing: fold in half, thread an elastic ${len} × ${width} through it, shorter than the edge (${edge}): it gathers`,
    mark: (what: string) => `WAISTBAND · ${what}`,
    rigidMark: "rigid",
    elasticMark: (pct: string) => `elastic +${pct}`,
    gatheredMark: (pct: string) => `gathered -${pct}`,
  },
  es: {
    name: (ring: string) => `Pretina · ${ring}`,
    rigid: "Entretelar · doblar por la mitad a lo largo · abotonar los extremos cruzados",
    elastic: (len: string, width: string, pct: string) => `Jareta: doblar por la mitad y pasar un elástico de ${len} × ${width} (se estira un ${pct})`,
    gathered: (len: string, width: string, edge: string) => `Jareta: doblar por la mitad y pasar un elástico de ${len} × ${width}, más corto que el borde (${edge}): frunce`,
    mark: (what: string) => `PRETINA · ${what}`,
    rigidMark: "rígida",
    elasticMark: (pct: string) => `elástica +${pct}`,
    gatheredMark: (pct: string) => `fruncida -${pct}`,
  },
  de: {
    name: (ring: string) => `Bund · ${ring}`,
    rigid: "Einlage aufbügeln · längs zur Hälfte falten · überlappende Enden knöpfen",
    elastic: (len: string, width: string, pct: string) => `Tunnel: zur Hälfte falten, ein Gummiband ${len} × ${width} einziehen (dehnt sich um ${pct})`,
    gathered: (len: string, width: string, edge: string) => `Tunnel: zur Hälfte falten, ein Gummiband ${len} × ${width} einziehen, kürzer als die Kante (${edge}): es kräuselt`,
    mark: (what: string) => `BUND · ${what}`,
    rigidMark: "fest",
    elasticMark: (pct: string) => `elastisch +${pct}`,
    gatheredMark: (pct: string) => `gekräuselt -${pct}`,
  },
});

const percent = (s: number) => `${Math.round(Math.abs(s) * 100)} %`;

/** What a belt is, in a word, as written along the edges it is sewn on: "CEINTURE · élastique +10 %". */
export function beltMark(stretch: number): string {
  const t = tr(BW);
  return t.mark(stretch > 0 ? t.elasticMark(percent(stretch)) : stretch < 0 ? t.gatheredMark(percent(stretch)) : t.rigidMark);
}

/**
 * The band each belt of a pattern is sewn with, to cut (cm, y up, counter-clockwise, as the
 * finishes' pieces: finish.ts finishPieces). A rigid one is a waistband folded in two, the
 * length of its edges and an overlap to button. An elastic or a gathered one is a casing as
 * long as its edges, the elastic threaded through it: as long as the edges when it stretches,
 * shorter by its share when it gathers — the cloth gathers on it. The two sleeves' hems are one
 * band cut twice. `ringName`: what the ring is called (finish.ts ringLabel); `scale`: a
 * miniature's.
 */
export function beltPieces(
  pattern: Pattern,
  ringName: (edges: { piece: string; edge: string }[]) => string,
  units: Units = "cm",
  scale = 1,
): { piece: Piece; notes: string[] }[] {
  const t = tr(BW);
  const out: { piece: Piece; notes: string[]; length: number; stretch: number }[] = [];
  (pattern.bands ?? []).forEach((band, i) => {
    const length = ringLength(pattern, band.edges);
    const name = t.name(ringName(band.edges));
    const twin = out.find((o) => o.piece.name === name && Math.abs(o.length - length) < 0.5 && o.stretch === band.stretch);
    if (twin) {
      twin.piece.quantity++;
      return;
    }
    const w = length + (band.stretch === 0 ? BELT_OVERLAP * scale : 0), h = 2 * BELT_WIDTH * scale;
    const elastic = band.stretch < 0 ? length * (1 + band.stretch) : length;
    const len = noteLength(elastic, units), width = noteLength(ELASTIC_WIDTH * scale, units);
    const note = band.stretch > 0 ? t.elastic(len, width, percent(band.stretch)) : band.stretch < 0 ? t.gathered(len, width, noteLength(length, units)) : t.rigid;
    out.push({
      piece: {
        id: `belt:${i}`,
        name,
        edges: [
          { id: "bottom", pts: [[-w / 2, -h], [w / 2, -h]], allowance: "seam" },
          { id: "right", pts: [[w / 2, -h], [w / 2, 0]], allowance: "seam" },
          { id: "top", pts: [[w / 2, 0], [-w / 2, 0]], allowance: "seam" },
          { id: "left", pts: [[-w / 2, 0], [-w / 2, -h]], allowance: "seam" },
        ],
        // Along its length: it does not stretch out of shape.
        grain: [[-w / 4, -h / 5], [w / 4, -h / 5]],
        notches: [
          { edge: "bottom", t: 0.5, count: 1 },
          { edge: "top", t: 0.5, count: 1 },
        ],
        quantity: 1,
        symmetric: false,
        label: [0, -0.55 * h],
      },
      notes: [note],
      length,
      stretch: band.stretch,
    });
  });
  return out.map(({ piece, notes }) => ({ piece, notes }));
}
