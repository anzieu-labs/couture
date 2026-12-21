import { polylineLength, type P2 } from "./curves";
import { withDelta } from "./edit";
import type { Handle, Pattern, PatternEdits } from "./types";

/**
 * An edge made longer or shorter by a given length, without dragging: one of the points it runs
 * between moves along it, as a hand would drag it, until the edge measures what is asked — and
 * so does the edge it is sewn to, so that the seam still closes. What it gives are the edits
 * the editor commits, undone and reset like any other.
 */

/** A segment of a piece as its length is told (PatternEditor.tsx `segments`): one edge, or the two halves of one. */
export interface Stretch {
  piece: string;
  edges: readonly string[];
}

/** The farthest a point is moved for it (cm), how near the length asked is reached, and how near an edge's end a point is on it. */
const REACH = 25;
const EXACT = 0.02;
const ON = 0.05;
/** A point that has to move much more than the edge grows is not at its end in earnest (a waist whose centre only goes up and down). */
const LEVER = 4;

const pointsOf = (pattern: Pattern, { piece, edges }: Stretch): P2[] | null => {
  const own = pattern.pieces.find((p) => p.id === piece)?.edges ?? [];
  const pts: P2[] = [];
  for (const id of edges) {
    const e = own.find((x) => x.id === id);
    if (!e) return null;
    pts.push(...(pts.length ? e.pts.slice(1) : e.pts));
  }
  return pts.length > 1 ? pts : null;
};

export const stretchLength = (pattern: Pattern, on: Stretch): number | null => {
  const pts = pointsOf(pattern, on);
  return pts && polylineLength(pts);
};

/** The edits that make a stretch `length` cm long by moving one of its ends; null when none of its points can. */
function reach(draft: (edits: PatternEdits) => Pattern, edits: PatternEdits, on: Stretch, length: number): PatternEdits | null {
  const now = draft(edits), pts = pointsOf(now, on), was = pts && polylineLength(pts);
  if (!pts || was === null) return null;
  if (Math.abs(was - length) < EXACT) return edits;
  const piece = now.pieces.find((p) => p.id === on.piece)!;
  const unit = ([ax, ay]: P2, [bx, by]: P2): P2 => {
    const l = Math.hypot(bx - ax, by - ay) || 1;
    return [(bx - ax) / l, (by - ay) / l];
  };
  const ends: { at: P2; out: P2 }[] = [
    { at: pts[0], out: unit(pts[1], pts[0]) },
    { at: pts[pts.length - 1], out: unit(pts[pts.length - 2], pts[pts.length - 1]) },
  ];
  let best: { edits: PatternEdits; moved: number } | null = null;
  for (const { at, out } of ends)
    for (const mirrored of piece.symmetric ? [false, true] : [false]) {
      const p: P2 = mirrored ? [-at[0], at[1]] : at, way: P2 = mirrored ? [-out[0], out[1]] : out;
      const handle: Handle | undefined = now.handles.find((h) => h.piece === on.piece && !h.anchor && Math.hypot(h.pos[0] - p[0], h.pos[1] - p[1]) < ON);
      if (!handle) continue;
      const along: P2 = handle.axis === "vertical" ? [0, way[1]] : handle.axis === "horizontal" ? [way[0], 0] : way;
      if (Math.hypot(along[0], along[1]) < 1 / LEVER) continue;
      const from = edits[handle.key] ?? [0, 0];
      const moved = (k: number) => withDelta(edits, handle.key, [from[0] + along[0] * k, from[1] + along[1] * k]);
      const measure = (k: number) => stretchLength(draft(moved(k)), on) ?? was;
      // The move that gives the length: a secant from where it is (the edge follows its end nearly one for one).
      let k0 = 0, l0 = was, k1 = length - was, l1 = measure(k1);
      for (let i = 0; i < 8 && Math.abs(l1 - length) > EXACT / 4 && Math.abs(l1 - l0) > 1e-6 && Math.abs(k1) <= REACH; i++) {
        const k = k1 + ((length - l1) * (k1 - k0)) / (l1 - l0);
        [k0, l0, k1] = [k1, l1, k];
        l1 = measure(k);
      }
      if (Math.abs(l1 - length) > EXACT || Math.abs(k1) > Math.min(REACH, LEVER * Math.abs(length - was) + 0.1)) continue;
      // The end that moves least; of two alike, the lower one: a side grows at its hem, not at its waist.
      const cost = Math.abs(k1) + (at[1] > Math.min(ends[0].at[1], ends[1].at[1]) + 1 ? 0.25 * Math.abs(k1) : 0);
      if (!best || cost < best.moved) best = { edits: moved(k1), moved: cost };
    }
  return best?.edits ?? null;
}

/**
 * The edits that lengthen a stretch by `by` cm (shorten it, negative), with the edges sewn to it
 * (`mates`): one as long as it was stays as long as it is, another keeps the difference it had
 * (a sleeve head's ease). Null when no point of the edge can do it.
 */
export function resizeStretch(draft: (edits: PatternEdits) => Pattern, edits: PatternEdits, on: Stretch, by: number, mates: readonly Stretch[]): PatternEdits | null {
  const before = draft(edits), was = stretchLength(before, on);
  if (was === null || was + by < 1) return null;
  let next = reach(draft, edits, on, was + by);
  if (!next) return null;
  for (const mate of mates) {
    const own = stretchLength(before, mate);
    if (own !== null) next = reach(draft, next, mate, own + by) ?? next;
  }
  return next;
}
