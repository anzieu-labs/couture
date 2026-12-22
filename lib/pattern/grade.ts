import type { GarmentParams, ParamSpec } from "./garments";
import type { P2 } from "./curves";
import type { BodyMeasures, Clasp, Pattern, PatternEdits, PiecePoint, Pocket } from "./types";

/**
 * Grading for a body smaller than an adult's — a child, a baby (lib/avatar/growth.ts).
 *
 * The drafts are written for adults: their settings (a 21 cm sleeve, 10 cm of ease) and the
 * lengths inside them (a shoulder sloping 4.5 cm, a hem 10 cm under the hip, the front neck
 * 3 cm deeper than the back) are an adult's. On a child of 6 they would not fit; on a baby they
 * would not even draft. So a small body is drafted as patternmakers grade a size: its
 * measurements are blown up by 1/k to an adult's size — its own proportions kept, a big head and
 * short legs — the garment is drafted there, and the pattern is brought back down by k. Every
 * length of the draft follows the body, the ease with the rest.
 *
 * k = hps-to-floor / GRADE_REF, at most 1: every adult and teenager from about 147 cm is drafted
 * as before (k = 1, nothing changes). The settings keep an adult garment's values; the panel
 * shows them multiplied by k (gradedValue), the cm the child's pattern has.
 */

/** Height of the base of the neck above the floor (cm) from which a body is drafted at its own size. */
export const GRADE_REF = 125;

/** Grading factor of a body: 1 for an adult, about 0.75 for a child of 6, 0.4 for a baby. */
export const gradeOf = (m: BodyMeasures) => Math.min(1, m.hpsToFloor / GRADE_REF);

const scaleMeasures = (m: BodyMeasures, s: number): BodyMeasures =>
  Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v * s])) as unknown as BodyMeasures;

const sp = (p: P2, s: number): P2 => [p[0] * s, p[1] * s];

/** A pattern drawn k times as large (pieces, handles, dimensions). */
export function scalePattern(p: Pattern, s: number): Pattern {
  return {
    ...p,
    pieces: p.pieces.map((piece) => ({
      ...piece,
      edges: piece.edges.map((e) => ({ ...e, pts: e.pts.map((q) => sp(q, s)) })),
      ...(piece.half && { half: piece.half.map((e) => ({ ...e, pts: e.pts.map((q) => sp(q, s)) })) }),
      grain: [sp(piece.grain[0], s), sp(piece.grain[1], s)],
      label: sp(piece.label, s),
      ...(piece.foldGrain && { foldGrain: [sp(piece.foldGrain[0], s), sp(piece.foldGrain[1], s)] as [P2, P2] }),
      ...(piece.foldLabel && { foldLabel: sp(piece.foldLabel, s) }),
      ...(piece.rim && { rim: { ...piece.rim, at: piece.rim.at * s } }),
    })),
    handles: p.handles.map((h) => ({ ...h, pos: sp(h.pos, s), anchor: h.anchor && sp(h.anchor, s) })),
    dims: p.dims.map((d) => ({ ...d, value: d.value * s })),
    sizeNote: p.sizeNote.map((part) => (typeof part === "string" ? part : { ...part, cm: part.cm * s })),
    ...(p.sim && { sim: { ...p.sim, ...(p.sim.fallRoom !== undefined && { fallRoom: p.sim.fallRoom * s }) } }),
  };
}

/** A garment's draft, graded for a small body (see above); the adults' as it was. */
export function graded(draft: (m: BodyMeasures, p: GarmentParams, e: PatternEdits) => Pattern) {
  return (m: BodyMeasures, p: GarmentParams, e: PatternEdits): Pattern => {
    const k = gradeOf(m);
    if (!(k < 1) || !(k > 0)) return draft(m, p, e);
    const edits = Object.fromEntries(Object.entries(e).map(([key, d]) => [key, sp(d, 1 / k)]));
    return scalePattern(draft(scaleMeasures(m, 1 / k), p, edits), k);
  };
}

/** The pockets a garment comes with, as they are on a small body: where they lie and their size follow the pattern. */
export function gradedPockets(pockets: readonly Pocket[], m: BodyMeasures): readonly Pocket[] {
  const k = gradeOf(m);
  return k < 1 ? pockets.map((p) => ({ ...p, at: sp(p.at, k), width: p.width * k, height: p.height * k })) : pockets;
}

/** The closures it comes with, likewise: how far in from the edge they are put. The buttons keep their size. */
export function gradedClasps(clasps: readonly Clasp[], m: BodyMeasures): readonly Clasp[] {
  const k = gradeOf(m);
  if (!(k < 1)) return clasps;
  const point = (p: PiecePoint): PiecePoint => ({ ...p, offset: sp(p.offset, k) });
  return clasps.map((c) => ({ ...c, a: point(c.a), b: point(c.b), ...(c.row && { row: { ...c.row, to: { a: point(c.row.to.a), b: point(c.row.to.b) } } }) }));
}

/** Whether a setting is a length of the pattern, graded with it (cm: no unit of its own). */
const isLength = (s: ParamSpec) => !s.unit;

/** A setting as the child's pattern has it (cm): the adult value times k. */
export const gradedValue = (s: ParamSpec, v: number, m: BodyMeasures | null) => (m && isLength(s) ? v * gradeOf(m) : v);

/** A setting as stored, from the value shown for that body. */
export const ungradedValue = (s: ParamSpec, shown: number, m: BodyMeasures | null) => (m && isLength(s) ? shown / gradeOf(m) : shown);

/** An automatic setting's value on that body, as the graded draft works it out (cm). */
export function gradedAuto(s: ParamSpec, m: BodyMeasures): number {
  const k = gradeOf(m);
  return k < 1 ? s.auto!(scaleMeasures(m, 1 / k)) * k : s.auto!(m);
}
