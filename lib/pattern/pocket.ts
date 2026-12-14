import { insidePiece } from "./clasp";
import type { P2 } from "./curves";
import { defaultZone } from "./free";
import type { Edge, Pattern, Piece, Pocket } from "./types";

/**
 * Patch pockets (types.ts Pocket): a rectangle of cloth laid flat on a piece and sewn to it on
 * three sides — its two sides and its bottom —, its top left open. It becomes a piece of the
 * pattern (cut like any other, in the piece's own coordinates: drawn where it is sewn); the 3D
 * draws it on that piece rather than sewing it (withoutPatches).
 *
 * Told by the middle of its opening, so that the pocket grows downwards from where it was
 * put; it must lie on its piece whole.
 */

/** A pocket's size when it is put on (cm): a back pocket of trousers, a shirt's chest pocket. */
export const POCKET = { width: 14, height: 15 };
/** The sizes it may take (cm). */
export const POCKET_SIZE = { min: 5, max: 40 };

/** The corners of a pocket, counter-clockwise from the bottom left. */
function corners(p: Pocket): P2[] {
  const [x, y] = p.at, w = p.width / 2;
  return [[x - w, y - p.height], [x + w, y - p.height], [x + w, y], [x - w, y]];
}

/** The pockets that lie whole on a piece of the pattern as it is (one that went off it, when the pattern changed, is left out). */
export function validPockets(pattern: Pattern, pockets: readonly Pocket[]): Pocket[] {
  return pockets.filter((p) => {
    const host = pattern.pieces.find((q) => q.id === p.piece);
    return !!host && !host.patch && corners(p).every((c) => insidePiece(host, c));
  });
}

/** The pattern with its pockets: a piece each, on the piece it is sewn on (Piece.patch). */
export function withPockets(pattern: Pattern, pockets: readonly Pocket[]): Pattern {
  const kept = validPockets(pattern, pockets);
  if (!kept.length) return pattern;
  const pieces: Piece[] = [];
  kept.forEach((pocket, k) => {
    const host = pattern.pieces.find((q) => q.id === pocket.piece)!;
    const id = `pocket${k + 1}`;
    const [bl, br, tr, tl] = corners(pocket);
    const edges: Edge[] = [
      { id: "bottom", pts: [bl, br], allowance: "seam" },
      { id: "right", pts: [br, tr], allowance: "seam" },
      { id: "top", pts: [tr, tl], allowance: "hem" },
      { id: "left", pts: [tl, bl], allowance: "seam" },
    ];
    pieces.push({
      id,
      name: kept.length > 1 ? `Poche ${k + 1}` : "Poche",
      edges,
      grain: [[pocket.at[0], pocket.at[1] - 1.5], [pocket.at[0], pocket.at[1] - pocket.height + 1.5]],
      notches: [],
      quantity: 1,
      symmetric: false,
      label: [pocket.at[0], pocket.at[1] - pocket.height / 2],
      zone: host.zone ?? defaultZone(pattern.kind, host.id),
      patch: host.id,
    });
  });
  return { ...pattern, pieces: [...pattern.pieces, ...pieces] };
}

/**
 * The pattern as it is sewn in 3D: without its pockets. A pocket lies flat on its piece; sewn
 * on as a second layer of cloth it went through that piece while the garment was put together
 * (the layers do not collide then) and stayed under it, a third of it 1 cm under. It is drawn
 * on the cloth instead, where it is sewn (lib/viewer/PocketDecal.ts).
 */
export const withoutPatches = (pattern: Pattern): Pattern =>
  pattern.pieces.some((p) => p.patch) ? { ...pattern, pieces: pattern.pieces.filter((p) => !p.patch) } : pattern;
