import { insidePiece, piecePointAt } from "./clasp";
import type { P2 } from "./curves";
import { defaultZone } from "./free";
import type { Edge, Pattern, Piece, Pocket, Tack } from "./types";

/**
 * Patch pockets (types.ts Pocket): a rectangle of cloth laid flat on a piece and sewn to it on
 * three sides — its two sides and its bottom —, its top left open. It becomes a piece of the
 * pattern (cut like any other, in the piece's own coordinates: drawn where it is sewn) and,
 * every STITCH along its three sewn sides, a tack (types.ts Tack) to the point of the piece
 * under it. The 3D puts it on over that piece (lib/garment/place.ts placePatches).
 *
 * Told by the middle of its opening, so that the pocket grows downwards from where it was
 * put; it must lie on its piece whole.
 */

/** A pocket's size when it is put on (cm): a back pocket of trousers, a shirt's chest pocket. */
export const POCKET = { width: 14, height: 15 };
/** The sizes it may take (cm). */
export const POCKET_SIZE = { min: 5, max: 40 };
/** Distance between two tacks along a sewn side (cm): tight enough that the side does not gape. */
const STITCH = 2;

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

/** The pattern with its pockets sewn on: a piece each, and the tacks that hold it. */
export function withPockets(pattern: Pattern, pockets: readonly Pocket[]): Pattern {
  const kept = validPockets(pattern, pockets);
  if (!kept.length) return pattern;
  const pieces: Piece[] = [];
  const tacks: Tack[] = [];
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
    for (const edge of edges.filter((e) => e.allowance === "seam")) {
      const [a, b] = edge.pts, length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(2, Math.ceil(length / STITCH));
      for (let i = 0; i <= n; i++) {
        const t = i / n, at: P2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        tacks.push({ a: { piece: id, edge: edge.id, t, offset: [0, 0] }, b: piecePointAt(host, at) });
      }
    }
  });
  return { ...pattern, pieces: [...pattern.pieces, ...pieces], tacks: [...(pattern.tacks ?? []), ...tacks] };
}
